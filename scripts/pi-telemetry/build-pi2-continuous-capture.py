#!/usr/bin/env python3
"""Self-contained native upgrade; --install remains explicit in the console."""
import ast
import base64
import hashlib
import gzip
import json
from pathlib import Path


def build():
    folder = Path(__file__).with_name("continuous-capture")
    sources = {name: (folder / name).read_bytes()
               for name in ("policy.py", "writer.py", "capture.py", "agent.py", "verify.py",
                            "l2scope.py", "l2frames.py", "l2inventory.py", "l2report.py")}
    installer = (folder / "install.py").read_bytes()
    for source in [*sources.values(), installer]:
        ast.parse(source)
    raw = json.dumps({"sources": {key: value.decode() for key, value in sources.items()},
                      "installer": installer.decode()}, sort_keys=True).encode()
    def encoded(data):
        text = base64.b64encode(data).decode()
        return "\n".join("    " + repr(text[index:index + 76]) for index in range(0, len(text), 76))
    body = ("import base64,gzip,hashlib,json\n"
            f"raw = gzip.decompress(base64.b64decode(\n{encoded(gzip.compress(raw, mtime=0))}\n))\n"
            f"assert hashlib.sha256(raw).hexdigest() == {hashlib.sha256(raw).hexdigest()!r}\n"
            "payload = json.loads(raw)\n"
            "sources = {key:value.encode() for key,value in payload['sources'].items()}\n"
            "installer = payload['installer'].encode()\n")
    body += ("exec(compile(installer, 'gp-native-continuous-install', 'exec'),\n"
             "     {'__name__': '__main__', 'GP_CAPTURE_SOURCES': sources})\n")
    ast.parse(body)
    return ("sudo /usr/bin/python3 -I - --install <<'GP_CONTINUOUS_CAPTURE'\n" +
            body + "\nGP_CONTINUOUS_CAPTURE\n")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--qualify-current-macbook", action="store_true")
    args = parser.parse_args()
    name = ("pi2-continuous-capture-accept-console.sh" if args.qualify_current_macbook else
            "pi2-continuous-capture-install-console.sh")
    output = Path("generated-artifacts") / name
    output.parent.mkdir(parents=True, exist_ok=True)
    if args.qualify_current_macbook:
        source = Path(__file__).with_name("qualify-pi2-continuous-capture.py").read_text()
        ast.parse(source)
        value = ("sudo /usr/bin/python3 -I - --run <<'GP_CAPTURE_ACCEPTANCE'\n" +
                 source + "\nGP_CAPTURE_ACCEPTANCE\n")
    else:
        value = build()
    output.write_text(value)
    print(str(output))
    print("SHA256 " + hashlib.sha256(value.encode()).hexdigest())
