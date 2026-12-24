import numpy as np
import pytest
from app.importer import load_m5


def test_nixtla_csv(tmp_path):
    (tmp_path / "calendar.csv").write_text(
        "date,wm_yr_wk,event_name_1,event_name_2\n2011-01-29,11101,NA,NA\n2011-01-30,11101,Market,NA\n"
    )
    (tmp_path / "sales_train_evaluation.csv").write_text(
        "store_id,item_id,cat_id,d_1,d_2\nCA_1,FOODS_1_003,FOODS,NA,0\n"
    )
    (tmp_path / "sell_prices.csv").write_text(
        "store_id,item_id,wm_yr_wk,sell_price\nCA_1,FOODS_1_003,11101,NA\n"
    )
    with pytest.raises(ValueError, match="missing columns"):
        load_m5(tmp_path)
    d = load_m5(tmp_path, nixtla=True)
    assert d.days[0][1:] == ("d_1", 11101, [])
    assert d.days[1][3] == ["Market"]
    assert d.products[0][1] == "FOODS_1_003@CA_1"
    assert np.isnan(d.units[0, 0]) and d.units[0, 1] == 0
    assert d.prices[0][2] is None
    (tmp_path / "calendar.csv").write_text(
        "date,wm_yr_wk,event_name_1,event_name_2\n2011-02-01,11101,NA,NA\n"
    )
    with pytest.raises(ValueError, match="start"):
        load_m5(tmp_path, nixtla=True)
