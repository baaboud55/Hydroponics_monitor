"""
Kalaa (كلأ) Cloud Fleet Hub — FastAPI Backend

Production-lean multi-device fleet monitoring, per-device authenticated telemetry
ingestion, automated critical alerting (Telegram / Webhook), OTA distribution,
and backwards-compatible local dashboard routes.

Architecture note:
- ESP32 firmware owns real-time PID dosing and safety interlocks so customer
  units stay safe even if internet connectivity drops.
- This cloud hub owns fleet visibility, historical telemetry, device auth,
  OTA distribution, and out-of-range / offline alerts.
"""

from contextlib import asynccontextmanager
import asyncio
import csv
import hmac
import io
import json
import logging
import math
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional, Union

from dotenv import load_dotenv
from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    UploadFile,
    WebSocket,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator

import alerts
import database
from config_manager import get_config_manager

try:
    import paho.mqtt.client as mqtt
except ImportError:  # pragma: no cover
    mqtt = None

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("kalaa.hub")

# --- Security & Runtime Configuration ---
# MQTT is disabled by default and never points to a public unauthenticated broker.
MQTT_ENABLED: bool = os.getenv("MQTT_ENABLED", "false").strip().lower() in ("1", "true", "yes")
MQTT_BROKER: str = os.getenv("MQTT_BROKER", "").strip()
MQTT_TLS: bool = os.getenv("MQTT_TLS", "true").strip().lower() in ("1", "true", "yes")
MQTT_PORT: int = int(os.getenv("MQTT_PORT", "8883" if MQTT_TLS else "1883"))
MQTT_USERNAME: str = os.getenv("MQTT_USERNAME", "").strip()
MQTT_PASSWORD: str = os.getenv("MQTT_PASSWORD", "").strip()
MQTT_TOPIC_STATUS: str = os.getenv("MQTT_TOPIC_STATUS", "hydro/status/#")

SIMULATION_ENABLED: bool = os.getenv("SIMULATION_ENABLED", "false").strip().lower() in (
    "1",
    "true",
    "yes",
)
OFFLINE_CHECK_INTERVAL_SEC: int = max(
    30, int(os.getenv("OFFLINE_CHECK_INTERVAL_SEC", "600"))
)

FIRMWARE_DIR = os.path.join(os.path.dirname(__file__), "firmware_files")
OTA_STORAGE_DIR = (
    os.getenv("OTA_STORAGE_DIR", "").strip()
    or ("/data/ota" if os.path.isdir("/data") else FIRMWARE_DIR)
)
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "https://api.kalaa.sa").strip().rstrip("/")
EXPECTED_LITTLEFS_SIZE = 983040  # 0xF0000 partition size (must match partitions.csv)
MAX_OTA_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB hard safety cap per .bin upload
ALLOWED_OTA_FILENAMES = frozenset({"firmware.bin", "littlefs.bin"})
FLEET_UI_PATH = os.path.join(os.path.dirname(__file__), "fleet_ui.html")
DEVICE_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$")

# --- Legacy Local Dashboard State (backwards-compatible dev mode) ---
system_state: Dict[str, Any] = {
    "ph": 6.0,
    "ec": 1.5,
    "do": 8.0,
    "water_temp": 22.0,
    "water_level": 75,
    "air_temp": 24.0,
    "humidity": 65.0,
    "vpd": 1.2,
    "power_current": 2.5,
    "pumps": {"dose_a": False, "dose_b": False},
    "firmware_version": "2.0.10",
    "solenoids": [False] * 8,
    "circulation_pumps": [False] * 6,
    "main_pump": False,
    "automation_active": False,
    "last_dose": None,
}

config_mgr = get_config_manager()

# --- Optional Private MQTT Client (strictly opt-in) ---
mqtt_client: Any = None
_mqtt_connected: bool = False


def _setup_mqtt_client() -> Any:
    """Create and configure an authenticated/TLS MQTT client if explicitly enabled."""
    global _mqtt_connected
    if not MQTT_ENABLED:
        return None
    if mqtt is None:
        logger.warning("MQTT_ENABLED=true but paho-mqtt is not installed; skipping MQTT.")
        return None
    if not MQTT_BROKER:
        logger.warning("MQTT_ENABLED=true but MQTT_BROKER is empty; refusing to connect.")
        return None

    client = mqtt.Client(client_id=f"kalaa-hub-{os.getpid()}")
    if MQTT_USERNAME:
        client.username_pw_set(MQTT_USERNAME, MQTT_PASSWORD)
    else:
        logger.warning("MQTT_USERNAME not set — use credentials for production brokers.")

    if MQTT_TLS:
        client.tls_set()

    def on_connect(cli, userdata, flags, rc):
        global _mqtt_connected
        if rc == 0:
            _mqtt_connected = True
            logger.info("[MQTT] Connected to %s:%s (TLS=%s)", MQTT_BROKER, MQTT_PORT, MQTT_TLS)
            cli.subscribe(MQTT_TOPIC_STATUS)
        else:
            _mqtt_connected = False
            logger.error("[MQTT] Connection failed rc=%s", rc)

    def on_disconnect(cli, userdata, rc):
        global _mqtt_connected
        _mqtt_connected = False
        logger.info("[MQTT] Disconnected rc=%s", rc)

    def on_message(cli, userdata, msg):
        try:
            parts = msg.topic.split("/")
            sensor = parts[-1]
            payload = msg.payload.decode().strip()
            sensor_map = {
                "ph": ("ph", float),
                "ec": ("ec", float),
                "do": ("do", float),
                "water_temp": ("water_temp", float),
                "air_temp": ("air_temp", float),
                "humidity": ("humidity", float),
                "water_level": ("water_level", lambda v: int(float(v))),
                "power_current": ("power_current", float),
            }
            if sensor in sensor_map:
                key, cast = sensor_map[sensor]
                system_state[key] = cast(payload)
        except Exception as exc:
            logger.error("[MQTT] Error parsing message: %s", exc)

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message
    return client


def _mqtt_publish(topic: str, payload: str) -> bool:
    """Publish via MQTT only when opt-in MQTT is active and connected."""
    if mqtt_client is not None and _mqtt_connected:
        mqtt_client.publish(topic, payload)
        return True
    return False


# --- Optional Local Simulation Loop (strictly opt-in for UI dev) ---
_mock_tick = 0.0


async def _mock_sensor_loop() -> None:
    """Simulate oscillating sensor readings for local frontend dev when SIMULATION_ENABLED=true."""
    global _mock_tick
    while True:
        _mock_tick += 0.05
        system_state["ph"] = round(6.0 + 0.4 * math.sin(_mock_tick * 0.7), 2)
        system_state["ec"] = round(1.5 + 0.3 * math.sin(_mock_tick * 0.5 + 1.0), 2)
        system_state["do"] = round(8.0 + 0.5 * math.sin(_mock_tick * 0.2 + 0.5), 2)
        system_state["water_temp"] = round(22.0 + 1.5 * math.sin(_mock_tick * 0.3), 2)
        system_state["water_level"] = int(75 + 10 * math.sin(_mock_tick * 0.1))
        system_state["air_temp"] = round(24.0 + 2.0 * math.sin(_mock_tick * 0.2 + 0.5), 2)
        system_state["humidity"] = round(65.0 + 8.0 * math.sin(_mock_tick * 0.15 + 2.0), 2)
        t = system_state["air_temp"]
        rh = system_state["humidity"]
        svp = 0.6108 * math.exp(17.27 * t / (t + 237.3))
        system_state["vpd"] = round(svp * (1 - rh / 100), 2)
        system_state["power_current"] = round(2.5 + 0.8 * abs(math.sin(_mock_tick * 0.4)), 2)
        await asyncio.sleep(1)


async def _offline_monitor_loop() -> None:
    """Background task checking for offline devices every 10 minutes."""
    while True:
        await asyncio.sleep(OFFLINE_CHECK_INTERVAL_SEC)
        try:
            alerted = await asyncio.to_thread(alerts.check_offline_devices)
            if alerted:
                logger.warning("Offline alerts dispatched for devices: %s", alerted)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.error("Error in offline monitor loop: %s", exc)


# --- FastAPI Lifespan ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    global mqtt_client
    database.init_db()

    tasks: List[asyncio.Task] = []

    # Launch fleet offline monitor (every 10 minutes by default)
    tasks.append(asyncio.create_task(_offline_monitor_loop()))
    logger.info(
        "Kalaa Cloud Fleet Hub started (offline monitor interval=%ss, MQTT=%s)",
        OFFLINE_CHECK_INTERVAL_SEC,
        MQTT_ENABLED,
    )

    # Competing backend PID control loop is intentionally retired:
    # ESP32 firmware owns real-time dosing & safety interlocks.
    if MQTT_ENABLED:
        mqtt_client = _setup_mqtt_client()
        if mqtt_client is not None:
            try:
                mqtt_client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
                mqtt_client.loop_start()
            except Exception as exc:
                logger.error("[MQTT] Failed to connect to %s:%s: %s", MQTT_BROKER, MQTT_PORT, exc)
    elif SIMULATION_ENABLED:
        tasks.append(asyncio.create_task(_mock_sensor_loop()))
        logger.info("[SIM] Local mock sensor loop enabled via SIMULATION_ENABLED=true")

    yield

    for task in tasks:
        task.cancel()
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)

    if mqtt_client is not None:
        try:
            mqtt_client.loop_stop()
            mqtt_client.disconnect()
        except Exception:
            pass


app = FastAPI(
    title="Kalaa Cloud Fleet Hub",
    version="3.0.0",
    lifespan=lifespan,
)

cors_origins_env = os.getenv("CORS_ORIGINS", "*").strip()
cors_origins = (
    ["*"]
    if cors_origins_env == "*"
    else [o.strip() for o in cors_origins_env.split(",") if o.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================================
# Authentication Dependencies
# =====================================================================

def require_admin_key(
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
) -> str:
    """Validate X-Admin-Key header against ADMIN_API_KEY env var."""
    expected = os.getenv("ADMIN_API_KEY", "").strip()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="Server ADMIN_API_KEY is not configured.",
        )
    if not x_admin_key or not hmac.compare_digest(x_admin_key, expected):
        raise HTTPException(status_code=401, detail="Invalid or missing X-Admin-Key.")
    return x_admin_key


def require_device_auth(
    device_id: str,
    x_device_key: Optional[str] = Header(default=None, alias="X-Device-Key"),
) -> Dict[str, Any]:
    """Validate per-device X-Device-Key against stored SHA-256 hash."""
    if not x_device_key:
        raise HTTPException(status_code=401, detail="Missing X-Device-Key header.")
    device = database.verify_device_key(device_id, x_device_key)
    if device is None:
        raise HTTPException(status_code=401, detail="Invalid device credentials.")
    return device


def require_admin_or_device_auth(
    device_id: str,
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
    x_device_key: Optional[str] = Header(default=None, alias="X-Device-Key"),
) -> Dict[str, Any]:
    """Allow access via valid X-Admin-Key or matching device X-Device-Key."""
    expected_admin = os.getenv("ADMIN_API_KEY", "").strip()
    if expected_admin and x_admin_key and hmac.compare_digest(x_admin_key, expected_admin):
        device = database.get_device(device_id)
        if device is None:
            raise HTTPException(status_code=404, detail=f"Device '{device_id}' not found.")
        return device

    if x_device_key:
        device = database.verify_device_key(device_id, x_device_key)
        if device is not None:
            return device

    raise HTTPException(
        status_code=401,
        detail="Valid X-Admin-Key or matching X-Device-Key required.",
    )


# =====================================================================
# Pydantic Models
# =====================================================================

class DeviceRegisterRequest(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    customer_name: str = Field(..., min_length=1, max_length=120)
    tier: Literal["home", "business", "pilot"] = "home"
    next_refill_date: Optional[str] = None
    ph_min: float = 5.2
    ph_max: float = 6.8
    ec_min: float = 0.6
    ec_max: float = 3.2

    @field_validator("device_id")
    @classmethod
    def validate_device_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not DEVICE_ID_PATTERN.match(cleaned):
            raise ValueError(
                "device_id must be 2-64 chars using letters, numbers, '.', '_', or '-'"
            )
        return cleaned


class DeviceTelemetryPayload(BaseModel):
    """Flexible telemetry snapshot matching ESP32 getApiStateJson() (snake_case & camelCase)."""

    model_config = ConfigDict(extra="allow")

    timestamp: Optional[str] = None
    ph: Optional[float] = None
    ec: Optional[float] = None
    water_temp: Optional[float] = None
    waterTemp: Optional[float] = None
    air_temp: Optional[float] = None
    airTemp: Optional[float] = None
    humidity: Optional[float] = None
    water_level: Optional[Union[int, float, bool]] = None
    waterLevel: Optional[Union[int, float, bool]] = None
    main_pump: Optional[Union[bool, int]] = None
    mainPump: Optional[Union[bool, int]] = None
    ph_ok: Optional[Union[bool, int]] = None
    ec_ok: Optional[Union[bool, int]] = None
    temp_ok: Optional[Union[bool, int]] = None
    sensor_health: Optional[Dict[str, Any]] = None
    firmware_version: Optional[str] = None
    fs_version: Optional[str] = None


class ConfigUpdate(BaseModel):
    parameter: str
    target: Optional[float] = None
    tolerance: Optional[float] = None
    enabled: Optional[bool] = None


class ManualDoseRequest(BaseModel):
    pump_index: int
    duration_ms: int
    speed: int = 100


class CalibrationRequest(BaseModel):
    sensor: str
    command: str


class LegacyTelemetryReport(BaseModel):
    ph: Optional[float] = None
    ec: Optional[float] = None
    water_temp: Optional[float] = None
    air_temp: Optional[float] = None
    humidity: Optional[float] = None
    water_level: Optional[float] = None
    firmware_version: Optional[str] = None


# =====================================================================
# Helper Functions
# =====================================================================

def _to_optional_int(val: Any) -> Optional[int]:
    if val is None:
        return None
    if isinstance(val, bool):
        return 1 if val else 0
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return None


def _to_optional_bool_int(val: Any) -> Optional[int]:
    if val is None:
        return None
    if isinstance(val, bool):
        return 1 if val else 0
    if isinstance(val, (int, float)):
        return 1 if val != 0 else 0
    return None


def _normalize_telemetry_dict(payload: DeviceTelemetryPayload) -> Dict[str, Any]:
    """Normalize snake_case / camelCase ESP32 state fields into canonical columns."""
    raw = payload.model_dump(exclude_none=True)
    health = payload.sensor_health if isinstance(payload.sensor_health, dict) else {}

    water_temp = payload.water_temp if payload.water_temp is not None else payload.waterTemp
    air_temp = payload.air_temp if payload.air_temp is not None else payload.airTemp
    water_level_raw = payload.water_level if payload.water_level is not None else payload.waterLevel
    main_pump_raw = payload.main_pump if payload.main_pump is not None else payload.mainPump

    ph_ok_raw = payload.ph_ok if payload.ph_ok is not None else health.get("ph_ok")
    ec_ok_raw = payload.ec_ok if payload.ec_ok is not None else health.get("ec_ok")
    temp_ok_raw = payload.temp_ok if payload.temp_ok is not None else health.get("temp_ok")

    water_level = _to_optional_int(water_level_raw)
    main_pump = _to_optional_bool_int(main_pump_raw)
    ph_ok = _to_optional_bool_int(ph_ok_raw)
    ec_ok = _to_optional_bool_int(ec_ok_raw)
    temp_ok = _to_optional_bool_int(temp_ok_raw)

    return {
        "ph": payload.ph,
        "ec": payload.ec,
        "water_temp": water_temp,
        "air_temp": air_temp,
        "humidity": payload.humidity,
        "water_level": water_level,
        "main_pump": main_pump,
        "ph_ok": None if ph_ok is None else bool(ph_ok),
        "ec_ok": None if ec_ok is None else bool(ec_ok),
        "temp_ok": None if temp_ok is None else bool(temp_ok),
        "ph_ok_int": ph_ok,
        "ec_ok_int": ec_ok,
        "firmware_version": payload.firmware_version,
        "fs_version": payload.fs_version,
        "raw": raw,
    }


def _extract_state_for_fleet(last_state_json: Optional[str]) -> Dict[str, Any]:
    """Parse stored last_state_json into clean normalized summary fields."""
    if not last_state_json:
        return {}
    try:
        raw = json.loads(last_state_json)
        if not isinstance(raw, dict):
            return {}
    except json.JSONDecodeError:
        return {}

    health = raw.get("sensor_health") if isinstance(raw.get("sensor_health"), dict) else {}
    water_temp = raw.get("water_temp", raw.get("waterTemp"))
    air_temp = raw.get("air_temp", raw.get("airTemp"))
    water_level = _to_optional_int(raw.get("water_level", raw.get("waterLevel")))
    main_pump_raw = raw.get("main_pump", raw.get("mainPump"))
    ph_ok_raw = raw.get("ph_ok", health.get("ph_ok"))
    ec_ok_raw = raw.get("ec_ok", health.get("ec_ok"))
    temp_ok_raw = raw.get("temp_ok", health.get("temp_ok"))

    return {
        "ph": raw.get("ph"),
        "ec": raw.get("ec"),
        "water_temp": water_temp,
        "air_temp": air_temp,
        "humidity": raw.get("humidity"),
        "water_level": water_level,
        "main_pump": None if main_pump_raw is None else bool(main_pump_raw),
        "ph_ok": None if ph_ok_raw is None else bool(ph_ok_raw),
        "ec_ok": None if ec_ok_raw is None else bool(ec_ok_raw),
        "temp_ok": None if temp_ok_raw is None else bool(temp_ok_raw),
    }


# =====================================================================
# Health & Root
# =====================================================================

@app.get("/health")
def health_check():
    """Lightweight health check for Fly.io / Railway / Render."""
    return {
        "status": "ok",
        "service": "kalaa-cloud-fleet-hub",
        "mqtt_enabled": MQTT_ENABLED,
    }


@app.get("/")
def read_root():
    return {
        "status": "online",
        "system": "Kalaa Cloud Fleet Hub",
        "version": "3.0.0",
    }


@app.get("/admin")
def serve_fleet_admin_ui():
    """Serve the Kalaa Fleet Operations Admin Dashboard (single-file HTML)."""
    if not os.path.exists(FLEET_UI_PATH):
        raise HTTPException(status_code=404, detail="Fleet Admin UI not found.")
    return FileResponse(FLEET_UI_PATH, media_type="text/html")


# =====================================================================
# v1 Fleet Management, Telemetry, History & OTA Endpoints
# =====================================================================

@app.post("/api/v1/admin/devices", status_code=201)
def admin_register_device(
    payload: DeviceRegisterRequest,
    _: str = Depends(require_admin_key),
):
    """Register a new customer Kalaa device and return its one-time provisioning API key."""
    plain_api_key = f"kalaa_{secrets.token_urlsafe(32)}"
    key_hash = database.hash_api_key(plain_api_key)

    try:
        device = database.register_device(
            device_id=payload.device_id,
            customer_name=payload.customer_name,
            tier=payload.tier,
            api_key_hash=key_hash,
            next_refill_date=payload.next_refill_date,
            ph_min=payload.ph_min,
            ph_max=payload.ph_max,
            ec_min=payload.ec_min,
            ec_max=payload.ec_max,
        )
    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail=f"Device '{payload.device_id}' is already registered.",
        )

    return {
        "device_id": device["device_id"],
        "customer_name": device["customer_name"],
        "tier": device["tier"],
        "next_refill_date": device["next_refill_date"],
        "thresholds": {
            "ph_min": device["ph_min"],
            "ph_max": device["ph_max"],
            "ec_min": device["ec_min"],
            "ec_max": device["ec_max"],
        },
        "created_at": device["created_at"],
        "device_api_key": plain_api_key,
        "note": "Store this device_api_key securely in the ESP32 NVS; it will not be shown again.",
    }


@app.get("/api/v1/admin/fleet")
def admin_get_fleet(_: str = Depends(require_admin_key)):
    """Return live status of all registered customer devices across the Kalaa fleet."""
    now = datetime.now(timezone.utc)
    offline_threshold = alerts.get_offline_threshold_minutes()
    since_24h = (now - timedelta(hours=24)).isoformat()

    devices_out: List[Dict[str, Any]] = []
    online_count = 0
    offline_count = 0
    never_seen_count = 0
    with_alerts_count = 0

    for dev in database.list_devices():
        last_seen_dt = alerts.parse_iso_utc(dev.get("last_seen_at"))
        if last_seen_dt is None:
            status = "never_seen"
            is_online = False
            minutes_since_seen = None
            never_seen_count += 1
        else:
            minutes_since_seen = round((now - last_seen_dt).total_seconds() / 60.0, 1)
            is_online = minutes_since_seen <= offline_threshold
            status = "online" if is_online else "offline"
            if is_online:
                online_count += 1
            else:
                offline_count += 1

        state = _extract_state_for_fleet(dev.get("last_state_json"))
        active_conditions = alerts.compute_active_conditions(dev, state, now=now)
        recent_alerts = database.get_recent_alerts(
            device_id=dev["device_id"], since_iso=since_24h, limit=20
        )

        if active_conditions:
            with_alerts_count += 1

        devices_out.append(
            {
                "device_id": dev["device_id"],
                "customer_name": dev["customer_name"],
                "tier": dev["tier"],
                "status": status,
                "online": is_online,
                "last_seen_at": dev["last_seen_at"],
                "minutes_since_seen": minutes_since_seen,
                "firmware_version": dev["firmware_version"],
                "fs_version": dev["fs_version"],
                "next_refill_date": dev["next_refill_date"],
                "thresholds": {
                    "ph_min": dev["ph_min"],
                    "ph_max": dev["ph_max"],
                    "ec_min": dev["ec_min"],
                    "ec_max": dev["ec_max"],
                },
                "latest": {
                    "ph": state.get("ph"),
                    "ec": state.get("ec"),
                    "water_temp": state.get("water_temp"),
                    "air_temp": state.get("air_temp"),
                    "humidity": state.get("humidity"),
                    "water_level": state.get("water_level"),
                    "main_pump": state.get("main_pump"),
                },
                "probe_health": {
                    "ph_ok": state.get("ph_ok"),
                    "ec_ok": state.get("ec_ok"),
                    "temp_ok": state.get("temp_ok"),
                },
                "active_alerts": active_conditions,
                "recent_alerts_24h": recent_alerts,
            }
        )

    return {
        "generated_at": now.isoformat(),
        "summary": {
            "total": len(devices_out),
            "online": online_count,
            "offline": offline_count,
            "never_seen": never_seen_count,
            "with_alerts": with_alerts_count,
        },
        "devices": devices_out,
    }


@app.post("/api/v1/devices/{device_id}/telemetry")
def ingest_device_telemetry(
    device_id: str,
    payload: DeviceTelemetryPayload,
    device: Dict[str, Any] = Depends(require_device_auth),
):
    """Ingest authenticated device telemetry, update live state, and evaluate critical alerts."""
    now = datetime.now(timezone.utc)
    timestamp = now.isoformat()
    norm = _normalize_telemetry_dict(payload)
    raw_json = json.dumps(norm["raw"], separators=(",", ":"))

    row_id = database.record_device_telemetry(
        device_id=device_id,
        timestamp=timestamp,
        ph=norm["ph"],
        ec=norm["ec"],
        water_temp=norm["water_temp"],
        air_temp=norm["air_temp"],
        humidity=norm["humidity"],
        water_level=norm["water_level"],
        main_pump=norm["main_pump"],
        ph_ok=norm["ph_ok_int"],
        ec_ok=norm["ec_ok_int"],
        raw_json=raw_json,
        firmware_version=norm["firmware_version"],
        fs_version=norm["fs_version"],
    )

    triggered_alerts = alerts.evaluate_device_alerts(device, norm, now=now)

    return {
        "status": "ok",
        "id": row_id,
        "device_id": device_id,
        "timestamp": timestamp,
        "alerts_triggered": triggered_alerts,
    }


@app.get("/api/v1/devices/{device_id}/history")
def get_device_history(
    device_id: str,
    start_time: Optional[str] = Query(default=None),
    end_time: Optional[str] = Query(default=None),
    limit: int = Query(default=1000, ge=1, le=10000),
    format: Literal["json", "csv"] = Query(default="json"),
    device: Dict[str, Any] = Depends(require_admin_or_device_auth),
):
    """Return time-series telemetry history for a device as JSON or downloadable CSV."""
    rows = database.get_device_telemetry_history(
        device_id=device["device_id"],
        start_time=start_time,
        end_time=end_time,
        limit=limit,
    )

    if format == "csv":
        fieldnames = [
            "timestamp",
            "device_id",
            "ph",
            "ec",
            "water_temp",
            "air_temp",
            "humidity",
            "water_level",
            "main_pump",
            "ph_ok",
            "ec_ok",
        ]
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow(row)
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{device_id}_history.csv"'
            },
        )

    return {
        "device_id": device["device_id"],
        "count": len(rows),
        "history": rows,
    }


def _get_public_base_url() -> str:
    """Return configured PUBLIC_BASE_URL (defaults to https://api.kalaa.sa)."""
    configured = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
    return configured or PUBLIC_BASE_URL or "https://api.kalaa.sa"


def _atomic_write_bytes(path: str, data: bytes) -> None:
    """Write binary payload atomically so partial OTA files are never served."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp_path = f"{path}.{secrets.token_hex(6)}.tmp"
    try:
        with open(tmp_path, "wb") as fh:
            fh.write(data)
        os.replace(tmp_path, path)
    except Exception:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
        raise


def _validate_ota_device_id(device_id: str) -> str:
    """Strictly validate a device ID used in canary paths (zero path traversal)."""
    cleaned = device_id.strip()
    if (
        not cleaned
        or ".." in cleaned
        or "/" in cleaned
        or "\\" in cleaned
        or not DEVICE_ID_PATTERN.match(cleaned)
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid target_device_id: must be 2-64 chars using letters, digits, '.', '_', or '-'.",
        )
    return cleaned


def _safe_canary_path(device_id: str, filename: str) -> str:
    """Resolve a canary artifact path while strictly enforcing directory containment."""
    clean_id = _validate_ota_device_id(device_id)
    canary_root = os.path.realpath(os.path.join(OTA_STORAGE_DIR, "canary"))
    candidate = os.path.realpath(os.path.join(canary_root, clean_id, filename))
    if not candidate.startswith(canary_root + os.sep):
        raise HTTPException(status_code=400, detail="Invalid canary path.")
    return candidate


def _resolve_ota_manifest(
    device_id: Optional[str] = None,
    fw: Optional[str] = None,
    fs: Optional[str] = None,
) -> Dict[str, Any]:
    """Load canary manifest (if staged for device_id) or fleet manifest from OTA_STORAGE_DIR."""
    base_url = _get_public_base_url()

    # Check for device-specific canary manifest first
    if isinstance(device_id, str) and device_id.strip():
        clean_id = device_id.strip()
        if ".." not in clean_id and "/" not in clean_id and "\\" not in clean_id and DEVICE_ID_PATTERN.match(clean_id):
            # Record check-in if this device is registered in SQLite
            database.record_device_ota_checkin(clean_id, fw_version=fw, fs_version=fs)

            canary_manifest_path = _safe_canary_path(clean_id, "manifest.json")
            if os.path.isfile(canary_manifest_path):
                try:
                    with open(canary_manifest_path, "r", encoding="utf-8") as fh:
                        canary_data = json.load(fh)
                    if isinstance(canary_data, dict):
                        canary_manifest: Dict[str, Any] = {
                            "fw_version": "2.1.0",
                            "fs_version": "2.1.0",
                            "fs_size": EXPECTED_LITTLEFS_SIZE,
                            "fw_url": f"{base_url}/api/v1/ota/canary/{clean_id}/firmware.bin",
                            "fs_url": f"{base_url}/api/v1/ota/canary/{clean_id}/littlefs.bin",
                        }
                        canary_manifest.update(canary_data)
                        return canary_manifest
                except Exception as exc:
                    logger.error("Failed to read canary manifest %s: %s", canary_manifest_path, exc)

    # Default / Fleet manifest
    manifest: Dict[str, Any] = {
        "fw_version": "2.1.0",
        "fs_version": "2.1.0",
        "fs_size": EXPECTED_LITTLEFS_SIZE,
        "fw_url": f"{base_url}/api/v1/ota/firmware.bin",
        "fs_url": f"{base_url}/api/v1/ota/littlefs.bin",
        "harvest_id": 0,
    }

    manifest_path = os.path.join(OTA_STORAGE_DIR, "manifest.json")
    if os.path.isfile(manifest_path):
        try:
            with open(manifest_path, "r", encoding="utf-8") as fh:
                file_data = json.load(fh)
            if isinstance(file_data, dict):
                manifest.update(file_data)
        except Exception as exc:
            logger.error("Failed to read %s: %s", manifest_path, exc)

    # Environment variable overrides take highest precedence for fleet manifest
    if os.getenv("OTA_FW_VERSION"):
        manifest["fw_version"] = os.getenv("OTA_FW_VERSION")
    if os.getenv("OTA_FS_VERSION"):
        manifest["fs_version"] = os.getenv("OTA_FS_VERSION")
    if os.getenv("OTA_FW_URL"):
        manifest["fw_url"] = os.getenv("OTA_FW_URL")
    if os.getenv("OTA_FS_URL"):
        manifest["fs_url"] = os.getenv("OTA_FS_URL")
    if os.getenv("OTA_HARVEST_ID"):
        try:
            manifest["harvest_id"] = int(os.getenv("OTA_HARVEST_ID", "0"))
        except ValueError:
            pass

    return manifest


@app.post("/api/v1/admin/ota/upload")
async def admin_upload_ota(
    fw_version: str = Form(...),
    fs_version: str = Form(...),
    target_device_id: Optional[str] = Form(default=None),
    firmware_bin: Optional[UploadFile] = File(default=None),
    littlefs_bin: Optional[UploadFile] = File(default=None),
    _: str = Depends(require_admin_key),
):
    """Upload OTA binaries & manifest for full fleet rollout or single-device canary staging."""
    fw_ver = fw_version.strip()
    fs_ver = fs_version.strip()
    if not fw_ver or not fs_ver:
        raise HTTPException(
            status_code=400,
            detail="Both fw_version and fs_version are required.",
        )

    clean_target_id: Optional[str] = None
    if target_device_id and target_device_id.strip():
        clean_target_id = _validate_ota_device_id(target_device_id)

    fw_bytes: Optional[bytes] = None
    fs_bytes: Optional[bytes] = None

    # Read and strictly validate littlefs_bin BEFORE writing anything to disk
    if littlefs_bin is not None and littlefs_bin.filename:
        fs_bytes = await littlefs_bin.read()
        if len(fs_bytes) != EXPECTED_LITTLEFS_SIZE:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid littlefs.bin size: expected exactly {EXPECTED_LITTLEFS_SIZE} bytes "
                    f"(0xF0000), received {len(fs_bytes)} bytes."
                ),
            )

    if firmware_bin is not None and firmware_bin.filename:
        fw_bytes = await firmware_bin.read()
        if len(fw_bytes) == 0:
            raise HTTPException(status_code=400, detail="Uploaded firmware.bin is empty.")
        if len(fw_bytes) > MAX_OTA_UPLOAD_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"firmware.bin exceeds {MAX_OTA_UPLOAD_BYTES} byte upload limit.",
            )

    if clean_target_id:
        dest_dir = os.path.dirname(_safe_canary_path(clean_target_id, "manifest.json"))
    else:
        dest_dir = OTA_STORAGE_DIR
    os.makedirs(dest_dir, exist_ok=True)

    uploaded_files: List[str] = []
    if fw_bytes is not None:
        _atomic_write_bytes(os.path.join(dest_dir, "firmware.bin"), fw_bytes)
        uploaded_files.append("firmware.bin")

    if fs_bytes is not None:
        _atomic_write_bytes(os.path.join(dest_dir, "littlefs.bin"), fs_bytes)
        uploaded_files.append("littlefs.bin")

    base_url = _get_public_base_url()
    if clean_target_id:
        has_canary_fw = os.path.isfile(os.path.join(dest_dir, "firmware.bin"))
        has_canary_fs = os.path.isfile(os.path.join(dest_dir, "littlefs.bin"))
        fw_url = (
            f"{base_url}/api/v1/ota/canary/{clean_target_id}/firmware.bin"
            if has_canary_fw
            else f"{base_url}/api/v1/ota/firmware.bin"
        )
        fs_url = (
            f"{base_url}/api/v1/ota/canary/{clean_target_id}/littlefs.bin"
            if has_canary_fs
            else f"{base_url}/api/v1/ota/littlefs.bin"
        )
    else:
        fw_url = f"{base_url}/api/v1/ota/firmware.bin"
        fs_url = f"{base_url}/api/v1/ota/littlefs.bin"

    manifest: Dict[str, Any] = {
        "fw_version": fw_ver,
        "fs_version": fs_ver,
        "fs_size": EXPECTED_LITTLEFS_SIZE,
        "fw_url": fw_url,
        "fs_url": fs_url,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if clean_target_id:
        manifest["canary_device_id"] = clean_target_id

    _atomic_write_bytes(
        os.path.join(dest_dir, "manifest.json"),
        json.dumps(manifest, indent=2).encode("utf-8"),
    )

    logger.info(
        "OTA release published (scope=%s, target=%s, fw=%s, fs=%s, files=%s)",
        "canary" if clean_target_id else "fleet",
        clean_target_id or "all",
        fw_ver,
        fs_ver,
        uploaded_files,
    )

    return {
        "status": "ok",
        "scope": "canary" if clean_target_id else "fleet",
        "target_device_id": clean_target_id,
        "uploaded_files": uploaded_files,
        "manifest": manifest,
    }


@app.get("/api/v1/ota/manifest.json")
def get_ota_manifest(
    request: Request,
    device_id: Optional[str] = Query(default=None),
    fw: Optional[str] = Query(default=None),
    fs: Optional[str] = Query(default=None),
):
    """Serve current OTA manifest (canary if staged for device_id, else fleet) and record device check-in."""
    return _resolve_ota_manifest(device_id=device_id, fw=fw, fs=fs)


@app.get("/api/v1/ota/canary/{device_id}/{filename}")
def download_canary_ota_binary(device_id: str, filename: str):
    """Serve a staged canary OTA binary for a specific device with strict allowlist & path safety."""
    if filename not in ALLOWED_OTA_FILENAMES:
        raise HTTPException(status_code=404, detail="Unsupported OTA artifact filename.")
    artifact_path = _safe_canary_path(device_id, filename)
    if not os.path.isfile(artifact_path):
        raise HTTPException(status_code=404, detail="Canary OTA binary not found.")
    return FileResponse(
        artifact_path,
        media_type="application/octet-stream",
        filename=filename,
    )


@app.get("/api/v1/ota/firmware.bin")
def download_ota_firmware():
    """Serve the compiled ESP32 firmware binary for OTA updates."""
    firmware_path = os.path.join(OTA_STORAGE_DIR, "firmware.bin")
    if not os.path.isfile(firmware_path):
        raise HTTPException(status_code=404, detail="Firmware binary not found.")
    return FileResponse(
        firmware_path,
        media_type="application/octet-stream",
        filename="firmware.bin",
    )


@app.get("/api/v1/ota/littlefs.bin")
def download_ota_littlefs():
    """Serve the LittleFS web dashboard binary for OTA updates."""
    fs_path = os.path.join(OTA_STORAGE_DIR, "littlefs.bin")
    if not os.path.isfile(fs_path):
        raise HTTPException(status_code=404, detail="LittleFS binary not found.")
    return FileResponse(
        fs_path,
        media_type="application/octet-stream",
        filename="littlefs.bin",
    )


# =====================================================================
# Backwards-Compatible Local Dashboard & Legacy Endpoints
# =====================================================================

@app.get("/api/state")
def get_state():
    """Backwards-compatible state endpoint for local frontend development."""
    state = system_state.copy()
    state["automation_config"] = {
        "targets": config_mgr.get_targets(),
        "tolerances": config_mgr.get_tolerances(),
        "enabled": config_mgr.get_automation_status(),
        "active_crop": config_mgr.config.active_crop,
    }
    return state


@app.get("/api/config")
def get_configuration():
    """Get local system configuration."""
    return config_mgr.get_config().model_dump()


@app.post("/api/config/parameter")
def update_parameter_config(config: ConfigUpdate):
    """Update configuration for a specific parameter."""
    updates: Dict[str, Any] = {}
    if config.target is not None:
        updates["target"] = config.target
    if config.tolerance is not None:
        updates["tolerance"] = config.tolerance
    if config.enabled is not None:
        updates["enabled"] = config.enabled

    if config_mgr.update_parameter(config.parameter, updates):
        return {"status": "success", "message": f"Updated {config.parameter} configuration"}
    raise HTTPException(status_code=400, detail="Failed to update configuration")


@app.post("/api/config/automation/{parameter}/{enabled}")
def toggle_automation(parameter: str, enabled: bool):
    """Enable or disable automation config flag for a parameter."""
    if config_mgr.enable_automation(parameter, enabled):
        return {"status": "success", "enabled": enabled}
    raise HTTPException(status_code=400, detail="Invalid parameter")


@app.post("/api/config/crop/{crop_id}")
def set_active_crop(crop_id: str):
    """Set the currently active crop ID. Use 'none' or 'null' to clear."""
    if crop_id.lower() in ["none", "null", "clear"]:
        crop_id = ""
    if config_mgr.set_active_crop(crop_id):
        return {"status": "success", "active_crop": crop_id}
    raise HTTPException(status_code=400, detail="Failed to set active crop")


@app.get("/api/dosing/history")
def get_dosing_history(limit: int = 50):
    """Get recent legacy dosing history from SQLite."""
    return {"history": database.get_recent_doses(limit)}


@app.get("/api/history")
def get_history(start_time: str, end_time: str):
    """Get legacy historical telemetry data."""
    return {"history": database.get_telemetry_history(start_time, end_time)}


@app.post("/api/telemetry/report")
def report_legacy_telemetry(report: LegacyTelemetryReport):
    """Backwards-compatible single-device telemetry endpoint (prefer /api/v1/devices/{id}/telemetry)."""
    timestamp = datetime.now(timezone.utc).isoformat()
    database.log_telemetry(
        timestamp=timestamp,
        ph=report.ph,
        ec=report.ec,
        water_temp=report.water_temp,
        air_temp=report.air_temp,
        humidity=report.humidity,
        water_level=report.water_level,
    )
    if report.ph is not None:
        system_state["ph"] = report.ph
    if report.ec is not None:
        system_state["ec"] = report.ec
    if report.water_temp is not None:
        system_state["water_temp"] = report.water_temp
    if report.air_temp is not None:
        system_state["air_temp"] = report.air_temp
    if report.humidity is not None:
        system_state["humidity"] = report.humidity
    if report.water_level is not None:
        system_state["water_level"] = report.water_level
    if report.firmware_version:
        system_state["firmware_version"] = report.firmware_version
    return {"status": "ok"}


@app.get("/api/firmware/check")
def check_firmware(request: Request):
    """Legacy firmware check route (maps to v1 OTA manifest)."""
    manifest = _resolve_ota_manifest()
    base_url = str(request.base_url).rstrip("/")
    version = manifest.get("fw_version", "2.1.0")
    return {
        "version": version,
        "url": f"{base_url}/api/firmware/download/{version}",
    }


@app.get("/api/firmware/download/{version}")
def download_firmware(version: str):
    """Legacy firmware download route."""
    firmware_path = os.path.join(OTA_STORAGE_DIR, "firmware.bin")
    if not os.path.isfile(firmware_path):
        raise HTTPException(status_code=404, detail="Firmware not found")
    return FileResponse(
        firmware_path,
        media_type="application/octet-stream",
        filename=f"firmware_{version}.bin",
    )


@app.get("/api/firmware/filesystem")
def download_filesystem():
    """Legacy LittleFS download route."""
    return download_ota_littlefs()


@app.post("/api/dosing/manual")
def manual_dose(request: ManualDoseRequest):
    """Forward a manual dose command via opt-in MQTT if enabled."""
    topic = f"hydro/{config_mgr.config.mqtt['device_id']}/control/dosing/{request.pump_index}/dose"
    payload = json.dumps({"duration_ms": request.duration_ms, "speed": request.speed})
    published = _mqtt_publish(topic, payload)
    return {
        "status": "command_sent" if published else "mqtt_disabled",
        "pump": request.pump_index,
        "duration_ms": request.duration_ms,
        "speed": request.speed,
    }


@app.post("/api/dosing/reset")
def reset_controllers():
    """Legacy endpoint retained for compatibility (PID controllers now run on ESP32)."""
    return {"status": "esp32_managed"}


@app.post("/api/calibrate")
def send_calibration_command(request: CalibrationRequest):
    """Forward a calibration string via opt-in MQTT if enabled."""
    topic = f"hydro/{config_mgr.config.mqtt['device_id']}/control/calibrate/{request.sensor}"
    published = _mqtt_publish(topic, request.command)
    return {
        "status": "command_sent" if published else "mqtt_disabled",
        "sensor": request.sensor,
        "command": request.command,
    }


@app.post("/api/actuators/solenoid/{index}/{state}")
def set_solenoid(index: int, state: bool):
    if index < 0 or index > 7:
        raise HTTPException(status_code=400, detail="Solenoid index must be 0-7")
    system_state["solenoids"][index] = state
    topic = f"hydro/{config_mgr.config.mqtt['device_id']}/control/solenoid/{index}"
    _mqtt_publish(topic, "1" if state else "0")
    return {"status": "ok", "solenoid": index, "state": state}


@app.post("/api/actuators/pump/{index}/{state}")
def set_pump(index: int, state: bool):
    if index < 0 or index > 5:
        raise HTTPException(status_code=400, detail="Pump index must be 0-5")
    system_state["circulation_pumps"][index] = state
    topic = f"hydro/{config_mgr.config.mqtt['device_id']}/control/pump/{index}"
    _mqtt_publish(topic, "1" if state else "0")
    return {"status": "ok", "pump": index, "state": state}


@app.post("/api/actuators/main_pump/{state}")
def set_main_pump(state: bool):
    system_state["main_pump"] = state
    topic = f"hydro/{config_mgr.config.mqtt['device_id']}/control/main_pump"
    _mqtt_publish(topic, "1" if state else "0")
    return {"status": "ok", "state": state}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """Backwards-compatible WebSocket stream for local UI dev."""
    await websocket.accept()
    try:
        while True:
            enhanced_state = system_state.copy()
            enhanced_state["automation_status"] = {
                "targets": config_mgr.get_targets(),
                "current": {
                    "ph": system_state.get("ph", 0),
                    "ec": system_state.get("ec", 0),
                },
                "enabled": config_mgr.get_automation_status(),
                "active_crop": config_mgr.config.active_crop,
            }
            await websocket.send_json(enhanced_state)
            await asyncio.sleep(1)
    except Exception:
        pass


# --- Optional Local React Frontend Mount ---
frontend_path = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "firmware", "data")
)

if os.path.exists(frontend_path):
    assets_dir = os.path.join(frontend_path, "a")
    if os.path.isdir(assets_dir):
        app.mount("/a", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_frontend(full_path: str):
        if full_path.startswith("api/") or full_path == "health":
            raise HTTPException(status_code=404, detail="Endpoint not found")
        base_real = os.path.realpath(frontend_path)
        candidate = os.path.realpath(os.path.join(base_real, full_path))
        if full_path and candidate.startswith(base_real + os.sep) and os.path.isfile(candidate):
            return FileResponse(candidate)
        index_file = os.path.join(frontend_path, "index.html")
        if os.path.exists(index_file):
            with open(index_file, "r", encoding="utf-8") as fh:
                return HTMLResponse(fh.read())
        raise HTTPException(status_code=404, detail="Frontend not found")
