import numpy as np
from app.model import aggregate, features, metrics, pct, fit
from app.importer import demo
from app.cli import precision


def test_past_only():
    d = demo()
    before = features(d.units, d.days)
    d.units[:, 300:] = 999
    after = features(d.units, d.days)
    np.testing.assert_allclose(before[:, :301], after[:, :301], equal_nan=True)
    np.testing.assert_array_equal(before[:, 300, 0], d.units[:, 293])
    assert (after[:, 301, 1] == 999).all()


def test_missing_and_zero():
    d = demo()
    d.units[0, -2] = np.nan
    result = fit(d.days, d.units)
    w = result[4][-1]
    assert w["status"] == "incomplete" and w["matched"] == 83
    p = np.zeros((1, 7))
    mask = np.ones_like(p, dtype=bool)
    mask[0, 0] = False
    w = aggregate(d.days[:7], d.units[:1, :7], p, mask)[0]
    assert (
        w["actual"] == sum(d.units[0, 1:7])
        and w["expected"] == 0
        and w["percent"] is None
    )
    assert pct(1, 0) is None and metrics(p, p)["wape"] is None
    assert fit(d.days[:7], p) is None


def test_reviews(tmp_path):
    weeks = [{"week": i, "status": "high"} for i in range(4)]
    assert precision("demo", weeks, None)["precision"] is None
    f = tmp_path / "reviews.csv"
    f.write_text("dataset,week,anomaly\ndemo,1,1\ndemo,2,0\nm5,3,1\n")
    result = precision("demo", weeks, f)
    assert (
        result["coverage"] == result["precision"] == 0.5
        and result["reviewed_flags"] == 2
    )
