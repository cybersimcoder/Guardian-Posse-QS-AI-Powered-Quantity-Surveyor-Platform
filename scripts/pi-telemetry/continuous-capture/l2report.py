"""Private CSV, JSON, GraphML and self-contained HTML; no public publication."""
import csv
import hashlib
import html
import io
import json
import math
import os
from pathlib import Path
import stat
import xml.etree.ElementTree as ET


def cell(value):
    value = str(value)
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


def inventory_csv(report):
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(["asset_id", "mac", "vlans", "source_observed", "ip_observations",
                     "observed_protocols", "port_hints_only", "advertised_identity",
                     "manufacturer", "role", "physical_port", "first_seen_epoch", "last_seen_epoch"])
    for row in report["assets"]:
        writer.writerow(map(cell, [row["id"], row["mac"], json.dumps(row["vlans"]),
                        row["sourceObserved"], json.dumps(row["ipObservations"]),
                        ", ".join(row["observedProtocols"]), ", ".join(row["portHints"]),
                        json.dumps(row["advertisedIdentity"]), row["manufacturer"], row["role"],
                        row["physicalPort"], row["firstSeen"], row["lastSeen"]]))
    return stream.getvalue()


def graphml(report):
    ns = "http://graphml.graphdrawing.org/xmlns"
    ET.register_namespace("", ns)
    def node(name, **attributes):
        return ET.Element("{" + ns + "}" + name, attributes)
    root = node("graphml")
    for key, category in [("label", "node"), ("relationship", "edge"), ("frames", "edge")]:
        root.append(node("key", id=key, **{"for": category, "attr.name": key, "attr.type": "string"}))
    graph = node("graph", id="observed-communication-not-physical-topology", edgedefault="directed")
    root.append(graph)
    for asset in report["assets"]:
        entry = node("node", id=asset["id"])
        value = node("data", key="label")
        value.text = asset["mac"] + " VLAN " + ("/".join(map(str, asset["vlans"])) or "untagged")
        entry.append(value)
        graph.append(entry)
    for index, link in enumerate(report["links"]):
        entry = node("edge", id=f"e{index}", source=link["source"], target=link["destination"])
        for key in ("relationship", "frames"):
            value = node("data", key=key)
            value.text = str(link[key])
            entry.append(value)
        graph.append(entry)
    return ET.tostring(root, encoding="unicode", xml_declaration=True)


def map_svg(report):
    assets = report["assets"][:60]
    positions = {row["id"]: (500 + 320 * math.cos(i * 2 * math.pi / max(1, len(assets))),
                                  390 + 320 * math.sin(i * 2 * math.pi / max(1, len(assets))))
                 for i, row in enumerate(assets)}
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 790" role="img" aria-label="Observed Ethernet communication preview, not physical cabling">',
             '<defs><marker id="arrow" markerWidth="6" markerHeight="6" refX="8" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="#64748b"/></marker></defs>']
    for edge in report["links"][:500]:
        if edge["source"] in positions and edge["destination"] in positions:
            x, y = positions[edge["source"]]
            a, b = positions[edge["destination"]]
            parts.append(f'<line x1="{x}" y1="{y}" x2="{a}" y2="{b}" stroke="#a8b6c6" marker-end="url(#arrow)"><title>{edge["frames"]} observed frames; not cable evidence</title></line>')
    for row in assets:
        x, y = positions[row["id"]]
        color = "#0f766e" if row["sourceObserved"] else "#a16207"
        label = html.escape(row["mac"] + " VLAN " + ("/".join(map(str, row["vlans"])) or "untagged"))
        parts.append(f'<circle cx="{x}" cy="{y}" r="7" fill="{color}"><title>{label}</title></circle><text x="{x + 10}" y="{y - 9}" font-size="10">{label}</text>')
    parts.append("</svg>")
    return "".join(parts)


def document(report):
    escape = lambda value: html.escape(str(value))
    scope = report["scope"]
    rows = []
    for asset in report["assets"]:
        cells = [asset["mac"], "/".join(map(str, asset["vlans"])) or "untagged",
                 "Source observed" if asset["sourceObserved"] else "Destination only",
                 "; ".join(v["ip"] + " [" + v["basis"] + "]" for v in asset["ipObservations"]),
                 ", ".join(asset["observedProtocols"]),
                 ", ".join(asset["portHints"]) or "None",
                 json.dumps(asset["advertisedIdentity"]), "Unclassified / not confirmed"]
        rows.append("<tr>" + "".join("<td>" + escape(c) + "</td>" for c in cells) + "</tr>")
    limits = "".join("<li>" + escape(v) + "</li>" for v in report["coverage"]["limitations"])
    source_rows = "".join("<tr><td>" + escape(v["file"]) + "</td><td><code>" +
                          v["sha256"] + "</code></td><td>" + escape(v["custody"]) + "</td></tr>"
                          for v in report["sources"])
    return """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Guardian Posse — Passive OT Inventory</title>
<style>body{font:15px/1.55 system-ui,sans-serif;color:#172b3a;margin:0;background:#eef3f7}header{background:#102839;color:white;padding:28px 5%}main{max-width:1450px;margin:auto;padding:24px}section{background:white;padding:22px;margin:18px 0;border:1px solid #ccd8df}h1{margin:6px 0}h2{color:#11546a}.notice{border-left:5px solid #b7791f;padding:12px;background:#fff7df}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ccd8df;padding:8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eaf3f6}code{word-break:break-all}svg{width:100%;max-height:790px}input{padding:10px;width:min(95%,500px);margin:12px 0}.scroll{overflow-x:auto}a{color:#075875}.stats{display:flex;flex-wrap:wrap;gap:18px}.stat{padding:15px;background:#eaf3f6}small{color:#4a6272}@media print{body{background:white}section{break-inside:auto}input{display:none}header{background:white;color:#172b3a}table{font-size:8pt}tr{break-inside:avoid}}</style></head><body>""" + (
        "<header><small style=\"color:#bce9ee\">GUARDIAN POSSE · PASSIVE OT ASSESSMENT</small>"
        "<h1>Equipment inventory &amp; Layer 2 observations</h1><p>" + escape(scope["engagement"]) +
        " · " + escape(scope["observationDomain"]) + "</p></header><main>"
        "<section class=\"notice\"><strong>Observed evidence—not a complete inventory, physical wiring map or compliance determination.</strong>"
        "<p>No active enrichment was performed. This report does not verify zero-transmit capture, owner authorization, native installation or capture-point coverage.</p>"
        "<p>Authorization reference: " + escape(scope["authorizationReference"]) + "</p></section>"
        "<section><h2>Scope and coverage</h2><p>Declared capture point: " + escape(scope["capturePoint"]) +
        " · Interface: " + escape(scope["interface"]) + " · VLANs: " + escape(scope["vlanIds"]) +
        " · Untagged allowed: " + escape(scope["includeUntagged"]) + "</p><p>" +
        escape(scope["validFrom"]) + " → " + escape(scope["validUntil"]) +
        "</p><div class=\"stats\"><div class=\"stat\"><b>" + str(len(report["assets"])) +
        "</b> observed MAC/VLAN entries</div><div class=\"stat\"><b>" + str(len(report["links"])) +
        "</b> directed communication relationships</div></div><pre>" +
        escape(json.dumps(report["counts"], indent=2)) + "</pre><ul>" + limits +
        "</ul><p>Decoder gaps: " + escape(json.dumps(report["decoderGaps"])) + "</p></section>"
        "<section><h2>Observed Layer 2 communication map</h2>"
        "<p>Arrows show observed Ethernet traffic, not switch ports or physical cables. "
        "Green: source observed. Amber: destination only. Preview limited to the first 60 entries/500 links; "
        "the complete scoped graph is in <a href=\"network-map.graphml\">GraphML</a>.</p>" +
        map_svg(report) + "</section><section><h2>Equipment listing</h2>"
        "<p><a href=\"equipment.csv\">CSV</a> · <a href=\"inventory.json\">Full inventory JSON</a> · "
        "<a href=\"enrichment-review.json\">Unresolved identity review queue</a></p>"
        "<label>Filter observed equipment <input id=\"filter\" type=\"search\" placeholder=\"MAC, VLAN, protocol, advertised identity\"></label>"
        "<div class=\"scroll\"><table id=\"equipment\"><thead><tr>" +
        "".join("<th>" + v + "</th>" for v in ["MAC", "VLAN stack", "Observation", "IP claims—not ownership",
                                                  "Observed protocols", "Port hints only", "Advertised identity", "Equipment role"]) +
        "</tr></thead><tbody>" + "".join(rows) + "</tbody></table></div></section>"
        "<section><h2>Capture provenance</h2><p>Scope SHA-256: <code>" + report["scopeSha256"] +
        "</code>. Checksums are not device signatures.</p><table><tr><th>Input</th><th>SHA-256</th><th>Custody</th></tr>" +
        source_rows + "</table></section></main><script>document.getElementById('filter').addEventListener('input',function(){const q=this.value.toLowerCase();document.querySelectorAll('#equipment tbody tr').forEach(r=>{r.hidden=!r.textContent.toLowerCase().includes(q)})})</script></body></html>"
    )


def publish(report, output):
    output = Path(output)
    parent = output.parent
    if not output.is_absolute() or parent.resolve() != parent:
        raise ValueError("CANONICAL_PRIVATE_OUTPUT_PARENT_REQUIRED")
    info = parent.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError("PRIVATE_OPERATOR_OWNED_OUTPUT_PARENT_REQUIRED")
    files = {
        "inventory.json": json.dumps(report, indent=2) + "\n",
        "equipment.csv": inventory_csv(report),
        "network-map.graphml": graphml(report),
        "report.html": document(report),
        "scope.json": json.dumps(report["scope"], indent=2) + "\n",
        "enrichment-review.json": json.dumps({
            "activeEnrichment": "DISABLED", "dispatchAuthority": False,
            "reviewOnly": [{"assetId": a["id"], "identityStatus": "ADVERTISED_ONLY" if a["advertisedIdentity"]
                            else "UNRESOLVED", "role": a["role"]} for a in report["assets"]],
            "nextGate": "Separate OT technique, target, time-window and safety approval required",
        }, indent=2) + "\n",
    }
    # Exclusive directory creation. Partial output stays for review, never overwritten.
    output.mkdir(mode=0o700)
    rows = []
    for name, text in files.items():
        value = text.encode()
        fd = os.open(output / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "wb") as stream:
            stream.write(value)
            stream.flush()
            os.fsync(stream.fileno())
        rows.append({"file": name, "bytes": len(value), "sha256": hashlib.sha256(value).hexdigest()})
    manifest = {"schema": "gp.passive-l2-report-manifest.v1", "status": "LOCAL_ANALYSIS_COMPLETE",
                "files": rows, "signature": "NONE", "hardwareAcceptance": "NOT_VERIFIED",
                "activeEnrichment": "DISABLED"}
    fd = os.open(output / "report-manifest.json", os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as stream:
        json.dump(manifest, stream, indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    directory = os.open(output, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)
