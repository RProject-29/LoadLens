"""Tests for DynamoDB seed helper and local HTTP dev server."""

from __future__ import annotations

import json
import sys
import threading
import unittest
from pathlib import Path
from typing import Any
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
import local_server  # noqa: E402
import seed_dynamodb  # noqa: E402


def _contains_float(value: Any) -> bool:
    if isinstance(value, float):
        return True
    if isinstance(value, dict):
        return any(_contains_float(v) for v in value.values())
    if isinstance(value, list):
        return any(_contains_float(v) for v in value)
    return False


class SeedAndServerTests(unittest.TestCase):
    def test_seed_items_convert_all_floats_to_decimal(self) -> None:
        items = seed_dynamodb.load_seed_items()
        self.assertEqual(len(items), 8)  # 5 cities + 3 presets
        for item in items:
            self.assertFalse(_contains_float(item), msg=f"Found raw float in {item.get('pk')}")
        self.assertEqual(seed_dynamodb.seed_table("GeyserGuardData", dry_run=True), 8)

    def test_local_server_routes(self) -> None:
        server = local_server.create_server(host="127.0.0.1", port=0, use_aws=False)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with urlopen(f"http://127.0.0.1:{port}/health") as resp:
                self.assertEqual(resp.status, 200)
                health = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(health["status"], "ok")

            with urlopen(f"http://127.0.0.1:{port}/city-advisor?city=pune&hour=7") as resp:
                self.assertEqual(resp.status, 200)
                advisor_body = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(advisor_body["advisor"]["city_id"], "pune")
                self.assertEqual(advisor_body["advisor"]["current_tier"], "peak")

            req = Request(
                f"http://127.0.0.1:{port}/optimize",
                data=json.dumps(
                    {
                        "city_id": "pune",
                        "breaker_limit_watts": 3000,
                        "window": {"start": "06:00", "end": "08:00"},
                        "appliances": [
                            {"id": "g1", "name": "Geyser", "watts": 2000, "duration_mins": 20, "ready_by": "07:30"},
                            {"id": "k1", "name": "Kettle", "watts": 1500, "duration_mins": 10, "ready_by": "07:45"},
                        ],
                    }
                ).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urlopen(req) as resp:
                self.assertEqual(resp.status, 200)
                opt_body = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(opt_body["status"], "ok")
                self.assertLessEqual(opt_body["summary"]["peak_scheduled_watts"], 3000)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
