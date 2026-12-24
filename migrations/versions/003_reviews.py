"""Per-analyst reviews, tied to the original imported data."""

from alembic import op

revision = "003"
down_revision = "002"


def upgrade():
    op.execute("""
        CREATE TABLE reviews(
            dataset text REFERENCES datasets ON DELETE CASCADE,
            account_id bigint REFERENCES accounts ON DELETE CASCADE,
            week int NOT NULL,
            anomaly boolean NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (dataset,account_id,week)
        )
    """)


def downgrade():
    op.execute("DROP TABLE reviews")
