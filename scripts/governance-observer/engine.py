"""Fixture-only observation, deterministic verification and required-action state."""
import os
from pathlib import Path
import re
import subprocess

from store import Store, canonical, digest, load_json

HERE = Path(__file__).resolve().parent
SAFE_INTEGER = 2**53 - 1
ID = re.compile(r"[a-zA-Z0-9_.:-]{1,100}", re.ASCII)


def integer(value):
    return type(value) is int and 0 <= value <= SAFE_INTEGER


def safe_json(value, depth=0):
    """Avoid Python/JavaScript numeric canonicalization ambiguity."""
    if depth > 20:
        raise ValueError("JSON nesting limit")
    if value is None or type(value) in (str, bool):
        return
    if type(value) is int and abs(value) <= SAFE_INTEGER:
        return
    if isinstance(value, list):
        for item in value:
            safe_json(item, depth + 1)
        return
    if isinstance(value, dict) and all(isinstance(key, str) for key in value):
        for item in value.values():
            safe_json(item, depth + 1)
        return
    raise ValueError("Only safe integer JSON numbers are supported")


def crypto(request):
    encoded = canonical(request)
    if len(encoded.encode()) > 2 * 1024 * 1024:
        raise ValueError("Crypto request exceeds limit")
    result = subprocess.run(
        ["node", str(HERE / "crypto.mjs")], input=encoded, text=True,
        capture_output=True, timeout=10, check=True,
        env={"PATH": os.environ.get("PATH", "/usr/bin:/bin")},
    )
    return load_json(result.stdout)


def validate_registry(registry):
    if (not isinstance(registry, dict) or set(registry) != {"schema", "sources"} or
            registry["schema"] != "gp-observer-fixture-registry-v1" or
            not isinstance(registry["sources"], list) or not 1 <= len(registry["sources"]) <= 50):
        raise ValueError("Explicit fixture registry required")
    found = {}
    fields = {"owner", "source", "keyId", "publicKey", "policyVersion", "freshnessSeconds", "terminalSeconds"}
    for source in registry["sources"]:
        if not isinstance(source, dict) or set(source) != fields:
            raise ValueError("Invalid source configuration")
        if not all(isinstance(source[k], str) and ID.fullmatch(source[k])
                   for k in ("owner", "source", "keyId", "policyVersion")):
            raise ValueError("Invalid source identity")
        if not isinstance(source["publicKey"], str) or not 32 <= len(source["publicKey"]) <= 2048:
            raise ValueError("Invalid pinned public key")
        if not all(integer(source[k]) and 1 <= source[k] <= 86400
                   for k in ("freshnessSeconds", "terminalSeconds")):
            raise ValueError("Invalid evidence deadline")
        key = (source["owner"], source["source"])
        if key in found:
            raise ValueError("Duplicate source")
        found[key] = dict(source)
    return found


class Observer:
    def __init__(self, filename, registry, fault_hook=None):
        self.sources = validate_registry(registry)
        self.store = Store(filename, registry)
        self.db = self.store.db
        self.fault_hook = fault_hook

    def close(self):
        self.store.close()

    def _source(self, owner, source):
        if (owner, source) not in self.sources:
            raise ValueError("Owner/source not registered")
        return self.sources[owner, source]

    def ingest(self, batch, now):
        if not integer(now):
            raise ValueError("Invalid observation time")
        fields = {"schema", "owner", "source", "after", "cursor", "receipts"}
        if not isinstance(batch, dict) or set(batch) != fields or batch["schema"] != "gp-observer-fixture-batch-v1":
            raise ValueError("Fixture batch required")
        source = self._source(batch["owner"], batch["source"])
        receipts = batch["receipts"]
        safe_json(receipts)
        if (not isinstance(receipts, list) or not 1 <= len(receipts) <= 100 or
                not integer(batch["after"]) or not integer(batch["cursor"]) or
                batch["cursor"] != batch["after"] + len(receipts) or
                any(len(canonical(r).encode()) > 16384 for r in receipts)):
            raise ValueError("Invalid or oversized cursor batch")
        results = crypto({"op": "verify", "source": source, "receipts": receipts})
        owner, name = source["owner"], source["source"]

        def commit():
            state = self.db.execute("SELECT * FROM sources WHERE owner=? AND source=?", (owner, name)).fetchone()
            if state["cursor"] != batch["after"]:
                exact = batch["cursor"] <= state["cursor"]
                for index, result in enumerate(results, batch["after"] + 1):
                    prior = self.db.execute("SELECT hash FROM observations WHERE owner=? AND source=? AND position=?",
                                            (owner, name, index)).fetchone()
                    if not prior or prior[0] != result["hash"]:
                        exact = False
                if exact:
                    return {"status": "EXACT_REPLAY", "cursor": state["cursor"]}
                for index, (receipt, result) in enumerate(zip(receipts, results), batch["after"] + 1):
                    self.db.execute("INSERT OR IGNORE INTO conflicts VALUES (?,?,?,?,?)",
                                    (owner, name, index, result["hash"], canonical(receipt)))
                self.store.incident(owner, name, "TRANSPORT_CONFLICT", str(batch["after"]),
                                    [r["hash"] for r in results], now)
                return {"status": "CURSOR_CONFLICT", "cursor": state["cursor"]}
            for index, (receipt, result) in enumerate(zip(receipts, results), batch["after"] + 1):
                valid = result["valid"]
                self.db.execute("INSERT INTO observations VALUES (?,?,?,?,?,?,?,?,?)", (
                    owner, name, index, result["hash"], canonical(receipt),
                    "valid" if valid else "invalid", result.get("reason"),
                    result["body"]["seq"] if valid else None, "pending" if valid else "inadmissible",
                ))
                if not valid:
                    self.store.incident(owner, name, "INADMISSIBLE_EVIDENCE", result["hash"],
                                        [result["hash"]], now)
            self._reconcile(source, now)
            self.db.execute("UPDATE sources SET cursor=? WHERE owner=? AND source=?",
                            (batch["cursor"], owner, name))
            self.store.audit(now, {"type": "batch-retained", "owner": owner, "source": name,
                                  "after": batch["after"], "cursor": batch["cursor"],
                                  "evidence": [r["hash"] for r in results]})
            self._evaluate_source(source, now)
            if self.fault_hook:
                self.fault_hook()
            return {"status": "RETAINED", "cursor": batch["cursor"]}
        return self.store.transaction(commit)

    def _reconcile(self, source, now):
        owner, name = source["owner"], source["source"]
        while True:
            state = self.db.execute("SELECT * FROM sources WHERE owner=? AND source=?", (owner, name)).fetchone()
            rows = self.db.execute(
                "SELECT * FROM observations WHERE owner=? AND source=? AND chain='pending' "
                "AND seq<=? ORDER BY seq,position", (owner, name, state["last_seq"] + 1)).fetchall()
            if not rows:
                break
            row = rows[0]
            body = load_json(row["raw"])["body"]
            classification = "accepted"
            if row["seq"] <= state["last_seq"]:
                accepted = self.db.execute(
                    "SELECT hash FROM observations WHERE owner=? AND source=? AND seq=? AND chain='accepted'",
                    (owner, name, row["seq"])).fetchone()
                classification = "duplicate" if accepted and accepted[0] == row["hash"] else "fork"
            elif body["prevHash"] != state["last_hash"]:
                classification = "broken-link"
            if classification in ("fork", "broken-link"):
                self.store.incident(owner, name, "CHAIN_CONFLICT", row["hash"], [row["hash"]], now)
            self.db.execute("UPDATE observations SET chain=? WHERE owner=? AND source=? AND position=?",
                            (classification, owner, name, row["position"]))
            if classification == "accepted":
                self.db.execute("UPDATE sources SET last_seq=?,last_hash=? WHERE owner=? AND source=?",
                                (row["seq"], row["hash"], owner, name))
                self._apply(source, body, row["hash"], now)

    def _apply(self, source, body, receipt_hash, now):
        owner, name = source["owner"], source["source"]
        if body["issuedAt"] > now + 30:
            self.store.incident(owner, name, "FUTURE_TIMESTAMP", receipt_hash, [receipt_hash], now)
            return
        self.db.execute("UPDATE sources SET last_issued=MAX(COALESCE(last_issued,0),?),last_received=? "
                        "WHERE owner=? AND source=?", (body["issuedAt"], now, owner, name))
        if body["policyVersion"] != source["policyVersion"]:
            self.store.incident(owner, name, "POLICY_MISMATCH", body["actionId"], [receipt_hash], now)
            return
        if body["event"] == "policy-ack":
            self.db.execute("UPDATE sources SET policy_ack=? WHERE owner=? AND source=?",
                            (body["policyVersion"], owner, name))
            return
        key = (owner, name, body["actionId"])
        action = self.db.execute("SELECT * FROM actions WHERE owner=? AND source=? AND action_id=?", key).fetchone()
        if body["event"] == "started":
            if action:
                self.store.incident(owner, name, "ACTION_CONFLICT", body["actionId"], [receipt_hash], now)
            else:
                self.db.execute("INSERT INTO actions VALUES (?,?,?,?,?,?,?,?)",
                                (*key, body["issuedAt"], body["issuedAt"] + source["terminalSeconds"],
                                 None, None, receipt_hash))
        else:
            if action and action["terminal"]:
                self.store.incident(owner, name, "ACTION_CONFLICT", body["actionId"], [receipt_hash], now)
                return
            if not action:
                self.store.incident(owner, name, "MISSING_START", body["actionId"], [receipt_hash], now)
                self.db.execute("INSERT INTO actions VALUES (?,?,?,?,?,?,?,?)",
                                (*key, None, None, body["event"], receipt_hash, None))
            else:
                if body["issuedAt"] < action["started"]:
                    self.store.incident(owner, name, "EVENT_TIME_ORDER", body["actionId"], [receipt_hash], now)
                    return
                self.db.execute("UPDATE actions SET terminal=?,terminal_hash=? "
                                "WHERE owner=? AND source=? AND action_id=?",
                                (body["event"], receipt_hash, *key))
                if body["issuedAt"] > action["deadline"]:
                    self.store.incident(owner, name, "LATE_TERMINAL", body["actionId"], [receipt_hash], now)
            self.store.resolve(owner, name, "TERMINAL_OVERDUE", body["actionId"], now,
                               {"terminalReceipt": receipt_hash, "effectVerified": False})
            if body["event"] != "completed":
                self.store.incident(owner, name, "TERMINAL_OUTCOME_REVIEW", body["actionId"],
                                    [receipt_hash], now)

    def _evaluate_source(self, source, now):
        owner, name = source["owner"], source["source"]
        state = self.db.execute("SELECT * FROM sources WHERE owner=? AND source=?", (owner, name)).fetchone()
        conditions = {
            "NO_EVIDENCE": state["last_issued"] is None,
            "SOURCE_STALE": state["last_issued"] is not None and now - state["last_issued"] > source["freshnessSeconds"],
            "POLICY_ACK_MISSING": state["policy_ack"] != source["policyVersion"],
            "CHAIN_GAP": self.db.execute("SELECT 1 FROM observations WHERE owner=? AND source=? "
                                        "AND chain='pending' LIMIT 1", (owner, name)).fetchone() is not None,
        }
        for kind, active in conditions.items():
            if active:
                self.store.incident(owner, name, kind, "source", [state["last_hash"]], now)
            else:
                self.store.resolve(owner, name, kind, "source", now,
                                   {"head": state["last_hash"], "seq": state["last_seq"]})
        for action in self.db.execute(
                "SELECT * FROM actions WHERE owner=? AND source=? AND terminal IS NULL AND deadline<?",
                (owner, name, now)).fetchall():
            self.store.incident(owner, name, "TERMINAL_OVERDUE", action["action_id"], [action["started_hash"]], now)

    def report(self, owner, now):
        if not integer(now) or not any(key[0] == owner for key in self.sources):
            raise ValueError("Registered owner and valid report time required")

        def snapshot():
            for (source_owner, _), source in self.sources.items():
                if source_owner == owner:
                    self._evaluate_source(source, now)
            sources = []
            for row in self.db.execute("SELECT * FROM sources WHERE owner=? ORDER BY source", (owner,)):
                source = self.sources[owner, row["source"]]
                age = None if row["last_issued"] is None else max(0, now - row["last_issued"])
                invalid = self.db.execute(
                    "SELECT 1 FROM observations WHERE owner=? AND source=? AND "
                    "(crypto='invalid' OR chain IN ('fork','broken-link')) LIMIT 1",
                    (owner, row["source"])).fetchone()
                pending = self.db.execute(
                    "SELECT 1 FROM observations WHERE owner=? AND source=? AND chain='pending' LIMIT 1",
                    (owner, row["source"])).fetchone()
                sources.append({**dict(row), "collection": "NO_EVIDENCE" if age is None else
                                "STALE" if age > source["freshnessSeconds"] else "CURRENT",
                                "integrity": "INVALID" if invalid else "INCOMPLETE" if pending else
                                "VALID_WITHIN_FIXTURE_SCOPE" if row["last_seq"] else "NOT_CHECKED",
                                "coverage": "FIXTURE_ONLY_NOT_LIVE_QUALIFIED",
                                "delivery": "NOT_IMPLEMENTED", "effectVerification": "NOT_IMPLEMENTED"})
            incidents = [dict(row) for row in self.db.execute(
                "SELECT * FROM incidents WHERE owner=? ORDER BY source,kind,subject", (owner,))]
            for item in incidents:
                item["evidence"] = load_json(item["evidence"])
                item["approvalRequiredForCorrection"] = True
            self.store.verify_audit()
            return {"schema": "gp-observer-fixture-report-v1", "owner": owner, "observedAt": now,
                    "authority": "OBSERVE_ONLY_NO_DISPATCH", "sources": sources, "incidents": incidents,
                    "auditScope": "Local checksum chain; no signature or external anchor",
                    "localAudit": {"checksumVerified": True, "externallyAnchored": False},
                    "status": "ACTION_NEEDED" if any(i["status"] != "RESOLVED" for i in incidents)
                    else "FIXTURE_CHECKS_PASS_NOT_LIVE_QUALIFIED",
                    "liveConnections": 0}
        return self.store.transaction(snapshot)

    def acknowledge(self, owner, source, kind, subject, now):
        self._source(owner, source)
        if not integer(now):
            raise ValueError("Invalid observation time")

        def operation():
            row = self.db.execute("SELECT status FROM incidents WHERE owner=? AND source=? AND kind=? AND subject=?",
                                  (owner, source, kind, subject)).fetchone()
            if not row or row[0] == "RESOLVED":
                raise ValueError("Open incident required")
            self.db.execute("UPDATE incidents SET status='ACKNOWLEDGED',last_seen=? "
                            "WHERE owner=? AND source=? AND kind=? AND subject=?",
                            (now, owner, source, kind, subject))
            self.store.audit(now, {"type": "incident-acknowledged", "owner": owner, "source": source,
                                  "kind": kind, "subject": subject, "localFixtureOperator": True})
        self.store.transaction(operation)
