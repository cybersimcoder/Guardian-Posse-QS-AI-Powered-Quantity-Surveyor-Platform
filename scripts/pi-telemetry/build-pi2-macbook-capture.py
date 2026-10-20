#!/usr/bin/env python3
"""Build a self-contained, explicitly scoped native capture handoff."""
import ast
import base64
import ipaddress
from pathlib import Path
import shlex


def build(target):
    target = str(ipaddress.IPv4Address(target))
    here = Path(__file__).parent
    support = (here / "pi2-target-connect-check.py").read_bytes()
    main = (here / "pi2-macbook-pcap.py").read_bytes()
    def encoded(value):
        text = base64.b64encode(value).decode()
        return "\n".join("    " + repr(text[i:i + 76]) for i in range(0, len(text), 76))
    body = (
        "import base64, sys, types\n"
        f"support_source = base64.b64decode(\n{encoded(support)}\n)\n"
        f"main_source = base64.b64decode(\n{encoded(main)}\n)\n"
        "support = types.ModuleType('gp_tcp_baseline')\n"
        "exec(compile(support_source, 'embedded-connect-test', 'exec'), support.__dict__)\n"
        "sys.modules['gp_tcp_baseline'] = support\n"
        "native_sources = {'pi2-target-connect-check.py': support_source, 'pi2-macbook-pcap.py': main_source}\n"
        "exec(compile(main_source, 'embedded-capture', 'exec'),\n"
        "     {'__name__': '__main__', 'GP_CAPTURE_NATIVE_SOURCES': native_sources})\n")
    ast.parse(body)
    ast.parse(main)
    ast.parse(support)
    args = shlex.join(["--run", "--target", target, "--install-missing", "--activate-gp-services"])
    return f"sudo /usr/bin/python3 -I - {args} <<'GP_MACBOOK_CAPTURE'\n{body}\nGP_MACBOOK_CAPTURE\n"


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", required=True)
    args = parser.parse_args()
    output = Path("generated-artifacts/pi2-macbook-capture-console.sh")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(build(args.target))
    print(output)
