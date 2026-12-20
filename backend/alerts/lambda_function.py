"""AWS Lambda handler for LoadLens timed switch-on reminders (Amazon SNS + EventBridge)."""

from __future__ import annotations

import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

try:
    import boto3
except ImportError:  # Allows offline unit testing without boto3 installed
    boto3 = None

IST = timezone(timedelta(hours=5, minutes=30), name="IST")
DEFAULT_TABLE_NAME = "LoadLensData"

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Content-Type": "application/json",
}


def _response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": CORS_HEADERS,
        "body": json.dumps(payload),
    }


def _log_event(level: str, **fields: Any) -> None:
    entry = {
        "service": "alerts",
        "level": level,
        "timestamp_ist": datetime.now(IST).isoformat(timespec="seconds"),
        **fields,
    }
    print(json.dumps(entry))


def _use_local_data() -> bool:
    return os.getenv("USE_LOCAL_DATA", "false").strip().lower() in {"1", "true", "yes"}


def _format_12h(hhmm: str) -> str:
    if not hhmm or ":" not in hhmm:
        return hhmm
    h_str, m_str = hhmm.split(":", 1)
    if not (h_str.isdigit() and m_str.isdigit()):
        return hhmm
    h, m = int(h_str), int(m_str)
    period = "PM" if 12 <= h < 24 else "AM"
    hour12 = 12 if h % 12 == 0 else h % 12
    return f"{hour12}:{m:02d} {period}"


def _build_reminder_message(city_id: str, schedule: list[dict[str, Any]], contact: str = "") -> str:
    city_label = (city_id or "your city").strip().title()
    lines = [f"LoadLens Safe Morning Plan ({city_label}):"]
    for idx, slot in enumerate(schedule, start=1):
        name = str(slot.get("name", "Appliance")).strip()
        start = _format_12h(str(slot.get("start_time", "")))
        end = _format_12h(str(slot.get("end_time", "")))
        lines.append(f"{idx}. {start} - {end}: Turn ON {name}")
    lines.append("Keep heavy appliances staggered so your MCB never trips.")
    if contact:
        lines.append(f"Alert target: {contact}")
    return "\n".join(lines)


def _extract_request(event: dict[str, Any] | None) -> tuple[str, dict[str, Any]]:
    event = event or {}
    # Support direct Amazon EventBridge scheduled invocations
    if event.get("source") == "aws.events" or event.get("action") == "scheduled_trigger":
        return "EVENTBRIDGE", event

    method = (
        event.get("httpMethod")
        or event.get("requestContext", {}).get("http", {}).get("method")
        or "POST"
    ).upper()

    if "body" in event and event["body"] is not None:
        raw_body = event["body"]
        if isinstance(raw_body, str):
            body = json.loads(raw_body) if raw_body.strip() else {}
        elif isinstance(raw_body, dict):
            body = raw_body
        else:
            raise ValueError("Request body must be a JSON object.")
    else:
        body = event if isinstance(event, dict) else {}

    if not isinstance(body, dict):
        raise ValueError("Request body must be a JSON object.")
    return method, body


def _dispatch_aws_alert(
    city_id: str,
    schedule: list[dict[str, Any]],
    reminder_text: str,
    contact: str,
) -> dict[str, Any]:
    """Publish reminder via Amazon SNS, emit EventBridge event if configured, and log to DynamoDB."""
    if boto3 is None:
        raise RuntimeError("boto3 is required when USE_LOCAL_DATA is not enabled.")

    topic_arn = os.getenv("SNS_TOPIC_ARN", "").strip()
    if not topic_arn:
        raise RuntimeError("SNS_TOPIC_ARN environment variable is not configured on this Lambda.")

    sns = boto3.client("sns")
    sns_resp = sns.publish(
        TopicArn=topic_arn,
        Subject=f"LoadLens Morning Schedule ({city_id.title()})",
        Message=reminder_text,
    )
    message_id = sns_resp.get("MessageId", "")

    eventbridge_status = "skipped_no_bus"
    event_bus = os.getenv("EVENTBRIDGE_BUS_NAME", "").strip()
    if event_bus:
        events = boto3.client("events")
        events.put_events(
            Entries=[
                {
                    "Source": "loadlens.scheduler",
                    "DetailType": "MorningScheduleActivated",
                    "EventBusName": event_bus,
                    "Detail": json.dumps(
                        {
                            "city_id": city_id,
                            "slots_count": len(schedule),
                            "first_start": schedule[0].get("start_time") if schedule else None,
                            "sns_message_id": message_id,
                        }
                    ),
                }
            ]
        )
        eventbridge_status = "published"

    table_name = os.getenv("DYNAMODB_TABLE", DEFAULT_TABLE_NAME).strip()
    if table_name:
        try:
            table = boto3.resource("dynamodb").Table(table_name)
            table.put_item(
                Item={
                    "pk": f"ALERT#{city_id}",
                    "sk": f"TS#{datetime.now(IST).isoformat(timespec='seconds')}",
                    "entity_type": "alert_log",
                    "city_id": city_id,
                    "slots_count": len(schedule),
                    "contact_hint": contact[:64] if contact else "topic_subscribers",
                    "sns_message_id": message_id,
                }
            )
        except Exception as ddb_exc:
            _log_event("WARN", warning="DynamoDB alert audit write skipped", error=str(ddb_exc))

    return {
        "delivery_mode": "aws_sns",
        "sns_message_id": message_id,
        "eventbridge_status": eventbridge_status,
    }


def lambda_handler(event: dict[str, Any] | None, context: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint for POST /alerts and EventBridge scheduled triggers."""
    try:
        method, body = _extract_request(event)
    except (ValueError, json.JSONDecodeError) as exc:
        _log_event("WARN", error=str(exc))
        return _response(400, {"status": "error", "message": f"Invalid JSON request: {exc}"})

    if method == "OPTIONS":
        return _response(200, {"status": "ok"})

    schedule = body.get("schedule")
    if not isinstance(schedule, list) or not schedule:
        return _response(400, {"status": "error", "message": "'schedule' must be a non-empty list."})

    city_id = str(body.get("city_id") or "mumbai").strip().lower()
    contact = str(body.get("contact") or "").strip()
    reminder_text = _build_reminder_message(city_id, schedule, contact=contact)

    if _use_local_data():
        fake_id = f"local-{uuid.uuid4().hex[:10]}"
        _log_event(
            "INFO",
            delivery_mode="local_simulated",
            city_id=city_id,
            slots_count=len(schedule),
            message_id=fake_id,
        )
        return _response(
            200,
            {
                "status": "ok",
                "delivery_mode": "local_simulated",
                "sns_message_id": fake_id,
                "eventbridge_status": "simulated_daily_rule",
                "city_id": city_id,
                "slots_count": len(schedule),
                "preview_message": reminder_text,
            },
        )

    try:
        aws_result = _dispatch_aws_alert(city_id, schedule, reminder_text, contact)
    except Exception as exc:
        _log_event("ERROR", city_id=city_id, error=str(exc))
        return _response(500, {"status": "error", "message": f"Failed to send AWS alert: {exc}"})

    _log_event(
        "INFO",
        delivery_mode=aws_result["delivery_mode"],
        city_id=city_id,
        slots_count=len(schedule),
        sns_message_id=aws_result["sns_message_id"],
        eventbridge_status=aws_result["eventbridge_status"],
    )
    return _response(
        200,
        {
            "status": "ok",
            **aws_result,
            "city_id": city_id,
            "slots_count": len(schedule),
            "preview_message": reminder_text,
        },
    )
