import numpy as np
import pytest
from sqlalchemy import text
from psycopg import IntegrityError
from app.importer import load_m5, persist
from app.model import train


@pytest.fixture
def folder(tmp_path):
    (tmp_path / "sales_train_evaluation.csv").write_text(
        "id,item_id,store_id,cat_id,d_1,d_2\nsrc,apple,CA_1,FOODS,0,\n"
    )
    (tmp_path / "calendar.csv").write_text(
        "d,date,wm_yr_wk,event_name_1,event_name_2\nd_1,2024-01-06,1,Fair,\nd_2,2024-01-07,1,,\n"
    )
    (tmp_path / "sell_prices.csv").write_text(
        "store_id,item_id,wm_yr_wk,sell_price\nCA_1,apple,1,\n"
    )
    return tmp_path


def test_import(folder, database):
    data = load_m5(folder)
    assert data.units[0, 0] == 0 and np.isnan(data.units[0, 1])
    persist(data)
    persist(load_m5(folder))
    with pytest.raises(ValueError, match="Insufficient"):
        train(data.key)
    data.prices *= 2
    with pytest.raises(IntegrityError):
        persist(data)
    with database.connect() as conn:

        def values(query):
            return conn.scalars(text(query), dict(key=data.key)).all()

        assert values("SELECT units FROM sales WHERE dataset=:key ORDER BY day") == [
            0,
            None,
        ]
        assert values("SELECT price FROM prices WHERE dataset=:key") == [None]
        assert values("SELECT events FROM days WHERE dataset=:key ORDER BY day") == [
            ["Fair"],
            [],
        ]


@pytest.mark.parametrize(
    "filename", ["sales_train_evaluation.csv", "calendar.csv", "sell_prices.csv"]
)
def test_columns(folder, filename):
    (folder / filename).write_text("other\n")
    with pytest.raises(ValueError, match="columns"):
        load_m5(folder)
    with pytest.raises(ValueError, match="Missing"):
        load_m5(folder / "empty")


def test_scope_and_dates(folder):
    with pytest.raises(ValueError, match="No sales"):
        load_m5(folder, store="BAD")
    with pytest.raises(ValueError, match="No sales"):
        load_m5(folder, category="BAD")
    path = folder / "calendar.csv"
    path.write_text(path.read_text().split("d_2")[0])
    with pytest.raises(ValueError, match="coverage"):
        load_m5(folder)
