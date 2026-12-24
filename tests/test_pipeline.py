from datetime import date, timedelta

import pytest
from app.importer import load_m5, persist
from app.model import train
from app.cli import evaluate


def test_csv_to_evidence(tmp_path, signed_in):
    days = range(140)
    (tmp_path / "calendar.csv").write_text(
        "date,d,wm_yr_wk,event_name_1,event_name_2\n"
        + "".join(
            f"{date(2024, 1, 6) + timedelta(days=i)},d_{i + 1},{100 + i // 7},,\n"
            for i in days
        )
    )
    (tmp_path / "sell_prices.csv").write_text(
        "store_id,item_id,wm_yr_wk,sell_price\nTX_2,beans,118,3\nTX_2,beans,119,4\n"
    )
    path = tmp_path / "sales_train_evaluation.csv"
    header = (
        "store_id,cat_id,id,item_id,"
        + ",".join(f"d_{i + 1}" for i in days)
        + "\nTX_2,FOODS,TX_beans,beans,"
    )
    path.write_text(header + "," * 139)
    key = "m5-TX_2-FOODS"

    def dataset():
        return next(d for d in signed_in.get("/api/datasets").json() if d["id"] == key)

    persist(load_m5(tmp_path, store="TX_2"))
    with pytest.raises(ValueError, match="Insufficient"):
        train(key)
    assert dataset()["status"] == "insufficient_coverage"
    path.write_text(header + ",".join("8" if i < 139 else "" for i in days))
    persist(load_m5(tmp_path, store="TX_2"))
    train(key)
    ds = dataset()
    assert ds["status"] == "ready" and not ds["synthetic"]
    week = ds["weeks"][-1]
    assert week["status"] == "incomplete" and week["actual"] == week["expected"] == 48
    evidence = signed_in.get(
        "/api/evidence", params=dict(key=key, item="beans", week=119)
    ).json()
    assert evidence["price_change"] == 1 and evidence["rows"][-1]["units"] is None
    assert evidence["rows"][0]["source_id"] == "TX_beans"
    assert "known_drop_flagged" not in evaluate(key)
    assert evaluate("demo")["known_drop_flagged"]
