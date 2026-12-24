import pytest
from sqlalchemy import text

from app.auth import digest, create_owner
from app.importer import DROP_WEEK
from app.cli import evaluate


def test_login(client, credentials, database):
    for path in ["datasets", "breakdown", "evidence", "session"]:
        assert client.get("/api/" + path).status_code == 401
    assert not create_owner(credentials["email"].upper(), credentials["password"])

    def account():
        with database.connect() as c:
            return c.execute(
                text("SELECT * FROM accounts WHERE email=:email"), credentials
            ).one()

    assert (
        client.post(
            "/api/login",
            json=credentials,
            headers={"origin": "https://invalid.example"},
        ).status_code
        == 403
    )
    wrong = client.post("/api/login", json={**credentials, "password": "wrong"})
    assert wrong.status_code == 401
    assert (
        client.post(
            "/api/login", json={**credentials, "email": "unknown@example.com"}
        ).json()
        == wrong.json()
    )
    assert account().last_login_at is None
    res = client.post(
        "/api/login",
        json={**credentials, "email": " " + credentials["email"].upper() + " "},
    )
    assert res.json()["email"] == credentials["email"]
    assert (
        "HttpOnly" in res.headers["set-cookie"]
        and "SameSite=lax" in res.headers["set-cookie"]
    )
    row = account()
    assert row.last_login_at.tzinfo and row.last_login_at >= row.created_at
    assert row.password_hash.startswith("$argon2id$")
    token = client.cookies["sci_session"]
    with database.connect() as c:
        assert c.scalar(
            text("SELECT digest FROM sessions WHERE account_id=:id"), dict(id=row.id)
        ) == digest(token)
    assert client.get("/api/session").status_code == 200
    assert client.post("/api/logout", headers={"origin": ""}).status_code == 403
    assert client.post("/api/logout").status_code == 200
    assert "sci_session" not in client.cookies
    client.cookies.set("sci_session", token)
    assert client.get("/api/session").status_code == 401


def test_expiry(signed_in, database):
    with database.begin() as conn:
        conn.execute(text("UPDATE sessions SET expires_at=now()-interval '1 second'"))
    assert signed_in.get("/api/datasets").status_code == 401


def test_limit(client):
    for i in range(9):
        res = client.post("/api/login", json={"email": "bad", "password": ""})
    assert res.status_code == 429


def test_contributions(signed_in):
    data = next(d for d in signed_in.get("/api/datasets").json() if d["id"] == "demo")
    week = next(w for w in data["weeks"] if w["week"] == DROP_WEEK)
    assert week["status"] == "low" and week["percent"] < 0
    params = {"week": DROP_WEEK, "key": "demo"}
    rows = signed_in.get("/api/breakdown", params=params).json()["rows"]
    assert rows[-1]["item"] is None
    assert sum(r["gap"] for r in rows) == pytest.approx(week["gap"])
    full = signed_in.get("/api/breakdown", params=dict(params, limit=100)).json()[
        "rows"
    ]
    assert any(r["gap"] > 0 for r in full)
    assert sum(r["gap"] for r in full) == pytest.approx(week["gap"])
    for i, product in enumerate(full):
        body = signed_in.get(
            "/api/evidence", params=dict(params, item=product["item"])
        ).json()
        assert sum(r["gap"] for r in body["rows"]) == pytest.approx(product["gap"])
        if i == 0:
            assert body["price_change"] == pytest.approx(0.7)
            assert "Summer food fair" in body["rows"][2]["events"]
        if product["title"] == "Greek yogurt":
            assert body["price_change"] is None and body["rows"][0]["price"] is None
    report = evaluate("demo")
    assert report["known_drop_flagged"]
    assert (
        report["metrics"]["test"]["candidate"]["n"]
        == report["metrics"]["test"]["seasonal"]["n"]
        == 1344
    )
