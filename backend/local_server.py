"""Lightweight local HTTP dev server wrapping LoadLens AWS Lambda handlers."""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse


def _load_handler(module_name: str, file_path: Path) -> Any:
    """Import a Lambda module cleanly without module name collisions."""
    spec = importlib.util.spec_from_file_location(module_name, file_path)
    if spec is None or spec.loader is None:
        raise ImportError(f"Could not load Lambda module at {file_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lambda_handler


BACKEND_DIR = Path(__file__).resolve().parent
CITY_ADVISOR_HANDLER = _load_handler("city_advisor_lambda", BACKEND_DIR / "city_advisor" / "lambda_function.py")
OPTIMIZER_HANDLER = _load_handler("optimizer_lambda", BACKEND_DIR / "optimizer" / "lambda_function.py")
ALERTS_HANDLER = _load_handler("alerts_lambda", BACKEND_DIR / "alerts" / "lambda_function.py")


class LoadLensDevHandler(BaseHTTPRequestHandler):
    """Route local HTTP requests to the Lambda handlers using API Gateway event format."""

    server_version = "LoadLensLocalDev/1.0"

    def _send_lambda_response(self, resp: dict[str, Any]) -> None:
        status_code = int(resp.get("statusCode", 200))
        headers = resp.get("headers") or {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"}
        body_bytes = str(resp.get("body", "{}")).encode("utf-8")

        self.send_response(status_code)
        for key, value in headers.items():
            self.send_header(key, str(value))
        self.send_header("Content-Length", str(len(body_bytes)))
        self.end_headers()
        self.wfile.write(body_bytes)

    def _query_params(self, raw_query: str) -> dict[str, str]:
        parsed = parse_qs(raw_query, keep_blank_values=False)
        return {k: v[-1] for k, v in parsed.items() if v}

    def do_OPTIONS(self) -> None:
        path = urlparse(self.path).path.rstrip("/")
        if path == "/optimize":
            self._send_lambda_response(OPTIMIZER_HANDLER({"httpMethod": "OPTIONS"}, None))
            return
        if path == "/alerts":
            self._send_lambda_response(ALERTS_HANDLER({"httpMethod": "OPTIONS"}, None))
            return
        self._send_lambda_response(CITY_ADVISOR_HANDLER({"httpMethod": "OPTIONS"}, None))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        if path == "/health":
            self._send_lambda_response(
                {
                    "statusCode": 200,
                    "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
                    "body": json.dumps({"status": "ok", "service": "loadlens-local-dev"}),
                }
            )
            return

        if path == "/city-advisor":
            event = {"httpMethod": "GET", "queryStringParameters": self._query_params(parsed.query)}
            self._send_lambda_response(CITY_ADVISOR_HANDLER(event, None))
            return

        self._send_lambda_response(
            {
                "statusCode": 404,
                "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
                "body": json.dumps({"status": "error", "message": f"Unknown route: {path}"}),
            }
        )

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")
        if path not in {"/optimize", "/alerts"}:
            self._send_lambda_response(
                {
                    "statusCode": 404,
                    "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
                    "body": json.dumps({"status": "error", "message": f"Unknown route: {path}"}),
                }
            )
            return

        content_length = int(self.headers.get("Content-Length", "0") or 0)
        raw_body = self.rfile.read(content_length).decode("utf-8") if content_length > 0 else "{}"
        event = {"httpMethod": "POST", "body": raw_body}
        handler = OPTIMIZER_HANDLER if path == "/optimize" else ALERTS_HANDLER
        self._send_lambda_response(handler(event, None))


def create_server(host: str = "127.0.0.1", port: int = 8000, use_aws: bool = False) -> ThreadingHTTPServer:
    """Create a local dev HTTP server backed by the Lambda handlers."""
    if not use_aws:
        os.environ.setdefault("USE_LOCAL_DATA", "true")
    return ThreadingHTTPServer((host, port), LoadLensDevHandler)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run local HTTP dev server for LoadLens Lambdas")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--use-aws", action="store_true", help="Read live DynamoDB instead of local JSON")
    args = parser.parse_args()

    server = create_server(host=args.host, port=args.port, use_aws=args.use_aws)
    mode = "DynamoDB (AWS)" if args.use_aws else "Local JSON (USE_LOCAL_DATA=true)"
    print(f"LoadLens local API listening on http://{args.host}:{args.port} [{mode}]")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down local API server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
