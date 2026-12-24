"""Record failed coverage checks and speed product history lookups."""

from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    op.execute(
        "ALTER TABLE datasets ADD COLUMN insufficient_coverage boolean NOT NULL DEFAULT false"
    )
    op.execute("CREATE INDEX sales_history ON sales(dataset,item,day)")


def downgrade():
    op.execute("DROP INDEX sales_history")
    op.execute("ALTER TABLE datasets DROP COLUMN insufficient_coverage")
