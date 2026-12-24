import hashlib
import os
import re
import secrets
from collections import defaultdict, deque
from datetime import timedelta
from threading import Lock
from time import monotonic

from argon2 import PasswordHasher, Type
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, SecretStr
from sqlalchemy import text

from .db import engine, now

router = APIRouter()
hasher = PasswordHasher(type=Type.ID)
dummy_hash = hasher.hash(secrets.token_urlsafe())
cookie = "sci_session"
attempts = defaultdict(deque)
lock = Lock()


def normalize(email):
    value = email.strip().lower()
    if len(value) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise ValueError("Enter a valid email address.")
    return value


def create_owner(email, password):
    email = normalize(email)
    if not 12 <= len(password) <= 512:
        raise ValueError("Use a password between 12 and 512 characters.")
    with engine.begin() as conn:
        result = conn.execute(
            text("""INSERT INTO accounts(email,password_hash)
            VALUES (:email,:hash) ON CONFLICT(email) DO NOTHING"""),
            dict(email=email, hash=hasher.hash(password)),
        )
        return bool(result.rowcount)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current(request: Request):
    with engine.connect() as conn:
        email = conn.scalar(
            text("""SELECT email FROM accounts a JOIN sessions s
            ON a.id=s.account_id WHERE digest=:digest AND expires_at>now()"""),
            dict(digest=digest(request.cookies.get(cookie, ""))),
        )
    if not email:
        raise HTTPException(401, "Please sign in again.")
    return email


class Credentials(BaseModel):
    email: str
    password: SecretStr


@router.post("/login")
def login(data: Credentials, request: Request, response: Response):
    ip = request.client.host if request.client else "local"
    with lock:
        recent = attempts[ip]
        stamp = monotonic()
        while recent and recent[0] < stamp - 60:
            recent.popleft()
        if len(recent) >= 8:
            raise HTTPException(429, "Too many attempts. Try again in one minute.")
        recent.append(stamp)
    try:
        email = normalize(data.email)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    password = data.password.get_secret_value()
    with engine.begin() as conn:
        account = conn.execute(
            text("SELECT id,password_hash FROM accounts WHERE email=:email"),
            dict(email=email),
        ).first()
        try:
            valid = len(password) <= 512 and hasher.verify(
                account.password_hash if account else dummy_hash, password
            )
        except VerifyMismatchError:
            valid = False
        if not account or not valid:
            raise HTTPException(401, "Invalid email or password.")
        token = secrets.token_urlsafe(32)
        stamp_utc = now()
        conn.execute(
            text("DELETE FROM sessions WHERE expires_at<=now() OR digest=:old"),
            dict(old=digest(request.cookies.get(cookie, ""))),
        )
        conn.execute(
            text("INSERT INTO sessions VALUES (:digest,:id,:expires)"),
            dict(
                digest=digest(token),
                id=account.id,
                expires=stamp_utc + timedelta(hours=8),
            ),
        )
        conn.execute(
            text("UPDATE accounts SET last_login_at=:stamp WHERE id=:id"),
            dict(id=account.id, stamp=stamp_utc),
        )
    with lock:
        attempts[ip].clear()
    response.set_cookie(
        cookie,
        token,
        httponly=True,
        samesite="lax",
        max_age=28800,
        secure=os.getenv("PRODUCTION", "false").lower() == "true",
    )
    return {"email": email}


@router.get("/session")
def session(email: str = Depends(current)):
    return {"email": email}


@router.post("/logout")
def logout(request: Request, response: Response):
    with engine.begin() as conn:
        conn.execute(
            text("DELETE FROM sessions WHERE digest=:d"),
            dict(d=digest(request.cookies.get(cookie, ""))),
        )
    response.delete_cookie(
        cookie,
        httponly=True,
        samesite="lax",
        secure=os.getenv("PRODUCTION", "false").lower() == "true",
    )
    return {"ok": True}
