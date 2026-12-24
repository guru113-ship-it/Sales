import secrets

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app import db, auth, main, importer, model, cli


@pytest.fixture(scope="session", autouse=True)
def database():
    schema = "test_" + secrets.token_hex(8)
    base = db.engine
    with base.begin() as conn:
        conn.execute(text(f"CREATE SCHEMA {schema}"))
    test = create_engine(
        base.url, connect_args={"options": f"-c search_path={schema} -c timezone=UTC"}
    )
    modules = (db, auth, main, importer, model, cli)
    for module in modules:
        module.engine = test
    try:
        command.upgrade(Config("alembic.ini"), "head")
        importer.persist(importer.demo())
        model.train("demo")
        yield test
    finally:
        for module in modules:
            module.engine = base
        test.dispose()
        with base.begin() as conn:
            conn.execute(text(f"DROP SCHEMA {schema} CASCADE"))


@pytest.fixture
def client():
    auth.attempts.clear()
    with TestClient(main.app, headers={"origin": main.origin}) as c:
        yield c


@pytest.fixture
def credentials():
    user = {
        "email": secrets.token_hex(5) + "@example.com",
        "password": secrets.token_urlsafe(),
    }
    assert auth.create_owner(**user)
    return user


@pytest.fixture
def signed_in(client, credentials):
    assert client.post("/api/login", json=credentials).status_code == 200
    return client
