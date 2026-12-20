"""Unit tests for the LoadLens SNS + EventBridge Alerts Lambda."""

from __future__ import annotations

import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lambda_function  # noqa: E402


SAMPLE_SCHEDULE = [
    {"name": "Storage Geyser (15L)", "start_time": "06:00", "end_time": "06:20"},
    {"name": "Electric Kettle", "start_time": "06:20", "end_time": "06:30"},
]


class AlertsLambdaTests(unittest.TestCase):
    def test_local_simulated_alert_and_12h_preview(self) -> None:
        payload = {"city_id": "pune", "contact": "family@example.com", "schedule": SAMPLE_SCHEDULE}
        with patch.dict(os.environ, {"USE_LOCAL_DATA": "true"}, clear=False):
            resp = lambda_function.lambda_handler({"httpMethod": "POST", "body": json.dumps(payload)}, None)
        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["delivery_mode"], "local_simulated")
        self.assertIn("6:00 AM - 6:20 AM: Turn ON Storage Geyser (15L)", body["preview_message"])

    def test_aws_sns_and_eventbridge_dispatch(self) -> None:
        mock_sns = MagicMock()
        mock_sns.publish.return_value = {"MessageId": "sns-msg-123"}
        mock_events = MagicMock()
        mock_table = MagicMock()
        mock_ddb = MagicMock()
        mock_ddb.Table.return_value = mock_table

        mock_boto3 = MagicMock()
        mock_boto3.client.side_effect = lambda svc: mock_sns if svc == "sns" else mock_events
        mock_boto3.resource.return_value = mock_ddb

        with (
            patch.dict(
                os.environ,
                {
                    "USE_LOCAL_DATA": "false",
                    "SNS_TOPIC_ARN": "arn:aws:sns:ap-south-1:123456789012:LoadLensAlerts",
                    "EVENTBRIDGE_BUS_NAME": "default",
                    "DYNAMODB_TABLE": "LoadLensData",
                },
                clear=False,
            ),
            patch.object(lambda_function, "boto3", mock_boto3),
        ):
            resp = lambda_function.lambda_handler(
                {"httpMethod": "POST", "body": json.dumps({"city_id": "mumbai", "schedule": SAMPLE_SCHEDULE})},
                None,
            )

        self.assertEqual(resp["statusCode"], 200)
        body = json.loads(resp["body"])
        self.assertEqual(body["delivery_mode"], "aws_sns")
        self.assertEqual(body["sns_message_id"], "sns-msg-123")
        self.assertEqual(body["eventbridge_status"], "published")
        mock_sns.publish.assert_called_once()
        mock_events.put_events.assert_called_once()
        mock_table.put_item.assert_called_once()

    def test_validation_and_options(self) -> None:
        self.assertEqual(lambda_function.lambda_handler({"httpMethod": "OPTIONS"}, None)["statusCode"], 200)
        bad = lambda_function.lambda_handler({"httpMethod": "POST", "body": json.dumps({"schedule": []})}, None)
        self.assertEqual(bad["statusCode"], 400)


if __name__ == "__main__":
    unittest.main()
