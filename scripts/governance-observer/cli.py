#!/usr/bin/env python3
"""Offline fixture CLI. No daemon, network client or corrective command exists."""
import argparse
import json
from pathlib import Path
import sys
import time

from engine import Observer, crypto
from store import load_json

ROOT = Path(__file__).resolve().parents[2]


def read_input(filename):
    with open(filename, "rb") as handle:
        data = handle.read(2 * 1024 * 1024 + 1)
    if len(data) > 2 * 1024 * 1024:
        raise ValueError("Input exceeds 2 MiB limit")
    return load_json(data.decode("utf-8"))


def demo(output):
    output = Path(output).resolve()
    if not output.is_relative_to(ROOT / "generated-artifacts"):
        raise ValueError("Demo output must be under generated-artifacts")
    output.mkdir(parents=True, exist_ok=False, mode=0o700)
    now = int(time.time())
    fixture = crypto({"op": "fixtures", "now": now, "chains": [[
        {"event": "policy-ack"},
        {"event": "started", "actionId": "fixture-job-a"},
        {"event": "completed", "actionId": "fixture-job-a"},
        {"event": "started", "actionId": "fixture-job-b"},
    ]]})
    registry, receipts = fixture["registry"], fixture["chains"][0]
    (output / "registry.json").write_text(json.dumps(registry, indent=2) + "\n")
    source = registry["sources"][0]

    def batch(after, evidence):
        return {"schema": "gp-observer-fixture-batch-v1", "owner": source["owner"],
                "source": source["source"], "after": after,
                "cursor": after + len(evidence), "receipts": evidence}
    observer = Observer(output / "state.sqlite3", registry)
    try:
        observer.ingest(batch(0, receipts[:2]), now)
        observer.ingest(batch(2, receipts[3:]), now)
        before = observer.report(source["owner"], now + 181)
        (output / "before-recovery.json").write_text(json.dumps(before, indent=2) + "\n")
    finally:
        observer.close()
    observer = Observer(output / "state.sqlite3", registry)
    try:
        observer.ingest(batch(3, receipts[2:3]), now + 181)
        tampered = load_json(json.dumps(receipts[-1]))
        tampered["body"]["resultHash"] = "f" * 64
        observer.ingest(batch(4, [tampered]), now + 181)
        after = observer.report(source["owner"], now + 181)
        (output / "report.json").write_text(json.dumps(after, indent=2) + "\n")
        print(json.dumps({"mode": "FIXTURE_ONLY", "report": str(output / "report.json"),
                          "restartRecovery": "DEMONSTRATED",
                          "cursor": after["sources"][0]["cursor"],
                          "chainHeadSequence": after["sources"][0]["last_seq"],
                          "openConditions": sorted({i["kind"] for i in after["incidents"] if i["status"] != "RESOLVED"}),
                          "liveConnections": 0}, indent=2))
    finally:
        observer.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture-only", action="store_true", required=True)
    commands = parser.add_subparsers(dest="command", required=True)
    demo_parser = commands.add_parser("demo")
    demo_parser.add_argument("--output", required=True)
    for name in ("ingest", "report", "acknowledge"):
        sub = commands.add_parser(name)
        sub.add_argument("--registry", required=True)
        sub.add_argument("--state", required=True)
        if name == "ingest":
            sub.add_argument("--batch", required=True)
        else:
            sub.add_argument("--owner", required=True)
        if name == "acknowledge":
            for field in ("source", "kind", "subject"):
                sub.add_argument(f"--{field}", required=True)
    args = parser.parse_args()
    if args.command == "demo":
        demo(args.output)
        return
    observer = Observer(args.state, read_input(args.registry))
    try:
        now = int(time.time())
        if args.command == "ingest":
            result = observer.ingest(read_input(args.batch), now)
        elif args.command == "report":
            result = observer.report(args.owner, now)
        else:
            observer.acknowledge(args.owner, args.source, args.kind, args.subject, now)
            result = {"status": "ACKNOWLEDGED_NOT_RESOLVED"}
        print(json.dumps(result, indent=2))
        if result["status"] == "CURSOR_CONFLICT":
            sys.exit(2)
    finally:
        observer.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Never echo receipt bodies, filesystem paths or cryptographic material.
        print(json.dumps({"status": "STOPPED", "errorType": type(error).__name__}), file=sys.stderr)
        sys.exit(1)
