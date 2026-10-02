import hashlib
import hmac
import os
import sys
import tempfile
import threading
import time
import types
import unittest
import uuid
from pathlib import Path
from unittest.mock import PropertyMock, patch

from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import Boolean, DateTime, Integer, JSON, String, text
from datetime import datetime, timedelta, timezone
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from kojie_readonly_relay import register_kojie_readonly_relay, RelayConfigurationError


class KojieReadonlyRelayTests(unittest.TestCase):
    KEY = "fixture-only-key-never-use-in-production"
    OWNER_ID = "owner-fixture-123"
    RELAY_ID = "relay-fixture-1"
    TENANT_ID = "tenant-fixture"
    KEY_ID = "test-key"

    def setUp(self):
        self.tempdir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tempdir.name, "ledger.sqlite")
        self.provider_calls = []
        self.lock = threading.Lock()
        self.owner_grant = {"relay_id": self.RELAY_ID, "owner_user_id": self.OWNER_ID}
        self.app = self.make_app()

    def tearDown(self):
        self.tempdir.cleanup()

    def make_app(self, owner_lookup=None, provider=None, db_path=None, create_ledger=True,
                 legacy_route=False, native_owner=False, protocol="gp-readonly-v2",
                 read_signing_key=None, legacy_signing_key=False):
        app = Flask(__name__)
        app.config.update(
            TESTING=True,
            SQLALCHEMY_DATABASE_URI="sqlite:///" + (db_path or self.db_path),
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
            KOJIE_API_KEY=self.KEY,
            GP_RELAY_READ_PROTOCOL=protocol,
            GP_RELAY_ID=self.RELAY_ID,
            GP_RELAY_READ_OWNER_USER_ID=self.OWNER_ID,
            GP_RELAY_READ_KEY_ID=self.KEY_ID,
            GP_RELAY_READ_TENANT_ID=self.TENANT_ID,
            KOJIE_READONLY_PROVIDERS={},
        )
        if not legacy_signing_key:
            app.config["GP_RELAY_READ_SIGNING_KEY"] = (
                read_signing_key if read_signing_key is not None else self.KEY
            )
        if owner_lookup is not None:
            app.config["KOJIE_RELAY_OWNER_LOOKUP"] = owner_lookup
        elif not native_owner:
            app.config["KOJIE_RELAY_OWNER_LOOKUP"] = (
                lambda *, relay_id, owner_user_id: self.owner_grant
            )
        db = SQLAlchemy()
        db.init_app(app)
        app.test_db = db
        if create_ledger:
            with app.app_context():
                db.session.execute(text(
                    "CREATE TABLE IF NOT EXISTS kojie_gp_relay_nonce_ledger ("
                    "key_id VARCHAR(64) NOT NULL, tenant_id VARCHAR(128) NOT NULL, "
                    "nonce_digest CHAR(64) NOT NULL, relay_id VARCHAR(128) NOT NULL, "
                    "consumed_at_utc VARCHAR(40) NOT NULL, "
                    "UNIQUE (key_id, tenant_id, nonce_digest))"
                ))
                db.session.commit()
        if provider:
            app.config["KOJIE_READONLY_PROVIDERS"] = {"security-overview": provider}
        if legacy_route:
            app.add_url_rule(
                "/api/relay/<relay_id>", "existing_legacy_relay",
                lambda relay_id: "legacy route intact", methods=["GET"],
            )
        register_kojie_readonly_relay(app, db)
        return app

    def signed_headers(self, path="/api/relay/read-v2/security-overview", nonce=None, key=KEY,
                       key_id=KEY_ID, tenant_id=TENANT_ID, relay_id=RELAY_ID,
                       timestamp=None, signature_mutation=""):
        timestamp = str(timestamp if timestamp is not None else int(time.time()))
        nonce = nonce or str(uuid.uuid4())
        canonical = "\n".join([
            "GP-READ-V2", "GET", path, hashlib.sha256(b"").hexdigest(),
            timestamp, nonce, key_id, tenant_id, relay_id,
        ]).encode()
        signature = hmac.new(key.encode(), canonical, hashlib.sha256).hexdigest()
        if signature_mutation:
            signature = signature_mutation
        return {
            "X-GP-Protocol": "gp-readonly-v2",
            "X-GP-Timestamp": timestamp,
            "X-GP-Nonce": nonce,
            "X-GP-Key-Id": key_id,
            "X-GP-Tenant-Id": tenant_id,
            "X-Relay-ID": relay_id,
            "X-GP-Signature": signature,
        }

    def assert_response_signature(self, response, path, headers, key=KEY):
        body = response.get_data()
        fields = [
            "GP-READ-RESPONSE-V2", str(response.status_code), path,
            hashlib.sha256(body).hexdigest(), headers["X-GP-Timestamp"],
            headers["X-GP-Nonce"], headers["X-GP-Key-Id"],
            headers["X-GP-Tenant-Id"], headers["X-Relay-ID"],
        ]
        expected = hmac.new(key.encode(), "\n".join(fields).encode(), hashlib.sha256).hexdigest()
        self.assertEqual(response.headers.get("X-GP-Response-Signature"), expected)
        self.assertEqual(response.headers.get("Cache-Control"), "no-store")

    def tracking_provider(self, **kwargs):
        with self.lock:
            self.provider_calls.append(kwargs)
        return {
            "status": "healthy",
            "sourceCounts": {"alerts": 3},
            "privateEvidence": "must not escape",
        }

    def test_valid_owner_scoped_read_is_signed_and_filters_nonmetadata(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["contractVersion"], "gp-readonly-v2")
        self.assertTrue(response.json["readOnly"])
        self.assertEqual(response.json["data"], {"status": "healthy", "sourceCounts": {"alerts": 3}})
        self.assertEqual(len(self.provider_calls), 1)
        self.assertEqual(self.provider_calls[0]["owner_user_id"], self.OWNER_ID)
        self.assert_response_signature(response, path, headers)

    def test_dedicated_read_signing_key_takes_precedence_over_legacy_key(self):
        read_key = "dedicated-read-fixture-key-at-least-32-bytes"
        app = self.make_app(provider=self.tracking_provider, read_signing_key=read_key)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path, key=read_key)
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assert_response_signature(response, path, headers, key=read_key)

    def test_legacy_key_is_fallback_when_dedicated_read_key_is_absent(self):
        with patch.dict(os.environ, {}, clear=True):
            app = self.make_app(provider=self.tracking_provider, legacy_signing_key=True)
            path = "/api/relay/read-v2/security-overview"
            headers = self.signed_headers(path, key=self.KEY)
            response = app.test_client().get(path, headers=headers)
            self.assertEqual(response.status_code, 200)
            self.assert_response_signature(response, path, headers, key=self.KEY)

    def test_invalid_signature_does_not_reach_owner_or_data_sources(self):
        owner_calls = []
        app = self.make_app(
            owner_lookup=lambda *, relay_id, owner_user_id: owner_calls.append(relay_id),
            provider=self.tracking_provider,
        )
        headers = self.signed_headers(signature_mutation="0" * 64)
        path = "/api/relay/read-v2/security-overview"
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 401)
        self.assertNotIn("X-GP-Response-Signature", response.headers)
        self.assertEqual(owner_calls, [])
        self.assertEqual(self.provider_calls, [])

    def test_signed_stale_and_invalid_timestamp_requests_are_rejected(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        for timestamp, expected_code in (
            (str(int(time.time()) - 301), "stale_request"),
            ("0", "invalid_authentication"),
        ):
            headers = self.signed_headers(path, timestamp=timestamp)
            response = app.test_client().get(path, headers=headers)
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json["error"]["code"], expected_code)
            self.assert_response_signature(response, path, headers)
        self.assertEqual(self.provider_calls, [])

    def test_missing_owner_grant_blocks_provider_and_signs_error(self):
        app = self.make_app(
            owner_lookup=lambda *, relay_id, owner_user_id: None,
            provider=self.tracking_provider,
        )
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json["error"]["code"], "owner_grant_missing")
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_owner_mismatch_blocks_provider_and_signs_error(self):
        wrong = {"relay_id": self.RELAY_ID, "owner_user_id": "other-owner"}
        app = self.make_app(
            owner_lookup=lambda *, relay_id, owner_user_id: wrong,
            provider=self.tracking_provider,
        )
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json["error"]["code"], "owner_grant_mismatch")
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_no_legacy_provider_returns_honest_501(self):
        path = "/api/relay/read-v2/governance"
        headers = self.signed_headers(path)
        response = self.app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 501)
        self.assertEqual(response.json["error"]["code"], "service_unavailable")
        self.assert_response_signature(response, path, headers)

    def test_signed_query_is_rejected_before_provider_read(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path + "?scope=all", headers=headers)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_signed_nonempty_body_is_rejected_before_provider_read(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path, headers=headers, data=b"not-empty")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json["error"]["code"], "invalid_request")
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_unframed_plaintext_body_is_denied_with_single_byte_probe(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)

        class SpyStream:
            def __init__(self):
                self.read_sizes = []

            def read(self, size=-1):
                self.read_sizes.append(size)
                return b"plaintext nonce body"[:size]

        stream = SpyStream()
        with patch.object(app.request_class, "stream", new_callable=PropertyMock) as stream_property:
            stream_property.return_value = stream
            response = app.test_client().get(path, headers=headers)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json["error"]["code"], "invalid_request")
        self.assertEqual(stream.read_sizes, [1])
        self.assertNotIn("plaintext nonce body", response.get_data(as_text=True))
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_missing_nonce_table_fails_closed_with_signed_503(self):
        missing_ledger_path = os.path.join(self.tempdir.name, "missing-ledger.sqlite")
        app = self.make_app(
            provider=self.tracking_provider, create_ledger=False, db_path=missing_ledger_path
        )
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        response = app.test_client().get(path, headers=headers)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json["error"]["code"], "nonce_store_unavailable")
        self.assertEqual(self.provider_calls, [])
        self.assert_response_signature(response, path, headers)

    def test_stale_cleanup_is_bounded_and_key_tenant_scoped(self):
        from kojie_readonly_relay import _cleanup_stale_nonces
        db = self.app.test_db
        with self.app.app_context():
            db.session.execute(text(
                "INSERT INTO kojie_gp_relay_nonce_ledger "
                "(key_id, tenant_id, nonce_digest, relay_id, consumed_at_utc) "
                "VALUES (:key_id, :tenant_id, :nonce_digest, :relay_id, :consumed_at_utc)"
            ), [
                {
                    "key_id": self.KEY_ID, "tenant_id": self.TENANT_ID,
                    "nonce_digest": hashlib.sha256(f"old-{index}".encode()).hexdigest(),
                    "relay_id": self.RELAY_ID, "consumed_at_utc": "2000-01-01T00:00:00.000000Z",
                }
                for index in range(503)
            ] + [{
                "key_id": "another-key", "tenant_id": self.TENANT_ID,
                "nonce_digest": hashlib.sha256(b"foreign-scope").hexdigest(),
                "relay_id": self.RELAY_ID, "consumed_at_utc": "2000-01-01T00:00:00.000000Z",
            }])
            db.session.commit()
            removed = _cleanup_stale_nonces(db, self.KEY_ID, self.TENANT_ID)
            same_scope_left = db.session.execute(text(
                "SELECT count(*) FROM kojie_gp_relay_nonce_ledger "
                "WHERE key_id = :key_id AND tenant_id = :tenant_id"
            ), {"key_id": self.KEY_ID, "tenant_id": self.TENANT_ID}).scalar_one()
            other_scope_left = db.session.execute(text(
                "SELECT count(*) FROM kojie_gp_relay_nonce_ledger WHERE key_id = :key_id"
            ), {"key_id": "another-key"}).scalar_one()
            recent_digest = hashlib.sha256(b"age-620").hexdigest()
            stale_digest = hashlib.sha256(b"age-700").hexdigest()
            now = datetime.now(timezone.utc)
            db.session.execute(text(
                "INSERT INTO kojie_gp_relay_nonce_ledger "
                "(key_id, tenant_id, nonce_digest, relay_id, consumed_at_utc) "
                "VALUES (:key_id, :tenant_id, :nonce_digest, :relay_id, :consumed_at_utc)"
            ), [
                {
                    "key_id": self.KEY_ID, "tenant_id": self.TENANT_ID,
                    "nonce_digest": recent_digest, "relay_id": self.RELAY_ID,
                    "consumed_at_utc": (
                        now - timedelta(seconds=620)
                    ).isoformat(timespec="microseconds").replace("+00:00", "Z"),
                },
                {
                    "key_id": self.KEY_ID, "tenant_id": self.TENANT_ID,
                    "nonce_digest": stale_digest, "relay_id": self.RELAY_ID,
                    "consumed_at_utc": (
                        now - timedelta(seconds=700)
                    ).isoformat(timespec="microseconds").replace("+00:00", "Z"),
                },
            ])
            db.session.commit()
            aged_removed = _cleanup_stale_nonces(db, self.KEY_ID, self.TENANT_ID)
            recent_left = db.session.execute(text(
                "SELECT count(*) FROM kojie_gp_relay_nonce_ledger WHERE nonce_digest = :digest"
            ), {"digest": recent_digest}).scalar_one()
            stale_left = db.session.execute(text(
                "SELECT count(*) FROM kojie_gp_relay_nonce_ledger WHERE nonce_digest = :digest"
            ), {"digest": stale_digest}).scalar_one()
            db.session.rollback()
        self.assertEqual(removed, 500)
        self.assertEqual(same_scope_left, 3)
        self.assertEqual(other_scope_left, 1)
        self.assertEqual(aged_removed, 4)
        self.assertEqual(recent_left, 1)
        self.assertEqual(stale_left, 0)

    def test_nonce_replay_survives_receiver_restart(self):
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        first_app = self.make_app(db_path=self.db_path, provider=self.tracking_provider)
        first = first_app.test_client().get(path, headers=headers)
        self.assertEqual(first.status_code, 200)
        restarted = self.make_app(db_path=self.db_path, provider=self.tracking_provider)
        replay = restarted.test_client().get(path, headers=headers)
        self.assertEqual(replay.status_code, 409)
        self.assertEqual(replay.json["error"]["code"], "replay_detected")
        self.assert_response_signature(replay, path, headers)

    def test_concurrent_duplicate_nonce_is_claimed_once(self):
        app = self.make_app(provider=self.tracking_provider)
        path = "/api/relay/read-v2/security-overview"
        headers = self.signed_headers(path)
        barrier = threading.Barrier(2)
        responses = []

        def call():
            barrier.wait()
            with app.test_client() as client:
                responses.append(client.get(path, headers=headers).status_code)

        workers = [threading.Thread(target=call), threading.Thread(target=call)]
        for worker in workers:
            worker.start()
        for worker in workers:
            worker.join(timeout=10)
        self.assertFalse(any(worker.is_alive() for worker in workers))
        self.assertCountEqual(responses, [200, 409])
        self.assertEqual(len(self.provider_calls), 1)

    def test_missing_required_owner_config_fails_bootstrap(self):
        app = Flask(__name__)
        app.config.update(
            GP_RELAY_READ_PROTOCOL="gp-readonly-v2",
            KOJIE_API_KEY=self.KEY, GP_RELAY_ID=self.RELAY_ID,
            KOJIE_RELAY_OWNER_LOOKUP=lambda *, relay_id, owner_user_id: None,
        )
        with self.assertRaises(RelayConfigurationError):
            register_kojie_readonly_relay(app, object())

    def test_bootstrap_rejects_weak_key_and_wildcard_owner_or_relay(self):
        invalid_configs = [
            {"KOJIE_API_KEY": "short-fixture-key", "GP_RELAY_ID": self.RELAY_ID,
             "GP_RELAY_READ_OWNER_USER_ID": self.OWNER_ID},
            {"KOJIE_API_KEY": self.KEY, "GP_RELAY_READ_SIGNING_KEY": "",
             "GP_RELAY_ID": self.RELAY_ID, "GP_RELAY_READ_OWNER_USER_ID": self.OWNER_ID},
            {"KOJIE_API_KEY": self.KEY, "GP_RELAY_READ_SIGNING_KEY": "short-fixture-key",
             "GP_RELAY_ID": self.RELAY_ID, "GP_RELAY_READ_OWNER_USER_ID": self.OWNER_ID},
            {"KOJIE_API_KEY": self.KEY, "GP_RELAY_ID": self.RELAY_ID,
             "GP_RELAY_READ_OWNER_USER_ID": "*"},
            {"KOJIE_API_KEY": self.KEY, "GP_RELAY_ID": "*",
             "GP_RELAY_READ_OWNER_USER_ID": self.OWNER_ID},
        ]
        with patch.dict(os.environ, {}, clear=True):
            for config in invalid_configs:
                app = Flask(__name__)
                app.config.update(GP_RELAY_READ_PROTOCOL="gp-readonly-v2", **config)
                with self.subTest(config=config), self.assertRaises(RelayConfigurationError):
                    register_kojie_readonly_relay(app, object())

    def test_legacy_default_preserves_existing_old_five_route(self):
        app = self.make_app(protocol="legacy", legacy_route=True)
        self.assertFalse(any(rule.rule.startswith("/api/relay/read-v2/") for rule in app.url_map.iter_rules()))
        response = app.test_client().get("/api/relay/legacy-id")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_data(as_text=True), "legacy route intact")

    def test_v2_routes_coexist_without_replacing_existing_legacy_route(self):
        app = self.make_app(legacy_route=True)
        paths = {rule.rule for rule in app.url_map.iter_rules()}
        self.assertIn("/api/relay/<relay_id>", paths)
        self.assertIn("/api/relay/read-v2/security-overview", paths)
        response = app.test_client().get("/api/relay/legacy-id")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_data(as_text=True), "legacy route intact")

    def test_native_adapters_are_owner_scoped_select_metadata_only(self):
        app = self.make_app(native_owner=True)
        db = app.test_db

        class LocalAgentRelay(db.Model):
            __tablename__ = "native_test_local_agent_relays"
            relay_id = db.Column(String(100), primary_key=True)
            user_id = db.Column(String(100), nullable=False, index=True)
            is_global = db.Column(Boolean, nullable=False, default=False)
            jwt_secret = db.Column(String(200))

        class RelaySecuritySnapshot(db.Model):
            __tablename__ = "native_test_security_snapshots"
            id = db.Column(Integer, primary_key=True)
            relay_id = db.Column(String(100), nullable=False, index=True)
            overall_score = db.Column(Integer)
            active_features = db.Column(JSON)
            active_alerts = db.Column(Integer)
            critical_alerts = db.Column(Integer)
            sovereign_hash = db.Column(String(64))
            snapshot_at = db.Column(DateTime)
            telemetry_summary = db.Column(JSON)

        class RelaySecurityAlert(db.Model):
            __tablename__ = "native_test_security_alerts"
            id = db.Column(Integer, primary_key=True)
            alert_id = db.Column(String(100), nullable=False)
            relay_id = db.Column(String(100), nullable=False, index=True)
            feature_key = db.Column(String(50))
            severity = db.Column(String(20))
            title = db.Column(String(500))
            description = db.Column(String(1000))
            details = db.Column(JSON)
            status = db.Column(String(20))
            created_at = db.Column(DateTime)

        class ThreatIntelligence(db.Model):
            __tablename__ = "native_test_threat_intelligence"
            id = db.Column(Integer, primary_key=True)
            ioc_id = db.Column(String(100))
            ioc_value = db.Column(String(500))
            user_id = db.Column(String(100), nullable=False, index=True)
            is_active = db.Column(Boolean, nullable=False)
            created_at = db.Column(DateTime)

        with app.app_context():
            db.create_all()
            now = datetime.now(timezone.utc).replace(tzinfo=None)
            db.session.add_all([
                LocalAgentRelay(relay_id=self.RELAY_ID, user_id=self.OWNER_ID, is_global=False,
                                jwt_secret="fixture-secret"),
                LocalAgentRelay(relay_id="other-relay", user_id="other-owner", is_global=True,
                                jwt_secret="other-secret"),
                LocalAgentRelay(relay_id="owner-global", user_id=self.OWNER_ID, is_global=True,
                                jwt_secret="global-secret"),
                RelaySecuritySnapshot(
                    relay_id=self.RELAY_ID, overall_score=91, active_features=["fim"],
                    active_alerts=1, critical_alerts=1, sovereign_hash="a" * 64,
                    snapshot_at=now, telemetry_summary={"private": "raw evidence"},
                ),
                RelaySecuritySnapshot(
                    relay_id="other-relay", overall_score=3, active_features=["dlp"],
                    active_alerts=9, critical_alerts=5, sovereign_hash="b" * 64,
                    snapshot_at=now, telemetry_summary={"private": "other evidence"},
                ),
                RelaySecurityAlert(
                    alert_id="alert_fixture", relay_id=self.RELAY_ID, feature_key="fim",
                    severity="critical", title="PRIVATE TITLE", description="PRIVATE DESCRIPTION",
                    details={"evidence": "PRIVATE BYTES"}, status="open", created_at=now,
                ),
                RelaySecurityAlert(
                    alert_id="other_alert", relay_id="other-relay", feature_key="dlp",
                    severity="high", title="OTHER", status="open", created_at=now,
                ),
                ThreatIntelligence(
                    ioc_id="ioc_fixture", ioc_value="198.51.100.7-private-value",
                    user_id=self.OWNER_ID, is_active=True, created_at=now,
                ),
                ThreatIntelligence(
                    ioc_id="ioc_other", ioc_value="other-private-value",
                    user_id="other-owner", is_active=True, created_at=now,
                ),
            ])
            db.session.commit()

        models_module = types.ModuleType("models")
        models_module.LocalAgentRelay = LocalAgentRelay
        models_module.ThreatIntelligence = ThreatIntelligence
        telemetry_module = types.ModuleType("relay_security_telemetry")
        telemetry_module.RelaySecuritySnapshot = RelaySecuritySnapshot
        telemetry_module.RelaySecurityAlert = RelaySecurityAlert
        telemetry_module.SECURITY_FEATURES = {
            "fim": {"name": "File Integrity Monitor", "short": "FIM", "category": "endpoint",
                    "nist_controls": ["SI-7", "CM-3"]},
        }
        saved_modules = {name: sys.modules.get(name) for name in ("models", "relay_security_telemetry")}
        sys.modules["models"] = models_module
        sys.modules["relay_security_telemetry"] = telemetry_module
        statements = []
        try:
            from sqlalchemy import event
            with app.app_context():
                event.listen(
                    db.engine, "before_cursor_execute",
                    lambda conn, cursor, statement, params, context, executemany:
                        statements.append(statement.lower()),
                )
            client = app.test_client()
            for service in ("security-overview", "security-alerts", "threat-intelligence"):
                path = f"/api/relay/read-v2/{service}"
                headers = self.signed_headers(path)
                response = client.get(path, headers=headers)
                self.assertEqual(response.status_code, 200, response.get_data(as_text=True))
                self.assert_response_signature(response, path, headers)
                payload = response.json["data"]
                if service == "security-overview":
                    self.assertEqual(payload["counts"]["overallScore"], 91)
                    self.assertEqual(payload["sourceCounts"]["openAlerts"], 1)
                elif service == "security-alerts":
                    self.assertEqual(payload["count"], 1)
                    self.assertEqual(payload["alerts"][0]["id"], "alert_fixture")
                    self.assertNotIn("PRIVATE TITLE", response.get_data(as_text=True))
                    self.assertNotIn("PRIVATE DESCRIPTION", response.get_data(as_text=True))
                    self.assertNotIn("PRIVATE BYTES", response.get_data(as_text=True))
                else:
                    self.assertEqual(payload["count"], 1)
                    self.assertNotIn("198.51.100.7", response.get_data(as_text=True))
                    self.assertNotIn("other-private-value", response.get_data(as_text=True))

            capability_path = "/api/relay/read-v2/security-capabilities"
            capability_headers = self.signed_headers(capability_path)
            capability_response = client.get(capability_path, headers=capability_headers)
            self.assertEqual(capability_response.status_code, 200)
            capability_data = capability_response.json["data"]
            self.assertEqual(capability_data["catalogStatus"], "declared_not_operational_proof")
            self.assertEqual(capability_data["features"][0]["nistControls"], ["SI-7", "CM-3"])
            self.assertEqual(capability_data["features"][0]["label"], "registered_catalog_only")
            self.assertNotIn("dispatch_commands", capability_response.get_data(as_text=True))
            self.assert_response_signature(capability_response, capability_path, capability_headers)

            compliance_path = "/api/relay/read-v2/compliance-posture"
            compliance_headers = self.signed_headers(compliance_path)
            compliance_response = client.get(compliance_path, headers=compliance_headers)
            self.assertEqual(compliance_response.status_code, 501)
            self.assertEqual(compliance_response.json["error"]["code"], "native_source_unsupported")
            self.assert_response_signature(compliance_response, compliance_path, compliance_headers)

            # Selected query columns exclude credentials, evidence, and IOC values.
            select_sql = "\n".join(sql for sql in statements if sql.lstrip().startswith("select"))
            for forbidden in ("jwt_secret", "telemetry_summary", "description", "details", "ioc_value"):
                self.assertNotIn(forbidden, select_sql)

            with app.app_context():
                self.assertIsNone(
                    __import__("kojie_readonly_relay")._native_owner_lookup(
                        relay_id=self.RELAY_ID, owner_user_id="other-owner"
                    )
                )
                self.assertIsNone(
                    __import__("kojie_readonly_relay")._native_owner_lookup(
                        relay_id="other-relay", owner_user_id=self.OWNER_ID
                    )
                )
                self.assertIsNone(
                    __import__("kojie_readonly_relay")._native_owner_lookup(
                        relay_id="owner-global", owner_user_id=self.OWNER_ID
                    )
                )
        finally:
            for name, module in saved_modules.items():
                if module is None:
                    sys.modules.pop(name, None)
                else:
                    sys.modules[name] = module


if __name__ == "__main__":
    unittest.main()