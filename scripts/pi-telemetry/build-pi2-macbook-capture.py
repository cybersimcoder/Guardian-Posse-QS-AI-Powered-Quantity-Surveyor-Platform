#!/usr/bin/env python3
"""Build a self-contained, explicitly scoped native capture handoff."""
import ast
import base64
import ipaddress
from pathlib import Path
import shlex


def build(target, services_only=False, repair_permissions=False):
    if repair_permissions and not services_only:
        raise ValueError("Permission repair is a services-only operation")
    target = str(ipaddress.IPv4Address(target)) if not services_only else None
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
    arguments = (["--services-only"] if services_only else
                 ["--run", "--target", target, "--install-missing", "--activate-gp-services"])
    if repair_permissions:
        arguments.append("--repair-pentest-permissions")
    args = shlex.join(arguments)
    return f"sudo /usr/bin/python3 -I - {args} <<'GP_MACBOOK_CAPTURE'\n{body}\nGP_MACBOOK_CAPTURE\n"


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target")
    parser.add_argument("--services-only", action="store_true")
    parser.add_argument("--repair-pentest-permissions", action="store_true")
    args = parser.parse_args()
    if not args.services_only and not args.target:
        parser.error("--target is required for capture")
    if args.repair_pentest_permissions and not args.services_only:
        parser.error("--repair-pentest-permissions requires --services-only")
    name = ("pi2-services-repair-console.sh" if args.repair_pentest_permissions else
            "pi2-services-on-console.sh" if args.services_only else "pi2-macbook-capture-console.sh")
    output = Path("generated-artifacts") / name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(build(args.target, args.services_only, args.repair_pentest_permissions))
    print(output)
