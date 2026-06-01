"""Tamper-evident, structured telemetry logging.

Every stage emits structured JSONL events. Each record carries a SHA-256
hash chained over the previous record (``prev_hash`` -> ``entry_hash``),
so the audit log is tamper-evident: altering or removing any line breaks
the chain. This is the evidence artifact referenced by the CMMC
Audit & Accountability (AU) mapping.

Note: this is tamper-EVIDENCE (integrity), not authentication. A keyed
(HMAC) chain would add authenticity; that is intentionally out of scope
here and is labeled as such in the CMMC mapping.
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Any


_GENESIS = "0" * 64


def _canonical(obj: dict[str, Any]) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("utf-8")


class TelemetryLog:
    """Append-only, hash-chained JSONL event log."""

    def __init__(self, path: Path, run_id: str) -> None:
        self.path = Path(path)
        self.run_id = run_id
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._prev = _GENESIS
        self._seq = 0
        self._fh = self.path.open("w", encoding="utf-8")
        self.event("telemetry", "log_opened", {"run_id": run_id})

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
    def count(self) -> int:
        return self._seq

    def close(self) -> None:
        self.event("telemetry", "log_closed", {"records": self._seq})
        self._fh.close()


def verify_chain(path: Path) -> tuple[bool, int, str | None]:
    """Re-verify a telemetry log. Returns (ok, records, head_hash)."""
    prev = _GENESIS
    n = 0
    with Path(path).open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            claimed = rec.pop("entry_hash")
            if rec.get("prev_hash") != prev:
                return False, n, None
            recomputed = hashlib.sha256(_canonical(rec)).hexdigest()
            if recomputed != claimed:
                return False, n, None
            prev = claimed
            n += 1
    return True, n, prev
