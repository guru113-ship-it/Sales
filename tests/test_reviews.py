import secrets

from app.auth import create_owner
from app.importer import DROP_WEEK


def demo(client):
    return next(d for d in client.get("/api/datasets").json() if d["id"] == "demo")


def test_review_ownership_and_clear(signed_in, credentials):
    client = signed_in
    run = demo(client)
    request = dict(key="demo", run=run["trained_at"], week=DROP_WEEK, anomaly=True)
    assert (
        client.post("/api/review", json=request, headers={"origin": ""}).status_code
        == 403
    )
    assert client.post("/api/review", json=request).status_code == 200
    assert demo(signed_in)["reviews"] == {str(DROP_WEEK): True}
    request["anomaly"] = False
    assert client.post("/api/review", json=request).json() == {"anomaly": False}
    assert demo(client)["reviews"] == {str(DROP_WEEK): False}
    client.post("/api/logout")
    assert client.post("/api/review", json=request).status_code == 401
    other = dict(email="different@example.com", password=secrets.token_urlsafe())
    create_owner(**other)
    client.post("/api/login", json=other)
    assert demo(client)["reviews"] == {}
    client.post("/api/login", json=credentials)
    assert demo(client)["reviews"] == {str(DROP_WEEK): False}
    assert (
        client.post("/api/review", json={**request, "anomaly": None}).status_code == 200
    )
    assert demo(client)["reviews"] == {}


def test_review_only_flagged_and_current(signed_in):
    run = demo(signed_in)
    request = dict(key="demo", run=run["trained_at"], week=run["weeks"][0]["week"])
    assert (
        signed_in.post("/api/review", json={**request, "anomaly": True}).status_code
        == 422
    )
    request.update(run="2000-01-01T00:00:00Z", week=DROP_WEEK)
    assert (
        signed_in.post("/api/review", json={**request, "anomaly": True}).status_code
        == 409
    )
    assert signed_in.get("/api/breakdown", params=request).status_code == 409
    assert (
        signed_in.get(
            "/api/evidence", params={**request, "item": "FOODS_3_001"}
        ).status_code
        == 409
    )
    request["run"] = run["trained_at"]
    assert signed_in.get("/api/breakdown", params=request).status_code == 200
    assert demo(signed_in)["reviews"] == {}
