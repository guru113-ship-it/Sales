import os

os.environ.setdefault("OMP_NUM_THREADS", "1")

import numpy as np
import pandas as pd
from sqlalchemy import text
from psycopg.types.json import Jsonb
from sklearn.ensemble import HistGradientBoostingRegressor

from .db import engine, copy_rows

VERSION = "rolling-1"
MIN_GAP = 100


def features(units, days):
    """Return product x date x feature matrix. No current-day unit enters X."""
    history = pd.DataFrame(units.T)
    past = history.shift(1)
    matrices = [history.shift(lag) for lag in (7, 1, 14, 28)]
    matrices.extend(
        [
            past.rolling(7, min_periods=1).mean(),
            past.rolling(28, min_periods=1).mean(),
            past.rolling(7, min_periods=2).std(),
        ]
    )
    calendar = np.array(
        [(day[0].weekday(), day[0].month, bool(day[3])) for day in days]
    )
    return np.stack(
        [m.to_numpy(dtype=np.float32).T for m in matrices]
        + [np.broadcast_to(c, units.shape) for c in calendar.T],
        axis=-1,
    ).astype("float32")


def metrics(y, p):
    error = np.abs(y - p)
    denom = float(np.abs(y).sum())
    return dict(
        n=int(y.size),
        mae=float(error.mean()) if y.size else None,
        wape=float(error.sum() / denom) if denom else None,
    )


def pct(gap, expected):
    return gap / expected * 100 if expected and expected > 0 else None


def aggregate(days, units, pred, mask):
    weeks = []
    for week in dict.fromkeys(day[2] for day in days):
        indexes = [i for i, d in enumerate(days) if d[2] == week]
        valid = mask[:, indexes]
        n = int(valid.sum())
        actual = int(units[:, indexes][valid].sum()) if n else None
        expected = float(pred[:, indexes][valid].sum()) if n else None
        gap = actual - expected if n else None
        complete = len(indexes) == 7 and n == valid.size
        weeks.append(
            dict(
                week=week,
                start=days[indexes[0]][0].isoformat(),
                end=days[indexes[-1]][0].isoformat(),
                actual=actual,
                expected=expected,
                gap=gap,
                percent=pct(gap, expected),
                matched=n,
                possible=units.shape[0] * 7,
                status="normal" if complete else "incomplete",
            )
        )
    return weeks


def fit(days, units):
    week_ids = list(dict.fromkeys(d[2] for d in days))
    if len(week_ids) < 15:
        return None
    size = len(week_ids) // 5
    val_start = next(i for i, d in enumerate(days) if d[2] == week_ids[-2 * size])
    test_start = next(i for i, d in enumerate(days) if d[2] == week_ids[-size])
    x = features(units, days)
    baseline = x[:, :, 0]
    matched = np.isfinite(units) & np.isfinite(baseline)
    matched[:, :28] = False
    train = matched.copy()
    train[:, val_start:] = False
    i, j = np.where(train)
    if len(i) < 25:
        return None
    if len(i) > 150000:
        sample = np.random.default_rng(42).choice(len(i), 150000, replace=False)
        i, j = i[sample], j[sample]
    reg = HistGradientBoostingRegressor(
        max_iter=90, max_leaf_nodes=20, random_state=42, early_stopping=False
    )
    reg.fit(x[i, j], units[i, j])
    matched[:, :val_start] = False
    if not matched[:, val_start:test_start].any():
        return None
    candidate = np.full(units.shape, np.nan)
    candidate[matched] = reg.predict(x[matched]).clip(0)
    del x
    models = dict(seasonal=baseline, candidate=candidate)

    def compare(a, b):
        mask = matched[:, a:b]
        return dict(
            start=days[a][0].isoformat(),
            end=days[b - 1][0].isoformat(),
            **{
                name: metrics(units[:, a:b][mask], p[:, a:b][mask])
                for name, p in models.items()
            },
        )

    validation = compare(val_start, test_start)
    selected = min(models, key=lambda name: validation[name]["mae"])
    pred = models[selected]

    def summaries(a, b):
        return aggregate(days[a:b], units[:, a:b], pred[:, a:b], matched[:, a:b])

    gaps = [
        abs(w["gap"])
        for w in summaries(val_start, test_start)
        if w["status"] == "normal"
    ]
    if len(gaps) < 2:
        return None
    threshold = max(MIN_GAP, float(np.quantile(gaps, 0.95)))
    weeks = summaries(test_start, len(days))
    for week in weeks:
        if week["status"] == "normal" and abs(week["gap"]) > threshold:
            week["status"] = "high" if week["gap"] > 0 else "low"
    report = dict(
        validation=validation,
        test=compare(test_start, len(days)),
        threshold=threshold,
        validation_weeks=len(gaps),
        minimum_gap=MIN_GAP,
        train_rows=len(i),
    )
    return (
        selected,
        days[val_start - 1][0],
        days[test_start - 1][0],
        report,
        weeks,
        pred,
        matched,
    )


def train(key):
    with engine.begin() as conn:
        params = dict(key=key)
        if not conn.scalar(
            text("SELECT id FROM datasets WHERE id=:key FOR UPDATE"), params
        ):
            raise ValueError("Unknown dataset. Import it first.")
        days = conn.execute(
            text("SELECT day,d,week,events FROM days WHERE dataset=:key ORDER BY day"),
            params,
        ).all()
        items = conn.scalars(
            text("SELECT item FROM products WHERE dataset=:key ORDER BY item"), params
        ).all()
        units = np.array(
            [
                r.units
                for r in conn.execute(
                    text("""SELECT array_agg(units ORDER BY day) units
                  FROM sales WHERE dataset=:key GROUP BY item ORDER BY item"""),
                    params,
                )
            ],
            dtype=float,
        )
        result = fit(days, units)
        if result is None:
            conn.execute(
                text("UPDATE datasets SET insufficient_coverage=true WHERE id=:key"),
                params,
            )
            conn.commit()
            raise ValueError(
                "Insufficient history or coverage. Need 15+ weeks, 25 matched training rows and two complete validation weeks."
            )
        selected, train_end, val_end, report, weeks, pred, matched = result
        conn.execute(text("DELETE FROM runs WHERE dataset=:key"), params)
        conn.execute(
            text("""INSERT INTO runs(dataset,version,selected,train_end,validation_end,test_end,metrics,weeks)
            VALUES (:key,:version,:selected,:train_end,:val_end,:end,:report,:weeks)"""),
            dict(
                key=key,
                version=VERSION,
                selected=selected,
                train_end=train_end,
                val_end=val_end,
                end=days[-1][0],
                report=Jsonb(report),
                weeks=Jsonb(weeks),
            ),
        )
        copy_rows(
            conn,
            "forecasts",
            (
                (key, days[j][0], items[i], float(pred[i, j]))
                for i, j in zip(*np.where(matched))
            ),
        )
    return weeks
