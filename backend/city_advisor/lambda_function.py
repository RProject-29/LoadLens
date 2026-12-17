"""AWS Lambda handler for GeyserGuard City Peak-Load Advisor."""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

try:
    import boto3
    from boto3.dynamodb.conditions import Attr
except ImportError:  # Allows offline unit testing without boto3 installed
    boto3 = None
    Attr = None

IST = timezone(timedelta(hours=5, minutes=30), name="IST")
DEFAULT_TABLE_NAME = "GeyserGuardData"
DEFAULT_CITY_ID = "mumbai"

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Content-Type": "application/json",
}

STATUS_COPY = {
    "peak": {
        "badge": "PEAK HOURS",
        "message": "Grid load and tariff are at peak. Avoid overlapping high-wattage appliances.",
    },
    "normal": {
        "badge": "NORMAL TARIFF",
        "message": "Standard daytime tariff. Stagger geyser and kitchen loads to stay under breaker limits.",
    },
    "off_peak": {
        "badge": "OFF-PEAK WINDOW",
        "message": "Lower grid load and cheapest tariff. Ideal time to pre-heat your geyser.",
    },
}


def _json_default(obj: Any) -> Any:
    """Convert DynamoDB Decimal values to int or float for JSON serialization."""
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    raise TypeError(f"Object of type {type(obj).__name__} is not JSON serializable")


def _response(status_code: int, payload: dict[str, Any]) -> dict[str, Any]:
    """Build a standard API Gateway JSON response with CORS headers."""
    return {
        "statusCode": status_code,
        "headers": CORS_HEADERS,
        "body": json.dumps(payload, default=_json_default),
    }


def _log_event(level: str, **fields: Any) -> None:
    """Emit structured JSON log lines for Amazon CloudWatch."""
    entry = {
        "service": "city_advisor",
        "level": level,
        "timestamp_ist": datetime.now(IST).isoformat(timespec="seconds"),
        **fields,
    }
    print(json.dumps(entry, default=_json_default))


def _use_local_data() -> bool:
    """Return True only when local JSON fallback is explicitly enabled via env flag."""
    return os.getenv("USE_LOCAL_DATA", "false").strip().lower() in {"1", "true", "yes"}


def _extract_request(event: dict[str, Any] | None) -> tuple[str, dict[str, str]]:
    """Extract HTTP method and query/path parameters from API Gateway v1 or v2 events."""
    event = event or {}
    method = (
        event.get("httpMethod")
        or event.get("requestContext", {}).get("http", {}).get("method")
        or "GET"
    ).upper()

    params: dict[str, str] = {}
    for key in ("queryStringParameters", "pathParameters"):
        raw = event.get(key)
        if isinstance(raw, dict):
            for k, v in raw.items():
                if v is not None:
                    params[k] = str(v)
    return method, params


def _resolve_ist_time(params: dict[str, str]) -> tuple[int, str]:
    """Resolve current IST (hour, HH:MM) or validate optional hour/time test overrides."""
    if "time" in params and params["time"].strip():
        raw_time = params["time"].strip()
        parts = raw_time.split(":")
        if len(parts) != 2 or not (parts[0].isdigit() and parts[1].isdigit()):
            raise ValueError("Query parameter 'time' must be in HH:MM 24-hour format.")
        hour, minute = int(parts[0]), int(parts[1])
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            raise ValueError("Query parameter 'time' must be between 00:00 and 23:59.")
        return hour, f"{hour:02d}:{minute:02d}"

    if "hour" in params and params["hour"].strip():
        raw_hour = params["hour"].strip()
        if not raw_hour.lstrip("-").isdigit():
            raise ValueError("Query parameter 'hour' must be an integer between 0 and 23.")
        hour = int(raw_hour)
        if not (0 <= hour <= 23):
            raise ValueError("Query parameter 'hour' must be between 0 and 23.")
        return hour, f"{hour:02d}:00"

    now_ist = datetime.now(IST)
    return now_ist.hour, now_ist.strftime("%H:%M")


def _find_data_dir() -> Path:
    """Locate the data/ directory for local offline fallback."""
    here = Path(__file__).resolve()
    candidates = [
        here.parent / "data",
        here.parents[2] / "data",
        Path.cwd() / "data",
    ]
    for path in candidates:
        if (path / "cities_tariffs.json").is_file():
            return path
    raise FileNotFoundError("Could not locate data/cities_tariffs.json for local fallback.")


def _load_from_local(include_presets: bool) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Load city profiles and optional presets from local seed JSON files."""
    data_dir = _find_data_dir()
    with (data_dir / "cities_tariffs.json").open("r", encoding="utf-8") as f:
        cities_data = json.load(f)
    cities = cities_data.get("cities", [])

    presets: list[dict[str, Any]] = []
    if include_presets and (data_dir / "presets.json").is_file():
        with (data_dir / "presets.json").open("r", encoding="utf-8") as f:
            presets_data = json.load(f)
        presets = presets_data.get("presets", [])
    return cities, presets


def _scan_by_prefix(table: Any, prefix: str) -> list[dict[str, Any]]:
    """Scan all DynamoDB items matching a partition key prefix (handles pagination)."""
    items: list[dict[str, Any]] = []
    scan_kwargs: dict[str, Any] = {"FilterExpression": Attr("pk").begins_with(prefix)}
    while True:
        resp = table.scan(**scan_kwargs)
        items.extend(resp.get("Items", []))
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        scan_kwargs["ExclusiveStartKey"] = last_key
    return items


def _load_from_dynamodb(include_presets: bool) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Load city profiles and optional presets from Amazon DynamoDB."""
    if boto3 is None or Attr is None:
        raise RuntimeError("boto3 is required when USE_LOCAL_DATA is not enabled.")
    table_name = os.getenv("DYNAMODB_TABLE", DEFAULT_TABLE_NAME)
    dynamodb = boto3.resource("dynamodb")
    table = dynamodb.Table(table_name)

    cities = _scan_by_prefix(table, "CITY#")
    presets = _scan_by_prefix(table, "PRESET#") if include_presets else []
    return cities, presets


def _find_next_window(hourly_profile: list[dict[str, Any]], current_hour: int, target_tier: str) -> str | None:
    """Return the next HH:MM start time for a given tariff tier within 24 hours."""
    if not hourly_profile:
        return None
    by_hour = {int(entry["hour"]): entry for entry in hourly_profile}
    for offset in range(1, 25):
        candidate_hour = (current_hour + offset) % 24
        entry = by_hour.get(candidate_hour)
        if entry and entry.get("tier") == target_tier:
            return str(entry.get("time", f"{candidate_hour:02d}:00"))
    return None


def _build_advisor_payload(city: dict[str, Any], hour: int, time_str: str) -> dict[str, Any]:
    """Enrich a city profile with current IST peak/off-peak status and recommendations."""
    hourly_profile = sorted(city.get("hourly_profile", []), key=lambda item: int(item["hour"]))
    current_slot = next((item for item in hourly_profile if int(item["hour"]) == hour), None)

    current_tier = str(current_slot.get("tier", "normal")) if current_slot else "normal"
    current_rate = current_slot.get("rate_inr_per_kwh") if current_slot else None
    current_load_index = int(current_slot.get("load_index", 50)) if current_slot else 50
    copy = STATUS_COPY.get(current_tier, STATUS_COPY["normal"])

    return {
        "city_id": city["city_id"],
        "city_name": city["city_name"],
        "state": city.get("state", ""),
        "utility_provider": city.get("utility_provider", ""),
        "timezone": "Asia/Kolkata",
        "currency": "INR",
        "current_time_ist": time_str,
        "current_hour": hour,
        "current_tier": current_tier,
        "is_peak_now": current_tier == "peak",
        "current_rate_inr_per_kwh": current_rate,
        "current_load_index": current_load_index,
        "status_badge": copy["badge"],
        "status_message": copy["message"],
        "next_off_peak_at": None if current_tier == "off_peak" else _find_next_window(hourly_profile, hour, "off_peak"),
        "next_peak_at": None if current_tier == "peak" else _find_next_window(hourly_profile, hour, "peak"),
        "winter_tip": city.get("winter_tip", ""),
        "tariffs_inr_per_kwh": city.get("tariffs_inr_per_kwh", {}),
        "peak_windows": city.get("peak_windows", []),
        "off_peak_windows": city.get("off_peak_windows", []),
        "hourly_profile": hourly_profile,
    }


def lambda_handler(event: dict[str, Any] | None, context: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint for GET /city-advisor."""
    method, params = _extract_request(event)
    if method == "OPTIONS":
        return _response(200, {"status": "ok"})

    try:
        hour, time_str = _resolve_ist_time(params)
    except ValueError as exc:
        _log_event("WARN", error=str(exc), params=params)
        return _response(400, {"status": "error", "message": str(exc)})

    requested_city = (params.get("city") or params.get("city_id") or DEFAULT_CITY_ID).strip().lower()
    include_presets = params.get("include_presets", "true").strip().lower() not in {"0", "false", "no"}
    data_source = "local_json" if _use_local_data() else "dynamodb"

    try:
        if data_source == "local_json":
            cities, presets = _load_from_local(include_presets)
        else:
            cities, presets = _load_from_dynamodb(include_presets)
    except Exception as exc:
        _log_event("ERROR", data_source=data_source, error=str(exc))
        return _response(500, {"status": "error", "message": f"Failed to load city tariff data: {exc}"})

    cities_sorted = sorted(cities, key=lambda c: str(c.get("city_name", "")))
    city_map = {str(c.get("city_id", "")).lower(): c for c in cities_sorted}

    if requested_city not in city_map:
        available = [c["city_id"] for c in cities_sorted if "city_id" in c]
        _log_event("WARN", data_source=data_source, requested_city=requested_city, available=available)
        return _response(
            404,
            {
                "status": "error",
                "message": f"Unknown city '{requested_city}'.",
                "available_cities": available,
            },
        )

    advisor = _build_advisor_payload(city_map[requested_city], hour, time_str)
    available_cities = [
        {
            "city_id": c["city_id"],
            "city_name": c["city_name"],
            "state": c.get("state", ""),
            "utility_provider": c.get("utility_provider", ""),
        }
        for c in cities_sorted
    ]

    payload: dict[str, Any] = {
        "status": "ok",
        "data_source": data_source,
        "advisor": advisor,
        "available_cities": available_cities,
    }
    if include_presets:
        payload["presets"] = sorted(presets, key=lambda p: int(p.get("breaker_limit_watts", 0)))

    _log_event(
        "INFO",
        data_source=data_source,
        city_id=requested_city,
        current_tier=advisor["current_tier"],
        current_time_ist=time_str,
        presets_count=len(presets),
    )
    return _response(200, payload)
