"""Isolated synthetic binding model. No cloud, real receipt or host adapter."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import uuid

APP_ID = 0x47504246
ZERO = "0" * 64
PREFIX = "gp-observer-binding-fixture-"
BRIDGE = Path(__file__).with_name("binding-fixture-crypto.mjs")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def digest(value):
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def fixture_id(value):
    return isinstance(value, str) and re.fullmatch(r"fixture-[A-Za-z0-9._:-]{1,110}", value)


def integer(value):
    return type(value) is int and 0 <= value <= 9007199254740991


def hex_digest(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value)


def crypto(request):
    encoded = canonical(request) + "\n"
    require(len(encoded.encode()) <= 65536, "CRYPTO_INPUT_LIMIT")
    result = subprocess.run(["node", str(BRIDGE)], input=encoded,
                            text=True, capture_output=True, timeout=5, check=False)
    require(result.returncode == 0 and len(result.stdout) <= 65536, "CRYPTO_UNAVAILABLE")
    value = json.loads(result.stdout)
    require(not isinstance(value, dict), "CRYPTO_REJECTED")
    return value


class BindingModel:
    def __init__(self, filename, registry, *, fixture_only=False):
        require(fixture_only is True, "FIXTURE_ONLY_REQUIRED")
        names = {"schema", "nodeId", "keyId", "nodePublicKeyPem", "nodeFingerprintSha256",
                 "owners", "reviewerPublicKeyPem", "policyVersion", "deploymentId"}
        require(type(registry) is dict and set(registry) == names, "FIXTURE_REGISTRY")
        require(registry["schema"] == PREFIX + "registry-v1", "FIXTURE_REGISTRY")
        require(all(fixture_id(registry[n]) for n in
                    ("nodeId", "keyId", "policyVersion", "deploymentId")), "FIXTURE_IDENTIFIERS")
        require(type(registry["owners"]) is dict and 1 <= len(registry["owners"]) <= 4 and
                all(fixture_id(o) for o in registry["owners"]), "FIXTURE_OWNERS")
        keys = [registry["nodePublicKeyPem"], registry["reviewerPublicKeyPem"], *registry["owners"].values()]
        fingerprints = crypto({"op": "inspect", "keys": keys})
        require(len(set(fingerprints)) == len(keys) and fingerprints[0] ==
                registry["nodeFingerprintSha256"], "INDEPENDENT_FIXTURE_ROLES_REQUIRED")
        self.registry = json.loads(canonical(registry))
        self.registry_hash = digest(registry)
        path = Path(filename).absolute()
        require(not any(p.is_symlink() for p in [path, *path.parents]), "STATE_SYMLINK")
        created = False
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            os.close(fd)
            created = True
        except FileExistsError:
            require(path.is_file(), "STATE_FILE")
        self.db = sqlite3.connect(path, isolation_level=None, timeout=5)
        self.db.row_factory = sqlite3.Row
        try:
            if not created:
                require(self.db.execute("PRAGMA application_id").fetchone()[0] == APP_ID, "UNRELATED_STATE")
                require(self.db.execute("SELECT registry_hash FROM metadata").fetchone()[0] ==
                        self.registry_hash, "REGISTRY_CHANGED")
            self.db.execute("PRAGMA journal_mode=WAL")
            self.db.execute("PRAGMA synchronous=FULL")
            if created:
                self.db.executescript(f"""
                    BEGIN IMMEDIATE;
                    PRAGMA application_id={APP_ID};
                    CREATE TABLE metadata(registry_hash TEXT NOT NULL, last_now INTEGER NOT NULL);
                    CREATE TABLE challenges(id TEXT PRIMARY KEY, body TEXT NOT NULL, hash TEXT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'PENDING');
                    CREATE TABLE bindings(id TEXT PRIMARY KEY, node TEXT NOT NULL, epoch INTEGER NOT NULL,
                        active INTEGER NOT NULL, proofs TEXT NOT NULL, sequence INTEGER NOT NULL DEFAULT 0,
                        head TEXT NOT NULL, activated_at INTEGER NOT NULL, activation_nonce TEXT NOT NULL,
                        last_issued INTEGER NOT NULL);
                    CREATE UNIQUE INDEX one_active_source ON bindings(node) WHERE active=1;
                    CREATE TABLE events(binding_id TEXT, sequence INTEGER, envelope TEXT NOT NULL,
                        hash TEXT NOT NULL, PRIMARY KEY(binding_id,sequence));
                    CREATE TABLE revocations(id TEXT PRIMARY KEY, body TEXT NOT NULL, proofs TEXT NOT NULL);
                    COMMIT;
                """)
                self.db.execute("INSERT INTO metadata VALUES(?,0)", (self.registry_hash,))
        except Exception:
            self.db.close()
            raise

    def close(self):
        self.db.close()

    @contextlib.contextmanager
    def transaction(self, now):
        require(integer(now) and now <= 9007199254739991, "INVALID_CLOCK")
        self.db.execute("BEGIN IMMEDIATE")
        try:
            require(now >= self.db.execute("SELECT last_now FROM metadata").fetchone()[0], "CLOCK_ROLLBACK")
            yield
            self.db.execute("UPDATE metadata SET last_now=?", (now,))
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise

    def challenge(self, challenge_id):
        row = self.db.execute("SELECT * FROM challenges WHERE id=?", (challenge_id,)).fetchone()
        require(row is not None, "UNKNOWN_CHALLENGE")
        body = json.loads(row["body"])
        require(digest(body) == row["hash"] and canonical(body) == row["body"] and
                body["registryHash"] == self.registry_hash, "CHALLENGE_INTEGRITY")
        return body, row["status"]

    def issue(self, owner, now, ttl=120):
        require(owner in self.registry["owners"] and integer(ttl) and 1 <= ttl <= 300, "FIXTURE_AUTHORITY")
        with self.transaction(now):
            require(self.db.execute("SELECT count(*) FROM challenges").fetchone()[0] < 100, "FIXTURE_CAPACITY")
            epoch = self.db.execute("SELECT COALESCE(MAX(epoch),0)+1 FROM bindings").fetchone()[0]
            body = {
                "schema": PREFIX + "challenge-v1", "registryHash": self.registry_hash,
                "bindingId": "fixture-" + uuid.uuid4().hex, "ownerId": owner,
                "nodeId": self.registry["nodeId"], "keyId": self.registry["keyId"],
                "spkiSha256": self.registry["nodeFingerprintSha256"],
                "deploymentId": self.registry["deploymentId"], "policyVersion": self.registry["policyVersion"],
                "bindingEpoch": epoch, "nonce": os.urandom(32).hex(),
                "issuedAt": now, "expiresAt": now + ttl, "bindingExpiresAt": now + 600,
            }
            self.db.execute("INSERT INTO challenges(id,body,hash) VALUES(?,?,?)",
                            (body["bindingId"], canonical(body), digest(body)))
            return body

    def proofs(self, body, signatures, *, device=True):
        roles = ["owner", "reviewer", "device"] if device else ["owner", "reviewer"]
        require(type(signatures) is dict and set(signatures) == set(roles), "APPROVALS_REQUIRED")
        keys = {"owner": self.registry["owners"][body["ownerId"]],
                "reviewer": self.registry["reviewerPublicKeyPem"], "device": self.registry["nodePublicKeyPem"]}
        results = crypto({"op": "verify", "body": body, "proofs": [
            {"role": role, "pem": keys[role], "signature": signatures[role]} for role in roles]})
        require(results == [True] * len(roles), "INVALID_APPROVAL_OR_POSSESSION")

    def consume(self, challenge_id, signatures, now):
        with self.transaction(now):
            body, status = self.challenge(challenge_id)
            require(status == "PENDING", "CHALLENGE_NOT_PENDING")
            require(body["issuedAt"] <= now < body["expiresAt"], "CHALLENGE_EXPIRED")
            require(not self.db.execute("SELECT 1 FROM bindings WHERE active=1").fetchone(), "SOURCE_ALREADY_BOUND")
            epoch = self.db.execute("SELECT COALESCE(MAX(epoch),0)+1 FROM bindings").fetchone()[0]
            require(body["bindingEpoch"] == epoch, "STALE_BINDING_EPOCH")
            self.proofs(body, signatures)
            self.db.execute("""INSERT INTO bindings
                            (id,node,epoch,active,proofs,head,activated_at,activation_nonce,last_issued)
                            VALUES(?,?,?,1,?,?,?,?,?)""",
                            (challenge_id, body["nodeId"], epoch, canonical(signatures), ZERO,
                             now, os.urandom(32).hex(), now))
            self.db.execute("UPDATE challenges SET status='CONSUMED' WHERE id=?", (challenge_id,))
            return self.report(challenge_id)

    def revocation_body(self, challenge_id, now):
        body, _ = self.challenge(challenge_id)
        return {**body, "schema": PREFIX + "revocation-v1", "revokedAt": now}

    def revoke(self, challenge_id, signatures, now):
        with self.transaction(now):
            body, status = self.challenge(challenge_id)
            require(status in ("PENDING", "CONSUMED"), "ALREADY_REVOKED")
            revocation = self.revocation_body(challenge_id, now)
            self.proofs(revocation, signatures, device=False)
            self.db.execute("INSERT INTO revocations VALUES(?,?,?)",
                            (challenge_id, canonical(revocation), canonical(signatures)))
            self.db.execute("UPDATE challenges SET status='REVOKED' WHERE id=?", (challenge_id,))
            self.db.execute("UPDATE bindings SET active=0 WHERE id=?", (challenge_id,))

    def event_body(self, challenge_id, receipt_hash, now):
        body, _ = self.challenge(challenge_id)
        row = self.db.execute("SELECT * FROM bindings WHERE id=?", (challenge_id,)).fetchone()
        require(row is not None and hex_digest(receipt_hash), "BOUND_OBSERVATION_REQUIRED")
        return {
            "schema": PREFIX + "observation-v1", "registryHash": self.registry_hash,
            "bindingId": challenge_id, "ownerId": body["ownerId"], "nodeId": body["nodeId"],
            "keyId": body["keyId"], "spkiSha256": body["spkiSha256"],
            "deploymentId": body["deploymentId"], "policyVersion": body["policyVersion"],
            "bindingEpoch": body["bindingEpoch"], "sequence": row["sequence"] + 1,
            "activationNonce": row["activation_nonce"],
            "previousHash": row["head"], "issuedAt": now, "observedReceiptHash": receipt_hash,
        }

    def admit(self, envelope, now):
        require(type(envelope) is dict and set(envelope) == {"body", "signature"} and
                type(envelope["body"]) is dict, "FIXTURE_OBSERVATION_REQUIRED")
        body = envelope["body"]
        require(body.get("schema") == PREFIX + "observation-v1", "LEGACY_OR_REAL_FORMAT_REJECTED")
        with self.transaction(now):
            challenge_id = body.get("bindingId")
            challenge, status = self.challenge(challenge_id)
            row = self.db.execute("SELECT * FROM bindings WHERE id=?", (challenge_id,)).fetchone()
            require(row is not None and row["active"] == 1 and status == "CONSUMED", "BINDING_INACTIVE")
            require(now < challenge["bindingExpiresAt"], "BINDING_EXPIRED")
            require(integer(body.get("issuedAt")) and row["activated_at"] <= body["issuedAt"] <= now and
                    now - body["issuedAt"] <= 300, "EVENT_TIME")
            expected = self.event_body(challenge_id, body.get("observedReceiptHash"), body["issuedAt"])
            # Exact current-head replay is idempotent; older replay/forks are not.
            if body.get("sequence") == row["sequence"]:
                prior = self.db.execute("SELECT envelope FROM events WHERE binding_id=? AND sequence=?",
                                        (challenge_id, row["sequence"])).fetchone()
                require(prior is not None and prior[0] == canonical(envelope), "REPLAY_CONFLICT")
                return self.report(challenge_id)
            require(canonical(body) == canonical(expected), "EVENT_BINDING_OR_CHAIN")
            require(body["issuedAt"] >= row["last_issued"], "EVENT_TIME_ROLLBACK")
            require(row["sequence"] < 1000, "FIXTURE_CAPACITY")
            valid = crypto({"op": "verify", "body": body, "proofs": [
                {"role": "device", "pem": self.registry["nodePublicKeyPem"], "signature": envelope["signature"]}]})
            require(valid == [True], "EVENT_SIGNATURE")
            event_hash = digest(envelope)
            self.db.execute("INSERT INTO events VALUES(?,?,?,?)",
                            (challenge_id, body["sequence"], canonical(envelope), event_hash))
            self.db.execute("UPDATE bindings SET sequence=?,head=?,last_issued=? WHERE id=?",
                            (body["sequence"], event_hash, body["issuedAt"], challenge_id))
            return self.report(challenge_id)

    def report(self, challenge_id):
        body, status = self.challenge(challenge_id)
        row = self.db.execute("SELECT * FROM bindings WHERE id=?", (challenge_id,)).fetchone()
        require(status != "CONSUMED" or row is not None, "BINDING_STATE_INTEGRITY")
        if row:
            self.proofs(body, json.loads(row["proofs"]))
            previous, sequence = ZERO, 0
            for event in self.db.execute("SELECT * FROM events WHERE binding_id=? ORDER BY sequence", (challenge_id,)):
                sequence += 1
                envelope = json.loads(event["envelope"])
                saved = envelope["body"]
                expected = self.event_body(challenge_id, saved["observedReceiptHash"], saved["issuedAt"])
                expected.update(sequence=sequence, previousHash=previous)
                require(canonical(saved) == canonical(expected) and saved["issuedAt"] >= row["activated_at"] and
                        digest(envelope) == event["hash"] and event["sequence"] == sequence,
                        "EVENT_INTEGRITY")
                require(crypto({"op": "verify", "body": saved, "proofs": [
                    {"role": "device", "pem": self.registry["nodePublicKeyPem"],
                     "signature": envelope["signature"]}]}) == [True], "EVENT_INTEGRITY")
                previous = event["hash"]
            require(sequence == row["sequence"] and previous == row["head"], "EVENT_HEAD_INTEGRITY")
        revocation = self.db.execute("SELECT * FROM revocations WHERE id=?", (challenge_id,)).fetchone()
        require((status == "REVOKED") == (revocation is not None), "REVOCATION_INTEGRITY")
        if revocation:
            expected = self.revocation_body(challenge_id, json.loads(revocation["body"])["revokedAt"])
            require(canonical(expected) == revocation["body"], "REVOCATION_INTEGRITY")
            self.proofs(expected, json.loads(revocation["proofs"]), device=False)
        require(not row or (bool(row["active"]) == (status == "CONSUMED")), "BINDING_STATE_INTEGRITY")
        return {
            "schema": PREFIX + "report-v1", "syntheticOnly": True,
            "authentication": "SIMULATED_PINNED_FIXTURE_APPROVAL_KEYS",
            "operationalStatus": "NOT_QUALIFIED", "bindingStatus": status,
            "registryHash": self.registry_hash, "bindingEpoch": body["bindingEpoch"],
            "syntheticAuthorityExpiresAt": body["bindingExpiresAt"],
            "currentAuthority": "NOT_EVALUATED_BY_HISTORICAL_REPORT",
            "observationCount": row["sequence"] if row else 0, "headHash": row["head"] if row else ZERO,
            "underlyingReceiptVerification": "NOT_PERFORMED",
            "limitations": [
                "Synthetic challenge/approval model, not authenticated cloud ownership or enrollment.",
                "Key possession is not legal ownership; no production authority is granted.",
                "A bound observation does not prove the underlying receipt's signature, action time or ownership.",
                "No receiver acceptance, live collection, host effects, compliance, WORM or external anchor.",
                "Private fixture state is not qualified against privileged database rewrite or production volume.",
            ],
        }
