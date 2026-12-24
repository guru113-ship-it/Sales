import os
from pathlib import Path
from datetime import datetime, timezone

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
engine = create_engine(
    os.getenv("DATABASE_URL")
    or URL.create(
        "postgresql+psycopg",
        username="sales",
        password=os.getenv("POSTGRES_PASSWORD"),
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "55438")),
        database="sales",
    ),
    pool_pre_ping=True,
    connect_args={"options": "-c timezone=UTC"},
)


def now():
    return datetime.now(timezone.utc)


def copy_rows(conn, table, rows):
    # Only internal, fixed table and column names are passed here.
    with conn.connection.driver_connection.cursor() as cur:
        with cur.copy(f"COPY {table} FROM STDIN") as stream:
            for row in rows:
                stream.write_row(row)
