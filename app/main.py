import os

from fastapi import FastAPI, Depends, HTTPException, Request, Query
from fastapi.responses import JSONResponse, FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from sqlalchemy import text

from .db import engine, ROOT
from .auth import router, current

app = FastAPI(
    title="Sales Change Intelligence", docs_url=None, redoc_url=None, openapi_url=None
)
origin = os.getenv("APP_ORIGIN", "http://localhost:8011")
origins = {origin}
if os.getenv("PRODUCTION", "false").lower() != "true":
    origins.add(os.getenv("VITE_ORIGIN", "http://localhost:5173"))


@app.middleware("http")
async def protect(request: Request, call_next):
    if (
        request.method not in {"GET", "HEAD", "OPTIONS"}
        and request.headers.get("origin") not in origins
    ):
        return JSONResponse({"detail": "Request origin is not allowed."}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse({"detail": "Check the supplied fields and try again."}, 422)


app.include_router(router, prefix="/api")


@app.get("/api/datasets", dependencies=[Depends(current)])
def datasets():
    with engine.connect() as conn:
        return (
            conn.execute(
                text("""SELECT id,store,category,synthetic,version,selected,
            COALESCE(weeks,'[]') weeks,trained_at,
            CASE WHEN version IS NOT NULL THEN 'ready'
                 WHEN (SELECT count(DISTINCT week) FROM days WHERE dataset=datasets.id)<15
                 THEN 'insufficient_history'
                 WHEN insufficient_coverage THEN 'insufficient_coverage'
                 ELSE 'untrained' END AS status
            FROM datasets LEFT JOIN runs ON id=dataset
            ORDER BY synthetic DESC,id""")
            )
            .mappings()
            .all()
        )


def check_week(conn, params):
    found = conn.scalar(
        text("""SELECT 1 FROM days d JOIN runs r ON r.dataset=d.dataset
        WHERE d.dataset=:key AND d.week=:week AND d.day>r.validation_end LIMIT 1"""),
        params,
    )
    if not found:
        raise HTTPException(
            404, "Week unavailable. Refresh to load the latest analysis."
        )


@app.get("/api/breakdown", dependencies=[Depends(current)])
def breakdown(key: str, week: int, limit: int = Query(6, ge=1, le=10000)):
    params = dict(key=key, week=week)
    with engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
        check_week(conn, params)
        rows = (
            conn.execute(
                text("""SELECT p.item,p.title,sum(s.units-f.expected) AS gap
            FROM days d JOIN forecasts f USING(dataset,day)
            JOIN sales s USING(dataset,day,item) JOIN products p USING(dataset,item)
            WHERE d.dataset=:key AND d.week=:week
            GROUP BY p.item,p.title ORDER BY abs(sum(s.units-f.expected)) DESC,p.item"""),
                params,
            )
            .mappings()
            .all()
        )
    shown = list(rows[:limit])
    if len(rows) > limit:
        shown.append(
            dict(item=None, title="Other", gap=sum(r.gap for r in rows[limit:]))
        )
    return {"rows": shown, "count": len(rows)}


@app.get("/api/evidence", dependencies=[Depends(current)])
def evidence(key: str, week: int, item: str):
    params = dict(key=key, week=week, item=item)
    with engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
        check_week(conn, params)
        rows = (
            conn.execute(
                text("""SELECT d.day,d.d,d.week,d.events,p.source_id,
               s.units,f.expected,s.units-f.expected AS gap,pr.price,
               prev.week AS previous_week,old.price AS previous_price
            FROM days d JOIN sales s USING(dataset,day) JOIN products p USING(dataset,item)
            LEFT JOIN forecasts f USING(dataset,day,item)
            LEFT JOIN prices pr ON pr.dataset=s.dataset AND pr.item=s.item AND pr.week=d.week
            LEFT JOIN days prev ON prev.dataset=d.dataset AND prev.day=d.day-7
            LEFT JOIN prices old ON old.dataset=s.dataset AND old.item=s.item AND old.week=prev.week
            WHERE d.dataset=:key AND d.week=:week AND s.item=:item ORDER BY d.day"""),
                params,
            )
            .mappings()
            .all()
        )
    if not rows:
        raise HTTPException(404, "No evidence for this product.")
    r = rows[0]
    diff = (
        None
        if r.price is None or r.previous_price is None
        else r.price - r.previous_price
    )
    return dict(rows=rows, price_change=diff)


dist = ROOT / "dist"
if (dist / "assets").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"))


@app.get("/login")
def login_page():
    return FileResponse(dist / "index.html")


@app.get("/")
def dashboard(request: Request):
    try:
        current(request)
    except HTTPException:
        return RedirectResponse("/login")
    return FileResponse(dist / "index.html")
