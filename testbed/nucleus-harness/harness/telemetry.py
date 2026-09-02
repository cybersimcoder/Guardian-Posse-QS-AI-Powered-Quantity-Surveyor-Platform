"""Tamper-evident (and optionally keyed-authentic) structured telemetry logging.

Every stage emits structured JSONL events. Each record carries a SHA-256
hash chained over the previous record (``prev_hash`` -> ``entry_hash``),
so the audit log is tamper-evident: altering or removing any line breaks
the chain. This is the evidence artifact referenced by the CMMC
Audit & Accountability (AU) mapping.

Two integrity tiers:

* Default (unkeyed): tamper-EVIDENCE only. The hash chain detects
  corruption or truncation, but anyone can recompute it from scratch, so a
  fully forged chain is indistinguishable from a genuine one.
* Keyed (HMAC): when an HMAC key is supplied — the harness reads
   ``NUCLEUS_TELEMETRY_HMAC_KEY`` from the environment — each record also
  carries ``entry_hmac`` = HMAC-SHA256(key, canonical(body + entry_hash +
  prev_hmac)), chained via ``prev_hmac``. This adds AUTHENTICITY: only a
  holder of the key can produce a chain that re-verifies, so a forged or
  re-generated chain is detectable.

Honesty boundaries: keyed mode is DORMANT until a key is provided — the
committed demo runs are unkeyed (no ``entry_hmac`` field). The HMAC uses
Python's stdlib ``hmac`` (NOT FIPS-validated), and key custody here is a
single environment variable, not an HSM/KMS. Keyed mode raises the bar from
"tamper-evident" to "authenticated under this key"; it is not a certified or
FIPS-validated control, and it does not by itself prevent replay.
"""

from __future__ import annotations

import hashlib
import hmac as hmaclib
import json
import os
import time
from pathlib import Path
from typing import Any


_GENESIS = "0" * 64
_HMAC_KEY_ENV = "NUCLEUS_TELEMETRY_HMAC_KEY"


def _canonical(obj: dict[str, Any]) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("utf-8")


def key_from_env(var: str = _HMAC_KEY_ENV) -> bytes | None:
    """Read the optional telemetry HMAC key. Dormant (None) when unset/blank."""
    raw = os.environ.get(var, "").strip()
    return raw.encode("utf-8") if raw else None


class TelemetryLog:
    """Append-only, hash-chained JSONL event log.

    When ``hmac_key`` is supplied, every record is additionally HMAC-signed
    and HMAC-chained, upgrading the log from tamper-evidence to authenticity.
    """

    def __init__(self, path: Path, run_id: str, hmac_key: bytes | None = None) -> None:
        self.path = Path(path)
        self.run_id = run_id
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._key = hmac_key
        self._prev = _GENESIS
        self._prev_hmac = _GENESIS
        self._seq = 0
        self._fh = self.path.open("w", encoding="utf-8")
        self.event("telemetry", "log_opened", {"run_id": run_id, "keyed": self.keyed})

    @property
    def keyed(self) -> bool:
        return self._key is not None

    def event(self, stage: str, event: str, fields: dict[str, Any] | None = None) -> dict[str, Any]:
        body = {
            "seq": self._seq,
            "ts_unix_ns": time.time_ns(),
            "run_id": self.run_id,
            "stage": stage,
            "event": event,
            "fields": fields or {},
            "prev_hash": self._prev,
        }
        entry_hash = hashlib.sha256(_canonical(body)).hexdigest()
        record = {**body, "entry_hash": entry_hash}
        if self._key is not None:
            mac_body = {**record, "prev_hmac": self._prev_hmac}
            entry_hmac = hmaclib.new(self._key, _canonical(mac_body), hashlib.sha256).hexdigest()
            record = {**mac_body, "entry_hmac": entry_hmac}
            self._prev_hmac = entry_hmac
        self._fh.write(json.dumps(record, separators=(",", ":")) + "\n")
        self._fh.flush()
        self._prev = entry_hash
        self._seq += 1
        return record

    @property
    def head_hash(self) -> str:
        """Current chain head — a single value attesting the whole log."""
        return self._prev

    @property
    def head_hmac(self) -> str | None:
        """Current keyed-chain head — None when unkeyed."""
        return self._prev_hmac if self._key is not None else None

    @property
    def count(self) -> int:
        return self._seq

    def close(self) -> None:
        self.event("telemetry", "log_closed", {"records": self._seq})
        self._fh.close()


def verify_chain(path: Path, hmac_key: bytes | None = None) -> tuple[bool, int, str | None]:
    """Re-verify a telemetry log. Returns (ok, records, head_hash).

    Always checks the SHA-256 hash chain (tamper-evidence). When ``hmac_key``
    is provided, ALSO verifies the keyed HMAC chain (authenticity): every
    record must carry a valid ``entry_hmac`` over (body + entry_hash +
    prev_hmac) and chain ``prev_hmac`` correctly. With no key, any ``entry_hmac``
    / ``prev_hmac`` fields present are ignored (the unkeyed hash chain still
    fully verifies), preserving backward compatibility with unkeyed logs.
    """
    prev = _GENESIS
    prev_hmac = _GENESIS
    n = 0
    with Path(path).open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            claimed_hmac = rec.pop("entry_hmac", None)
            rec_prev_hmac = rec.pop("prev_hmac", None)
            claimed = rec.pop("entry_hash")
            if rec.get("prev_hash") != prev:
                return False, n, None
            recomputed = hashlib.sha256(_canonical(rec)).hexdigest()
            if recomputed != claimed:
                return False, n, None
            if hmac_key is not None:
                # Keyed verification requested: the record MUST be keyed and chain.
                if claimed_hmac is None or rec_prev_hmac is None:
                    return False, n, None
                if rec_prev_hmac != prev_hmac:
                    return False, n, None
                mac_body = {**rec, "entry_hash": claimed, "prev_hmac": rec_prev_hmac}
                expected = hmaclib.new(hmac_key, _canonical(mac_body), hashlib.sha256).hexdigest()
                if not hmaclib.compare_digest(expected, claimed_hmac):
                    return False, n, None
                prev_hmac = claimed_hmac
            prev = claimed
            n += 1
    return True, n, prev
