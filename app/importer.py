"""Each dataset represents exactly one store/category scope."""

import csv
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from sqlalchemy import text

from .db import copy_rows, engine


@dataclass
class Dataset:
    key: str
    store: str
    category: str
    synthetic: bool
    products: list  # (item, source_id, title)
    days: list  # (date, d, wm_yr_wk, events)
    units: np.ndarray  # product x day, NaN means unobserved
    prices: list  # (item, week, price)


def read_csv(folder, filename, columns):
    path = Path(folder) / filename
    if not path.is_file():
        raise ValueError(
            f"Missing {filename} in {folder}. Supply the M5 evaluation CSV directory."
        )
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        missing = set(columns.split()) - set(fields)
        if missing or len(fields) != len(set(fields)):
            raise ValueError(
                f"{filename}: check duplicate headers and missing columns {sorted(missing)}"
            )
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(
                    f"{filename} row {reader.line_num}: unexpected number of fields"
                )
            yield row


def check_days(days):
    if not days:
        raise ValueError("No matching calendar dates")
    for i, (day, d, week, _) in enumerate(days):
        if day != days[0][0] + timedelta(days=i) or d != f"d_{i + 1}":
            raise ValueError(f"Expected continuous calendar coverage at d_{i + 1}")
        if i and (week != days[i - 1][2]) != (day.weekday() == 5):
            raise ValueError(f"Inconsistent Saturday-Friday M5 week at {d}")
    if len(set(x[2] for x in days)) != 1 + sum(x[0].weekday() == 5 for x in days[1:]):
        raise ValueError("Calendar reuses a week identifier")


def load_m5(folder, store="CA_1", category="FOODS", *, nixtla=False):
    products, units, ids, sources = [], [], set(), set()
    columns = None
    rows = read_csv(
        folder,
        "sales_train_evaluation.csv",
        ("" if nixtla else "id ") + "item_id store_id cat_id d_1",
    )
    for row in rows:
        if row["store_id"] != store or row["cat_id"] != category:
            continue
        if columns is None:
            columns = [
                f"d_{i + 1}" for i in range(sum(k.startswith("d_") for k in row))
            ]
            if not set(columns).issubset(row):
                raise ValueError("Sales day columns must run consecutively from d_1")
        item = row["item_id"]
        # Nixtla omits the combined sales ID. Preserve both original keys.
        source = row.get("id", f"{item}@{store}")
        if not item or not source or item in ids or source in sources:
            raise ValueError(f"Missing or duplicate identifier for {item}")
        ids.add(item)
        sources.add(source)
        products.append((item, source, item))
        try:
            values = np.array(
                [np.nan if row[d] in ("", "NA") else row[d] for d in columns],
                dtype=float,
            )
        except ValueError as exc:
            raise ValueError(f"Non-numeric sales for {item}") from exc
        known = values[~np.isnan(values)]
        if (
            not np.isfinite(known).all()
            or (known < 0).any()
            or (known > 2147483647).any()
            or (known % 1).any()
        ):
            raise ValueError(f"Expected non-negative integer sales for {item}")
        units.append(values)
    if not products:
        raise ValueError(
            f"No sales for store {store} and category {category}. Check --store and --category."
        )
    calendar = {}
    for index, r in enumerate(
        read_csv(
            folder,
            "calendar.csv",
            ("" if nixtla else "d ") + "date wm_yr_wk event_name_1 event_name_2",
        ),
        1,
    ):
        if nixtla:
            r.setdefault("d", f"d_{index}")
            if index == 1 and r["date"] != "2011-01-29":
                raise ValueError("The Nixtla calendar must start on 2011-01-29 (d_1)")
        if r["d"] in calendar:
            raise ValueError(f"Duplicate calendar day {r['d']}")
        events = list(
            dict.fromkeys(
                r[f"event_name_{n}"]
                for n in (1, 2)
                if r[f"event_name_{n}"] not in ("", "NA")
            )
        )
        try:
            calendar[r["d"]] = (
                date.fromisoformat(r["date"]),
                r["d"],
                int(r["wm_yr_wk"]),
                events,
            )
        except ValueError as exc:
            raise ValueError(
                f"Invalid date or week in calendar.csv for {r['d']}"
            ) from exc
    try:
        days = [calendar[d] for d in columns]
    except KeyError as exc:
        raise ValueError(f"Missing calendar coverage for {exc}") from exc
    check_days(days)
    weeks = {day[2] for day in days}
    prices = []
    seen = set()
    for r in read_csv(
        folder, "sell_prices.csv", "store_id item_id wm_yr_wk sell_price"
    ):
        item = r["item_id"]
        if r["store_id"] != store or item not in ids:
            continue
        try:
            week = int(r["wm_yr_wk"])
            price = (
                float(r["sell_price"]) if r["sell_price"] not in ("", "NA") else None
            )
        except ValueError as exc:
            raise ValueError(
                f"Invalid week or price for {item} in sell_prices.csv"
            ) from exc
        if week not in weeks:
            continue
        if (item, week) in seen or (
            price is not None and (not np.isfinite(price) or price < 0)
        ):
            raise ValueError(f"Duplicate or invalid price for {item} week {week}")
        seen.add((item, week))
        prices.append((item, week, price))
    return Dataset(
        f"m5-{store}-{category}",
        store,
        category,
        False,
        products,
        days,
        np.stack(units),
        prices,
    )


DROP_INDEX = 74
DROP_WEEK = 12001 + DROP_INDEX


def demo():
    rng = np.random.default_rng(12345)
    titles = [
        "Whole milk",
        "Sourdough bread",
        "Free-range eggs",
        "Greek yogurt",
        "Bananas",
        "Orange juice",
        "Rolled oats",
        "Cheddar cheese",
        "Brown rice",
        "Peanut butter",
        "Avocados",
        "Ground coffee",
    ]
    base = [127, 108, 101, 89, 81, 75, 74, 67, 61, 53, 46, 39]
    cost = [3.49, 4.29, 4.79, 5.49, 1.39, 4.99, 3.49, 4.59, 2.89, 3.99, 1.49, 8.49]
    products = [
        (f"FOODS_3_{i:03}", f"FOODS_3_{i:03}_CA_1_demo", t)
        for i, t in enumerate(titles, 1)
    ]
    days, prices, units = [], [], []
    for w in range(80):
        week = 12001 + w
        for j, (item, *_) in enumerate(products):
            price = (
                cost[j]
                + (0.7 if j == 0 and w >= DROP_INDEX else 0)
                + (0.3 if j == 1 and w == DROP_INDEX else 0)
            )
            prices.append(
                (item, week, None if j == 3 and w == DROP_INDEX else round(price, 2))
            )
        for k in range(7):
            day = date(2024, 1, 6) + timedelta(days=w * 7 + k)
            events = []
            if w == DROP_INDEX and k == 2:
                events = ["Summer food fair"]
            if w % 6 == 2 and k == 0:
                events = ["Market weekend"]
            if w == 68 and k == 1:
                events = ["Store anniversary"]
            days.append((day, f"d_{len(days) + 1}", week, events))
            season = 1 + 0.09 * np.sin(w * 0.69) + 0.05 * np.cos(w * 1.7) + w * 0.001
            rate = (
                np.array(base) * [1.28, 1.21, 0.88, 0.84, 0.91, 0.99, 1.09][k] * season
            )
            if w == DROP_INDEX:
                rate *= np.array(
                    [
                        0.19,
                        0.35,
                        0.51,
                        0.62,
                        0.73,
                        0.81,
                        1.18,
                        0.92,
                        0.9,
                        1.04,
                        1.08,
                        0.91,
                    ]
                )
            if w == 68:
                rate *= 1.31
            units.append(rng.poisson(rate))
    return Dataset(
        "demo",
        "CA_1",
        "FOODS",
        True,
        products,
        days,
        np.array(units, dtype=float).T,
        prices,
    )


def persist(data):
    key = data.key
    # Replace one scope, including its old run, as a single atomic transaction.
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM datasets WHERE id=:key"), dict(key=key))
        conn.execute(
            text(
                "INSERT INTO datasets(id,store,category,synthetic) VALUES (:key,:s,:c,:demo)"
            ),
            dict(key=key, s=data.store, c=data.category, demo=data.synthetic),
        )
        for table, rows in (
            ("products", data.products),
            ("days", data.days),
            ("prices", data.prices),
        ):
            copy_rows(conn, table, ((key, *r) for r in rows))
        copy_rows(
            conn,
            "sales",
            (
                (key, p[0], day[0], None if np.isnan(u) else int(u))
                for p, series in zip(data.products, data.units)
                for day, u in zip(data.days, series)
            ),
        )
