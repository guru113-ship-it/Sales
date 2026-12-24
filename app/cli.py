import argparse
import csv
import getpass
import json
import math
import os
import platform
import statistics
import time

import httpx
from sqlalchemy import text
from .db import engine
from .auth import create_owner
from .importer import persist, load_m5, demo, DROP_WEEK
from .model import train


def credentials():
    email = os.getenv("OWNER_EMAIL") or input("Owner email: ")
    password = os.getenv("OWNER_PASSWORD") or getpass.getpass("Owner password: ")
    return dict(email=email, password=password)


def precision(key, weeks, path):
    labels = {}
    if path:
        with open(path, encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            if not {"dataset", "week", "anomaly"}.issubset(reader.fieldnames or []):
                raise ValueError("Reviews require dataset,week,anomaly (0 or 1)")
            for row in reader:
                if row["dataset"] != key:
                    continue
                week = int(row["week"])
                if row["anomaly"] not in ("0", "1") or week in labels:
                    raise ValueError(f"Invalid or duplicate review for week {week}")
                labels[week] = int(row["anomaly"])
    flags = {w["week"] for w in weeks if w["status"] in ("high", "low")}
    reviewed = flags.intersection(labels)
    return dict(
        flagged=len(flags),
        reviewed_flags=len(reviewed),
        precision=sum(labels[w] for w in reviewed) / len(reviewed)
        if reviewed
        else None,
        coverage=len(reviewed) / len(flags) if flags else None,
    )


def evaluate(key, reviews=None):
    with engine.connect() as conn:
        result = (
            conn.execute(
                text("""SELECT r.*,store,category,synthetic FROM runs r JOIN datasets d
                ON d.id=r.dataset WHERE dataset=:key"""),
                dict(key=key),
            )
            .mappings()
            .first()
        )
    if not result:
        raise ValueError("No trained run. Import and train first.")
    report = dict(result)
    weeks = report.pop("weeks")
    report["anomalies"] = precision(key, weeks, reviews)
    if result.synthetic:
        report["known_drop_flagged"] = any(
            w["week"] == DROP_WEEK and w["status"] == "low" for w in weeks
        )
    return report


def benchmark(key, n):
    if n < 1:
        raise ValueError("Use at least one sample")
    origin = os.getenv("APP_ORIGIN", "http://localhost:8011")
    with httpx.Client(
        base_url=origin, headers={"Origin": origin}, trust_env=False, timeout=30
    ) as client:
        client.post("/api/login", json=credentials()).raise_for_status()
        try:
            datasets = client.get("/api/datasets").raise_for_status().json()
            ds = next((d for d in datasets if d["id"] == key), None)
            if not ds or not ds["weeks"]:
                raise ValueError("No trained dataset")
            week = max(ds["weeks"], key=lambda w: abs(w["gap"] or 0))["week"]
            times = []
            for _ in range(n + 5):
                t = time.perf_counter()
                response = client.get(
                    "/api/breakdown", params=dict(key=key, week=week)
                ).raise_for_status()
                times.append(1000 * (time.perf_counter() - t))
            times = sorted(times[5:])
            return dict(
                dataset=key,
                store=ds["store"],
                category=ds["category"],
                synthetic=ds["synthetic"],
                week=week,
                products=response.json()["count"],
                n=n,
                median_ms=statistics.median(times),
                p95_ms=times[math.ceil(n * 0.95) - 1],
                client_os=platform.platform(),
                python=platform.python_version(),
                origin=origin,
            )
        finally:
            client.post("/api/logout").raise_for_status()


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("owner")
    sub.add_parser("setup")
    imp = sub.add_parser("import-m5")
    imp.add_argument("folder")
    imp.add_argument("--store", default="CA_1")
    imp.add_argument("--category", default="FOODS")
    imp.add_argument(
        "--nixtla",
        action="store_true",
        help="Use the Nixtla archive's composite product keys and ordered calendar",
    )
    for cmd in ("train", "evaluate", "benchmark"):
        p = sub.add_parser(cmd)
        p.add_argument("--dataset", default="demo")
        if cmd == "evaluate":
            p.add_argument("--reviews")
        if cmd == "benchmark":
            p.add_argument("--samples", default=100, type=int)
    args = parser.parse_args()
    try:
        if args.cmd in ("setup", "owner"):
            print(
                "Account created."
                if create_owner(**credentials())
                else "Account exists. Password unchanged."
            )
            if args.cmd == "setup":
                persist(demo())
                train("demo")
                print("Synthetic demo ready.")
        elif args.cmd == "import-m5":
            data = load_m5(args.folder, args.store, args.category, nixtla=args.nixtla)
            persist(data)
            print(
                f"Imported {data.key}. Run python -m app.cli train --dataset {data.key}"
            )
        elif args.cmd == "train":
            print(f"Stored {len(train(args.dataset))} evaluation weeks.")
        else:
            result = (
                evaluate(args.dataset, args.reviews)
                if args.cmd == "evaluate"
                else benchmark(args.dataset, args.samples)
            )
            print(json.dumps(result, indent=2, default=str))
    except (ValueError, OSError, httpx.HTTPError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
