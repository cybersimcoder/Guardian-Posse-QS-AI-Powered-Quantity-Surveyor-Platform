#!/usr/bin/env python3
"""Inspect the inert signed runtime and PostgreSQL catalogs; emit a non-secret draft."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import socket
import stat
import sys

STARTUP = Path("/usr/local/libexec/guardian-posse-cloud/connect-pilot-startup.py")
STARTUP_SHA256 = "10a79c89b3767130094f2820b35e909716070e3139f03e63582ea90b62aa874c"
DATABASE = "gp_pilot_synthetic"
ROLES = ("gp_pilot_owner", "gp_pilot_migrator", "gp_pilot_app")
ENV_NAMES = ("PORT", "DATABASE_URL", "SESSION_SECRET", "PLATFORM_ENCRYPTION_KEY",
             "API_KEY_ENCRYPTION_KEY", "GP_AUTH_MODE", "CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY")
SQL = """
BEGIN TRANSACTION READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '1s';
SELECT jsonb_build_object(
  'serverVersionNum', current_setting('server_version_num')::integer,
  'dataDirectory', current_setting('data_directory'),
  'listenAddresses', current_setting('listen_addresses'),
  'port', current_setting('port')::integer,
  'dataChecksums', current_setting('data_checksums'),
  'passwordEncryption', current_setting('password_encryption'),
  'hbaParseErrors', (SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL),
  'proposedDatabaseExists', EXISTS(SELECT 1 FROM pg_database WHERE datname='gp_pilot_synthetic'),
  'otherDatabaseCount', (SELECT count(*) FROM pg_database WHERE NOT datistemplate AND datname<>'postgres'),
  'postgresPublicTableCount', (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                              WHERE n.nspname='public' AND c.relkind IN ('r','p')),
  'proposedRolesPresent', jsonb_build_object(
    'gp_pilot_owner', EXISTS(SELECT 1 FROM pg_roles WHERE rolname='gp_pilot_owner'),
    'gp_pilot_migrator', EXISTS(SELECT 1 FROM pg_roles WHERE rolname='gp_pilot_migrator'),
    'gp_pilot_app', EXISTS(SELECT 1 FROM pg_roles WHERE rolname='gp_pilot_app'))
);
ROLLBACK;
"""


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def load_controls():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1",
            "root on gp-cloud-pilot-1 is required")
    for entry in reversed([STARTUP] + list(STARTUP.parents)):
        s = entry.lstat()
        kind = stat.S_ISREG(s.st_mode) if entry == STARTUP else stat.S_ISDIR(s.st_mode)
        require(kind and s.st_uid == 0 and not s.st_mode & 0o7022,
                "unsafe startup control or ancestor")
        if entry == STARTUP:
            require(s.st_nlink == 1, "hardlinked startup control")
    fd = os.open(STARTUP, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        raw = source.read(65537)
    require(len(raw) <= 65536 and hashlib.sha256(raw).hexdigest() == STARTUP_SHA256,
            "installed startup control does not match its independent pin")
    controls = {"__name__": "pinned_configuration_controls"}
    exec(compile(raw, str(STARTUP), "exec"), controls)
    binding, archive = controls["context"]()
    return controls, binding, archive


def validate_database(data):
    require(isinstance(data, dict), "database report is not an object")
    require(type(data.get("serverVersionNum")) is int
            and 150000 <= data["serverVersionNum"] < 160000, "unexpected PostgreSQL major version")
    for key, value in {
        "dataDirectory": "/srv/guardian-posse/postgresql/15/gppilot",
        "listenAddresses": "127.0.0.1", "port": 5432,
        "dataChecksums": "on", "passwordEncryption": "scram-sha-256", "hbaParseErrors": 0,
    }.items():
        require(type(data.get(key)) is type(value) and data[key] == value,
                "database foundation differs: " + key)
    require(type(data.get("proposedDatabaseExists")) is bool, "missing database existence observation")
    for key in ("otherDatabaseCount", "postgresPublicTableCount"):
        require(type(data.get(key)) is int and data[key] >= 0, "invalid metadata count: " + key)
    roles = data.get("proposedRolesPresent")
    require(isinstance(roles, dict) and set(roles) == set(ROLES)
            and all(type(value) is bool for value in roles.values()), "invalid proposed-role observations")
    return data


def inspect_runtime(controls, archive):
    files = sorted((controls["RUNTIME"] / "api-server/dist").glob("*.mjs"))
    require(0 < len(files) <= 256, "unexpected top-level signed bundle inventory")
    markers = {key: False for key in ENV_NAMES}
    total = 0
    ddl = False
    for path in files:
        size, _, raw = archive["read_checked"](path, 0, 16 * 1024 * 1024, True)
        total += size
        require(total <= 64 * 1024 * 1024, "signed bundle inspection cap exceeded")
        for key in markers:
            markers[key] |= key.encode() in raw
        ddl |= b"CREATE TABLE" in raw or b"ALTER TABLE" in raw
    return {"filesInspected": len(files), "bytesInspected": total,
            "environmentNameMarkers": markers, "ddlStringsObserved": ddl,
            "staticHintsOnly": True, "authenticationCoverageQualified": False,
            "schemaCompletenessQualified": False}


def configuration_draft(controls, database, runtime):
    review = []
    if database["proposedDatabaseExists"]:
        review.append("Proposed database already exists; preserve and inspect separately.")
    if any(database["proposedRolesPresent"].values()):
        review.append("Proposed role names already exist; do not replace identities or credentials.")
    if database["otherDatabaseCount"] or database["postgresPublicTableCount"]:
        review.append("Existing non-template database or public tables require scoped review.")
    return {
        "status": "PILOT_AUTH_DATABASE_CONFIGURATION_DRAFT_NOT_APPLIED",
        "manifestSha256": controls["MANIFEST"],
        "databaseFoundation": database, "signedRuntimeStaticHints": runtime,
        "proposedDatabase": {
            "name": DATABASE, "host": "127.0.0.1", "port": 5432,
            "ownerRole": ROLES[0], "migrationRole": ROLES[1], "runtimeRole": ROLES[2],
            "roleDesign": "DRAFT_REQUIRES_SIGNED_STARTUP_DDL_REVIEW",
            "schemaState": "NOT_APPLIED_OR_QUALIFIED", "applicationDatabaseContentsInspected": False,
        },
        "authentication": {
            "targetModeSelected": False, "providerChanged": False,
            "workspaceClerkKeysCopied": False, "outboundPolicyChanged": False,
            "hostedClerkConnectivityQualified": False, "localAuthCoverageQualified": False,
            "requiredDecision": "Preserve identity ownership; qualify the selected mode under existing isolation.",
        },
        "environmentContract": {
            "publicConfigurationNames": ["NODE_ENV", "PORT", "GP_AUTH_MODE"],
            "targetLocalSecretNames": ["DATABASE_URL", "SESSION_SECRET", "PLATFORM_ENCRYPTION_KEY"],
            "conditionalSecretNames": ["API_KEY_ENCRYPTION_KEY", "CLERK_SECRET_KEY"],
            "conditionalPublicNames": ["CLERK_PUBLISHABLE_KEY"],
            "credentialsGenerated": False, "environmentFileWritten": False,
            "note": "Names are a draft contract, not proof that every conditional feature is configured.",
        },
        "requiredBeforeActivation": [
            "Qualify the chosen browser/API identity path without weakening outbound isolation.",
            "Prepare an exact-release schema/migration plan and startup DDL privilege review.",
            "Generate separate target-local credentials through an approved secret-handling path.",
            "Qualify port binding, environment delivery and background scheduler/side-effect controls.",
            "Perform separately admitted synthetic application acceptance.",
        ],
        "manualReview": review,
        "credentialsCreated": False, "schemaChanged": False, "applicationAccountCreated": False,
        "serviceEnabled": False, "applicationStarted": False, "activationBlocked": True,
    }


def prepare_from_source(source):
    require(isinstance(source, bytes) and 0 < len(source) <= 65536, "invalid preparation helper source")
    controls, binding, archive = load_controls()
    directory = binding["private_lock_directory"]()
    fd = os.open(directory / "service-startup.lock",
                 os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        s = os.fstat(lock.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and s.st_nlink == 1
                and not s.st_mode & 0o077, "unsafe shared startup lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        controls["validate_account"]()
        controls["check_loaded"](controls["SERVICE"], controls["UNIT_FILE"], production=True)
        print("CONFIGURATION_STEP=verify_signed_runtime", file=sys.stderr, flush=True)
        controls["verify_binding"]()
        runtime = inspect_runtime(controls, archive)
        print("CONFIGURATION_STEP=read_only_postgresql_catalogs", file=sys.stderr, flush=True)
        result = controls["run"]([
            "/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/psql",
            "--no-psqlrc", "--no-password", "--quiet", "--tuples-only", "--no-align",
            "--host=/var/run/postgresql", "--port=5432",
            "--dbname=dbname=postgres user=postgres passfile=/dev/null connect_timeout=5",
            "--set=ON_ERROR_STOP=1", "--command=" + SQL,
        ], timeout=30)
        database = validate_database(json.loads(result.stdout))
        controls["check_loaded"](controls["SERVICE"], controls["UNIT_FILE"], production=True)
        report = configuration_draft(controls, database, runtime)
        report["helperSha256"] = hashlib.sha256(source).hexdigest()
        print(json.dumps(report, indent=2))


if __name__ == "__main__":
    sys.exit("Use the checksum-checked Cloud Shell launcher; no configuration is applied by this helper.")
