"""
Kalaa Automated Critical Alerting Engine

Supports:
- Telegram Bot API (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)
- Generic WhatsApp / Webhook URL (ALERT_WEBHOOK_URL)

All alerts are deduplicated using SQLite `alerts_log` with a configurable
cooldown window (default: 60 minutes per (device_id, alert_type)).
"""

import json
import logging
import os
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import database

logger = logging.getLogger(__name__)

# Alert type constants
ALERT_WATER_LOW = "WATER_LOW"
ALERT_PH_OUT_OF_RANGE = "PH_OUT_OF_RANGE"
ALERT_EC_OUT_OF_RANGE = "EC_OUT_OF_RANGE"
ALERT_PROBE_FAULT = "PROBE_FAULT"
ALERT_DEVICE_OFFLINE = "DEVICE_OFFLINE"

DEFAULT_COOLDOWN_MINUTES = 60
DEFAULT_OFFLINE_THRESHOLD_MINUTES = 35
HTTP_TIMEOUT_SEC = 5.0


def parse_iso_utc(ts: Optional[str]) -> Optional[datetime]:
    """Parse an ISO-8601 timestamp into a timezone-aware UTC datetime."""
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def get_cooldown_minutes() -> int:
    try:
        return max(1, int(os.getenv("ALERT_COOLDOWN_MINUTES", str(DEFAULT_COOLDOWN_MINUTES))))
    except ValueError:
        return DEFAULT_COOLDOWN_MINUTES


def get_offline_threshold_minutes() -> int:
    try:
        return max(
            1,
            int(os.getenv("OFFLINE_THRESHOLD_MINUTES", str(DEFAULT_OFFLINE_THRESHOLD_MINUTES))),
        )
    except ValueError:
        return DEFAULT_OFFLINE_THRESHOLD_MINUTES


def _is_in_cooldown(device_id: str, alert_type: str, now: datetime) -> bool:
    """Return True if an alert of this type was already sent within the cooldown window."""
    last_sent_iso = database.get_last_alert_time(device_id, alert_type)
    last_sent = parse_iso_utc(last_sent_iso)
    if not last_sent:
        return False
    cooldown = timedelta(minutes=get_cooldown_minutes())
    return (now - last_sent) < cooldown


def send_telegram_alert(message: str) -> bool:
    """Send an alert message via Telegram Bot API if configured."""
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if not bot_token or not chat_id:
        return False

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = json.dumps(
        {
            "chat_id": chat_id,
            "text": message,
            "disable_web_page_preview": True,
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT_SEC) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        logger.error("Telegram alert delivery failed: %s", exc)
        return False


def send_webhook_alert(payload_dict: Dict[str, Any]) -> bool:
    """POST a JSON alert payload to a generic WhatsApp/Webhook endpoint if configured."""
    webhook_url = os.getenv("ALERT_WEBHOOK_URL", "").strip()
    if not webhook_url:
        return False

    headers = {"Content-Type": "application/json"}
    webhook_secret = os.getenv("ALERT_WEBHOOK_SECRET", "").strip()
    if webhook_secret:
        headers["X-Webhook-Secret"] = webhook_secret

    payload = json.dumps(payload_dict).encode("utf-8")
    req = urllib.request.Request(
        webhook_url,
        data=payload,
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT_SEC) as resp:
            return 200 <= resp.status < 300
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        logger.error("Webhook alert delivery failed: %s", exc)
        return False


def dispatch_alert(
    device: Dict[str, Any],
    alert_type: str,
    message: str,
    telemetry: Optional[Dict[str, Any]] = None,
    now: Optional[datetime] = None,
) -> bool:
    """
    Record and deliver an alert if not suppressed by cooldown.
    Returns True if a new alert was logged/dispatched, False if deduplicated.
    """
    now = now or datetime.now(timezone.utc)
    device_id = device["device_id"]

    if _is_in_cooldown(device_id, alert_type, now):
        logger.debug("Alert %s for %s suppressed by cooldown", alert_type, device_id)
        return False

    sent_at = now.isoformat()
    customer_name = device.get("customer_name") or device_id
    formatted_text = (
        f"[KALAA ALERT] {alert_type}\n"
        f"Unit: {device_id} ({customer_name})\n"
        f"Detail: {message}\n"
        f"Time: {sent_at}"
    )

    # Always log the alert so cooldown & fleet UI remain consistent even if
    # external notification channels are not yet configured.
    database.log_alert(device_id, alert_type, message, sent_at)
    logger.warning("Alert triggered [%s] %s: %s", device_id, alert_type, message)

    webhook_payload = {
        "device_id": device_id,
        "customer_name": customer_name,
        "tier": device.get("tier", "home"),
        "alert_type": alert_type,
        "message": message,
        "formatted_text": formatted_text,
        "sent_at": sent_at,
        "telemetry": telemetry or {},
    }

    send_telegram_alert(formatted_text)
    send_webhook_alert(webhook_payload)
    return True


def compute_active_conditions(
    device: Dict[str, Any],
    telemetry: Optional[Dict[str, Any]],
    now: Optional[datetime] = None,
) -> List[Dict[str, str]]:
    """
    Evaluate all currently violated alert rules for a device without dispatching.
    Returns a list of {"alert_type": ..., "message": ...} dicts.
    """
    now = now or datetime.now(timezone.utc)
    conditions: List[Dict[str, str]] = []

    if telemetry:
        # 1. Water Level Low (water_level == 0)
        water_level = telemetry.get("water_level")
        if water_level is not None:
            try:
                if int(water_level) == 0:
                    conditions.append(
                        {
                            "alert_type": ALERT_WATER_LOW,
                            "message": "Reservoir water level is LOW (0). Top up tank immediately.",
                        }
                    )
            except (TypeError, ValueError):
                pass

        # 2. pH Out of Range
        ph = telemetry.get("ph")
        ph_min = device.get("ph_min") if device.get("ph_min") is not None else 5.2
        ph_max = device.get("ph_max") if device.get("ph_max") is not None else 6.8
        if ph is not None:
            try:
                ph_val = float(ph)
                if ph_val < float(ph_min) or ph_val > float(ph_max):
                    conditions.append(
                        {
                            "alert_type": ALERT_PH_OUT_OF_RANGE,
                            "message": (
                                f"pH reading {ph_val:.2f} is outside safe range "
                                f"[{float(ph_min):.2f}, {float(ph_max):.2f}]."
                            ),
                        }
                    )
            except (TypeError, ValueError):
                pass

        # 3. EC Out of Range
        ec = telemetry.get("ec")
        ec_min = device.get("ec_min") if device.get("ec_min") is not None else 0.6
        ec_max = device.get("ec_max") if device.get("ec_max") is not None else 3.2
        if ec is not None:
            try:
                ec_val = float(ec)
                if ec_val < float(ec_min) or ec_val > float(ec_max):
                    conditions.append(
                        {
                            "alert_type": ALERT_EC_OUT_OF_RANGE,
                            "message": (
                                f"EC reading {ec_val:.2f} mS/cm is outside safe range "
                                f"[{float(ec_min):.2f}, {float(ec_max):.2f}]."
                            ),
                        }
                    )
            except (TypeError, ValueError):
                pass

        # 4. Probe Fault (ph_ok == False or ec_ok == False)
        ph_ok = telemetry.get("ph_ok")
        ec_ok = telemetry.get("ec_ok")
        faults = []
        if ph_ok is False or ph_ok == 0:
            faults.append("pH probe")
        if ec_ok is False or ec_ok == 0:
            faults.append("EC probe")
        if faults:
            conditions.append(
                {
                    "alert_type": ALERT_PROBE_FAULT,
                    "message": f"Probe health fault detected: {', '.join(faults)} reporting unhealthy.",
                }
            )

    # 5. Offline check (only for devices that have reported at least once)
    last_seen = parse_iso_utc(device.get("last_seen_at"))
    if last_seen is not None:
        offline_minutes = get_offline_threshold_minutes()
        elapsed_min = (now - last_seen).total_seconds() / 60.0
        if elapsed_min > offline_minutes:
            conditions.append(
                {
                    "alert_type": ALERT_DEVICE_OFFLINE,
                    "message": (
                        f"Device has been offline for {int(elapsed_min)} minutes "
                        f"(threshold: {offline_minutes} min)."
                    ),
                }
            )

    return conditions


def evaluate_device_alerts(
    device: Dict[str, Any],
    telemetry: Dict[str, Any],
    now: Optional[datetime] = None,
) -> List[str]:
    """
    Evaluate real-time telemetry alert rules and dispatch notifications with cooldown.
    Returns list of alert_types that were newly triggered (not suppressed by cooldown).
    """
    now = now or datetime.now(timezone.utc)
    # Only evaluate telemetry-driven alerts here (offline check runs separately)
    conditions = [
        c
        for c in compute_active_conditions(device, telemetry, now=now)
        if c["alert_type"] != ALERT_DEVICE_OFFLINE
    ]

    triggered: List[str] = []
    for cond in conditions:
        if dispatch_alert(
            device=device,
            alert_type=cond["alert_type"],
            message=cond["message"],
            telemetry=telemetry,
            now=now,
        ):
            triggered.append(cond["alert_type"])
    return triggered


def check_offline_devices(
    offline_threshold_minutes: Optional[int] = None,
    now: Optional[datetime] = None,
) -> List[str]:
    """
    Scan all registered devices and alert on any unit not seen in > threshold minutes.
    Returns list of device_ids for which a new DEVICE_OFFLINE alert was dispatched.
    """
    now = now or datetime.now(timezone.utc)
    threshold = (
        offline_threshold_minutes
        if offline_threshold_minutes is not None
        else get_offline_threshold_minutes()
    )

    alerted_devices: List[str] = []
    for device in database.list_devices():
        last_seen = parse_iso_utc(device.get("last_seen_at"))
        if last_seen is None:
            # Newly provisioned unit that hasn't come online yet
            continue
        elapsed_min = (now - last_seen).total_seconds() / 60.0
        if elapsed_min > threshold:
            msg = (
                f"Device {device['device_id']} not seen for {int(elapsed_min)} minutes "
                f"(last seen at {device['last_seen_at']})."
            )
            if dispatch_alert(
                device=device,
                alert_type=ALERT_DEVICE_OFFLINE,
                message=msg,
                telemetry={"last_seen_at": device["last_seen_at"], "minutes_offline": int(elapsed_min)},
                now=now,
            ):
                alerted_devices.append(device["device_id"])

    return alerted_devices
