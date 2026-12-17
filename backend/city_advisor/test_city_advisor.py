"""Unit tests for the GeyserGuard City Advisor Lambda."""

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


class CityAdvisorLambdaTests(unittest.TestCase):
    def setUp(self) -> None:
        self._env_patch = patch.dict(os.environ, {"USE_LOCAL_DATA": "true"}, clear=False)
        self._env_patch.start()

    def tearDown(self) -> None:
        self._env_patch.stop()

    def test_default_city_and_presets_local_fallback(self) -> None:
        resp = lambda_function.lambda_handler({"httpMethod": "GET"}, None)
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["data_source"], "local_json")
        self.assertEqual(body["advisor"]["city_id"], "mumbai")
        self.assertEqual(len(body["advisor"]["hourly_profile"]), 24)
        self.assertEqual(len(body["available_cities"]), 5)
        self.assertEqual(len(body["presets"]), 3)

    def test_shirpur_peak_hour(self) -> None:
        event = {"httpMethod": "GET", "queryStringParameters": {"city": "shirpur", "hour": "7", "include_presets": "false"}}
        resp = lambda_function.lambda_handler(event, None)
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["advisor"]["city_id"], "shirpur")
        self.assertEqual(body["advisor"]["current_tier"], "peak")
        self.assertTrue(body["advisor"]["is_peak_now"])
        self.assertEqual(body["advisor"]["next_off_peak_at"], "11:00")
        self.assertNotIn("presets", body)

    def test_delhi_off_peak_time(self) -> None:
        event = {"requestContext": {"http": {"method": "GET"}}, "queryStringParameters": {"city": "delhi", "time": "04:30"}}
        resp = lambda_function.lambda_handler(event, None)
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["advisor"]["current_time_ist"], "04:30")
        self.assertEqual(body["advisor"]["current_tier"], "off_peak")
        self.assertFalse(body["advisor"]["is_peak_now"])
        self.assertEqual(body["advisor"]["next_peak_at"], "06:00")

    def test_invalid_hour_and_unknown_city(self) -> None:
        bad_hour = lambda_function.lambda_handler({"queryStringParameters": {"hour": "25"}}, None)
        self.assertEqual(bad_hour["statusCode"], 400)

        bad_city = lambda_function.lambda_handler({"queryStringParameters": {"city": "jaipur"}}, None)
        self.assertEqual(bad_city["statusCode"], 404)
        body = json.loads(bad_city["body"])
        self.assertEqual(len(body["available_cities"]), 5)

    def test_options_cors(self) -> None:
        resp = lambda_function.lambda_handler({"httpMethod": "OPTIONS"}, None)
        self.assertEqual(resp["statusCode"], 200)
        self.assertEqual(resp["headers"]["Access-Control-Allow-Origin"], "*")

    def test_dynamodb_decimal_serialization(self) -> None:
        mock_table = MagicMock()
        mock_table.scan.side_effect = [
            {
                "Items": [
                    {
                        "pk": "CITY#pune",
                        "sk": "PROFILE#winter",
                        "city_id": "pune",
                        "city_name": "Pune",
                        "state": "Maharashtra",
                        "utility_provider": "MSEDCL",
                        "tariffs_inr_per_kwh": {"off_peak": Decimal("4.9"), "peak": Decimal("9.2")},
                        "hourly_profile": [
                            {
                                "hour": Decimal("7"),
                                "time": "07:00",
                                "load_index": Decimal("94"),
                                "tier": "peak",
                                "rate_inr_per_kwh": Decimal("9.2"),
                            }
                        ],
                    }
                ]
            },
            {"Items": []},
        ]
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table
        mock_boto3 = MagicMock()
        mock_boto3.resource.return_value = mock_ddb
        mock_attr = MagicMock()

        with (
            patch.dict(os.environ, {"USE_LOCAL_DATA": "false", "DYNAMODB_TABLE": "GeyserGuardData"}),
            patch.object(lambda_function, "boto3", mock_boto3),
            patch.object(lambda_function, "Attr", mock_attr),
        ):
            resp = lambda_function.lambda_handler({"queryStringParameters": {"city": "pune", "hour": "7"}}, None)

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["data_source"], "dynamodb")
        self.assertEqual(body["advisor"]["current_rate_inr_per_kwh"], 9.2)
        self.assertEqual(body["advisor"]["current_load_index"], 94)


if __name__ == "__main__":
    unittest.main()
