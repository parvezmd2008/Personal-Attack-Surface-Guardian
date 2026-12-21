"""Opt-in DNS checks. No network requests run inside database transactions."""
import json
import logging
import time
from datetime import datetime, timezone

from .storage import Problem


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class Monitor:
    def __init__(self, store, lookup):
        self.store = store
        self.lookup = lookup

    def answer(self, name, kind):
        data = self.lookup(name, kind)
        if data.get("TC") or data.get("Status") not in (0, 3):
            raise Problem(502, "DNS answer incomplete. Try again later.")
        records = data.get("Answer", [])
        if not isinstance(records, list) or any(
            not isinstance(r, dict) or not isinstance(r.get("name"), str)
            or not isinstance(r.get("data"), str) for r in records
        ):
            raise Problem(502, "Invalid DNS answer.")
        return data["Status"], records

    def proof(self, domain, token):
        name = "_guardian." + domain
        status, answers = self.answer(name, "TXT")
        return status == 0 and any(
            r.get("type") == 16 and r["name"].lower().rstrip(".") == name
            and r["data"] in (token, '"' + token + '"') for r in answers
        )

    def snapshot(self, domain):
        statuses, records = set(), set()
        for kind, code in (("A", 1), ("AAAA", 28), ("MX", 15), ("NS", 2)):
            status, answers = self.answer(domain, kind)
            statuses.add(status)
            for r in answers:
                if r.get("type") in (code, 5):
                    label = "CNAME" if r["type"] == 5 else kind
                    records.add(f'{r["name"].lower()} {label} {r["data"].lower()}')
        if len(statuses) != 1 or len(records) > 256 or sum(map(len, records)) > 16384:
            raise Problem(502, "DNS results are inconsistent or too large.")
        return dict(records=sorted(records), checked=timestamp(),
                    state="Domain does not resolve" if 3 in statuses else "Domain resolves")

    def update(self, owner, domain, action, lease=None, revision=None):
        key = owner, domain
        def check_revision(db):
            if action != "scheduled":
                if type(revision) is not int:
                    raise Problem(400, "Missing workspace version.")
                if db.execute("SELECT revision FROM accounts WHERE id=?", (owner,)).fetchone()[0] != revision:
                    raise Problem(409, "Workspace changed in another tab. Sign in again.")
        with self.store.db() as db:
            check_revision(db)
            row = db.execute("SELECT * FROM watches WHERE owner=? AND domain=?", key).fetchone()
        if not row:
            raise Problem(404, "Generate a TXT record first.")
        if action == "pause":
            with self.store.db(True) as db:
                check_revision(db)
                db.execute("UPDATE watches SET enabled=0,due=0,error=NULL WHERE owner=? AND domain=?", key)
            return
        if action in ("start", "check") and not row["verified"]:
            raise Problem(409, "Verify ownership first.")
        found = self.proof(domain, row["token"])
        checked = timestamp()
        snap = self.snapshot(domain) if found and action in ("check", "scheduled") else None
        with self.store.db(True) as db:
            check_revision(db)
            current = db.execute("SELECT * FROM watches WHERE owner=? AND domain=?", key).fetchone()
            if not current or current["token"] != row["token"]:
                raise Problem(409, "Domain changed during the check.")
            if lease is not None and (not current["enabled"] or current["due"] != lease):
                return
            if current["checked"] and current["checked"] > checked:
                return
            history = json.loads(current["history"])
            if snap:
                history = [snap, *history][:10]
            enabled = found and (action == "start" or current["enabled"])
            due = int(time.time()) + 900 if snap else current["due"]
            if action == "start" and not current["enabled"]:
                due = 0
            db.execute("""UPDATE watches SET checked=?,verified=?,enabled=?,due=?,history=?,error=?
                          WHERE owner=? AND domain=?""",
                       (checked, checked if found else None, int(enabled), due, json.dumps(history),
                        None if found else "TXT record missing. Checks paused.", *key))

    def run_one(self):
        now = int(time.time())
        with self.store.db(True) as db:
            row = db.execute("""SELECT owner,domain,token FROM watches
                                WHERE enabled=1 AND due<=? ORDER BY due LIMIT 1""", (now,)).fetchone()
            if not row:
                return False
            key = row["owner"], row["domain"]
            lease = now + 120
            db.execute("UPDATE watches SET due=? WHERE owner=? AND domain=?", (lease, *key))
        try:
            self.update(*key, "scheduled", lease)
        except Problem:
            with self.store.db(True) as db:
                db.execute("""UPDATE watches SET error=?,due=?
                              WHERE owner=? AND domain=? AND token=? AND enabled=1 AND due=?""",
                           ("DNS unavailable. Retrying in 5 minutes.", now+300, *key, row["token"], lease))
        return True

    def run(self, stop):
        while not stop.is_set():
            try:
                wait = 1 if self.run_one() else 20
            except Exception:
                logging.exception("Scheduled check interrupted")
                wait = 30
            stop.wait(wait)
