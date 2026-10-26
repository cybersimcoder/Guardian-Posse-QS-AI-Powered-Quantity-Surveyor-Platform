"""Dedicated local fixture state. Never connects to the platform database."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3

APP_ID = 0x47504F42


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def no_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def load_json(text):
    return json.loads(text, object_pairs_hook=no_duplicate_keys,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Invalid JSON constant")))


class Store:
    def __init__(self, filename, registry):
        path = Path(filename)
        if path.is_symlink():
            raise ValueError("State symlinks are not permitted")
        path.parent.mkdir(parents=True, exist_ok=True)
        created = False
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            created = True
        except FileExistsError:
            pass
        self.db = sqlite3.connect(path, timeout=5, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        try:
            if not created and self.db.execute("PRAGMA application_id").fetchone()[0] != APP_ID:
                raise ValueError("Refusing unrelated or uninitialized state database")
            if not created:
                row = self.db.execute("SELECT value FROM metadata WHERE key='registry_hash'").fetchone()
                if not row or row[0] != digest(registry):
                    raise ValueError("Registry changed; explicit trust migration is required")
                self.verify_audit()
            self.db.execute("PRAGMA journal_mode=WAL")
            self.db.execute("PRAGMA synchronous=FULL")
            if created:
                self.db.executescript(f"""
                    BEGIN IMMEDIATE;
                    PRAGMA application_id={APP_ID};
                    CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                    CREATE TABLE sources (
                      owner TEXT, source TEXT, cursor INTEGER NOT NULL DEFAULT 0,
                      last_seq INTEGER NOT NULL DEFAULT 0, last_hash TEXT NOT NULL,
                      last_issued INTEGER, last_received INTEGER, policy_ack TEXT,
                      PRIMARY KEY(owner,source));
                    CREATE TABLE observations (
                      owner TEXT, source TEXT, position INTEGER, hash TEXT, raw TEXT,
                      crypto TEXT, reason TEXT, seq INTEGER, chain TEXT,
                      PRIMARY KEY(owner,source,position));
                    CREATE INDEX pending ON observations(owner,source,chain,seq);
                    CREATE TABLE conflicts (
                      owner TEXT, source TEXT, position INTEGER, hash TEXT, raw TEXT,
                      PRIMARY KEY(owner,source,position,hash));
                    CREATE TABLE actions (
                      owner TEXT, source TEXT, action_id TEXT, started INTEGER,
                      deadline INTEGER, terminal TEXT, terminal_hash TEXT, started_hash TEXT,
                      PRIMARY KEY(owner,source,action_id));
                    CREATE TABLE incidents (
                      owner TEXT, source TEXT, kind TEXT, subject TEXT, status TEXT,
                      first_seen INTEGER, last_seen INTEGER, evidence TEXT,
                      PRIMARY KEY(owner,source,kind,subject));
                    CREATE TABLE audit (
                      id INTEGER PRIMARY KEY, at INTEGER, event TEXT,
                      prior_hash TEXT, hash TEXT);
                """)
                self.db.execute("INSERT INTO metadata VALUES ('registry_hash',?)", (digest(registry),))
                for source in registry["sources"]:
                    self.db.execute("INSERT INTO sources(owner,source,last_hash) VALUES (?,?,?)",
                                    (source["owner"], source["source"], "0" * 64))
                self.db.execute("COMMIT")
        except BaseException:
            self.db.close()
            raise

    def close(self):
        self.db.close()

    def verify_audit(self):
        previous = "0" * 64
        count = 0
        for row in self.db.execute("SELECT * FROM audit ORDER BY id"):
            count += 1
            event = load_json(row["event"])
            expected = digest({"at": row["at"], "event": event, "priorHash": previous})
            if row["id"] != count or row["prior_hash"] != previous or row["hash"] != expected:
                raise ValueError("Local audit checksum mismatch")
            previous = row["hash"]
        return {"records": count, "head": previous, "externallyAnchored": False}

    def audit(self, now, event):
        row = self.db.execute("SELECT hash FROM audit ORDER BY id DESC LIMIT 1").fetchone()
        prior = row[0] if row else "0" * 64
        value = {"at": now, "event": event, "priorHash": prior}
        self.db.execute("INSERT INTO audit(at,event,prior_hash,hash) VALUES (?,?,?,?)",
                        (now, canonical(event), prior, digest(value)))

    def incident(self, owner, source, kind, subject, evidence, now):
        key = (owner, source, kind, subject)
        row = self.db.execute("SELECT * FROM incidents WHERE owner=? AND source=? AND kind=? AND subject=?", key).fetchone()
        refs = sorted(set((load_json(row["evidence"]) if row else []) + evidence))[-32:]
        status = row["status"] if row and row["status"] != "RESOLVED" else "OPEN"
        if not row:
            self.db.execute("INSERT INTO incidents VALUES (?,?,?,?,?,?,?,?)",
                            (*key, status, now, now, canonical(refs)))
        else:
            self.db.execute("UPDATE incidents SET status=?,last_seen=?,evidence=? "
                            "WHERE owner=? AND source=? AND kind=? AND subject=?",
                            (status, now, canonical(refs), *key))
        if not row or row["status"] == "RESOLVED":
            self.audit(now, {"type": "incident-opened", "owner": owner, "source": source,
                             "kind": kind, "subject": subject, "evidence": refs})

    def resolve(self, owner, source, kind, subject, now, basis):
        args = (owner, source, kind, subject)
        row = self.db.execute("SELECT status FROM incidents WHERE owner=? AND source=? AND kind=? AND subject=?", args).fetchone()
        if row and row[0] != "RESOLVED":
            self.db.execute("UPDATE incidents SET status='RESOLVED',last_seen=? "
                            "WHERE owner=? AND source=? AND kind=? AND subject=?", (now, *args))
            self.audit(now, {"type": "incident-resolved", "owner": owner, "source": source,
                             "kind": kind, "subject": subject, "basis": basis})

    def transaction(self, operation):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            result = operation()
            self.db.execute("COMMIT")
            return result
        except BaseException:
            if self.db.in_transaction:
                self.db.execute("ROLLBACK")
            raise
