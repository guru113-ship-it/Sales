"""Create application and fact tables."""

from alembic import op

revision = "001"
down_revision = None


def upgrade():
    op.execute("""
    CREATE TABLE accounts(
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL UNIQUE CHECK(email = lower(trim(email))),
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        last_login_at timestamptz
    );
    CREATE TABLE sessions(
        digest text PRIMARY KEY,
        account_id bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
        expires_at timestamptz NOT NULL
    );
    CREATE INDEX session_expiry ON sessions(expires_at);
    CREATE TABLE datasets(
        id text PRIMARY KEY, store text NOT NULL, category text NOT NULL,
        synthetic boolean NOT NULL, imported_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE products(
        dataset text REFERENCES datasets ON DELETE CASCADE,
        item text, source_id text NOT NULL, title text NOT NULL,
        PRIMARY KEY(dataset,item), UNIQUE(dataset,source_id)
    );
    CREATE TABLE days(
        dataset text REFERENCES datasets ON DELETE CASCADE,
        day date, d text NOT NULL, week int NOT NULL,
        events text[] NOT NULL, PRIMARY KEY(dataset,day), UNIQUE(dataset,d)
    );
    CREATE INDEX by_week ON days(dataset,week);
    CREATE TABLE prices(
        dataset text, item text, week int, price numeric(12,4) CHECK(price>=0),
        PRIMARY KEY(dataset,item,week),
        FOREIGN KEY(dataset,item) REFERENCES products ON DELETE CASCADE
    );
    CREATE TABLE sales(
        dataset text, item text, day date, units int CHECK(units>=0),
        PRIMARY KEY(dataset,day,item),
        FOREIGN KEY(dataset,item) REFERENCES products ON DELETE CASCADE,
        FOREIGN KEY(dataset,day) REFERENCES days ON DELETE CASCADE
    );
    CREATE TABLE runs(
        dataset text PRIMARY KEY REFERENCES datasets ON DELETE CASCADE,
        version text NOT NULL, selected text NOT NULL, train_end date NOT NULL,
        validation_end date NOT NULL, test_end date NOT NULL,
        metrics jsonb NOT NULL, weeks jsonb NOT NULL,
        trained_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE forecasts(
        dataset text REFERENCES runs ON DELETE CASCADE, day date, item text,
        expected double precision NOT NULL CHECK(expected>=0),
        PRIMARY KEY(dataset,day,item),
        FOREIGN KEY(dataset,day,item) REFERENCES sales ON DELETE CASCADE
    );
    """)


def downgrade():
    op.execute(
        "DROP TABLE forecasts,runs,sales,prices,days,products,datasets,sessions,accounts"
    )
