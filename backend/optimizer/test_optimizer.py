"""Unit tests for the GeyserGuard Morning Load Optimizer Lambda."""

from __future__ import annotations

import json
import os
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lambda_function  # noqa: E402


class OptimizerLambdaTests(unittest.TestCase):
    def setUp(self) -> None:
        self._env_patch = patch.dict(os.environ, {"USE_LOCAL_DATA": "true"}, clear=False)
        self._env_patch.start()

    def tearDown(self) -> None:
        self._env_patch.stop()

    def test_all_presets_schedule_without_exceeding_breaker(self) -> None:
        presets_path = Path(__file__).resolve().parents[2] / "data" / "presets.json"
        presets = json.loads(presets_path.read_text(encoding="utf-8"))["presets"]

        for preset in presets:
            payload = {
                "city_id": "pune",
                "breaker_limit_watts": preset["breaker_limit_watts"],
                "window": preset["default_window"],
                "appliances": preset["appliances"],
            }
            resp = lambda_function.lambda_handler({"httpMethod": "POST", "body": json.dumps(payload)}, None)
            self.assertEqual(resp["statusCode"], 200)
            body = json.loads(resp["body"])
            self.assertEqual(body["status"], "ok", msg=f"Preset {preset['preset_id']} unexpectedly conflicted")
            self.assertLessEqual(body["summary"]["peak_scheduled_watts"], preset["breaker_limit_watts"])
            self.assertTrue(body["summary"]["mcb_trip_prevented"])
            for slot in body["schedule"]:
                self.assertLessEqual(slot["end_time"], slot["ready_by"])
            for point in body["timeline"]:
                self.assertLessEqual(point["total_watts"], preset["breaker_limit_watts"])

    def test_prefers_off_peak_slot_when_available(self) -> None:
        payload = {
            "city_id": "pune",
            "breaker_limit_kw": 3,
            "window": {"start": "05:30", "end": "07:00"},
            "appliances": [
                {
                    "id": "geyser",
                    "name": "Storage Geyser",
                    "watts": 2000,
                    "duration_mins": 20,
                    "ready_by": "07:00",
                    "priority": "high",
                    "flexible": True,
                }
            ],
        }
        resp = lambda_function.lambda_handler({"body": json.dumps(payload)}, None)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["schedule"][0]["start_time"], "05:30")
        self.assertEqual(body["schedule"][0]["tariff_tier"], "off_peak")
        self.assertGreater(body["summary"]["tariff_savings_inr"], 0)

    def test_conflict_returns_actionable_verified_suggestions(self) -> None:
        payload = {
            "city_id": "shirpur",
            "breaker_limit_watts": 3000,
            "window": {"start": "06:00", "end": "07:00"},
            "appliances": [
                {
                    "id": "geyser",
                    "name": "Storage Geyser",
                    "watts": 2000,
                    "duration_mins": 35,
                    "ready_by": "07:00",
                    "priority": "high",
                    "flexible": False,
                },
                {
                    "id": "heater",
                    "name": "Room Heater",
                    "watts": 2000,
                    "duration_mins": 35,
                    "ready_by": "07:00",
                    "priority": "medium",
                    "flexible": True,
                },
            ],
        }
        resp = lambda_function.lambda_handler({"body": json.dumps(payload)}, None)
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "conflict")
        self.assertEqual(body["reason"], "wattage_overlap_conflict")
        self.assertGreaterEqual(len(body["suggestions"]), 1)

        # Verify that applying the first suggestion resolves the conflict cleanly
        first = body["suggestions"][0]
        patched = json.loads(json.dumps(payload))
        if first["action_type"] == "shift_ready_by":
            for app in patched["appliances"]:
                if app["id"] == first["patch"]["appliance_id"]:
                    app["ready_by"] = first["patch"]["new_ready_by"]
            patched["window"]["end"] = first["patch"]["new_window_end"]
        elif first["action_type"] == "extend_window_start":
            patched["window"]["start"] = first["patch"]["new_window_start"]

        retry_resp = lambda_function.lambda_handler({"body": json.dumps(patched)}, None)
        retry_body = json.loads(retry_resp["body"])
        self.assertEqual(retry_body["status"], "ok")

    def test_single_appliance_exceeds_breaker(self) -> None:
        payload = {
            "breaker_limit_watts": 3000,
            "window": {"start": "06:00", "end": "08:00"},
            "appliances": [{"id": "instant", "name": "Instant Geyser", "watts": 3500, "duration_mins": 10}],
        }
        resp = lambda_function.lambda_handler({"body": json.dumps(payload)}, None)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "conflict")
        self.assertEqual(body["reason"], "single_appliance_exceeds_breaker")
        self.assertEqual(body["suggestions"][0]["action_type"], "reduce_appliance_watts")

    def test_validation_and_options(self) -> None:
        opt = lambda_function.lambda_handler({"httpMethod": "OPTIONS"}, None)
        self.assertEqual(opt["statusCode"], 200)

        bad_body = lambda_function.lambda_handler({"body": "{not-json"}, None)
        self.assertEqual(bad_body["statusCode"], 400)

        no_apps = lambda_function.lambda_handler({"body": json.dumps({"breaker_limit_watts": 3000, "appliances": []})}, None)
        self.assertEqual(no_apps["statusCode"], 400)

    def test_dynamodb_city_lookup_with_decimal(self) -> None:
        mock_table = MagicMock()
        mock_table.get_item.return_value = {
            "Item": {
                "pk": "CITY#mumbai",
                "sk": "PROFILE#winter",
                "city_id": "mumbai",
                "tariffs_inr_per_kwh": {"peak": Decimal("9.8")},
                "hourly_profile": [
                    {"hour": Decimal("6"), "tier": "normal", "rate_inr_per_kwh": Decimal("7.6")},
                    {"hour": Decimal("7"), "tier": "peak", "rate_inr_per_kwh": Decimal("9.8")},
                ],
            }
        }
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table
        mock_boto3 = MagicMock()
        mock_boto3.resource.return_value = mock_ddb

        payload = {
            "city_id": "mumbai",
            "breaker_limit_watts": 3000,
            "window": {"start": "06:00", "end": "08:00"},
            "appliances": [{"name": "Geyser", "watts": 2000, "duration_mins": 30, "ready_by": "08:00"}],
        }
        with (
            patch.dict(os.environ, {"USE_LOCAL_DATA": "false"}),
            patch.object(lambda_function, "boto3", mock_boto3),
        ):
            resp = lambda_function.lambda_handler({"body": json.dumps(payload)}, None)

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["data_source"], "dynamodb")
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["schedule"][0]["start_time"], "06:00")


if __name__ == "__main__":
    unittest.main()
