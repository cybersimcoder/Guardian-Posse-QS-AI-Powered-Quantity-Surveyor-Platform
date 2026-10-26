#!/usr/bin/env python3
"""Package exact maintained Python sources for an explicitly pinned native check."""
import argparse
import ast
import base64
import hashlib
from pathlib import Path
import re
import shlex


def build(node, fingerprint, inspect=False):
    if not re.fullmatch(r"pi2-pentesting-owner-[a-f0-9]{12}", node):
        raise ValueError("Expected a distinct staged node ID")
    if not re.fullmatch(r"[a-f0-9]{64}", fingerprint):
        raise ValueError("Expected the independently read-back public fingerprint")
    directory = Path(__file__).parent
    support = (directory / "stage-pi2-owner.py").read_bytes()
    main = (directory / "check-pi2-owner-receipt.py").read_text()
    ast.parse(support)
    ast.parse(main)
    encoded = base64.b64encode(support).decode()
    chunks = "\n".join("    " + repr(encoded[i:i + 76]) for i in range(0, len(encoded), 76))
    # Loading under a different module name suppresses the enrollment CLI.
    bootstrap = (
        "import base64, sys, types\n"
        "support = types.ModuleType('gp_pi2_owner_stage')\n"
        f"exec(compile(base64.b64decode(\n{chunks}\n), 'embedded-stage-support', 'exec'), support.__dict__)\n"
        "sys.modules['gp_pi2_owner_stage'] = support\n")
    source = bootstrap + main
    ast.parse(source)
    action = "--inspect" if inspect else "--send"
    arguments = shlex.join([action, "--expected-node-id", node, "--expected-fingerprint", fingerprint])
    block = f"sudo /usr/bin/python3 -I - {arguments} <<'GP_OWNER_RECEIPT'\n{source}\nGP_OWNER_RECEIPT\n"
    assert base64.b64decode(encoded) == support
    assert source[len(bootstrap):] == main
    return block


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expected-node-id", required=True)
    parser.add_argument("--expected-fingerprint", required=True)
    parser.add_argument("--inspect", action="store_true")
    args = parser.parse_args()
    block = build(args.expected_node_id, args.expected_fingerprint, args.inspect)
    name = "pi2-owner-receipt-inspect-console.sh" if args.inspect else "pi2-owner-receipt-console.sh"
    output = Path("generated-artifacts") / name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(block)
    print(str(output))
    print("SHA256 " + hashlib.sha256(block.encode()).hexdigest())
