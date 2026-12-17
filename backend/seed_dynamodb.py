"""Idempotent Amazon DynamoDB seeder for GeyserGuardData."""

from __future__ import annotations

import argparse
import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any

try:
    import boto3
    from botocore.exceptions import ClientError
except ImportError:
    boto3 = None
    ClientError = Exception

DEFAULT_TABLE_NAME = "GeyserGuardData"


def to_dynamodb_decimals(value: Any) -> Any:
    """Recursively convert Python floats into Decimal for DynamoDB compatibility."""
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: to_dynamodb_decimals(v) for k, v in value.items()}
    if isinstance(value, list):
        return [to_dynamodb_decimals(v) for v in value]
    return value


def load_seed_items(data_dir: Path | None = None) -> list[dict[str, Any]]:
    """Load and convert city profiles and presets from data/ into DynamoDB items."""
    root_data = data_dir or (Path(__file__).resolve().parents[1] / "data")
    with (root_data / "cities_tariffs.json").open("r", encoding="utf-8") as f:
        cities = json.load(f).get("cities", [])
    with (root_data / "presets.json").open("r", encoding="utf-8") as f:
        presets = json.load(f).get("presets", [])

    items: list[dict[str, Any]] = []
    for city in cities:
        item = to_dynamodb_decimals(city)
        item["entity_type"] = "city_profile"
        items.append(item)

    for preset in presets:
        item = to_dynamodb_decimals(preset)
        item["entity_type"] = "preset"
        items.append(item)

    return items


def ensure_table_exists(dynamodb_client: Any, table_name: str) -> None:
    """Create the GeyserGuardData table (pk, sk) if it does not exist yet."""
    try:
        dynamodb_client.describe_table(TableName=table_name)
        print(f"Table '{table_name}' already exists.")
        return
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code != "ResourceNotFoundException":
            raise

    print(f"Creating DynamoDB table '{table_name}' (PAY_PER_REQUEST)...")
    dynamodb_client.create_table(
        TableName=table_name,
        KeySchema=[
            {"AttributeName": "pk", "KeyType": "HASH"},
            {"AttributeName": "sk", "KeyType": "RANGE"},
        ],
        AttributeDefinitions=[
            {"AttributeName": "pk", "AttributeType": "S"},
            {"AttributeName": "sk", "AttributeType": "S"},
        ],
        BillingMode="PAY_PER_REQUEST",
    )
    waiter = dynamodb_client.get_waiter("table_exists")
    waiter.wait(TableName=table_name)
    print(f"Table '{table_name}' is ACTIVE.")


def seed_table(table_name: str, region: str | None = None, create_table: bool = False, dry_run: bool = False) -> int:
    """Upsert all seed items into DynamoDB (or validate only when dry_run=True)."""
    items = load_seed_items()
    if dry_run:
        print(f"[DRY RUN] Prepared {len(items)} items for table '{table_name}':")
        for item in items:
            print(f"  - pk={item['pk']} sk={item['sk']} ({item['entity_type']})")
        return len(items)

    if boto3 is None:
        raise RuntimeError("boto3 is required to seed DynamoDB. Install with: pip install -r backend/requirements.txt")

    session_kwargs = {"region_name": region} if region else {}
    session = boto3.session.Session(**session_kwargs)
    if create_table:
        ensure_table_exists(session.client("dynamodb"), table_name)

    table = session.resource("dynamodb").Table(table_name)
    with table.batch_writer() as batch:
        for item in items:
            batch.put_item(Item=item)

    print(f"Seeded {len(items)} items into DynamoDB table '{table_name}'.")
    return len(items)


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed GeyserGuardData DynamoDB table from data/*.json")
    parser.add_argument("--table", default=os.getenv("DYNAMODB_TABLE", DEFAULT_TABLE_NAME), help="DynamoDB table name")
    parser.add_argument("--region", default=os.getenv("AWS_REGION"), help="AWS region (e.g. ap-south-1)")
    parser.add_argument("--create-table", action="store_true", help="Create the table if it does not exist")
    parser.add_argument("--dry-run", action="store_true", help="Validate and list items without calling AWS")
    args = parser.parse_args()

    seed_table(
        table_name=args.table,
        region=args.region,
        create_table=args.create_table,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    main()
