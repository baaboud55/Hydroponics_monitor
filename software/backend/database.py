from contextlib import contextmanager
import hashlib
import hmac
import logging
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional

logger = logging.getLogger(__name__)

DB_PATH = os.getenv(
    "DATABASE_PATH",
    os.path.join(os.path.dirname(__file__), "hydro_monitor.db"),
)


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    """Context manager yielding a SQLite connection and deterministically closing it."""
    parent = os.path.dirname(DB_PATH)
    if parent:
        os.makedirs(parent, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False, timeout=10.0)
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("PRAGMA foreign_keys=ON;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def hash_api_key(plain_key: str) -> str:
    """Return SHA-256 hex digest of a device API key."""
    return hashlib.sha256(plain_key.encode("utf-8")).hexdigest()


def init_db() -> None:
    """Initialize all legacy and fleet database tables non-destructively."""
    try:
        with get_connection() as conn:
            cursor = conn.cursor()

            # --- Legacy tables (preserved for backwards compatibility) ---
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS dosing_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    parameter TEXT NOT NULL,
                    amount_ml REAL NOT NULL,
                    current_value REAL NOT NULL,
                    target_value REAL NOT NULL,
                    reason TEXT
                )
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_dosing_history_ts
                ON dosing_history (timestamp DESC)
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS telemetry_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    ph REAL,
                    ec REAL,
                    water_temp REAL,
                    air_temp REAL,
                    humidity REAL,
                    water_level REAL
                )
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_telemetry_history_ts
                ON telemetry_history (timestamp DESC)
                """
            )

            # --- Multi-Device Fleet Hub tables ---
            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS devices (
                    device_id TEXT PRIMARY KEY,
                    customer_name TEXT,
                    tier TEXT DEFAULT 'home',
                    api_key_hash TEXT NOT NULL,
                    firmware_version TEXT,
                    fs_version TEXT,
                    last_seen_at TEXT,
                    last_state_json TEXT,
                    ph_min REAL DEFAULT 5.2,
                    ph_max REAL DEFAULT 6.8,
                    ec_min REAL DEFAULT 0.6,
                    ec_max REAL DEFAULT 3.2,
                    next_refill_date TEXT,
                    created_at TEXT
                )
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS device_telemetry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    ph REAL,
                    ec REAL,
                    water_temp REAL,
                    air_temp REAL,
                    humidity REAL,
                    water_level INTEGER,
                    main_pump INTEGER,
                    ph_ok INTEGER,
                    ec_ok INTEGER,
                    raw_json TEXT
                )
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_device_telemetry_dev_ts
                ON device_telemetry (device_id, timestamp DESC)
                """
            )

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS alerts_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL,
                    alert_type TEXT NOT NULL,
                    message TEXT NOT NULL,
                    sent_at TEXT NOT NULL
                )
                """
            )
            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_alerts_log_dev_type_sent
                ON alerts_log (device_id, alert_type, sent_at DESC)
                """
            )

            conn.commit()
            logger.info("SQLite database initialized at %s", DB_PATH)
    except Exception as exc:
        logger.error("Failed to initialize database: %s", exc)
        raise


# =====================================================================
# Legacy single-device helpers (kept for backwards compatibility)
# =====================================================================

def log_dose(
    timestamp: str,
    parameter: str,
    amount_ml: float,
    current_value: float,
    target_value: float,
    reason: str = "",
) -> None:
    """Record a dosing event directly to the SQLite database."""
    try:
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO dosing_history
                (timestamp, parameter, amount_ml, current_value, target_value, reason)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (timestamp, parameter, amount_ml, current_value, target_value, reason),
            )
            conn.commit()
    except Exception as exc:
        logger.error("Failed to log dose to database: %s", exc)


def get_recent_doses(limit: int = 50) -> List[Dict[str, Any]]:
    """Retrieve the most recent dosing events in chronological order."""
    try:
        with get_connection() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT * FROM dosing_history
                ORDER BY timestamp DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

            result = [dict(row) for row in rows]
            result.reverse()
            return result
    except Exception as exc:
        logger.error("Failed to retrieve dosing history: %s", exc)
        return []


def log_telemetry(
    timestamp: str,
    ph: Optional[float],
    ec: Optional[float],
    water_temp: Optional[float],
    air_temp: Optional[float],
    humidity: Optional[float],
    water_level: Optional[float],
) -> None:
    """Record legacy single-device telemetry to SQLite."""
    try:
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO telemetry_history
                (timestamp, ph, ec, water_temp, air_temp, humidity, water_level)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (timestamp, ph, ec, water_temp, air_temp, humidity, water_level),
            )
            conn.commit()
    except Exception as exc:
        logger.error("Failed to log telemetry to database: %s", exc)


def get_telemetry_history(start_time: str, end_time: str) -> List[Dict[str, Any]]:
    """Retrieve legacy telemetry history within a time range."""
    try:
        with get_connection() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                """
                SELECT * FROM telemetry_history
                WHERE timestamp >= ? AND timestamp <= ?
                ORDER BY timestamp ASC
                """,
                (start_time, end_time),
            ).fetchall()
            return [dict(row) for row in rows]
    except Exception as exc:
        logger.error("Failed to retrieve telemetry history: %s", exc)
        return []


# =====================================================================
# Multi-Device Fleet Hub helpers
# =====================================================================

def register_device(
    device_id: str,
    customer_name: str,
    tier: str,
    api_key_hash: str,
    next_refill_date: Optional[str] = None,
    ph_min: float = 5.2,
    ph_max: float = 6.8,
    ec_min: float = 0.6,
    ec_max: float = 3.2,
) -> Dict[str, Any]:
    """Register a new customer Kalaa device. Raises sqlite3.IntegrityError on duplicate ID."""
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO devices (
                device_id, customer_name, tier, api_key_hash,
                ph_min, ph_max, ec_min, ec_max,
                next_refill_date, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                device_id,
                customer_name,
                tier,
                api_key_hash,
                ph_min,
                ph_max,
                ec_min,
                ec_max,
                next_refill_date,
                created_at,
            ),
        )
        conn.commit()
    return get_device(device_id) or {}


def get_device(device_id: str) -> Optional[Dict[str, Any]]:
    """Fetch a single registered device record by ID."""
    with get_connection() as conn:
        conn.row_factory = sqlite3.Row
        row = conn.execute(
            "SELECT * FROM devices WHERE device_id = ?",
            (device_id,),
        ).fetchone()
        return dict(row) if row else None


def verify_device_key(device_id: str, plain_api_key: str) -> Optional[Dict[str, Any]]:
    """Verify a device's X-Device-Key against its stored SHA-256 hash."""
    if not device_id or not plain_api_key:
        return None
    device = get_device(device_id)
    if not device or not device.get("api_key_hash"):
        return None
    candidate_hash = hash_api_key(plain_api_key)
    if hmac.compare_digest(candidate_hash, device["api_key_hash"]):
        return device
    return None


def list_devices() -> List[Dict[str, Any]]:
    """Return all registered devices ordered by creation time."""
    with get_connection() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM devices ORDER BY created_at ASC, device_id ASC"
        ).fetchall()
        return [dict(row) for row in rows]


def record_device_telemetry(
    device_id: str,
    timestamp: str,
    ph: Optional[float],
    ec: Optional[float],
    water_temp: Optional[float],
    air_temp: Optional[float],
    humidity: Optional[float],
    water_level: Optional[int],
    main_pump: Optional[int],
    ph_ok: Optional[int],
    ec_ok: Optional[int],
    raw_json: str,
    firmware_version: Optional[str] = None,
    fs_version: Optional[str] = None,
) -> int:
    """Insert a telemetry snapshot and atomically update the device's live state."""
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO device_telemetry (
                device_id, timestamp, ph, ec, water_temp, air_temp,
                humidity, water_level, main_pump, ph_ok, ec_ok, raw_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                device_id,
                timestamp,
                ph,
                ec,
                water_temp,
                air_temp,
                humidity,
                water_level,
                main_pump,
                ph_ok,
                ec_ok,
                raw_json,
            ),
        )
        row_id = cursor.lastrowid

        cursor.execute(
            """
            UPDATE devices
            SET last_seen_at = ?,
                last_state_json = ?,
                firmware_version = COALESCE(?, firmware_version),
                fs_version = COALESCE(?, fs_version)
            WHERE device_id = ?
            """,
            (timestamp, raw_json, firmware_version, fs_version, device_id),
        )
        conn.commit()
        return int(row_id)


def record_device_ota_checkin(
    device_id: str,
    fw_version: Optional[str] = None,
    fs_version: Optional[str] = None,
    timestamp: Optional[str] = None,
) -> bool:
    """Update last_seen_at, firmware_version, and fs_version when a registered device polls OTA."""
    if not device_id:
        return False
    ts = timestamp or datetime.now(timezone.utc).isoformat()
    fw_clean = fw_version.strip() if isinstance(fw_version, str) and fw_version.strip() else None
    fs_clean = fs_version.strip() if isinstance(fs_version, str) and fs_version.strip() else None

    with get_connection() as conn:
        cursor = conn.execute(
            """
            UPDATE devices
            SET last_seen_at = ?,
                firmware_version = COALESCE(?, firmware_version),
                fs_version = COALESCE(?, fs_version)
            WHERE device_id = ?
            """,
            (ts, fw_clean, fs_clean, device_id),
        )
        conn.commit()
        return cursor.rowcount > 0


def get_device_telemetry_history(
    device_id: str,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    limit: int = 1000,
) -> List[Dict[str, Any]]:
    """Retrieve time-series telemetry for a device in chronological order."""
    query = """
        SELECT id, device_id, timestamp, ph, ec, water_temp, air_temp,
               humidity, water_level, main_pump, ph_ok, ec_ok
        FROM device_telemetry
        WHERE device_id = ?
    """
    params: List[Any] = [device_id]

    if start_time:
        query += " AND timestamp >= ?"
        params.append(start_time)
    if end_time:
        query += " AND timestamp <= ?"
        params.append(end_time)

    # Fetch newest up to limit, then return oldest -> newest for charting/CSV
    query += " ORDER BY timestamp DESC, id DESC LIMIT ?"
    params.append(limit)

    with get_connection() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(query, params).fetchall()
        result = [dict(row) for row in rows]
        result.reverse()
        return result


def log_alert(device_id: str, alert_type: str, message: str, sent_at: str) -> int:
    """Persist a sent alert in alerts_log for auditing and cooldown deduplication."""
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO alerts_log (device_id, alert_type, message, sent_at)
            VALUES (?, ?, ?, ?)
            """,
            (device_id, alert_type, message, sent_at),
        )
        conn.commit()
        return int(cursor.lastrowid)


def get_last_alert_time(device_id: str, alert_type: str) -> Optional[str]:
    """Return the ISO timestamp of the most recent alert for (device_id, alert_type)."""
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT sent_at FROM alerts_log
            WHERE device_id = ? AND alert_type = ?
            ORDER BY sent_at DESC, id DESC
            LIMIT 1
            """,
            (device_id, alert_type),
        ).fetchone()
        return row[0] if row else None


def get_recent_alerts(
    device_id: Optional[str] = None,
    since_iso: Optional[str] = None,
    limit: int = 100,
) -> List[Dict[str, Any]]:
    """Return recent alert log entries, optionally filtered by device and start timestamp."""
    query = "SELECT id, device_id, alert_type, message, sent_at FROM alerts_log WHERE 1=1"
    params: List[Any] = []
    if device_id:
        query += " AND device_id = ?"
        params.append(device_id)
    if since_iso:
        query += " AND sent_at >= ?"
        params.append(since_iso)
    query += " ORDER BY sent_at DESC, id DESC LIMIT ?"
    params.append(limit)

    with get_connection() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]
