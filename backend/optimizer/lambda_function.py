"""AWS Lambda handler for GeyserGuard Morning Load Scheduler & Conflict Engine."""

from __future__ import annotations

import copy
import json
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

try:
    import boto3
except ImportError:  # Allows offline unit testing without boto3 installed
    boto3 = None

IST = timezone(timedelta(hours=5, minutes=30), name="IST")
DEFAULT_TABLE_NAME = "GeyserGuardData"
DEFAULT_CITY_ID = "mumbai"
DEFAULT_WINDOW = {"start": "06:00", "end": "09:00"}
DEFAULT_FALLBACK_RATE = 7.5
PRIORITY_RANK = {"high": 0, "medium": 1, "low": 2}

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Content-Type": "application/json",
}


def _json_default(obj: Any) -> Any:
    """Convert DynamoDB Decimal values cleanly to int or float."""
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
    """Emit structured JSON logs for Amazon CloudWatch."""
    entry = {
        "service": "optimizer",
        "level": level,
        "timestamp_ist": datetime.now(IST).isoformat(timespec="seconds"),
        **fields,
    }
    print(json.dumps(entry, default=_json_default))


def _use_local_data() -> bool:
    """Return True only when local JSON fallback is explicitly enabled via env flag."""
    return os.getenv("USE_LOCAL_DATA", "false").strip().lower() in {"1", "true", "yes"}


def _parse_hhmm(value: str, field_name: str) -> int:
    """Convert an HH:MM string into minutes since midnight [0, 1440]."""
    if not isinstance(value, str):
        raise ValueError(f"'{field_name}' must be an HH:MM string.")
    raw = value.strip()
    if raw == "24:00":
        return 1440
    parts = raw.split(":")
    if len(parts) != 2 or not (parts[0].isdigit() and parts[1].isdigit()):
        raise ValueError(f"'{field_name}' must be in HH:MM 24-hour format.")
    hour, minute = int(parts[0]), int(parts[1])
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError(f"'{field_name}' must be between 00:00 and 23:59.")
    return hour * 60 + minute


def _format_hhmm(minutes: int) -> str:
    """Convert minutes since midnight into an HH:MM string."""
    minutes = max(0, min(1440, minutes))
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _extract_request(event: dict[str, Any] | None) -> tuple[str, dict[str, Any]]:
    """Extract HTTP method and JSON body from API Gateway v1/v2 or direct invoke."""
    event = event or {}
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


def _find_data_dir() -> Path:
    """Locate data/cities_tariffs.json for local fallback."""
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


def _load_city_profile(city_id: str) -> tuple[dict[str, Any] | None, str]:
    """Fetch a single city profile from DynamoDB or local fallback if enabled."""
    city_key = city_id.strip().lower()
    if _use_local_data():
        data_dir = _find_data_dir()
        with (data_dir / "cities_tariffs.json").open("r", encoding="utf-8") as f:
            cities = json.load(f).get("cities", [])
        match = next((c for c in cities if str(c.get("city_id", "")).lower() == city_key), None)
        return match, "local_json"

    if boto3 is None:
        raise RuntimeError("boto3 is required when USE_LOCAL_DATA is not enabled.")

    table_name = os.getenv("DYNAMODB_TABLE", DEFAULT_TABLE_NAME)
    table = boto3.resource("dynamodb").Table(table_name)
    resp = table.get_item(Key={"pk": f"CITY#{city_key}", "sk": "PROFILE#winter"})
    item = resp.get("Item")
    if item:
        # Normalize Decimal values right away so numeric math stays clean
        item = json.loads(json.dumps(item, default=_json_default))
    return item, "dynamodb"


def _build_hourly_rate_lookup(city_profile: dict[str, Any] | None) -> tuple[dict[int, float], dict[int, str], float]:
    """Return per-hour rate (INR/kWh), tier name, and peak reference rate."""
    if not city_profile or not city_profile.get("hourly_profile"):
        rates = {h: DEFAULT_FALLBACK_RATE for h in range(24)}
        tiers = {h: "normal" for h in range(24)}
        return rates, tiers, DEFAULT_FALLBACK_RATE

    rates: dict[int, float] = {}
    tiers: dict[int, str] = {}
    for entry in city_profile["hourly_profile"]:
        h = int(entry["hour"])
        rates[h] = float(entry.get("rate_inr_per_kwh", DEFAULT_FALLBACK_RATE))
        tiers[h] = str(entry.get("tier", "normal"))

    peak_rate = float(
        city_profile.get("tariffs_inr_per_kwh", {}).get("peak", max(rates.values(), default=DEFAULT_FALLBACK_RATE))
    )
    return rates, tiers, peak_rate


def _normalize_input(body: dict[str, Any]) -> dict[str, Any]:
    """Validate and normalize breaker limit, morning window, and appliances."""
    raw_watts = body.get("breaker_limit_watts")
    raw_kw = body.get("breaker_limit_kw")
    if raw_watts is not None:
        breaker_watts = int(raw_watts)
    elif raw_kw is not None:
        breaker_watts = int(round(float(raw_kw) * 1000))
    else:
        raise ValueError("Provide 'breaker_limit_watts' or 'breaker_limit_kw'.")

    if breaker_watts <= 0:
        raise ValueError("Breaker limit must be greater than 0 watts.")

    window_raw = body.get("window") or DEFAULT_WINDOW
    window_start_str = str(window_raw.get("start", DEFAULT_WINDOW["start"]))
    window_end_str = str(window_raw.get("end", DEFAULT_WINDOW["end"]))
    window_start = _parse_hhmm(window_start_str, "window.start")
    window_end = _parse_hhmm(window_end_str, "window.end")
    if window_end <= window_start:
        raise ValueError("'window.end' must be later than 'window.start'.")

    raw_appliances = body.get("appliances")
    if not isinstance(raw_appliances, list) or not raw_appliances:
        raise ValueError("'appliances' must be a non-empty list.")

    appliances: list[dict[str, Any]] = []
    for idx, item in enumerate(raw_appliances):
        if not isinstance(item, dict):
            raise ValueError(f"Appliance at index {idx} must be an object.")
        name = str(item.get("name", "")).strip()
        if not name:
            raise ValueError(f"Appliance at index {idx} is missing a 'name'.")
        watts = int(item.get("watts", 0))
        duration_mins = int(item.get("duration_mins", 0))
        if watts <= 0 or duration_mins <= 0:
            raise ValueError(f"Appliance '{name}' must have positive 'watts' and 'duration_mins'.")

        ready_by_str = str(item.get("ready_by") or window_end_str)
        ready_by_min = _parse_hhmm(ready_by_str, f"{name}.ready_by")
        priority = str(item.get("priority", "medium")).strip().lower()
        if priority not in PRIORITY_RANK:
            priority = "medium"

        appliances.append(
            {
                "id": str(item.get("id") or f"app_{idx + 1}"),
                "name": name,
                "watts": watts,
                "duration_mins": duration_mins,
                "ready_by": _format_hhmm(ready_by_min),
                "ready_by_min": ready_by_min,
                "priority": priority,
                "flexible": bool(item.get("flexible", True)),
            }
        )

    city_id = str(body.get("city_id") or body.get("city") or DEFAULT_CITY_ID).strip().lower()
    return {
        "city_id": city_id,
        "breaker_limit_watts": breaker_watts,
        "window_start": window_start,
        "window_end": window_end,
        "window": {"start": _format_hhmm(window_start), "end": _format_hhmm(window_end)},
        "appliances": appliances,
    }


def _slot_energy_cost(start_min: int, duration_mins: int, watts: int, hourly_rates: dict[int, float]) -> float:
    """Compute electricity cost (INR) for an appliance running at [start_min, start_min + duration_mins)."""
    cost = 0.0
    for minute in range(start_min, start_min + duration_mins):
        hour = (minute // 60) % 24
        rate = hourly_rates.get(hour, DEFAULT_FALLBACK_RATE)
        cost += (watts / 1000.0) * (1.0 / 60.0) * rate
    return cost


def _candidate_starts(
    window_start: int,
    effective_deadline: int,
    duration_mins: int,
) -> list[int]:
    """Generate candidate start minutes; uses 5-min grid plus exact deadline alignment."""
    latest_start = effective_deadline - duration_mins
    if latest_start < window_start:
        return []
    step = 5 if (duration_mins % 5 == 0 and window_start % 5 == 0 and latest_start % 5 == 0) else 1
    starts = list(range(window_start, latest_start + 1, step))
    if latest_start not in starts:
        starts.append(latest_start)
    return starts


def _greedy_schedule(
    ordered_appliances: list[dict[str, Any]],
    breaker_watts: int,
    window_start: int,
    window_end: int,
    hourly_rates: dict[int, float],
) -> list[dict[str, Any]] | None:
    """Attempt to place appliances in order while never exceeding breaker_watts."""
    load_by_min = [0] * 1441
    placed: list[dict[str, Any]] = []

    for app in ordered_appliances:
        effective_deadline = min(window_end, app["ready_by_min"])
        dur = app["duration_mins"]
        watts = app["watts"]
        starts = _candidate_starts(window_start, effective_deadline, dur)

        best_choice: tuple[tuple[float, int, int], int] | None = None
        for start in starts:
            peak_in_slot = max(load_by_min[start : start + dur])
            if peak_in_slot + watts > breaker_watts:
                continue
            cost = _slot_energy_cost(start, dur, watts, hourly_rates)
            score = (round(cost, 6), peak_in_slot + watts, start)
            if best_choice is None or score < best_choice[0]:
                best_choice = (score, start)

        if best_choice is None:
            return None

        chosen_start = best_choice[1]
        for m in range(chosen_start, chosen_start + dur):
            load_by_min[m] += watts

        placed.append({**app, "start_min": chosen_start, "end_min": chosen_start + dur})

    return placed


def _backtracking_edf_schedule(
    appliances: list[dict[str, Any]],
    breaker_watts: int,
    window_start: int,
    window_end: int,
    hourly_rates: dict[int, float],
    max_nodes: int = 400,
) -> list[dict[str, Any]] | None:
    """Bounded backtracking fallback using Earliest-Deadline-First ordering."""
    ordered = sorted(
        appliances,
        key=lambda a: (min(window_end, a["ready_by_min"]), -a["watts"], PRIORITY_RANK[a["priority"]]),
    )
    load_by_min = [0] * 1441
    nodes = 0

    def dfs(idx: int, current: list[dict[str, Any]]) -> list[dict[str, Any]] | None:
        nonlocal nodes
        if idx == len(ordered):
            return current
        nodes += 1
        if nodes > max_nodes:
            return None

        app = ordered[idx]
        effective_deadline = min(window_end, app["ready_by_min"])
        dur = app["duration_mins"]
        watts = app["watts"]

        feasible_starts: list[tuple[tuple[float, int, int], int]] = []
        for start in _candidate_starts(window_start, effective_deadline, dur):
            peak_in_slot = max(load_by_min[start : start + dur])
            if peak_in_slot + watts <= breaker_watts:
                cost = _slot_energy_cost(start, dur, watts, hourly_rates)
                feasible_starts.append(((round(cost, 6), peak_in_slot + watts, start), start))

        feasible_starts.sort(key=lambda pair: pair[0])
        for _, start in feasible_starts:
            for m in range(start, start + dur):
                load_by_min[m] += watts
            res = dfs(idx + 1, [*current, {**app, "start_min": start, "end_min": start + dur}])
            if res is not None:
                return res
            for m in range(start, start + dur):
                load_by_min[m] -= watts
        return None

    return dfs(0, [])


def _solve_schedule(
    appliances: list[dict[str, Any]],
    breaker_watts: int,
    window_start: int,
    window_end: int,
    hourly_rates: dict[int, float],
) -> list[dict[str, Any]] | None:
    """Find a valid breaker-safe schedule or return None if impossible."""
    for app in appliances:
        if app["watts"] > breaker_watts:
            return None
        effective_deadline = min(window_end, app["ready_by_min"])
        if window_start + app["duration_mins"] > effective_deadline:
            return None

    priority_order = sorted(
        appliances,
        key=lambda a: (
            0 if not a["flexible"] else 1,
            PRIORITY_RANK[a["priority"]],
            min(window_end, a["ready_by_min"]) - window_start - a["duration_mins"],
            -a["watts"],
        ),
    )
    placed = _greedy_schedule(priority_order, breaker_watts, window_start, window_end, hourly_rates)
    if placed is not None:
        return placed

    edf_order = sorted(
        appliances,
        key=lambda a: (min(window_end, a["ready_by_min"]), -a["watts"], PRIORITY_RANK[a["priority"]]),
    )
    placed = _greedy_schedule(edf_order, breaker_watts, window_start, window_end, hourly_rates)
    if placed is not None:
        return placed

    return _backtracking_edf_schedule(appliances, breaker_watts, window_start, window_end, hourly_rates)


def _build_timeline(
    placed: list[dict[str, Any]],
    breaker_watts: int,
    window_start: int,
    window_end: int,
) -> tuple[list[dict[str, Any]], int]:
    """Build 15-minute (plus slot boundary) load timeline points for Recharts."""
    points = set(range(window_start, window_end + 1, 15))
    points.add(window_start)
    points.add(window_end)
    for slot in placed:
        points.add(slot["start_min"])
        points.add(slot["end_min"])

    timeline: list[dict[str, Any]] = []
    peak_watts = 0
    for minute in sorted(points):
        active = [s["name"] for s in placed if s["start_min"] <= minute < s["end_min"]]
        total_watts = sum(s["watts"] for s in placed if s["start_min"] <= minute < s["end_min"])
        peak_watts = max(peak_watts, total_watts)
        timeline.append(
            {
                "time": _format_hhmm(minute),
                "total_watts": total_watts,
                "breaker_limit_watts": breaker_watts,
                "active_appliances": active,
            }
        )
    return timeline, peak_watts


def _format_ok_response(
    normalized: dict[str, Any],
    placed: list[dict[str, Any]],
    hourly_rates: dict[int, float],
    hourly_tiers: dict[int, str],
    peak_rate: float,
    data_source: str,
) -> dict[str, Any]:
    """Build the successful schedule response payload."""
    breaker_watts = normalized["breaker_limit_watts"]
    window_start = normalized["window_start"]
    window_end = normalized["window_end"]

    timeline, peak_scheduled_watts = _build_timeline(placed, breaker_watts, window_start, window_end)
    placed_sorted = sorted(placed, key=lambda s: (s["start_min"], -s["watts"]))

    schedule_out: list[dict[str, Any]] = []
    total_energy_kwh = 0.0
    total_cost_inr = 0.0

    for slot in placed_sorted:
        energy_kwh = (slot["watts"] / 1000.0) * (slot["duration_mins"] / 60.0)
        slot_cost = _slot_energy_cost(slot["start_min"], slot["duration_mins"], slot["watts"], hourly_rates)
        start_hour = (slot["start_min"] // 60) % 24
        total_energy_kwh += energy_kwh
        total_cost_inr += slot_cost

        schedule_out.append(
            {
                "id": slot["id"],
                "name": slot["name"],
                "watts": slot["watts"],
                "duration_mins": slot["duration_mins"],
                "start_time": _format_hhmm(slot["start_min"]),
                "end_time": _format_hhmm(slot["end_min"]),
                "ready_by": slot["ready_by"],
                "priority": slot["priority"],
                "flexible": slot["flexible"],
                "tariff_tier": hourly_tiers.get(start_hour, "normal"),
                "rate_inr_per_kwh": round(hourly_rates.get(start_hour, DEFAULT_FALLBACK_RATE), 2),
                "estimated_cost_inr": round(slot_cost, 2),
            }
        )

    naive_watts = sum(app["watts"] for app in normalized["appliances"])
    peak_only_cost = total_energy_kwh * peak_rate

    return {
        "status": "ok",
        "data_source": data_source,
        "city_id": normalized["city_id"],
        "breaker_limit_watts": breaker_watts,
        "window": normalized["window"],
        "schedule": schedule_out,
        "timeline": timeline,
        "summary": {
            "peak_scheduled_watts": peak_scheduled_watts,
            "naive_simultaneous_watts": naive_watts,
            "mcb_trip_prevented": naive_watts > breaker_watts,
            "headroom_watts": breaker_watts - peak_scheduled_watts,
            "total_energy_kwh": round(total_energy_kwh, 2),
            "estimated_cost_inr": round(total_cost_inr, 2),
            "peak_only_cost_inr": round(peak_only_cost, 2),
            "tariff_savings_inr": round(max(0.0, peak_only_cost - total_cost_inr), 2),
        },
    }


def _generate_tradeoff_suggestions(
    normalized: dict[str, Any],
    hourly_rates: dict[int, float],
) -> tuple[str, list[dict[str, Any]]]:
    """Identify why scheduling failed and verify 1–2 concrete trade-off suggestions."""
    breaker_watts = normalized["breaker_limit_watts"]
    window_start = normalized["window_start"]
    window_end = normalized["window_end"]
    appliances = normalized["appliances"]

    # Case 1: Single appliance exceeds the breaker limit on its own
    over_breaker = [a for a in appliances if a["watts"] > breaker_watts]
    if over_breaker:
        heaviest = max(over_breaker, key=lambda a: a["watts"])
        suggestions = [
            {
                "id": f"lower_watts_{heaviest['id']}",
                "title": f"Switch {heaviest['name']} to {breaker_watts} W eco/low setting",
                "description": (
                    f"{heaviest['name']} draws {heaviest['watts']} W, which alone exceeds your "
                    f"{breaker_watts} W breaker limit."
                ),
                "action_type": "reduce_appliance_watts",
                "patch": {"appliance_id": heaviest["id"], "new_watts": breaker_watts},
            }
        ]
        return "single_appliance_exceeds_breaker", suggestions

    # Case 2: Single appliance duration doesn't fit between window_start and its ready_by
    deadline_issues = [
        a for a in appliances if window_start + a["duration_mins"] > min(window_end, a["ready_by_min"])
    ]
    reason = "insufficient_time_before_deadline" if deadline_issues else "wattage_overlap_conflict"

    suggestions: list[dict[str, Any]] = []

    # Candidate A: Shift a flexible (or lowest priority) appliance ready_by later (+30 / +45 / +60 mins)
    shift_candidates = sorted(
        appliances,
        key=lambda a: (0 if a["flexible"] else 1, -PRIORITY_RANK[a["priority"]], -a["watts"]),
    )
    for app in shift_candidates:
        for delta in (30, 45, 60, 90):
            new_ready = min(1440, app["ready_by_min"] + delta)
            new_win_end = max(window_end, new_ready)
            trial_apps = copy.deepcopy(appliances)
            for t in trial_apps:
                if t["id"] == app["id"]:
                    t["ready_by_min"] = new_ready
                    t["ready_by"] = _format_hhmm(new_ready)
            if _solve_schedule(trial_apps, breaker_watts, window_start, new_win_end, hourly_rates) is not None:
                suggestions.append(
                    {
                        "id": f"shift_ready_{app['id']}",
                        "title": f"Shift {app['name']} ready-by to {_format_hhmm(new_ready)}",
                        "description": (
                            f"Moving {app['name']} ({app['watts']} W, {app['duration_mins']} min) "
                            f"to finish by {_format_hhmm(new_ready)} prevents breaker overlap."
                        ),
                        "action_type": "shift_ready_by",
                        "patch": {
                            "appliance_id": app["id"],
                            "new_ready_by": _format_hhmm(new_ready),
                            "new_window_end": _format_hhmm(new_win_end),
                        },
                    }
                )
                break
        if suggestions:
            break

    # Candidate B: Start the morning window earlier (30 or 60 mins earlier, often hitting off-peak!)
    for earlier_delta in (30, 60):
        if window_start - earlier_delta >= 0:
            trial_start = window_start - earlier_delta
            if _solve_schedule(appliances, breaker_watts, trial_start, window_end, hourly_rates) is not None:
                suggestions.append(
                    {
                        "id": "extend_window_earlier",
                        "title": f"Start morning window earlier at {_format_hhmm(trial_start)}",
                        "description": (
                            f"Beginning at {_format_hhmm(trial_start)} adds {earlier_delta} mins of "
                            f"off-peak/early headroom so all deadlines fit safely under {breaker_watts} W."
                        ),
                        "action_type": "extend_window_start",
                        "patch": {"new_window_start": _format_hhmm(trial_start)},
                    }
                )
                break

    # Candidate C: Trim duration of a flexible appliance if we still have < 2 suggestions
    if len(suggestions) < 2:
        for app in shift_candidates:
            if app["duration_mins"] >= 20:
                trimmed = max(10, app["duration_mins"] - 10)
                trial_apps = copy.deepcopy(appliances)
                for t in trial_apps:
                    if t["id"] == app["id"]:
                        t["duration_mins"] = trimmed
                if _solve_schedule(trial_apps, breaker_watts, window_start, window_end, hourly_rates) is not None:
                    suggestions.append(
                        {
                            "id": f"trim_duration_{app['id']}",
                            "title": f"Reduce {app['name']} runtime to {trimmed} mins",
                            "description": (
                                f"Trimming {app['name']} from {app['duration_mins']} to {trimmed} mins "
                                f"frees enough slot time to keep peak load <= {breaker_watts} W."
                            ),
                            "action_type": "trim_duration",
                            "patch": {"appliance_id": app["id"], "new_duration_mins": trimmed},
                        }
                    )
                    break

    return reason, suggestions[:2]


def lambda_handler(event: dict[str, Any] | None, context: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint for POST /optimize."""
    try:
        method, body = _extract_request(event)
    except (ValueError, json.JSONDecodeError) as exc:
        _log_event("WARN", error=str(exc))
        return _response(400, {"status": "error", "message": f"Invalid JSON request: {exc}"})

    if method == "OPTIONS":
        return _response(200, {"status": "ok"})

    try:
        normalized = _normalize_input(body)
    except ValueError as exc:
        _log_event("WARN", error=str(exc))
        return _response(400, {"status": "error", "message": str(exc)})

    data_source = "default_tariff"
    city_profile: dict[str, Any] | None = None
    try:
        city_profile, loaded_from = _load_city_profile(normalized["city_id"])
        if city_profile is not None:
            data_source = loaded_from
    except Exception as exc:
        _log_event("WARN", warning="City profile lookup failed; using fallback rate", error=str(exc))

    hourly_rates, hourly_tiers, peak_rate = _build_hourly_rate_lookup(city_profile)
    placed = _solve_schedule(
        normalized["appliances"],
        normalized["breaker_limit_watts"],
        normalized["window_start"],
        normalized["window_end"],
        hourly_rates,
    )

    if placed is not None:
        payload = _format_ok_response(normalized, placed, hourly_rates, hourly_tiers, peak_rate, data_source)
        _log_event(
            "INFO",
            status="ok",
            data_source=data_source,
            city_id=normalized["city_id"],
            breaker_limit_watts=normalized["breaker_limit_watts"],
            peak_scheduled_watts=payload["summary"]["peak_scheduled_watts"],
            naive_simultaneous_watts=payload["summary"]["naive_simultaneous_watts"],
            appliances_count=len(normalized["appliances"]),
        )
        return _response(200, payload)

    reason, suggestions = _generate_tradeoff_suggestions(normalized, hourly_rates)
    conflict_payload = {
        "status": "conflict",
        "data_source": data_source,
        "city_id": normalized["city_id"],
        "breaker_limit_watts": normalized["breaker_limit_watts"],
        "window": normalized["window"],
        "reason": reason,
        "message": (
            f"Cannot fit all requested appliances before their deadlines without exceeding your "
            f"{normalized['breaker_limit_watts']} W breaker limit."
        ),
        "suggestions": suggestions,
    }
    _log_event(
        "INFO",
        status="conflict",
        data_source=data_source,
        city_id=normalized["city_id"],
        breaker_limit_watts=normalized["breaker_limit_watts"],
        reason=reason,
        suggestions_count=len(suggestions),
    )
    return _response(200, conflict_payload)
