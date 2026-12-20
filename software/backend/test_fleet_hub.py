"""
Smoke & integration tests for the Kalaa Cloud Fleet Hub.

Run with:
    pytest test_fleet_hub.py
or directly:
    python test_fleet_hub.py
"""

import csv
import io
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

import alerts
import database
import main

TEST_ADMIN_KEY = "test-admin-secret-kalaa-2026"


class TestKalaaFleetHub(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_db_path = database.DB_PATH
        self._orig_admin_key = os.environ.get("ADMIN_API_KEY")
        self._orig_ota_dir = main.OTA_STORAGE_DIR
        self._orig_public_base_url = os.environ.get("PUBLIC_BASE_URL")

        database.DB_PATH = os.path.join(self._tmpdir.name, "test_kalaa.db")
        os.environ["ADMIN_API_KEY"] = TEST_ADMIN_KEY
        database.init_db()

        self._client_cm = TestClient(main.app)
        self.client = self._client_cm.__enter__()

    def tearDown(self) -> None:
        self._client_cm.__exit__(None, None, None)
        database.DB_PATH = self._orig_db_path
        main.OTA_STORAGE_DIR = self._orig_ota_dir
        if self._orig_admin_key is None:
            os.environ.pop("ADMIN_API_KEY", None)
        else:
            os.environ["ADMIN_API_KEY"] = self._orig_admin_key
        if self._orig_public_base_url is None:
            os.environ.pop("PUBLIC_BASE_URL", None)
        else:
            os.environ["PUBLIC_BASE_URL"] = self._orig_public_base_url
        self._tmpdir.cleanup()

    def _register_unit(self, device_id: str = "kalaa-riyadh-01", customer: str = "Al-Noor Farm"):
        resp = self.client.post(
            "/api/v1/admin/devices",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
            json={
                "device_id": device_id,
                "customer_name": customer,
                "tier": "business",
                "next_refill_date": "2027-01-15",
            },
        )
        return resp

    def test_security_defaults_and_health(self) -> None:
        self.assertFalse(main.MQTT_ENABLED)
        self.assertNotEqual(main.MQTT_BROKER, "test.mosquitto.org")

        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "ok")
        self.assertFalse(body["mqtt_enabled"])

    def test_device_registration_auth_and_duplicate(self) -> None:
        # Missing admin key -> 401
        r_unauth = self.client.post(
            "/api/v1/admin/devices",
            json={"device_id": "unit-01", "customer_name": "Test", "tier": "home"},
        )
        self.assertEqual(r_unauth.status_code, 401)

        # Wrong admin key -> 401
        r_wrong = self.client.post(
            "/api/v1/admin/devices",
            headers={"X-Admin-Key": "wrong-key"},
            json={"device_id": "unit-01", "customer_name": "Test", "tier": "home"},
        )
        self.assertEqual(r_wrong.status_code, 401)

        # Valid admin key -> 201 + one-time API key
        r_ok = self._register_unit("kalaa-home-01", "Sarah K.")
        self.assertEqual(r_ok.status_code, 201)
        data = r_ok.json()
        self.assertEqual(data["device_id"], "kalaa-home-01")
        self.assertTrue(data["device_api_key"].startswith("kalaa_"))
        self.assertNotIn("api_key_hash", data)

        # Duplicate device_id -> 409
        r_dup = self._register_unit("kalaa-home-01", "Sarah K.")
        self.assertEqual(r_dup.status_code, 409)

    @patch("alerts.send_webhook_alert", return_value=True)
    @patch("alerts.send_telegram_alert", return_value=True)
    def test_telemetry_auth_alert_evaluation_and_cooldown(
        self, mock_telegram, mock_webhook
    ) -> None:
        reg = self._register_unit("kalaa-pilot-01", "Pilot Greenhouse").json()
        api_key = reg["device_api_key"]

        # Unauthorized telemetry attempts -> 401
        r_no_key = self.client.post(
            "/api/v1/devices/kalaa-pilot-01/telemetry",
            json={"ph": 6.0, "ec": 1.6},
        )
        self.assertEqual(r_no_key.status_code, 401)

        r_bad_key = self.client.post(
            "/api/v1/devices/kalaa-pilot-01/telemetry",
            headers={"X-Device-Key": "kalaa_invalid_key"},
            json={"ph": 6.0, "ec": 1.6},
        )
        self.assertEqual(r_bad_key.status_code, 401)

        # Healthy telemetry -> 200, zero alerts
        r_healthy = self.client.post(
            "/api/v1/devices/kalaa-pilot-01/telemetry",
            headers={"X-Device-Key": api_key},
            json={
                "ph": 6.1,
                "ec": 1.8,
                "water_temp": 21.5,
                "air_temp": 24.0,
                "humidity": 60.0,
                "water_level": 1,
                "main_pump": True,
                "ph_ok": True,
                "ec_ok": True,
                "firmware_version": "2.0.10",
                "fs_version": "2.0.9",
            },
        )
        self.assertEqual(r_healthy.status_code, 200)
        self.assertEqual(r_healthy.json()["alerts_triggered"], [])
        self.assertEqual(mock_telegram.call_count, 0)

        # Critical telemetry triggering all 4 live alerts
        critical_payload = {
            "ph": 4.5,          # < 5.2 -> PH_OUT_OF_RANGE
            "ec": 3.8,          # > 3.2 -> EC_OUT_OF_RANGE
            "water_temp": 23.0,
            "air_temp": 28.0,
            "humidity": 55.0,
            "water_level": 0,   # == 0 -> WATER_LOW
            "main_pump": True,
            "ph_ok": False,     # -> PROBE_FAULT
            "ec_ok": True,
        }
        r_crit_1 = self.client.post(
            "/api/v1/devices/kalaa-pilot-01/telemetry",
            headers={"X-Device-Key": api_key},
            json=critical_payload,
        )
        self.assertEqual(r_crit_1.status_code, 200)
        triggered = set(r_crit_1.json()["alerts_triggered"])
        self.assertEqual(
            triggered,
            {
                alerts.ALERT_WATER_LOW,
                alerts.ALERT_PH_OUT_OF_RANGE,
                alerts.ALERT_EC_OUT_OF_RANGE,
                alerts.ALERT_PROBE_FAULT,
            },
        )
        self.assertEqual(mock_telegram.call_count, 4)
        self.assertEqual(mock_webhook.call_count, 4)

        # Immediate repeat must be deduplicated by 60-minute cooldown
        r_crit_2 = self.client.post(
            "/api/v1/devices/kalaa-pilot-01/telemetry",
            headers={"X-Device-Key": api_key},
            json=critical_payload,
        )
        self.assertEqual(r_crit_2.status_code, 200)
        self.assertEqual(r_crit_2.json()["alerts_triggered"], [])
        self.assertEqual(mock_telegram.call_count, 4)

        # Offline monitor check: simulate device last seen 45 minutes ago
        stale_ts = (datetime.now(timezone.utc) - timedelta(minutes=45)).isoformat()
        with database.get_connection() as conn:
            conn.execute(
                "UPDATE devices SET last_seen_at = ? WHERE device_id = ?",
                (stale_ts, "kalaa-pilot-01"),
            )
            conn.commit()

        offline_1 = alerts.check_offline_devices(offline_threshold_minutes=35)
        self.assertEqual(offline_1, ["kalaa-pilot-01"])
        # Second immediate check obeys cooldown
        offline_2 = alerts.check_offline_devices(offline_threshold_minutes=35)
        self.assertEqual(offline_2, [])

    @patch("alerts.send_webhook_alert", return_value=True)
    @patch("alerts.send_telegram_alert", return_value=True)
    def test_fleet_listing_and_history_csv_export(self, _mock_tg, _mock_wh) -> None:
        reg = self._register_unit("kalaa-farm-02", "Oasis Hydro").json()
        api_key = reg["device_api_key"]

        # Push two telemetry snapshots
        for ph_val, ec_val in [(6.0, 1.5), (6.2, 1.7)]:
            resp = self.client.post(
                "/api/v1/devices/kalaa-farm-02/telemetry",
                headers={"X-Device-Key": api_key},
                json={
                    "ph": ph_val,
                    "ec": ec_val,
                    "waterTemp": 22.1,
                    "airTemp": 25.0,
                    "humidity": 62.0,
                    "waterLevel": 1,
                    "main_pump": True,
                    "ph_ok": True,
                    "ec_ok": True,
                    "firmware_version": "2.0.10",
                },
            )
            self.assertEqual(resp.status_code, 200)

        # Fleet endpoint requires admin key
        self.assertEqual(self.client.get("/api/v1/admin/fleet").status_code, 401)

        r_fleet = self.client.get(
            "/api/v1/admin/fleet",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
        )
        self.assertEqual(r_fleet.status_code, 200)
        fleet = r_fleet.json()
        self.assertEqual(fleet["summary"]["total"], 1)
        self.assertEqual(fleet["summary"]["online"], 1)
        dev = fleet["devices"][0]
        self.assertEqual(dev["device_id"], "kalaa-farm-02")
        self.assertTrue(dev["online"])
        self.assertEqual(dev["latest"]["ph"], 6.2)
        self.assertEqual(dev["latest"]["water_temp"], 22.1)
        self.assertTrue(dev["probe_health"]["ph_ok"])
        self.assertEqual(dev["firmware_version"], "2.0.10")

        # History endpoint: unauthorized -> 401
        self.assertEqual(
            self.client.get("/api/v1/devices/kalaa-farm-02/history").status_code, 401
        )

        # History JSON via device key
        r_hist_json = self.client.get(
            "/api/v1/devices/kalaa-farm-02/history",
            headers={"X-Device-Key": api_key},
        )
        self.assertEqual(r_hist_json.status_code, 200)
        hist_json = r_hist_json.json()
        self.assertEqual(hist_json["count"], 2)
        self.assertEqual([row["ph"] for row in hist_json["history"]], [6.0, 6.2])

        # History CSV via admin key
        r_hist_csv = self.client.get(
            "/api/v1/devices/kalaa-farm-02/history?format=csv",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
        )
        self.assertEqual(r_hist_csv.status_code, 200)
        self.assertIn("text/csv", r_hist_csv.headers["content-type"])
        rows = list(csv.DictReader(io.StringIO(r_hist_csv.text)))
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["device_id"], "kalaa-farm-02")
        self.assertEqual(float(rows[1]["ec"]), 1.7)

    def test_ota_endpoints_and_legacy_routes(self) -> None:
        r_manifest = self.client.get("/api/v1/ota/manifest.json")
        self.assertEqual(r_manifest.status_code, 200)
        manifest = r_manifest.json()
        self.assertIn("fw_version", manifest)
        self.assertIn("fs_version", manifest)
        self.assertTrue(manifest["fw_url"].endswith("/api/v1/ota/firmware.bin"))
        self.assertTrue(manifest["fs_url"].endswith("/api/v1/ota/littlefs.bin"))

        # Firmware binaries exist in firmware_files/ in this workspace
        r_fw = self.client.get("/api/v1/ota/firmware.bin")
        self.assertEqual(r_fw.status_code, 200)
        self.assertEqual(r_fw.headers["content-type"], "application/octet-stream")

        r_fs = self.client.get("/api/v1/ota/littlefs.bin")
        self.assertEqual(r_fs.status_code, 200)

        # Backwards-compatible legacy routes
        self.assertEqual(self.client.get("/api/state").status_code, 200)
        self.assertEqual(self.client.get("/api/config").status_code, 200)
        r_leg_hist = self.client.get(
            "/api/history",
            params={"start_time": "2020-01-01T00:00:00Z", "end_time": "2030-01-01T00:00:00Z"},
        )
        self.assertEqual(r_leg_hist.status_code, 200)
        self.assertIn("history", r_leg_hist.json())

    def test_fleet_admin_ui_route(self) -> None:
        resp = self.client.get("/admin")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("text/html", resp.headers["content-type"])
        self.assertIn("Kalaa", resp.text)
        self.assertIn("X-Admin-Key", resp.text)
        self.assertIn("/api/v1/admin/ota/upload", resp.text)

    def test_ota_upload_validation_canary_and_device_checkin(self) -> None:
        # Isolate OTA storage inside the temporary directory for this test
        main.OTA_STORAGE_DIR = os.path.join(self._tmpdir.name, "ota_store")
        os.environ["PUBLIC_BASE_URL"] = "https://api.kalaa.sa"

        # Register canary and regular fleet units
        self.assertEqual(self._register_unit("kalaa-canary-01", "Canary Lab").status_code, 201)
        self.assertEqual(self._register_unit("kalaa-fleet-02", "Regular Farm").status_code, 201)

        # 1) Missing X-Admin-Key -> 401
        r_unauth = self.client.post(
            "/api/v1/admin/ota/upload",
            data={"fw_version": "2.1.0", "fs_version": "2.1.0"},
        )
        self.assertEqual(r_unauth.status_code, 401)

        # 2) Wrong-sized littlefs.bin -> 400 Bad Request
        r_bad_fs = self.client.post(
            "/api/v1/admin/ota/upload",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
            data={"fw_version": "2.1.0", "fs_version": "2.1.0"},
            files={
                "littlefs_bin": ("littlefs.bin", b"\xFF" * 1024, "application/octet-stream"),
            },
        )
        self.assertEqual(r_bad_fs.status_code, 400)
        self.assertIn("983040", r_bad_fs.json()["detail"])
        self.assertFalse(os.path.exists(os.path.join(main.OTA_STORAGE_DIR, "littlefs.bin")))

        # 3) Exact 983040-byte littlefs.bin + firmware.bin -> 200 Fleet release
        fleet_fw_bytes = b"KALAA_FW_2.1.0_PAYLOAD"
        fleet_fs_bytes = b"\xAA" * main.EXPECTED_LITTLEFS_SIZE
        r_fleet_up = self.client.post(
            "/api/v1/admin/ota/upload",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
            data={"fw_version": "2.1.0", "fs_version": "2.1.0"},
            files={
                "firmware_bin": ("firmware.bin", fleet_fw_bytes, "application/octet-stream"),
                "littlefs_bin": ("littlefs.bin", fleet_fs_bytes, "application/octet-stream"),
            },
        )
        self.assertEqual(r_fleet_up.status_code, 200)
        up_body = r_fleet_up.json()
        self.assertEqual(up_body["scope"], "fleet")
        self.assertEqual(up_body["manifest"]["fw_version"], "2.1.0")
        self.assertEqual(up_body["manifest"]["fs_version"], "2.1.0")
        self.assertEqual(up_body["manifest"]["fs_size"], 983040)
        self.assertEqual(up_body["manifest"]["fw_url"], "https://api.kalaa.sa/api/v1/ota/firmware.bin")
        self.assertEqual(up_body["manifest"]["fs_url"], "https://api.kalaa.sa/api/v1/ota/littlefs.bin")
        self.assertIn("updated_at", up_body["manifest"])

        # Verify uploaded fleet binaries are served
        self.assertEqual(self.client.get("/api/v1/ota/firmware.bin").content, fleet_fw_bytes)
        self.assertEqual(len(self.client.get("/api/v1/ota/littlefs.bin").content), 983040)

        # 4) Canary release staged specifically for kalaa-canary-01
        canary_fw_bytes = b"KALAA_FW_2.2.0_CANARY"
        canary_fs_bytes = b"\xBB" * main.EXPECTED_LITTLEFS_SIZE
        r_canary_up = self.client.post(
            "/api/v1/admin/ota/upload",
            headers={"X-Admin-Key": TEST_ADMIN_KEY},
            data={
                "fw_version": "2.2.0-rc1",
                "fs_version": "2.2.0-rc1",
                "target_device_id": "kalaa-canary-01",
            },
            files={
                "firmware_bin": ("firmware.bin", canary_fw_bytes, "application/octet-stream"),
                "littlefs_bin": ("littlefs.bin", canary_fs_bytes, "application/octet-stream"),
            },
        )
        self.assertEqual(r_canary_up.status_code, 200)
        c_body = r_canary_up.json()
        self.assertEqual(c_body["scope"], "canary")
        self.assertEqual(
            c_body["manifest"]["fw_url"],
            "https://api.kalaa.sa/api/v1/ota/canary/kalaa-canary-01/firmware.bin",
        )
        self.assertEqual(
            c_body["manifest"]["fs_url"],
            "https://api.kalaa.sa/api/v1/ota/canary/kalaa-canary-01/littlefs.bin",
        )

        # 5) Canary device polling manifest receives canary manifest AND updates SQLite check-in
        before_dev = database.get_device("kalaa-canary-01")
        self.assertIsNone(before_dev["last_seen_at"])

        r_c_manifest = self.client.get(
            "/api/v1/ota/manifest.json",
            params={"device_id": "kalaa-canary-01", "fw": "2.0.10", "fs": "2.0.9"},
        )
        self.assertEqual(r_c_manifest.status_code, 200)
        c_manifest = r_c_manifest.json()
        self.assertEqual(c_manifest["fw_version"], "2.2.0-rc1")
        self.assertEqual(c_manifest["fs_version"], "2.2.0-rc1")

        after_dev = database.get_device("kalaa-canary-01")
        self.assertIsNotNone(after_dev["last_seen_at"])
        self.assertEqual(after_dev["firmware_version"], "2.0.10")
        self.assertEqual(after_dev["fs_version"], "2.0.9")

        # 6) Regular fleet device still receives fleet manifest (2.1.0)
        r_f_manifest = self.client.get(
            "/api/v1/ota/manifest.json",
            params={"device_id": "kalaa-fleet-02", "fw": "2.0.10", "fs": "2.0.9"},
        )
        self.assertEqual(r_f_manifest.status_code, 200)
        self.assertEqual(r_f_manifest.json()["fw_version"], "2.1.0")
        self.assertEqual(r_f_manifest.json()["fs_version"], "2.1.0")

        # 7) Canary binary downloads succeed for allowlisted filenames and reject others
        r_c_fw = self.client.get("/api/v1/ota/canary/kalaa-canary-01/firmware.bin")
        self.assertEqual(r_c_fw.status_code, 200)
        self.assertEqual(r_c_fw.content, canary_fw_bytes)

        r_c_fs = self.client.get("/api/v1/ota/canary/kalaa-canary-01/littlefs.bin")
        self.assertEqual(r_c_fs.status_code, 200)
        self.assertEqual(len(r_c_fs.content), 983040)

        r_c_bad = self.client.get("/api/v1/ota/canary/kalaa-canary-01/manifest.json")
        self.assertEqual(r_c_bad.status_code, 404)


if __name__ == "__main__":
    unittest.main(verbosity=2)
