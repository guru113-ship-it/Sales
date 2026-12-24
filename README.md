# Sales Change Intelligence

Investigate a retail sales gap from a flagged week down to the daily source rows. The React and TypeScript interface uses Recharts. FastAPI serves the built Vite assets and JSON API on one origin. SQLAlchemy, Alembic and PostgreSQL hold the source data, forecasts, run summaries and accounts.

## Start locally

Use Docker Desktop or Docker Engine with Compose v2. From this directory, create `.env` **only on first setup**.

```powershell
Copy-Item .env.example .env
```

Set separate random values for `POSTGRES_PASSWORD` and `OWNER_PASSWORD` in that file. Use 12–512 characters for the owner password. Set `OWNER_EMAIL` to the desired account address. Keep the file private and out of version control. Leave `DATABASE_URL` commented for Compose. If an image is already built locally, use the second and third commands only.

```sh
docker compose build app
docker compose up -d --no-build --wait
docker compose exec app python -m app.cli setup
```

Open [localhost:8011](http://localhost:8011) and use the configured owner credentials. Use the exact host in `APP_ORIGIN`. The server checks write requests against that origin. The app automatically migrates the database before it accepts traffic. The setup command creates the owner if missing, replaces the synthetic dataset, and trains it. On later starts, just run `docker compose up -d --no-build --wait`. Stop with `docker compose stop`. Data lives in the Compose PostgreSQL volume.

For account creation alone, run `docker compose exec app python -m app.cli owner`. A blank owner password triggers a hidden prompt. An existing email keeps its password. Recreate the app container after changing environment values. You can remove the owner password from the runtime environment after setup if you do not need the unattended benchmark. Do not change the database password in the file alone after PostgreSQL has initialized its volume.

### Walkthrough

1. Sign in and select **Synthetic demo**. The default week has the largest absolute flagged gap. Use the date selector, arrows or an orange point to select June 7–13, 2025 (week 12075).
2. Compare actual units with the rolling expectation. Select **Inspect** on Whole milk to check each day's units, expected value, signed gap, source identifiers and recorded price. The price rose from $3.49 to $4.19. The calendar includes a summer food fair. Neither observation establishes a cause.
3. Inspect Greek yogurt to see missing price handling. Expand **Other** to see all 12 products, then sign out. On mobile, use the arrow in the Evidence column.

Select **Flagged weeks** to jump to an anomaly. The date selector and chart share the same week, which stays selected on refresh. When no weeks are flagged, the dashboard opens the latest complete week. The info button next to **Weekly sales trend** explains the selected model, threshold and held-out accuracy. Use the chart range menu to change the window. Use **View all** for searchable results with 25 products per page.

### If Docker builds cannot reach package registries

The following fallback builds the same runtime from a host-built frontend and Linux wheels. It targets Linux x86-64 containers, Python 3.11 and a host with registry access. Use Node 22.13+ or Node 24. The first two commands use npm's lockfile. Keep `.local/wheels` and `dist` out of version control.

```sh
npm ci
npm run build
python -m pip download --only-binary=:all: --platform manylinux_2_28_x86_64 --platform manylinux2014_x86_64 --platform manylinux_2_27_x86_64 --platform manylinux_2_17_x86_64 --python-version 311 -r requirements.txt -d .local/wheels
docker compose build --build-arg BUILD_MODE=offline app
docker compose up -d --no-build --wait
docker compose exec app python -m app.cli setup
```

The base images must still be available to Docker. Repeat the frontend build after UI edits.

## Import M5

Put `sales_train_evaluation.csv`, `calendar.csv` and `sell_prices.csv` directly under `./data` or set `M5_DIR` to their absolute directory before starting Compose. It is mounted read-only at `/data`. If the mount changes run `docker compose up -d --no-build --wait` again.

```sh
docker compose exec app python -m app.cli import-m5 /data --store CA_1 --category FOODS
docker compose exec app python -m app.cli train --dataset m5-CA_1-FOODS
docker compose exec app python -m app.cli evaluate --dataset m5-CA_1-FOODS
```

CA_1 and FOODS are defaults. A local Python install can use `python -m app.cli import-m5 ./data --store CA_1 --category FOODS`. Use the printed dataset ID when training other scopes. Refresh the dashboard to fetch new runs. Each import produces one independent store/category scope. Switch between scopes using the dataset selector. There is no combined multi-store or multi-category selection, so only product breakdowns appear.

Sales day columns must start at d_1 and be continuous. The calendar must map each day to a date and Saturday–Friday week. Event names from both calendar columns are retained. Blank units remain missing, zero is an observation, and blank or absent weekly prices display as missing. Price comparisons use the same store and item in the immediately preceding M5 week. Missing prices on either side make the comparison unavailable.

An import validates files and replaces the selected dataset and its old run in one transaction. A failure rolls back that replacement. Re-importing a scope requires training again. Training replaces only its prior run, atomically. The database retains the latest run per dataset. The demo and M5 use the same persistence, forecasting and reporting code. Source IDs, calendar day codes and week IDs are preserved.

### Nixtla archive used in this workspace

The local `data/` directory contains the three CSVs from [Nixtla's public M5 distribution](https://nixtla.github.io/datasetsforecast/m5.html). The archive, CSVs and trained database are excluded from Git. This distribution omits the combined sales ID and calendar day code. Use `--nixtla` only for this layout. It identifies rows by the original item and store, displays those as `item@store`, and numbers consecutive calendar dates starting at January 29, 2011 as d_1. Blank and NA values are treated as missing. Only the 1,941 training sales days are read, excluding the competition test labels.

To reproduce on a fresh installation, run these commands from the project root with Python 3.11, curl and Compose. Skip the download and extraction if the files are already present. Use an empty data directory to avoid overwriting an existing input.

```sh
curl -fL https://raw.githubusercontent.com/Nixtla/m5-forecasts/main/datasets/m5.zip -o m5.zip
python -c "from zipfile import ZipFile; z=ZipFile('m5.zip'); [z.extract(n, 'data') for n in ('sales_train_evaluation.csv','calendar.csv','sell_prices.csv')]"
docker compose exec app python -m app.cli import-m5 /data --nixtla --store CA_1 --category FOODS
docker compose exec app python -m app.cli train --dataset m5-CA_1-FOODS
docker compose exec app python -m app.cli evaluate --dataset m5-CA_1-FOODS
docker compose exec app python -m app.cli benchmark --dataset m5-CA_1-FOODS --samples 100
```

On Windows use `curl.exe` for the first command. The current workspace already has both the demo and M5 results. Switch between them from the dataset control.

## Forecast protocol and evaluation

```sh
docker compose exec app python -m app.cli train --dataset demo
docker compose exec app python -m app.cli evaluate --dataset demo
docker compose exec app python -m app.cli benchmark --dataset demo --samples 100
```

- Each forecast is a rolling one-day-ahead estimate. An earlier actual from the same week can inform a later day. Week totals sum those forecasts. The displayed values are historical backtests. Forecasting never runs during an API request.
- The seasonal baseline uses the same product's sales seven days earlier. The pooled scikit-learn histogram gradient boosting regressor uses lags 1, 7, 14 and 28, shifted 7- and 28-day means, shifted 7-day standard deviation, weekday, month and scheduled event presence. The calendar is assumed known in advance. Prices are evidence only. Rolling means use available prior values, standard deviation needs two, and the estimator handles other missing features natively.
- Weeks are ordered chronologically. Each of validation and test takes the last fifth of the total week count, rounded down, in that order after the training prefix. The first 28 days are excluded. Both models require observed units today and seven days earlier for scoring. The fit uses at most 150,000 training rows sampled with seed 42. No random split or automatic early stopping is used. The lower validation MAE wins, with ties going to the baseline. No refit uses test outcomes.
- A complete test week is flagged if its absolute gap exceeds the larger of 100 units and the 95th percentile of absolute complete-week validation gaps. Fewer than 15 weeks, 25 eligible training rows or two complete validation weeks preclude a run. Any week without seven matched days per product is incomplete and excluded from flagging. Incomplete totals count only matched product-days. No matches means unavailable.
- Unit gap equals actual minus expected. A product's signed contribution is its gap on exactly those rows. Other sums the remaining products. The API retains full precision. Display rounding can cause small differences. Percentage gap is available only for positive expected totals.
- Evaluation reads the stored run and reports cutoffs, version, sample sizes and errors for both models. MAE is mean absolute error per product-day. WAPE is total absolute error divided by total absolute actual units, expressed as a fraction. A zero denominator or no observations yields JSON null. The demo additionally checks its known low week.
- The benchmark signs in, finds the largest absolute gap, warms up with five GETs and times sequential authenticated HTTP requests to `/api/breakdown` using a reused connection. It reports median and nearest-rank p95 in milliseconds. Login and discovery are outside the timing. Running inside the app container measures loopback HTTP and the separate Compose database, without external network latency.

### Reviewed cases

On a flagged week, open **Review week**, choose the decision and save. Each analyst can edit or clear their own decisions. Open **Flagged weeks → Export reviews** and save the CSV as `data/reviews.csv` to measure precision. Decisions persist in PostgreSQL across retraining. Export them before replacing a dataset through re-import or demo setup, which clears that dataset's reviews. The browser includes the run timestamp on evidence, contribution and review requests to prevent mixing versions after retraining.

Provide `data/reviews.csv` with columns `dataset,week,anomaly`. Supply one row per reviewed dataset and numeric week ID, with 1 for an analyst-confirmed anomaly and 0 otherwise. Use the ID shown in product evidence. Do not treat the seeded drop as a human review.

```sh
docker compose exec app python -m app.cli evaluate --dataset demo --reviews /data/reviews.csv
```

Precision is confirmed flags divided by reviewed flags. Coverage is reviewed flags divided by all flags for that dataset's test period. Reviews outside the flagged set are ignored. With no reviewed flags precision is unavailable. With no flags coverage is also unavailable.

## Development and verification

For host development, stop the Compose app to free port 8011. Use Python 3.11, Node 22.13+ or 24, and the same local `.env`. In PowerShell run the following from the project directory.

```powershell
docker compose stop app
docker compose up -d --wait db
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m app.cli setup
npm ci
npm run build
python -m uvicorn app.main:app --host 127.0.0.1 --port 8011
```

For POSIX shells activate with `source .venv/bin/activate`. For a local PostgreSQL service instead of Compose, set `DATABASE_URL` to a SQLAlchemy `postgresql+psycopg://` URL pointing to a dedicated database. In a second terminal use `npm run dev` at [localhost:5173](http://localhost:5173) for Vite hot reload. It proxies `/api` to the Python server.

Run these checks against a running, seeded installation. The Python tests create, migrate and remove their own randomly named schema in PostgreSQL. They require schema creation rights. With Compose, use `docker compose exec app python -m pytest -q` in place of the host pytest command.

```sh
python -m pytest -q
python -m ruff check app migrations tests
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

For installed Chrome use `$env:BROWSER_CHANNEL='chrome'` in PowerShell before `npm run test:e2e` and skip the Chromium install. Playwright loads owner credentials from the local environment or `.env`. It exercises the same-origin build, checks refresh, week selection via chart and selector, evidence and logout, and saves desktop and mobile screenshots in `test-results/`.

## Measured synthetic run

The verified Compose run used PostgreSQL 16 and Python 3.11.18 on x86-64 Linux under Docker Desktop with WSL2. For the 12 CA_1 / FOODS demo products, rolling-1 trained through December 6, 2024 and validated through March 28, 2025. The validation threshold was 628.87 units. The March 29–July 18, 2025 holdout had 1,344 matched product-days.

| Forecast | Held-out MAE (units) | WAPE |
| --- | ---: | ---: |
| Seasonal lag 7 | 14.88 | 17.51% |
| Selected gradient boosting model | 11.15 | 13.12% |

Four weeks were flagged, including the seeded June 7–13 drop. No analyst labels were supplied, so review coverage was 0 of 4 and precision was unavailable. The authenticated breakdown for week 12075 measured 5.38 ms median and 7.08 ms p95 over 100 requests inside the app container.

## Measured M5 run

The CA_1 / FOODS scope from the Nixtla archive contains 1,437 products and 2,789,217 daily observations. Training ended April 18, 2014 and validation ended May 8, 2015. Both forecasts were measured on the same 546,060 product-days from May 9, 2015 through May 22, 2016. These are rolling forecasts on a chronological holdout inside the training CSV, so the results are independent of the official competition scoring protocol.

| Forecast | Held-out MAE (units) | WAPE |
| --- | ---: | ---: |
| Seasonal lag 7 | 1.621 | 79.90% |
| Selected gradient boosting model | 1.283 | 63.26% |

The largest complete-week absolute gap was 1,616.39 units, below the 1,691.64-unit threshold. No weeks were flagged and precision and review coverage were unavailable. The last week has only two days. Incomplete totals remain accessible in the selector and evidence, and are omitted from the connected chart lines. The same authenticated benchmark for week 11530 measured 47.31 ms median and 57.73 ms p95 over 100 requests in the Compose Linux environment described above.

The container used the offline build path because the default Docker build could not download dependencies. The M5 browser checks require the full CA_1 / FOODS run. Browser review tests simulate the save response to avoid creating analyst decisions in the live database. PostgreSQL tests verify saving, changing, clearing and separating reviews by account.

The completed local run passed all 16 pytest tests and eight Playwright flows in Chrome at desktop and mobile widths, along with TypeScript, ESLint, Ruff, the production build and migrations through revision 003. An independent check summed 1,107,639 units directly from the source CSV across all 55 evaluation weeks. Every week matched the dashboard actuals, the expected values matched the stored forecasts, and contributions including Other reconciled to within 0.000001 units.

## Operating limits

Use HTTPS and set `PRODUCTION=true` and an exact HTTPS `APP_ORIGIN` before any production deployment. Production disables the development origin and enables Secure cookies. Sessions expire after eight hours. Passwords use Argon2id. The database holds token digests only. The basic eight-attempt-per-minute IP throttle is per process and resets after a successful login. This release assumes a single API worker and trusted local operators. All accounts can read all scopes. Use shared throttling and review proxy settings before scaling.

Full M5 ingestion scans large CSVs and training materializes the selected scope in memory. Budget disk for indexed daily facts and allow time for transactional imports. Event presence does not capture event type or regional relevance. A large change can affect subsequent rolling expectations. Neither the flags nor signed contributions establish causation. A small validation set can produce unstable thresholds. Synthetic performance is specific to this demo.
