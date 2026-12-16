#!/usr/bin/env python3
"""Assemble the single offline operator manual without executing operator commands."""
import base64
import hashlib
import html
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MASTER = "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md"
INSTALL = "docs/offline-edition/FULL_HUB_INSTALL.md"
DAILY = "docs/offline-edition/DAILY_OPERATOR_SOP.md"
AUDIT_SIGNING = "docs/offline-edition/AUDIT_SIGNING_QUALIFICATION.md"
CLOUD_REPORTING = "docs/offline-edition/CLOUD_REPORTING_DOMAIN_MIGRATION.md"
PI2_CLOUD_PROBE = "scripts/pi-telemetry/pi2-cloud-origin-probe.mjs"
PRESERVATION_PLAN = "docs/offline-edition/MAC_PRESERVATION_FIRST_INSTALLATION_PLAN.md"
PI1_NUCLEUS_PLAN = "docs/offline-edition/PI1_NUCLEUS_CONTROLLED_SETUP_PLAN.md"
DESKTOP = "docs/offline-edition/LSOA_WINDOWS_LINUX_INSTALL.md"
BRAND = "lib/brand-tokens/src/nuclear-baseline.css"
PI_BRAND = "scripts/offline/guardian-posse-pi-launcher.svg"
APPS = "scripts/offline/check-full-hub-links.mjs"
LOGO = "artifacts/guardian-qs/public/guardian-posse-logo.png"
RTOS_APPROVAL = "scripts/offline/collect-gp-rtos-mac-approval.py"
PUBLISHER_READONLY = "scripts/offline/mac-nucleus-publisher-readonly.cjs"
PUBLISHER_RENDERER = "scripts/offline/render-mac-nucleus-publisher-readonly.cjs"
OUT = ROOT / "generated-artifacts/guardian-posse-operator-manual"
PLATFORM_GUIDANCE = "config/hub-platform-guidance.json"
GPJACOB_MAC_PROFILE = "config/gpjacob-existing-mac-upgrade.json"


def platform_guidance():
    """Render the same reviewed command/prose records consumed by the online UI."""
    guides = json.loads((ROOT / PLATFORM_GUIDANCE).read_text(encoding="utf-8"))
    parts = ["## Cross-platform installation and updates",
             "Mac installation and migration use the numbered Mac procedure in this manual. "
             "The Windows and Linux paths below are separate and do not grant Mac parity."]
    for platform, guide in guides.items():
        parts += ["### " + guide["title"], guide["summary"],
                  "**Limits and authority.** " + guide["limitations"],
                  "**Prerequisites.** " + guide["prerequisites"]]
        for index, step in enumerate(guide["steps"], 1):
            parts += [f"#### {index}. {step['label']}",
                      "```" + ("powershell" if platform == "windows" else "sh") +
                      "\n" + step["command"] + "\n```", step["note"]]
        parts += ["#### Update and recovery", guide["update"]]
    return "\n\n".join(parts)

def mac_upgrade_preparation():
    profile = json.loads((ROOT / GPJACOB_MAC_PROFILE).read_text(encoding="utf-8"))
    if profile["schema"] != "gp.gpjacob.existing-mac-preparation.v1" or profile["status"] != "PREPARATION_ONLY":
        raise ValueError("Review the GPJacob existing-Mac preparation profile")
    parts = [f'**Target:** {profile["target"]}. **Product:** {profile["product"]}.',
             profile["summary"], "**Preserve during an approved upgrade:**",
             "\n".join("- " + item for item in profile["preserve"])]
    for index, step in enumerate(profile["steps"], 1):
        parts += [f'**{index}. {step["title"]}** — GP-OPS-001 {step["manual"]}.',
                  step["detail"]]
    parts.append("**Preparation authority:** " + profile["authority"])
    return "\n\n".join(parts)


def approval_export_block():
    return ("```sh\n/usr/bin/python3 -I -S -B <<'GP_RTOS_APPROVAL_EXPORT'\n"
            + (ROOT / RTOS_APPROVAL).read_text(encoding="utf-8")
            + "GP_RTOS_APPROVAL_EXPORT\n```")

def publisher_readonly_block():
    # Contract-tested against the existing standalone handoff renderer.
    command = (
        "/usr/bin/env -u NODE_OPTIONS -u NODE_PATH -u NODE_USE_ENV_PROXY "
        "-u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u http_proxy -u https_proxy -u all_proxy "
        "node --input-type=commonjs <<'GP_MAC_PUBLISHER_READONLY'\n"
        "const helper={exports:{}};\n(function(require,module,exports){\n"
        + (ROOT / PUBLISHER_READONLY).read_text(encoding="utf-8")
        + "\n})(require,helper,helper.exports);\n"
        "// Optional: specify the EXISTING runtime and actual ports here; never use a fresh build as identity custody.\n"
        "const options={};\n"
        "(async()=>{try{console.log(JSON.stringify(await helper.exports.collect(options)));}catch(e){\n"
        'console.log(JSON.stringify({status:"STOPPED",reason:/^[A-Z][A-Z0-9_]{0,99}$/.test(e.code||"")?e.code:"UNVERIFIED",productionReady:false}));process.exitCode=1;}})();\n'
        "GP_MAC_PUBLISHER_READONLY"
    )
    return "```sh\n" + command + "\n```"


def assemble():
    source = (ROOT / MASTER).read_text(encoding="utf-8")
    installation = (ROOT / INSTALL).read_text(encoding="utf-8")
    staging = re.search(r"^```sh\nGP_SOURCE_ROOT=.*?^```", installation, re.M | re.S)
    if not staging:
        raise ValueError("Maintained source-staging block missing")
    daily = (ROOT / DAILY).read_text(encoding="utf-8")
    # Preserve the actual SOP, nesting its headings under the manual's Part II.
    daily = re.sub(
        r"^(#{1,6}) (.*)$",
        lambda m: "#" * min(len(m[1]) + 2, 6) + " " + m[2],
        daily, flags=re.M,
    )
    apps = re.findall(r'\["([^"]+)", (\d+), "([^"]+)"\]', (ROOT / APPS).read_text(encoding="utf-8"))
    if len(apps) != 11 or len({app[0] for app in apps}) != 11:
        raise ValueError("Review changed Hub application inventory before issuing manual")
    inventory = "\n".join([
        "| Delivered application | Checker default port | Base path |",
        "|---|---|---|",
        *[f"| {name} | {port} | `{path}` |" for name, port, path in apps],
    ])
    for marker, value in {
        "{{HUB_PLATFORM_GUIDANCE}}": platform_guidance(),
        "{{HUB_STOP_UNINSTALL}}": (ROOT / "scripts/offline/HUB-STOP-UNINSTALL.md").read_text(encoding="utf-8"),
        "{{SOURCE_STAGING_BLOCK}}": staging[0],
        "{{DAILY_OPERATIONS}}": daily,
        "{{FIRST_INSTALL_CRITICAL_STACK}}": (ROOT / "docs/offline-edition/FIRST_INSTALL_CRITICAL_STACK.md").read_text(encoding="utf-8"),
        "{{GOVERNANCE_CUSTOMER_ALPHA}}": (ROOT / "docs/offline-edition/GOVERNANCE_CUSTOMER_ALPHA.md").read_text(encoding="utf-8"),
        "{{AUDIT_SIGNING_QUALIFICATION}}": re.sub(
            r"^(#{1,6}) (.*)$",
            lambda m: "#" * min(len(m[1]) + 2, 6) + " " + m[2],
            (ROOT / AUDIT_SIGNING).read_text(encoding="utf-8"), flags=re.M,
        ),
        "{{CLOUD_REPORTING_DOMAIN_MIGRATION}}": re.sub(
            r"^(#{1,6}) (.*)$",
            lambda m: "#" * min(len(m[1]) + 2, 6) + " " + m[2],
            (ROOT / CLOUD_REPORTING).read_text(encoding="utf-8"), flags=re.M,
        ),
        "{{PI2_CLOUD_PROBE_COMMAND}}": subprocess.run(
            ["node", str(ROOT / PI2_CLOUD_PROBE), "--render"],
            cwd=ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout.rstrip("\n"),
        "{{HUB_APPLICATION_INVENTORY}}": inventory,
        "{{RTOS_APPROVAL_EXPORT_BLOCK}}": approval_export_block(),
        "{{MAC_PUBLISHER_READONLY_BLOCK}}": publisher_readonly_block(),
        "{{MAC_TELEMETRY_SETUP_BLOCK}}": subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-setup.cjs').instructions())"],
            cwd=ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout,
        "{{MAC_CONTROLLED_RESTART_EXECUTION_BLOCK}}": subprocess.run(
            ["node", "-e", "process.stdout.write(require('./scripts/offline/render-mac-telemetry-controlled-restart.cjs').instructions())"],
            cwd=ROOT, capture_output=True, text=True, check=True, timeout=10,
        ).stdout,
        "{{MAC_PRESERVATION_PLAN}}": re.sub(
            r"^(#{1,6}) (.*)$",
            lambda m: "#" * min(len(m[1]) + 1, 6) + " " + m[2],
            (ROOT / PRESERVATION_PLAN).read_text(encoding="utf-8").replace(
                "{{GPJACOB_EXISTING_MAC_PROFILE}}", mac_upgrade_preparation()), flags=re.M,
        ),
        "{{PI1_NUCLEUS_CONTROLLED_SETUP_PLAN}}": re.sub(
            r"^(#{1,6}) (.*)$",
            lambda m: "#" * min(len(m[1]) + 2, 6) + " " + m[2],
            (ROOT / PI1_NUCLEUS_PLAN).read_text(encoding="utf-8"), flags=re.M,
        ),
    }.items():
        if source.count(marker) != 1:
            raise ValueError(f"Expected one assembly marker: {marker}")
        source = source.replace(marker, value)
    if re.search(r"\{\{[A-Z_]+\}\}", source):
        raise ValueError("Unresolved manual assembly marker")
    return source.rstrip() + "\n\n" + (ROOT / DESKTOP).read_text(encoding="utf-8")


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def inline(text):
    escaped = html.escape(text)
    tokens = []

    def token(match):
        tokens.append("<code>" + match[1] + "</code>")
        return f"\x00{len(tokens)-1}\x00"

    escaped = re.sub(r"`([^`]+)`", token, escaped)
    escaped = re.sub(r"\*\*(.*?)\*\*", r"<strong>\1</strong>", escaped)

    def link(match):
        label, target = match[1], html.unescape(match[2])
        if "FULL_HUB_INSTALL.md#pi-1-telemetry" in target:
            target = "#wi-pi1-01-check-the-installed-sovereign-pi-1"
        elif target in {
            "LSOA_WINDOWS_LINUX_INSTALL.md", "FIRST_INSTALL_CRITICAL_STACK.md",
            "MAC_PRESERVATION_FIRST_INSTALLATION_PLAN.md", "AUDIT_SIGNING_QUALIFICATION.md",
        }:
            target = "#" + {
                "LSOA_WINDOWS_LINUX_INSTALL.md": "guardian-posse-lsoa-windows-and-linux-desktop-work-instruction",
                "FIRST_INSTALL_CRITICAL_STACK.md": "appendix-critical-stack-first-install-checklist",
                "MAC_PRESERVATION_FIRST_INSTALLATION_PLAN.md": "appendix-existing-mac-preservation-first-plan",
                "AUDIT_SIGNING_QUALIFICATION.md": "audit-signing-qualification-targeted-cmmc-work-instruction",
            }[target]
        elif "GUARDIAN_POSSE_OPERATIONS_MANUAL.md" in target:
            target = "#manual-top"
        elif not target.startswith(("https://", "#")):
            # A portable offline manual must not offer dead sibling-file links.
            return label + " <span class=\"reference\">(supporting source reference)</span>"
        return '<a href="' + html.escape(target, quote=True) + '">' + label + "</a>"

    escaped = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", link, escaped)
    return re.sub(r"\x00(\d+)\x00", lambda m: tokens[int(m[1])], escaped)


def render(markdown):
    lines = markdown.splitlines()
    blocks, toc, seen = [], [], {}
    i, daily = 0, False
    while i < len(lines):
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        fence = re.match(r"^( {0,3})```(.*)$", line)
        if fence:
            indent, language, body = len(fence[1]), fence[2].strip(), []
            i += 1
            while i < len(lines) and not re.match(r"^ {0,3}```\s*$", lines[i]):
                body.append(lines[i][indent:] if lines[i].startswith(" " * indent) else lines[i])
                i += 1
            if i == len(lines):
                raise ValueError("Unclosed code fence")
            code = html.escape("\n".join(body))
            # Long literal blocks can flow across pages without inserting text or
            # markup into the command itself.
            attrs = ' class="long-code"' if sum(max(1, (len(s) + 95) // 96) for s in body) > 35 else ""
            copy_button = ""
            if body and body[0].startswith("sudo /bin/bash <<'GP_MAINT_"):
                attrs += ' id="pi2-cloud-probe-command"'
                copy_button = '<button type="button" class="copy-command" data-copy-command="pi2-cloud-probe-command">Copy approved Pi 2 test</button>'
            blocks.append(f'<div class="code-label">{html.escape(language or "text")} · operator executes only after approval{copy_button}</div><pre{attrs}><code>{code}</code></pre>')
            i += 1
            continue
        heading = re.match(r"^(#{1,6}) (.*)$", line)
        if heading:
            level, title = len(heading[1]), heading[2]
            anchor = slug(title)
            seen[anchor] = seen.get(anchor, 0) + 1
            if seen[anchor] > 1:
                anchor += "-" + str(seen[anchor])
            blocks.append(f'<h{level} id="{anchor}">{inline(title)}</h{level}>')
            if level == 1:
                daily = title.startswith("Part II ")
            if level <= 2 or (daily and level == 4) or title.startswith("WI-SC-01"):
                toc.append((level, anchor, title))
            i += 1
            continue
        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                row = lines[i]
                if not re.match(r"^\|[\s:|-]+\|$", row):
                    cells = re.split(r"(?<!\\)\|", row.strip()[1:-1])
                    cells = [cell.replace(r"\|", "|") for cell in cells]
                    celltype = "th" if not rows else "td"
                    rows.append("<tr>" + "".join(f"<{celltype}>{inline(c.strip())}</{celltype}>" for c in cells) + "</tr>")
                i += 1
            if rows:
                blocks.append('<div class="table-wrap"><table><thead>' + rows[0] +
                              "</thead><tbody>" + "".join(rows[1:]) + "</tbody></table></div>")
            continue
        item = re.match(r"^([-*]|\d+\.) (.*)$", line)
        if item:
            items, ordered = [], item[1].endswith(".")
            start = int(item[1][:-1]) if ordered else None
            while i < len(lines):
                item = re.match(r"^([-*]|\d+\.) (.*)$", lines[i])
                if not item or item[1].endswith(".") != ordered:
                    break
                marker, content = item[1], item[2]
                i += 1
                while i < len(lines) and lines[i].strip() and not re.match(r"^(?:[-*]|\d+\.) |^#|^ {0,3}```|^\|", lines[i]):
                    content += " " + lines[i].strip()
                    i += 1
                value = f' value="{int(marker[:-1])}"' if ordered else ""
                items.append("<li" + value + ">" + inline(content) + "</li>")
            tag = "ol" if ordered else "ul"
            attr = f' start="{start}"' if ordered else ""
            blocks.append(f"<{tag}{attr}>" + "".join(items) + f"</{tag}>")
            continue
        paragraph = [line.strip()]
        i += 1
        while i < len(lines) and lines[i].strip() and not re.match(r"^#|^ {0,3}```|^\||^(?:[-*]|\d+\.) ", lines[i]):
            paragraph.append(lines[i].strip())
            i += 1
        blocks.append("<p>" + inline(" ".join(paragraph)) + "</p>")
    return "\n".join(blocks), toc


def build():
    markdown = assemble()
    body, toc = render(markdown)
    revision = re.search(r"\*\*Revision:\*\* ([\d.]+) · \*\*Issued:\*\* (\d{4}-\d{2}-\d{2})", markdown)
    if not revision:
        raise ValueError("Cannot identify the controlled manual edition")
    edition = f"GP-OPS-001 · Rev {revision[1]} · {revision[2]}"
    build_id = hashlib.sha256(markdown.encode()).hexdigest()[:12]
    yellow = re.search(r"--gp-nuclear-yellow:\s*(#[0-9a-f]{6});", (ROOT / BRAND).read_text(encoding="utf-8"))[1]
    forest, panel = re.findall(r'fill="(#[0-9a-f]{6})"', (ROOT / PI_BRAND).read_text(encoding="utf-8"))[:2]
    image = base64.b64encode((ROOT / LOGO).read_bytes()).decode()
    inputs = [MASTER, INSTALL, DAILY, PRESERVATION_PLAN, PI1_NUCLEUS_PLAN, DESKTOP, BRAND, PI_BRAND, APPS, LOGO, RTOS_APPROVAL, PLATFORM_GUIDANCE, GPJACOB_MAC_PROFILE, CLOUD_REPORTING, PI2_CLOUD_PROBE,
              "scripts/offline/HUB-STOP-UNINSTALL.md",
              "scripts/offline/operator-entrypoints.mjs",
              "scripts/offline/windows-hub-control.mjs",
              "scripts/offline/lifecycle/windows-session.mjs",
              "scripts/offline/lifecycle/windows-native.ps1",
              "scripts/offline/lifecycle/windows-shortcut.ps1",
              "scripts/offline/lifecycle/windows-shutdown-hook.mjs",
              "docs/offline-edition/FIRST_INSTALL_CRITICAL_STACK.md",
              "docs/offline-edition/GOVERNANCE_CUSTOMER_ALPHA.md",
              PUBLISHER_READONLY, PUBLISHER_RENDERER,
              "scripts/offline/prepare-mac-telemetry.cjs",
              "scripts/offline/mac-nucleus-settings-readonly.cjs",
              "scripts/offline/mac-nucleus-keychain-readonly.cjs",
              "scripts/offline/initialize-mac-telemetry-journals.cjs",
              "scripts/offline/render-mac-telemetry-journal-init.cjs",
              "scripts/offline/mac-telemetry-activation-preflight.cjs",
              "scripts/offline/render-mac-telemetry-activation.cjs",
              "scripts/offline/mac-telemetry-recovery-backup.cjs",
              "scripts/offline/render-mac-telemetry-recovery-backup.cjs",
              "scripts/offline/mac-telemetry-launcher-edit.cjs",
              "scripts/offline/render-mac-telemetry-launcher-edit.cjs",
              "scripts/offline/mac-telemetry-postedit-readonly.cjs",
              "scripts/offline/render-mac-telemetry-postedit-readonly.cjs",
              "scripts/offline/render-mac-telemetry-restart-procedure.cjs",
              "scripts/offline/render-mac-telemetry-resilience-qualification.cjs",
              "scripts/offline/mac-telemetry-reboot-baseline.cjs",
              "scripts/offline/render-mac-telemetry-reboot-baseline.cjs",
              "scripts/offline/mac-telemetry-controlled-restart.cjs",
              "scripts/offline/mac-restart-node-launcher.cjs",
              "scripts/offline/render-mac-telemetry-controlled-restart.cjs",
              "scripts/offline/repair-mac-listener-parser.cjs",
              "scripts/offline/render-mac-listener-parser-repair.cjs",
              "scripts/offline/render-mac-telemetry-setup.cjs",
              AUDIT_SIGNING,
              "scripts/offline/verify-aur.mjs",
              "lib/governance-documents/aur-integrity.mjs",
              "scripts/offline/build-operator-manual.py"]
    hashes = [(p, hashlib.sha256((ROOT / p).read_bytes()).hexdigest()) for p in inputs]
    toc.append((2, "assembly-provenance", "Assembly provenance"))
    links = "".join(
        f'<a class="level-{level}" href="#{anchor}">{html.escape(title)}</a>'
        for level, anchor, title in toc
    )
    provenance = "".join(f"<tr><td>{html.escape(p)}</td><td><code>{digest}</code></td></tr>" for p, digest in hashes)
    document = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guardian Posse Operations Manual | GP-OPS-001</title><style>
:root{--forest:FOREST;--panel:PANEL;--yellow:YELLOW;--ink:#192820;--line:#ccd9d0;--pale:#eff5ef}
@page{size:Letter;margin:.6in .65in .65in;
  @top-left{content:"GUARDIAN POSSE  /  OPERATIONS MANUAL";color:#234c37;font: bold 8pt Arial}
  @bottom-left{content:"EDITION  /  BUILD_ID";color:#234c37;font:8pt Arial}
  @bottom-right{content:"Page " counter(page) " of " counter(pages);color:#234c37;font:8pt Arial}
}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--pale);color:var(--ink);font:15px/1.6 Arial,Helvetica,sans-serif}
header{background:var(--forest);color:white;border-bottom:5px solid var(--yellow);padding:25px 5vw;display:flex;align-items:center;gap:24px}
header img{width:95px;height:95px;object-fit:contain}.brand{color:var(--yellow);text-transform:uppercase;letter-spacing:1.5px;font-size:11px;font-weight:bold}
header strong{display:block;font-size:26px;line-height:1.15;margin:8px 0}header p{color:#e0ece2;margin:0;font-size:13px}
.cover-copy{max-width:850px}.cover-title{font-family:Georgia,"Times New Roman",serif;letter-spacing:-.6px}
.cover-subtitle{font-size:16px!important;line-height:1.5;margin:12px 0 20px!important}
.cover-meta{display:grid;grid-template-columns:max-content 1fr;gap:7px 22px;margin:22px 0 0;font-size:12px}
.cover-meta dt{color:#c9dace}.cover-meta dd{margin:0;color:white}
.cover-note{max-width:700px;border-top:1px solid #708b79;margin-top:22px!important;padding-top:15px;font-size:12px!important;line-height:1.6}
.contents-note{font-size:12px;line-height:1.5;color:#4e6758;margin:0 0 14px}
.layout{max-width:1480px;margin:auto;display:grid;grid-template-columns:295px minmax(0,1fr);gap:25px;padding:25px}
nav{position:sticky;top:16px;align-self:start;max-height:94vh;overflow:auto;background:#fff;border:1px solid var(--line);padding:17px}
nav strong{display:block;font-size:11px;letter-spacing:1px;margin-bottom:9px}nav a{display:block;font-size:11px;line-height:1.4;padding:6px 0;text-decoration:none;color:var(--panel)}
nav .level-1{font-weight:bold;border-top:2px solid var(--yellow);margin-top:10px;padding-top:8px}
nav .level-3,nav .level-4{padding-left:9pt}
main{background:#fff;padding:30px 38px;min-width:0;border:1px solid var(--line)}h1,h2,h3,h4,h5,h6{line-height:1.25;scroll-margin-top:20px}
main p,main li{text-wrap:pretty}main strong{font-weight:700}main li{margin-bottom:5px}
h1{font-size:27px;border-bottom:3px solid var(--yellow);padding-bottom:10px;margin:40px 0 20px}h1:first-child{margin-top:0}
h2{font-size:20px;margin:28px 0 12px;color:var(--panel)}h3{font-size:18px;margin-top:24px}h4,h5,h6{font-size:16px;margin-top:20px}
p{margin:10px 0}a{color:var(--panel)}code{font:12px/1.5 "DejaVu Sans Mono",monospace;overflow-wrap:anywhere}
p code,li code,td code{background:var(--pale);padding:1px 2px}
@media print{pre{break-inside:avoid}}
.code-label{font-size:9px;color:var(--panel);text-transform:uppercase;letter-spacing:.65px;margin-top:15px}
.copy-command{margin-left:12px;padding:7px 12px;background:var(--panel);color:white;border:0;border-radius:4px;cursor:pointer;font:12px Arial,sans-serif}
@media print{.copy-command{display:none}}
pre{margin:5px 0 14px;background:var(--pale);color:var(--ink);padding:12px;border-left:3px solid var(--panel);overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2}
pre code{background:none;padding:0;font-size:11px}.table-wrap{overflow:auto;margin:14px 0}table{width:100%;border-collapse:collapse;font-size:12px}
td,th{padding:8px;border:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:var(--panel);color:white;border-bottom:2px solid var(--yellow)}
tbody tr:nth-child(even){background:var(--pale)}
.reference{font-size:.85em;color:#4e6758}.provenance td{font-size:10px}.provenance code{font-size:9px;word-break:break-all}footer{font-size:11px;padding:20px;color:var(--panel);text-align:center}
@media(max-width:850px){.layout{display:block;padding:12px}nav{position:static;max-height:300px;margin-bottom:15px}main{padding:20px}header{padding:20px;gap:14px}header strong{font-size:21px}}
@media print{
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{background:white;font-size:10.5pt;line-height:1.42}
  header{padding:22pt;gap:18pt;break-inside:avoid}header img{width:62pt;height:62pt}header strong{font-size:26pt}header p{font-size:10pt}
  @page:first{@top-left{content:none}@bottom-left{content:none}@bottom-right{content:none}}
  header{display:block;min-height:8.45in;padding:36pt 32pt;break-after:page;border-bottom-width:7pt}
  header img{width:94pt;height:94pt;margin-bottom:30pt}
  header .brand{font-size:10pt;letter-spacing:1.8pt}
  header .cover-title{font-size:43pt;line-height:1.07;margin:18pt 0;color:white}
  header .cover-subtitle{font-size:16pt!important;max-width:350pt;margin:16pt 0 30pt!important}
  .cover-meta{font-size:10pt;gap:9pt 20pt;margin-top:30pt}
  header .cover-note{font-size:10pt!important;margin-top:30pt!important;padding-top:16pt;max-width:360pt}
  .contents-note{font-size:9pt;margin-bottom:14pt}
  .layout{display:block;padding:0}nav{position:static;max-height:none;overflow:visible;padding:0;border:0;margin:20pt 0 0;break-after:page}
  nav strong{font-size:13pt;margin-bottom:5pt;color:var(--panel)}
  .toc-links{columns:2;column-gap:22pt}nav a{font-size:8.75pt;padding:3pt 0;break-inside:avoid}nav .level-1{break-after:avoid}
  main{padding:0;border:0}h1{break-before:page;font-size:21pt}h1:first-child{break-before:auto}
  h1,h2,h3,h4,h5,h6,.code-label,caption{break-after:avoid}h2{font-size:15pt}h3,h4,h5,h6{font-size:12pt}
  p,li,pre{orphans:2;widows:2}code{font-size:.88em}
  pre{overflow:visible;padding:7pt 9pt;line-height:1.38;font-size:9pt}pre code{font:inherit}
  pre.long-code{break-inside:auto;box-decoration-break:clone}
  .table-wrap{overflow:visible}table{table-layout:fixed;font-size:9pt}thead{display:table-header-group;break-inside:avoid}tr{break-inside:avoid}
  td,th{padding:5pt}.provenance td,.provenance code{font-size:8pt}footer{font-size:8pt}
}
</style></head><body id="manual-top">"""
    document = (document.replace("FOREST", forest).replace("PANEL", panel).replace("YELLOW", yellow)
                .replace("EDITION", edition).replace("BUILD_ID", build_id))
    document += (f'<header><img src="data:image/png;base64,{image}" alt="Guardian Posse logo"><div>'
                 f'<div class="brand">Guardian Posse · Jacob workspace</div><strong class="cover-title">Operations Manual</strong>'
                 '<p class="cover-subtitle">Installation, daily operations<br>and work instructions</p>'
                 f'<dl class="cover-meta"><dt>Document / source edition</dt><dd>{edition}</dd>'
                 f'<dt>Source assembly reference</dt><dd>{build_id}</dd>'
                 '<dt>Procedure status</dt><dd>Controlled procedure · target acceptance not performed</dd>'
                 '<dt>Presentation</dt><dd>Professional print and offline reading edition</dd></dl>'
                 '<p class="cover-note">Use the procedure for your approved installed profile. '
                 'All prerequisites, hold points and stop conditions remain in force. '
                 'This formatted edition does not grant installation authority or establish release or hardware acceptance.</p></div></header>')
    document += f'<div class="layout"><nav id="contents" aria-label="Manual contents"><strong>Linked contents</strong><p class="contents-note">Choose a section below, or use the PDF bookmarks and text search. Commands are reference material, not instructions to execute without their stated prerequisites.</p><div class="toc-links">{links}</div></nav><main>{body}'
    document += '<h2 id="assembly-provenance">Assembly provenance — checksums, not signatures</h2><p>These identify the source used to assemble this document. They do not establish source approval, release trust or target acceptance.</p>'
    document += f'<table class="provenance"><thead><tr><th>Maintained source</th><th>SHA-256</th></tr></thead><tbody>{provenance}</tbody></table></main></div>'
    document += '''<script>
const copyButton = document.querySelector('[data-copy-command]');
if (copyButton) copyButton.addEventListener('click', async () => {
  const block = document.getElementById(copyButton.dataset.copyCommand);
  try {
    await navigator.clipboard.writeText(block.textContent + '\\n');
    copyButton.textContent = 'Copied — paste into Pi 2 terminal';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(block);
    const selection = window.getSelection();
    selection.removeAllRanges(); selection.addRange(range);
    copyButton.textContent = 'Selected — copy the command now';
  }
});
</script>'''
    document += '<footer>Guardian Posse, LLC · GP-OPS-001 · Installation, daily SOPs and targeted work instructions · No physical acceptance implied</footer></body></html>'
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "Guardian-Posse-Operator-Manual.md").write_text(markdown, encoding="utf-8")
    (OUT / "manual-contents.json").write_text(json.dumps({
        "edition": edition, "assembly": build_id, "contents": toc,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    target = OUT / "Guardian-Posse-Operator-Manual.html"
    target.write_text(document, encoding="utf-8")
    subprocess.run(["python3", str(ROOT / "scripts/release-content-gate.py"), str(target),
                    str(OUT / "Guardian-Posse-Operator-Manual.md"),
                    str(OUT / "manual-contents.json")],
                   check=True, capture_output=True)
    return target


if __name__ == "__main__":
    print(build().relative_to(ROOT))
