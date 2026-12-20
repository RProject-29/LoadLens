"""Package LoadLens AWS Lambda functions into deployment-ready zip archives."""

from __future__ import annotations

import argparse
import zipfile
from pathlib import Path

LAMBDAS = ("city_advisor", "optimizer", "alerts")


def package_lambdas(output_dir: Path, include_data: bool = False) -> list[Path]:
    """Create deployment zip files for city_advisor and optimizer Lambdas."""
    repo_root = Path(__file__).resolve().parents[1]
    backend_dir = repo_root / "backend"
    data_dir = repo_root / "data"
    output_dir.mkdir(parents=True, exist_ok=True)

    created: list[Path] = []
    for name in LAMBDAS:
        handler_path = backend_dir / name / "lambda_function.py"
        if not handler_path.is_file():
            raise FileNotFoundError(f"Missing Lambda entrypoint: {handler_path}")

        zip_path = output_dir / f"{name}.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(handler_path, arcname="lambda_function.py")
            if include_data:
                for json_file in sorted(data_dir.glob("*.json")):
                    zf.write(json_file, arcname=f"data/{json_file.name}")

        created.append(zip_path)
        print(f"Packaged {zip_path} ({zip_path.stat().st_size} bytes)")

    return created


def main() -> None:
    repo_root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description="Package LoadLens AWS Lambda zip bundles")
    parser.add_argument(
        "--out",
        default=str(repo_root / "dist" / "lambdas"),
        help="Output directory for zip archives (default: dist/lambdas)",
    )
    parser.add_argument(
        "--include-data",
        action="store_true",
        help="Bundle data/*.json inside zip (only needed if USE_LOCAL_DATA=true in Lambda)",
    )
    args = parser.parse_args()
    package_lambdas(Path(args.out), include_data=args.include_data)


if __name__ == "__main__":
    main()
