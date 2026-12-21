"""SQLite persistence for the local service. Workspace bodies are encrypted by the browser."""
import base64
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path


class Problem(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def envelope(obj):
    if (not isinstance(obj, dict) or set(obj) != {"salt", "iv", "value", "v"}
            or type(obj["v"]) is not int or obj["v"] != 1):
        raise Problem(400, "Invalid encrypted workspace.")
    for key, low, high in (("salt", 16, 16), ("iv", 12, 12), ("value", 17, 3*1024*1024)):
        try:
            size = len(base64.b64decode(obj[key], validate=True)) if isinstance(obj[key], str) else 0
        except (ValueError, TypeError):
            size = 0
        if not low <= size <= high:
            raise Problem(400, "Invalid encrypted workspace.")
    return json.dumps(obj, separators=(",", ":"))


def digest(token):
    return hashlib.sha256(token.encode()).digest()


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)


class Store:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.db() as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS accounts (
                    id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL,
                    salt BLOB NOT NULL, verifier BLOB NOT NULL,
                    vault TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    hash BLOB PRIMARY KEY, owner INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
                    expires INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS watches (
                    owner INTEGER REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL,
                    token TEXT NOT NULL, checked TEXT, verified TEXT, enabled INTEGER DEFAULT 0,
                    due INTEGER DEFAULT 0, error TEXT, history TEXT DEFAULT '[]',
                    PRIMARY KEY(owner, domain)
                );
                CREATE INDEX IF NOT EXISTS scheduled ON watches(enabled, due);
            """)

    @contextmanager
    def db(self, write=False):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        try:
            db.execute("PRAGMA foreign_keys=ON")
            with db:
                if write:
                    db.execute("BEGIN IMMEDIATE")
                yield db
        finally:
            db.close()

    def authenticate(self, data, create):
        email, password = data.get("email"), data.get("password")
        if not isinstance(email, str) or len(email) > 160 or not re.fullmatch(r"[^@\s]+@[^@\s]+", email):
            raise Problem(400, "Enter a valid email.")
        email = email.strip().lower()
        if not isinstance(password, str) or not 12 <= len(password) <= 256:
            raise Problem(400, "Use a password with 12 to 256 characters.")
        if create:
            payload = envelope(data.get("vault"))
            salt = secrets.token_bytes(16)
        else:
            with self.db() as db:
                row = db.execute("SELECT salt,verifier FROM accounts WHERE email=?", (email,)).fetchone()
            salt = row["salt"] if row else secrets.token_bytes(16)
        verifier = password_hash(password, salt)
        if not create and (not row or not hmac.compare_digest(row["verifier"], verifier)):
            raise Problem(401, "Check your email, password and account location.")
        now = int(time.time())
        token = secrets.token_urlsafe(32)
        with self.db(True) as db:
            if create:
                try:
                    db.execute("INSERT INTO accounts(email,salt,verifier,vault) VALUES(?,?,?,?)",
                               (email, salt, verifier, payload))
                except sqlite3.IntegrityError:
                    raise Problem(409, "That account already exists. Try signing in.")
            account = db.execute("SELECT id,vault,revision FROM accounts WHERE email=?", (email,)).fetchone()
            db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
            db.execute("INSERT INTO sessions VALUES(?,?,?)", (digest(token), account["id"], now+28800))
            return dict(token=token, revision=account["revision"], vault=json.loads(account["vault"]),
                        watches=self.watches(db, account["id"]))

    def owner(self, token):
        with self.db() as db:
            row = db.execute("SELECT owner FROM sessions WHERE hash=? AND expires>?",
                             (digest(token), time.time())).fetchone()
        if not row:
            raise Problem(401, "Session expired. Sign in again.")
        return row["owner"]

    def logout(self, token):
        with self.db(True) as db:
            db.execute("DELETE FROM sessions WHERE hash=?", (digest(token),))

    @staticmethod
    def watches(db, owner):
        return {r["domain"]: dict(token=r["token"], verified=r["verified"],
                    verificationChecked=r["checked"], monitor=bool(r["enabled"]),
                    history=json.loads(r["history"]), error=r["error"])
                for r in db.execute("SELECT * FROM watches WHERE owner=?", (owner,))}

    def status(self, owner):
        with self.db() as db:
            db.execute("BEGIN")
            revision = db.execute("SELECT revision FROM accounts WHERE id=?", (owner,)).fetchone()[0]
            return dict(revision=revision, watches=self.watches(db, owner))

    def save(self, owner, data):
        payload = envelope(data.get("vault"))
        rev = data.get("revision")
        if type(rev) is not int or not 1 <= rev < 2**63:
            raise Problem(400, "Missing workspace version.")
        with self.db(True) as db:
            old = db.execute("SELECT vault,revision FROM accounts WHERE id=?", (owner,)).fetchone()
            if old["revision"] != rev:
                raise Problem(409, "Workspace changed in another tab. Sign in again.")
            before = json.loads(old["vault"])
            if data["vault"]["salt"] != before["salt"] or data["vault"]["iv"] == before["iv"]:
                raise Problem(400, "Invalid workspace encryption parameters.")
            if "remove" in data:
                if not isinstance(data["remove"], str):
                    raise Problem(400, "Invalid domain.")
                db.execute("DELETE FROM watches WHERE owner=? AND domain=?", (owner, data["remove"]))
            db.execute("UPDATE accounts SET vault=?, revision=revision+1 WHERE id=?", (payload, owner))
        return {"revision": rev+1}

    def challenge(self, owner, domain, revision):
        if type(revision) is not int:
            raise Problem(400, "Missing workspace version.")
        with self.db(True) as db:
            if db.execute("SELECT revision FROM accounts WHERE id=?", (owner,)).fetchone()[0] != revision:
                raise Problem(409, "Workspace changed in another tab. Sign in again.")
            key = (owner, domain)
            row = db.execute("SELECT token FROM watches WHERE owner=? AND domain=?", key).fetchone()
            if row:
                return {"token": row["token"]}
            if db.execute("SELECT count(*) FROM watches WHERE owner=?", (owner,)).fetchone()[0] >= 100:
                raise Problem(409, "This account already has 100 DNS challenges.")
            token = "guardian-" + secrets.token_hex(20)
            db.execute("INSERT INTO watches(owner,domain,token) VALUES(?,?,?)", (*key, token))
            return {"token": token}
