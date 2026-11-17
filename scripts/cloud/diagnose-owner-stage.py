#!/usr/bin/env python3
"""Read-only, message-redacted diagnosis for the existing private Google pilot.

Run through the owner's authenticated IAP session. Never imports an installed
controller, reads credentials, changes a database, or prints response bodies.
"""
import json
import os
import re
import socket
import subprocess
import urllib.error
import urllib.request

HOST = "gp-cloud-pilot-1"
DATABASE = "gp_pilot_synthetic"
RELATIONS = (
    "platform_users", "qs_projects", "white_label_partners",
    "kev_catalog", "kev_control_map", "gp_cloud_schema_admission",
)
SERVICE_RELATIONS = ("white_label_partners", "kev_catalog", "kev_control_map")
ROUTES = ("/api/white-label-registry", "/api/kev/stats")
UNITS = (
    "gp-cloud-app-a7338909369d.service",
    "gp-cloud-browser-ecb1419c8427.service",
)
PROPERTIES = ("Id", "ActiveState", "SubState", "UnitFileState", "Restart", "NRestarts")
MAX_RESPONSE_BYTES = 65536


def error_category(value):
    """Classify error text in memory; never echo arbitrary messages/identifiers."""
    if not isinstance(value, str):
        return "unspecified"
    message = value.lower()
    for needle, category in (
        ("does not exist", "missing_database_object"),
        ("permission denied", "database_permission_denied"),
        ("timeout", "timeout"), ("timed out", "timeout"),
        ("too many clients", "database_connections_exhausted"),
        ("remaining connection slots", "database_connections_exhausted"),
        ("connection refused", "connection_refused"),
        ("econnrefused", "connection_refused"),
        ("database_unavailable", "database_unavailable"),
    ):
        if needle in message:
            return category
    return "unclassified"


def public_probe(port, route):
    if port not in (8080, 3100) or route not in ROUTES:
        raise ValueError("probe target not admitted")
    result = {"port": port, "path": route}
    # Explicitly disable ambient proxies and redirects. These are loopback reads,
    # not transport-authenticated browser requests or a new session.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        request = urllib.request.Request(
            f"http://127.0.0.1:{port}{route}", headers={"Accept": "application/json"})
        try:
            response = opener.open(request, timeout=6)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            result["httpStatus"] = response.status
            mime = response.headers.get_content_type()
            result["contentType"] = mime if mime in ("application/json", "text/html") else "other"
            body = response.read(MAX_RESPONSE_BYTES + 1)
            result["bodyWithinLimit"] = len(body) <= MAX_RESPONSE_BYTES
            if response.status >= 400 and mime == "application/json" and result["bodyWithinLimit"]:
                try:
                    payload = json.loads(body)
                    result["errorCategory"] = error_category(
                        payload.get("error") if isinstance(payload, dict) else None)
                except (ValueError, UnicodeError):
                    result["errorCategory"] = "invalid_json"
    except (OSError, TimeoutError, urllib.error.URLError):
        result["transportFailure"] = True
    return result


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def run_readonly(command, timeout=12):
    try:
        result = subprocess.run(command, capture_output=True, timeout=timeout, check=False)
        if len(result.stdout) > 1024 * 1024:
            return {"exitCode": result.returncode, "outputExceededLimit": True}, b""
        # stderr may contain SQL text/connection details. It never leaves here.
        return {"exitCode": result.returncode}, result.stdout
    except (OSError, subprocess.TimeoutExpired):
        return {"commandUnavailableOrTimedOut": True}, b""


def catalog_check():
    names = ",".join("'" + name + "'" for name in RELATIONS)
    service_names = ",".join("'" + name + "'" for name in SERVICE_RELATIONS)
    sql = (
        "BEGIN READ ONLY; SET LOCAL statement_timeout='5s'; "
        "SELECT json_build_object('relations',"
        "(SELECT json_object_agg(name,to_regclass('public.'||name) IS NOT NULL)"
        f" FROM unnest(ARRAY[{names}]) name),"
        "'serviceRelations',(SELECT json_object_agg(name,"
        "to_regclass('gp_pilot_app.'||name) IS NOT NULL)"
        f" FROM unnest(ARRAY[{service_names}]) name),"
        "'runtimeCanCreateSchema',has_schema_privilege("
        "'gp_pilot_app','public','CREATE'),"
        "'selectPrivileges',(SELECT COALESCE(json_object_agg(c.relname,"
        "has_table_privilege('gp_pilot_app',c.oid,'SELECT')),'{}'::json)"
        " FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace"
        f" WHERE n.nspname='public' AND c.relname IN ({names}))); COMMIT;"
    )
    metadata, output = run_readonly([
        "/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/psql",
        "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
        "--host=/var/run/postgresql", "--dbname=" + DATABASE, "--command=" + sql,
    ])
    if metadata.get("exitCode") != 0:
        return metadata
    try:
        parsed = json.loads(output)
        # Reconstruct an exact allowlisted shape, not arbitrary database output.
        for key in ("relations", "selectPrivileges"):
            metadata[key] = {name: parsed[key][name] for name in RELATIONS
                             if type(parsed[key].get(name)) is bool}
        metadata["serviceRelations"] = {
            name: parsed["serviceRelations"][name] for name in SERVICE_RELATIONS
            if type(parsed["serviceRelations"].get(name)) is bool
        }
        if type(parsed.get("runtimeCanCreateSchema")) is bool:
            metadata["runtimeCanCreateSchema"] = parsed["runtimeCanCreateSchema"]
    except (ValueError, TypeError, KeyError):
        return {"exitCode": 0, "catalogResponseInvalid": True}
    return metadata


def service_check(unit):
    if unit not in UNITS:
        raise ValueError("unit not admitted")
    metadata, output = run_readonly([
        "/usr/bin/systemctl", "show", unit,
        *["--property=" + name for name in PROPERTIES],
    ])
    metadata["unit"] = unit
    # Never ask systemd for Environment, ExecStart or unrestricted properties.
    for line in output.decode("utf8", errors="replace").splitlines():
        key, _, value = line.partition("=")
        if key in PROPERTIES and re.fullmatch(r"[A-Za-z0-9@_.:-]{1,100}", value):
            metadata[key] = value
    return metadata


def main():
    if os.geteuid() != 0 or socket.gethostname() != HOST:
        raise SystemExit("Refused: expected root on the existing admitted pilot host")
    report = {
        "schema": "gp.owner-stage-diagnosis.v1",
        "scope": "read-only; no authenticated business operation or restore performed",
        "services": [service_check(unit) for unit in UNITS],
        "catalog": catalog_check(),
        "publicEndpoints": [public_probe(port, route) for port in (8080, 3100) for route in ROUTES],
        "databaseChanged": False, "servicesChanged": False,
        "credentialsRead": False, "productionQualified": False,
    }
    print(json.dumps(report, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
