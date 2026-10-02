"""Opt-in bounded, signed, read-only GP relay V2 endpoints.

Legacy /api/relay/<id> routes are intentionally untouched. V2 is registered
only when GP_RELAY_READ_PROTOCOL=gp-readonly-v2.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Callable, Mapping

from flask import Flask, Response, request
from sqlalchemy import text


PROTOCOL_HEADER = "X-GP-Protocol"
PROTOCOL = "gp-readonly-v2"
MAX_BODY_BYTES = 0
MAX_RESPONSE_BYTES = 1024 * 1024
CLOCK_WINDOW_SECONDS = 300
NONCE_RETENTION_SECONDS = 2 * CLOCK_WINDOW_SECONDS + 60
_NONCE_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$")
_IDENTIFIER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
_KEY_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
_SIGNATURE_RE = re.compile(r"^[0-9a-fA-F]{64}$")
_SAFE_LABEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._:-]{0,127}$")
_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$")
_SECRETISH_RE = re.compile(
    r"(?:bearer\s|password|api[_ -]?key|access[_ -]?token|secret|-----BEGIN|@|https?://)",
    re.IGNORECASE,
)

_ROUTES = {
    service: f"/api/relay/read-v2/{service}"
    for service in (
        "manifest", "governance", "ot-intelligence", "pcm-telemetry", "portfolio",
        "security-overview", "security-alerts", "security-capabilities",
        "compliance-posture", "threat-intelligence",
    )
}

# These are metadata-only response schemas. Unknown fields are discarded,
# and nested values are constrained by their parent field's schema.
_SAFE_FIELDS = {
    "security-overview": {
        "status", "generatedAtUTC", "sourceCounts", "counts", "updatedAtUTC", "statusHash",
    },
    "security-alerts": {"count", "alerts", "generatedAtUTC", "sourceCounts"},
    "compliance-posture": {"status", "generatedAtUTC", "sourceCounts", "counts", "updatedAtUTC", "statusHash"},
    "threat-intelligence": {"count", "sources", "generatedAtUTC", "sourceCounts", "updatedAtUTC"},
    "governance": {"status", "generatedAtUTC", "counts", "sourceCounts", "updatedAtUTC", "statusHash"},
    "ot-intelligence": {"status", "generatedAtUTC", "counts", "sourceCounts", "updatedAtUTC", "statusHash"},
    "pcm-telemetry": {"status", "generatedAtUTC", "counts", "sourceCounts", "updatedAtUTC", "statusHash"},
    "portfolio": {"status", "generatedAtUTC", "counts", "sourceCounts", "updatedAtUTC", "statusHash"},
}
_NESTED_FIELDS = {
    "sourceCounts": None,  # mapping of bounded source labels to integer counts
    "counts": None,  # mapping of bounded count names to integer counts
    "alerts": {"id", "status", "severity", "category", "createdAtUTC", "updatedAtUTC", "sourceHash"},
    "sources": {"name", "status", "updatedAtUTC", "recordCount", "statusHash"},
}
_SAFE_TEXT_FIELDS = {
    "status", "generatedAtUTC", "updatedAtUTC", "statusHash", "id", "severity",
    "category", "name", "sourceHash",
}


class RelayConfigurationError(RuntimeError):
    """Raised during trusted app bootstrap when the receiver is misconfigured."""


class NativeSourceUnsupported(RuntimeError):
    """Native model/service is not available as a safe read-only source."""


def _configured(app: Flask, config_name: str, env_name: str, default: str | None = None) -> str | None:
    value = app.config.get(config_name)
    if value is None:
        value = os.environ.get(env_name, default)
    return value


def _load_settings(app: Flask) -> dict[str, Any]:
    protocol_setting = _configured(app, "GP_RELAY_READ_PROTOCOL", "GP_RELAY_READ_PROTOCOL", "legacy")
    if protocol_setting != PROTOCOL:
        if protocol_setting in (None, "", "legacy"):
            return {}
        raise RelayConfigurationError("GP_RELAY_READ_PROTOCOL must be legacy or gp-readonly-v2")
    # Prefer a dedicated V2 secret. The legacy key is a compatibility fallback
    # only when the V2-specific setting is absent; never mutate the host's key.
    current_key = _configured(app, "GP_RELAY_READ_SIGNING_KEY", "GP_RELAY_READ_SIGNING_KEY")
    if current_key is None:
        current_key = _configured(app, "KOJIE_API_KEY", "KOJIE_API_KEY")
    relay_id = _configured(app, "GP_RELAY_ID", "GP_RELAY_ID")
    owner_id = _configured(app, "GP_RELAY_READ_OWNER_USER_ID", "GP_RELAY_READ_OWNER_USER_ID")
    if not isinstance(current_key, str) or len(current_key.encode("utf-8")) < 32:
        raise RelayConfigurationError(
            "GP_RELAY_READ_SIGNING_KEY (or absent-setting KOJIE_API_KEY fallback) "
            "must be a string of at least 32 UTF-8 bytes"
        )
    if not relay_id or not _IDENTIFIER_RE.fullmatch(relay_id):
        raise RelayConfigurationError("GP_RELAY_ID is required and must be a bounded identifier")
    if (not isinstance(owner_id, str) or not _IDENTIFIER_RE.fullmatch(owner_id)
            or owner_id.lower() in {"*", "all", "global", "none", "null"}):
        raise RelayConfigurationError("GP_RELAY_READ_OWNER_USER_ID must be an explicit owner identifier")
    key_id = _configured(app, "GP_RELAY_READ_KEY_ID", "GP_RELAY_READ_KEY_ID", "kojie-relay-read")
    tenant_id = _configured(app, "GP_RELAY_READ_TENANT_ID", "GP_RELAY_READ_TENANT_ID", "kojie.works")
    if not key_id or not _KEY_ID_RE.fullmatch(key_id):
        raise RelayConfigurationError("GP_RELAY_READ_KEY_ID must be a bounded key identifier")
    if not tenant_id or not _IDENTIFIER_RE.fullmatch(tenant_id):
        raise RelayConfigurationError("GP_RELAY_READ_TENANT_ID must be a bounded identifier")
    previous_key = _configured(app, "GP_RELAY_READ_PREVIOUS_KEY", "GP_RELAY_READ_PREVIOUS_KEY")
    previous_key_id = _configured(app, "GP_RELAY_READ_PREVIOUS_KEY_ID", "GP_RELAY_READ_PREVIOUS_KEY_ID")
    if bool(previous_key) != bool(previous_key_id):
        raise RelayConfigurationError("previous key and key ID must be configured together")
    if previous_key and (not isinstance(previous_key, str) or len(previous_key.encode("utf-8")) < 32):
        raise RelayConfigurationError("GP_RELAY_READ_PREVIOUS_KEY must be at least 32 UTF-8 bytes")
    if previous_key_id and (not _KEY_ID_RE.fullmatch(previous_key_id) or previous_key_id == key_id):
        raise RelayConfigurationError("previous key ID must be valid and differ from current key ID")
    owner_lookup = app.config.get("KOJIE_RELAY_OWNER_LOOKUP")
    if owner_lookup is None:
        owner_lookup = _native_owner_lookup
    if not callable(owner_lookup):
        raise RelayConfigurationError("KOJIE_RELAY_OWNER_LOOKUP must be a LocalAgentRelay lookup")
    override_providers = app.config.get("KOJIE_READONLY_PROVIDERS", {})
    if not isinstance(override_providers, Mapping):
        raise RelayConfigurationError("KOJIE_READONLY_PROVIDERS must be a provider mapping")
    provider_services = {"governance", "ot-intelligence", "pcm-telemetry", "portfolio",
                         "security-overview", "security-alerts", "compliance-posture",
                         "threat-intelligence"}
    if any(key not in provider_services or not callable(provider)
           for key, provider in override_providers.items()):
        raise RelayConfigurationError("KOJIE_READONLY_PROVIDERS contains an unknown or non-callable service")
    db = app.config.get("KOJIE_RELAY_DB") or app.extensions.get("sqlalchemy")
    if db is None or not hasattr(db, "session"):
        raise RelayConfigurationError("KOJIE_RELAY_DB must be the host SQLAlchemy extension")
    providers = _native_providers()
    providers.update(override_providers)
    return {
        "current_key": current_key.encode("utf-8"),
        "key_id": key_id,
        "previous_key": previous_key.encode("utf-8") if previous_key else None,
        "previous_key_id": previous_key_id,
        "tenant_id": tenant_id,
        "relay_id": relay_id,
        "owner_user_id": str(owner_id),
        "db": db,
        "owner_lookup": owner_lookup,
        "providers": providers,
    }


def _native_owner_lookup(*, relay_id: str, owner_user_id: str) -> Mapping[str, str] | None:
    """Resolve one exact, explicitly owned relay through GP's native model."""
    from models import LocalAgentRelay

    typed_owner_id = _typed_owner_id(LocalAgentRelay, owner_user_id)
    relay = LocalAgentRelay.query.filter_by(
        relay_id=relay_id, user_id=typed_owner_id, is_global=False
    ).with_entities(
        LocalAgentRelay.relay_id, LocalAgentRelay.user_id
    ).one_or_none()
    if relay is None:
        return None
    return {"relay_id": relay.relay_id, "owner_user_id": str(relay.user_id)}


def _typed_owner_id(model: Any, owner_user_id: str) -> Any:
    """Bind configured string owner ID using the native model column type."""
    column = getattr(model, "user_id", None)
    try:
        value_type = column.property.columns[0].type.python_type
    except (AttributeError, IndexError, NotImplementedError):
        return owner_user_id
    if value_type is int:
        if not owner_user_id.isdecimal():
            raise ValueError("Configured owner ID does not match the native integer user_id field.")
        return int(owner_user_id)
    return value_type(owner_user_id) if value_type is not str else owner_user_id


def _as_utc(value: Any) -> str | None:
    if value is None or not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def _native_security_overview(*, tenant_id: str, relay_id: str, owner_user_id: str) -> dict[str, Any]:
    from relay_security_telemetry import RelaySecurityAlert, RelaySecuritySnapshot
    from sqlalchemy import func

    snapshot = RelaySecuritySnapshot.query.filter_by(relay_id=relay_id).with_entities(
        RelaySecuritySnapshot.snapshot_at,
        RelaySecuritySnapshot.overall_score,
        RelaySecuritySnapshot.active_features,
        RelaySecuritySnapshot.active_alerts,
        RelaySecuritySnapshot.critical_alerts,
        RelaySecuritySnapshot.sovereign_hash,
    ).order_by(RelaySecuritySnapshot.snapshot_at.desc()).limit(1).first()
    open_alerts = RelaySecurityAlert.query.filter_by(
        relay_id=relay_id, status="open"
    ).with_entities(func.count()).scalar() or 0
    critical_alerts = RelaySecurityAlert.query.filter_by(
        relay_id=relay_id, status="open", severity="critical"
    ).with_entities(func.count()).scalar() or 0
    if snapshot:
        snapshot_time = _as_utc(snapshot.snapshot_at)
        data_hash = snapshot.sovereign_hash or hashlib.sha256(
            f"{relay_id}:{snapshot_time}:{snapshot.overall_score}".encode("utf-8")
        ).hexdigest()
        counts = {
            "overallScore": int(snapshot.overall_score or 0),
            "activeFeatures": len(snapshot.active_features or []),
            "activeAlerts": int(snapshot.active_alerts or open_alerts),
            "criticalAlerts": int(snapshot.critical_alerts or critical_alerts),
        }
    else:
        snapshot_time = None
        data_hash = hashlib.sha256(f"{relay_id}:no-snapshot".encode("utf-8")).hexdigest()
        counts = {
            "overallScore": 0, "activeFeatures": 0,
            "activeAlerts": open_alerts, "criticalAlerts": critical_alerts,
        }
    return {
        "status": "available" if snapshot else "no-data",
        "updatedAtUTC": snapshot_time,
        "statusHash": data_hash,
        "sourceCounts": {"securitySnapshot": int(bool(snapshot)), "openAlerts": open_alerts},
        "counts": counts,
    }


def _native_security_alerts(*, tenant_id: str, relay_id: str, owner_user_id: str) -> dict[str, Any]:
    from relay_security_telemetry import RelaySecurityAlert
    from sqlalchemy import func

    base_query = RelaySecurityAlert.query.filter_by(relay_id=relay_id)
    total = base_query.with_entities(func.count()).scalar() or 0
    query = base_query.with_entities(
        RelaySecurityAlert.alert_id,
        RelaySecurityAlert.status,
        RelaySecurityAlert.severity,
        RelaySecurityAlert.feature_key,
        RelaySecurityAlert.created_at,
    ).order_by(RelaySecurityAlert.created_at.desc())
    alerts = []
    for alert in query.limit(200).all():
        created = _as_utc(alert.created_at)
        alert_id = str(alert.alert_id)
        severity = str(alert.severity or "unknown").lower()
        category = str(alert.feature_key or "unknown")
        status = str(alert.status or "unknown")
        opaque_hash = hashlib.sha256(
            "\n".join((relay_id, alert_id, created or "", severity, status, category)).encode("utf-8")
        ).hexdigest()
        alerts.append({
            "id": alert_id,
            "status": status,
            "severity": severity,
            "category": category,
            "createdAtUTC": created,
            "sourceHash": opaque_hash,
        })
    return {"count": total, "alerts": alerts, "sourceCounts": {"securityAlerts": total}}


def _native_capabilities() -> dict[str, Any]:
    from relay_security_telemetry import SECURITY_FEATURES

    features = []
    for key, feature in SECURITY_FEATURES.items():
        features.append({
            "key": key,
            "name": feature.get("name", key),
            "short": feature.get("short", key),
            "category": feature.get("category", "unknown"),
            "nistControls": list(feature.get("nist_controls", [])),
            "label": "registered_catalog_only",
        })
    return {
        "catalogStatus": "declared_not_operational_proof",
        "features": features,
        "featureCount": len(features),
        "certification": "not_asserted",
        "receiverCustody": "not_asserted",
    }


def _native_threat_intelligence(*, tenant_id: str, relay_id: str, owner_user_id: str) -> dict[str, Any]:
    from models import ThreatIntelligence
    from sqlalchemy import func

    typed_owner_id = _typed_owner_id(ThreatIntelligence, owner_user_id)
    query = ThreatIntelligence.query.filter_by(user_id=typed_owner_id, is_active=True)
    total = query.with_entities(func.count()).scalar() or 0
    latest_created = query.with_entities(func.max(ThreatIntelligence.created_at)).scalar()
    return {
        "count": total,
        "updatedAtUTC": _as_utc(latest_created) if latest_created else None,
        "sources": [{
            "name": "ThreatIntelligence",
            "status": "available" if total else "empty",
            "updatedAtUTC": _as_utc(latest_created) if latest_created else None,
            "recordCount": total,
        }],
        "sourceCounts": {"ownerThreatIntelRecords": total},
    }


def _native_compliance_unsupported(**kwargs: Any) -> dict[str, Any]:
    # compliance_auto_tracker.py is not a safe read adapter: it can create/
    # write events. Do not call it from this GET integration.
    raise NativeSourceUnsupported("No verified read-only compliance model adapter is available.")


def _native_providers() -> dict[str, Callable[..., Any]]:
    return {
        "security-overview": _native_security_overview,
        "security-alerts": _native_security_alerts,
        "compliance-posture": _native_compliance_unsupported,
        "threat-intelligence": _native_threat_intelligence,
    }


def _bootstrap_ledger(db: Any) -> None:
    """Verify migrated ledger at trusted startup; never create request schema."""
    db.session.execute(text(
        "SELECT key_id, tenant_id, nonce_digest FROM kojie_gp_relay_nonce_ledger WHERE 1 = 0"
    ))
    db.session.rollback()


def _request_message(path: str, timestamp: str, nonce: str, key_id: str, tenant_id: str, relay_id: str) -> bytes:
    fields = ["GP-READ-V2", "GET", path, hashlib.sha256(b"").hexdigest(),
              timestamp, nonce, key_id, tenant_id, relay_id]
    return "\n".join(fields).encode("utf-8")


def _response_message(status: int, path: str, body: bytes, auth: Mapping[str, str]) -> bytes:
    fields = ["GP-READ-RESPONSE-V2", str(status), path, hashlib.sha256(body).hexdigest(),
              auth["timestamp"], auth["nonce"], auth["key_id"], auth["tenant_id"], auth["relay_id"]]
    return "\n".join(fields).encode("utf-8")


def _json_response(payload: dict[str, Any], status: int, path: str, auth: Mapping[str, str] | None = None,
                   signing_key: bytes | None = None) -> Response:
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
    if len(body) > MAX_RESPONSE_BYTES:
        payload = {"error": {"code": "response_too_large", "message": "Response exceeds the 1 MiB limit."}}
        status = 500
        body = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    response = Response(body, status=status, content_type="application/json; charset=utf-8")
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if auth is not None and signing_key is not None:
        response.headers["X-GP-Response-Signature"] = hmac.new(
            signing_key, _response_message(status, path, body, auth), hashlib.sha256
        ).hexdigest()
    return response


def _error(code: str, message: str, status: int, path: str, auth: Mapping[str, str] | None = None,
           signing_key: bytes | None = None) -> Response:
    return _json_response({"error": {"code": code, "message": message}}, status, path, auth, signing_key)


def _claim_nonce(db: Any, key_id: str, tenant_id: str, nonce: str, relay_id: str) -> bool:
    nonce_digest = hashlib.sha256(nonce.encode("ascii")).hexdigest()
    try:
        result = db.session.execute(text(
            "INSERT INTO kojie_gp_relay_nonce_ledger "
            "(key_id, tenant_id, nonce_digest, relay_id, consumed_at_utc) "
            "VALUES (:key_id, :tenant_id, :nonce_digest, :relay_id, :consumed_at_utc) "
            "ON CONFLICT (key_id, tenant_id, nonce_digest) DO NOTHING"
        ), {
            "key_id": key_id, "tenant_id": tenant_id, "nonce_digest": nonce_digest,
            "relay_id": relay_id,
            "consumed_at_utc": datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z"),
        })
        claimed = result.rowcount == 1
        # Claim must be durable before owner/data reads. Commit even on conflict
        # so the transaction has a well-defined end before returning the replay.
        db.session.commit()
        return claimed
    except Exception:
        db.session.rollback()
        raise


def _cleanup_stale_nonces(db: Any, key_id: str, tenant_id: str, batch_size: int = 500) -> int:
    """Delete a scoped batch only after exceeding every valid clock window."""
    cutoff = datetime.now(timezone.utc).timestamp() - NONCE_RETENTION_SECONDS
    cutoff_utc = datetime.fromtimestamp(cutoff, timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
    try:
        result = db.session.execute(text(
            "DELETE FROM kojie_gp_relay_nonce_ledger "
            "WHERE key_id = :key_id AND tenant_id = :tenant_id "
            "AND nonce_digest IN ("
            "SELECT nonce_digest FROM kojie_gp_relay_nonce_ledger "
            "WHERE key_id = :key_id AND tenant_id = :tenant_id "
            "AND consumed_at_utc < :cutoff_utc "
            "ORDER BY consumed_at_utc LIMIT :batch_size)"
        ), {
            "key_id": key_id, "tenant_id": tenant_id,
            "cutoff_utc": cutoff_utc, "batch_size": batch_size,
        })
        removed = max(0, int(result.rowcount or 0))
        db.session.commit()
        return removed
    except Exception:
        db.session.rollback()
        raise


def _clean_value(value: Any, parent_key: str | None = None) -> Any:
    if value is None or isinstance(value, bool) or isinstance(value, int):
        return value
    if isinstance(value, float):
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("non-finite value")
        return value
    if isinstance(value, str):
        if len(value.encode("utf-8")) > 160 or _SECRETISH_RE.search(value):
            raise ValueError("metadata string too long")
        if parent_key in ("generatedAtUTC", "updatedAtUTC", "createdAtUTC"):
            if not _UTC_RE.fullmatch(value):
                raise ValueError("invalid metadata timestamp")
        elif parent_key == "statusHash":
            if not _SIGNATURE_RE.fullmatch(value):
                raise ValueError("invalid metadata hash")
        elif parent_key == "severity":
            if value.lower() not in {"critical", "high", "medium", "low", "info", "informational", "unknown"}:
                raise ValueError("invalid metadata severity")
        elif not _SAFE_LABEL_RE.fullmatch(value):
            raise ValueError("invalid metadata label")
        return value
    if isinstance(value, list):
        if len(value) > 200:
            raise ValueError("metadata list too long")
        if parent_key in ("alerts", "sources"):
            allowed = _NESTED_FIELDS[parent_key]
            return [
                {k: _clean_value(v, k) for k, v in row.items()
                 if k in allowed and _valid_nested_type(k, v)}
                for row in value if isinstance(row, Mapping)
            ]
        return [_clean_value(item) for item in value]
    if isinstance(value, Mapping):
        if len(value) > 200:
            raise ValueError("metadata object too large")
        if parent_key in ("sourceCounts", "counts"):
            result = {}
            for key, item in value.items():
                if (isinstance(key, str) and _IDENTIFIER_RE.fullmatch(key)
                        and isinstance(item, int) and not isinstance(item, bool) and item >= 0):
                    result[key] = item
            return result
        return {str(k): _clean_value(v, str(k)) for k, v in value.items()}
    raise ValueError("unsupported metadata value")


def _valid_nested_type(key: str, value: Any) -> bool:
    if key in ("recordCount",):
        return isinstance(value, int) and not isinstance(value, bool) and value >= 0
    return value is None or isinstance(value, str)


def _safe_data(service: str, data: Any) -> dict[str, Any]:
    if not isinstance(data, Mapping):
        raise ValueError("provider must return a metadata object")
    safe = {}
    for key, value in data.items():
        if key not in _SAFE_FIELDS.get(service, set()):
            continue
        if key in ("alerts", "sources") and not isinstance(value, list):
            continue
        if key in ("counts", "sourceCounts") and not isinstance(value, Mapping):
            continue
        if key == "count" and (not isinstance(value, int) or isinstance(value, bool) or value < 0):
            continue
        if key in _SAFE_TEXT_FIELDS and not (value is None or isinstance(value, str)):
            continue
        safe[key] = _clean_value(value, key)
    return safe


def _metadata(service: str, tenant_id: str, data: dict[str, Any]) -> dict[str, Any]:
    return {
        "contractVersion": "gp-readonly-v2",
        "service": service,
        "tenantId": tenant_id,
        "generatedAtUTC": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "readOnly": True,
        "data": data,
    }


def _manifest() -> dict[str, Any]:
    return {
        "protocol": PROTOCOL,
        "readOnly": True,
        "certification": "not_asserted",
        "receiverCustody": "not_asserted",
        "services": [
            {"service": name, "path": path,
             "availability": (
                 "static_catalog" if name in ("manifest", "security-capabilities")
                 else "native_read_metadata" if name in ("security-overview", "security-alerts", "threat-intelligence")
                 else "unsupported" if name == "compliance-posture"
                 else "provider_required"
             )}
            for name, path in _ROUTES.items()
        ],
    }


def _capabilities() -> dict[str, Any]:
    catalog = _native_capabilities()
    catalog["capabilities"] = [
        {"service": name, "path": _ROUTES[name], "mode": "read-only",
         "sourceStatus": ("unsupported" if name == "compliance-posture" else "native-metadata")}
        for name in ("security-overview", "security-alerts", "compliance-posture", "threat-intelligence")
    ]
    return catalog


def register_kojie_readonly_relay(app: Flask, db: Any | None = None) -> bool:
    """Register fixed signed GET endpoints against the host's SQLAlchemy DB.

    V2 is opt-in. With the default/legacy protocol this function registers no
    endpoints and does not change the existing /api/relay/<id> route behavior.
    KOJIE_RELAY_OWNER_LOOKUP and KOJIE_READONLY_PROVIDERS can override native
    adapters for testing or host-specific verified read-only sources.
    """
    if db is not None:
        app.config["KOJIE_RELAY_DB"] = db
    settings = _load_settings(app)
    if not settings:
        return False
    try:
        with app.app_context():
            _bootstrap_ledger(settings["db"])
    except Exception:
        # Keep the host app available, but never bypass replay protection. The
        # first signed route attempt will fail closed with an explicit 503.
        # There is intentionally no request-time schema/bootstrap operation.
        try:
            settings["db"].session.rollback()
        except Exception:
            pass

    def endpoint(service: str, path: str) -> Callable[[], Response]:
        def handle() -> Response:
            if request.method != "GET":
                return _error("method_not_allowed", "Only GET is supported.", 405, path)
            required_headers = (
                PROTOCOL_HEADER, "X-GP-Timestamp", "X-GP-Nonce", "X-GP-Key-Id",
                "X-GP-Tenant-Id", "X-Relay-ID", "X-GP-Signature",
            )
            values = {name: request.headers.get(name, "") for name in required_headers}
            if any(not value or len(value) > 256 for value in values.values()):
                return _error("invalid_authentication", "Required authentication headers are invalid.", 401, path)
            timestamp = values["X-GP-Timestamp"]
            nonce = values["X-GP-Nonce"]
            key_id = values["X-GP-Key-Id"]
            tenant_id = values["X-GP-Tenant-Id"]
            relay_id = values["X-Relay-ID"]
            signature = values["X-GP-Signature"]
            if (any("\n" in value or "\r" in value for value in values.values())
                    or not _KEY_ID_RE.fullmatch(key_id)
                    or not _SIGNATURE_RE.fullmatch(signature)):
                return _error("invalid_authentication", "Required authentication headers are invalid.", 401, path)
            key = settings["current_key"] if key_id == settings["key_id"] else (
                settings["previous_key"] if key_id == settings["previous_key_id"] else None
            )
            if key is None:
                return _error("invalid_authentication", "Required authentication headers are invalid.", 401, path)
            auth = {"timestamp": timestamp, "nonce": nonce, "key_id": key_id,
                    "tenant_id": tenant_id, "relay_id": relay_id}
            expected = hmac.new(key, _request_message(path, timestamp, nonce, key_id, tenant_id, relay_id),
                                hashlib.sha256).hexdigest()
            if not hmac.compare_digest(expected, signature.lower()):
                return _error("invalid_authentication", "Required authentication headers are invalid.", 401, path)
            signed_error = lambda code, message, status: _error(code, message, status, path, auth, key)
            if (values[PROTOCOL_HEADER] != PROTOCOL
                    or not re.fullmatch(r"^[0-9]{1,12}$", timestamp)
                    or not _NONCE_RE.fullmatch(nonce)
                    or not _IDENTIFIER_RE.fullmatch(tenant_id)
                    or not _IDENTIFIER_RE.fullmatch(relay_id)):
                return signed_error("invalid_authentication", "Required authentication headers are invalid.", 401)
            try:
                request_time = int(timestamp)
            except ValueError:
                return signed_error("invalid_authentication", "Required authentication headers are invalid.", 401)
            if timestamp != str(request_time) or request_time <= 0:
                return signed_error("invalid_authentication", "Required authentication headers are invalid.", 401)
            if abs(int(time.time()) - request_time) > CLOCK_WINDOW_SECONDS:
                return signed_error("stale_request", "Request timestamp is outside the accepted window.", 401)
            if tenant_id != settings["tenant_id"] or relay_id != settings["relay_id"]:
                return signed_error("identity_mismatch", "Request identity is not configured for this receiver.", 403)
            try:
                claimed = _claim_nonce(settings["db"], key_id, tenant_id, nonce, relay_id)
            except Exception:
                return signed_error("nonce_store_unavailable", "Durable replay protection is unavailable.", 503)
            if not claimed:
                return signed_error("replay_detected", "Request nonce has already been consumed.", 409)
            try:
                _cleanup_stale_nonces(settings["db"], key_id, tenant_id)
            except Exception:
                return signed_error("nonce_cleanup_unavailable", "Bounded nonce-ledger maintenance failed.", 503)
            if request.query_string:
                return signed_error("invalid_request", "Only query-free GET requests are accepted.", 400)
            content_length = request.content_length
            if request.headers.get("Transfer-Encoding") or (
                content_length not in (None, MAX_BODY_BYTES)
            ):
                return signed_error("invalid_request", "Request body must be empty.", 400)
            try:
                unexpected_body = request.stream.read(1)
            except Exception:
                return signed_error("invalid_request", "Request body must be empty.", 400)
            if unexpected_body:
                return signed_error("invalid_request", "Request body must be empty.", 400)

            # Resolve the exact configured GP relay and owner before invoking
            # any source provider. No request-supplied user/email is accepted.
            try:
                grant = settings["owner_lookup"](
                    relay_id=relay_id, owner_user_id=settings["owner_user_id"]
                )
            except Exception:
                return signed_error("owner_grant_unavailable", "Configured relay ownership could not be verified.", 503)
            if not isinstance(grant, Mapping):
                return signed_error("owner_grant_missing", "Configured relay has no explicit owner grant.", 403)
            if grant.get("relay_id") != relay_id or str(grant.get("owner_user_id", "")) != settings["owner_user_id"]:
                return signed_error("owner_grant_mismatch", "Configured relay ownership does not match this receiver.", 403)

            if service == "manifest":
                data = _manifest()
            elif service == "security-capabilities":
                data = _capabilities()
            else:
                provider = settings["providers"].get(service)
                if not callable(provider):
                    return signed_error("service_unavailable", "No native read-only provider is registered for this service.", 501)
                try:
                    source_data = provider(tenant_id=tenant_id, relay_id=relay_id,
                                           owner_user_id=settings["owner_user_id"])
                    data = _safe_data(service, source_data)
                except NativeSourceUnsupported:
                    return signed_error("native_source_unsupported", "No verified read-only native source is available.", 501)
                except Exception:
                    return signed_error("service_unavailable", "The native read-only provider failed.", 503)
            payload = _metadata(service, tenant_id, data)
            response = _json_response(payload, 200, path, auth, key)
            if response.status_code == 500:
                return response
            return response
        handle.__name__ = f"kojie_relay_{service.replace('-', '_')}"
        return handle

    for service, path in _ROUTES.items():
        endpoint_view = endpoint(service, path)
        app.add_url_rule(path, endpoint=endpoint_view.__name__, view_func=endpoint_view,
                         methods=["GET"], provide_automatic_options=False)
    return True