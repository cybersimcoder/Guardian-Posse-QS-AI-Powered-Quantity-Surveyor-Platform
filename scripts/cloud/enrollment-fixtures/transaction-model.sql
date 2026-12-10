-- DISPOSABLE FIXTURE ONLY. Not a platform migration or authorization helper.
-- Caller-side signature/time/owner verification is intentionally not implemented
-- in SQL. These functions model only transaction and recovery invariants.
CREATE ROLE fixture_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE fixture_enroller LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE fixture_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE SCHEMA fixture_enrollment AUTHORIZATION fixture_owner;
SET ROLE fixture_owner;
CREATE TABLE fixture_enrollment.gate (
  singleton integer PRIMARY KEY CHECK(singleton=1),
  state text NOT NULL CHECK(state IN ('CLOSED','PENDING_ACK','ENROLLED_SEALED')),
  checkpoint text NOT NULL
);
INSERT INTO fixture_enrollment.gate VALUES (1,'CLOSED','fixture-cp-0');
CREATE TABLE fixture_enrollment.users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject text NOT NULL UNIQUE CHECK(subject LIKE '%@example.test'),
  role text NOT NULL CHECK(role='superAdmin'),
  active boolean NOT NULL DEFAULT false
);
CREATE TABLE fixture_enrollment.admissions (
  approval text PRIMARY KEY,
  wire_hash text NOT NULL,
  subject text NOT NULL,
  user_id bigint NOT NULL REFERENCES fixture_enrollment.users,
  state text NOT NULL,
  ack_hash text
);
CREATE TABLE fixture_enrollment.outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  approval text NOT NULL REFERENCES fixture_enrollment.admissions,
  event text NOT NULL,
  UNIQUE(approval,event)
);

CREATE FUNCTION fixture_enrollment.prepare(
  approval_id text, approval_hash text, human text, expected_checkpoint text,
  fail_before_commit boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,fixture_enrollment AS $$
DECLARE g fixture_enrollment.gate%ROWTYPE;
  a fixture_enrollment.admissions%ROWTYPE; u bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(170237,1);
  IF approval_id IS NULL OR approval_hash IS NULL OR human IS NULL
     OR expected_checkpoint IS NULL THEN RAISE EXCEPTION 'MISSING_FIXTURE_INPUT'; END IF;
  SELECT * INTO STRICT g FROM fixture_enrollment.gate WHERE singleton=1 FOR UPDATE;
  IF g.checkpoint<>expected_checkpoint THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_CHECKPOINT'; END IF;
  IF approval_id NOT LIKE 'fixture-%' OR approval_hash !~ '^[a-f0-9]{64}$'
     OR human NOT LIKE '%@example.test' THEN RAISE EXCEPTION 'NOT_FIXTURE_INPUT'; END IF;
  SELECT * INTO a FROM fixture_enrollment.admissions WHERE approval=approval_id;
  IF FOUND THEN
    IF a.wire_hash<>approval_hash OR a.subject<>human THEN RAISE EXCEPTION 'APPROVAL_CONFLICT'; END IF;
    IF NOT EXISTS (SELECT FROM fixture_enrollment.users
      WHERE id=a.user_id AND subject=a.subject AND role='superAdmin'
        AND active=(a.state='ENROLLED_SEALED')) THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_ACCOUNT'; END IF;
    RETURN jsonb_build_object('userId',a.user_id,'state',a.state,'replayed',true);
  END IF;
  IF g.state<>'CLOSED' OR EXISTS(SELECT FROM fixture_enrollment.users)
     OR EXISTS(SELECT FROM fixture_enrollment.admissions) THEN RAISE EXCEPTION 'ENROLLMENT_SEALED'; END IF;
  INSERT INTO fixture_enrollment.users(subject,role,active)
    VALUES(human,'superAdmin',false) RETURNING id INTO u;
  INSERT INTO fixture_enrollment.admissions VALUES(approval_id,approval_hash,human,u,'PENDING_ACK',NULL);
  INSERT INTO fixture_enrollment.outbox(approval,event) VALUES(approval_id,'PREPARED_INACTIVE');
  UPDATE fixture_enrollment.gate SET state='PENDING_ACK' WHERE singleton=1;
  IF fail_before_commit THEN RAISE EXCEPTION 'INJECTED_BEFORE_COMMIT'; END IF;
  RETURN jsonb_build_object('userId',u,'state','PENDING_ACK','replayed',false);
END $$;

CREATE FUNCTION fixture_enrollment.finalize(
  approval_id text, approval_hash text, acknowledgement_hash text,
  expected_checkpoint text, next_checkpoint text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,fixture_enrollment AS $$
DECLARE g fixture_enrollment.gate%ROWTYPE; a fixture_enrollment.admissions%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(170237,1);
  IF approval_id IS NULL OR approval_hash IS NULL OR acknowledgement_hash IS NULL
     OR expected_checkpoint IS NULL OR next_checkpoint IS NULL
     THEN RAISE EXCEPTION 'MISSING_FIXTURE_INPUT'; END IF;
  SELECT * INTO STRICT g FROM fixture_enrollment.gate WHERE singleton=1 FOR UPDATE;
  IF g.checkpoint<>expected_checkpoint THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_CHECKPOINT'; END IF;
  SELECT * INTO STRICT a FROM fixture_enrollment.admissions WHERE approval=approval_id FOR UPDATE;
  IF a.wire_hash<>approval_hash OR acknowledgement_hash !~ '^[a-f0-9]{64}$'
    OR next_checkpoint NOT LIKE 'fixture-%' THEN RAISE EXCEPTION 'ACK_CONFLICT'; END IF;
  IF a.state='ENROLLED_SEALED' THEN
    IF a.ack_hash<>acknowledgement_hash OR g.checkpoint<>next_checkpoint
      THEN RAISE EXCEPTION 'ACK_CONFLICT'; END IF;
    IF NOT EXISTS(SELECT FROM fixture_enrollment.users WHERE id=a.user_id
      AND subject=a.subject AND role='superAdmin' AND active) THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_ACCOUNT'; END IF;
    RETURN jsonb_build_object('userId',a.user_id,'state',a.state,'replayed',true);
  END IF;
  IF g.state<>'PENDING_ACK' OR a.state<>'PENDING_ACK' OR next_checkpoint=g.checkpoint
    THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_STATE'; END IF;
  UPDATE fixture_enrollment.users SET active=true WHERE id=a.user_id
    AND subject=a.subject AND role='superAdmin' AND NOT active;
  IF NOT FOUND THEN RAISE EXCEPTION 'RECOVERY_REQUIRED_ACCOUNT'; END IF;
  UPDATE fixture_enrollment.admissions SET state='ENROLLED_SEALED',ack_hash=acknowledgement_hash
    WHERE approval=approval_id;
  UPDATE fixture_enrollment.gate SET state='ENROLLED_SEALED',checkpoint=next_checkpoint WHERE singleton=1;
  INSERT INTO fixture_enrollment.outbox(approval,event) VALUES(approval_id,'FINALIZED');
  RETURN jsonb_build_object('userId',a.user_id,'state','ENROLLED_SEALED','replayed',false);
END $$;
REVOKE ALL ON SCHEMA fixture_enrollment FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA fixture_enrollment FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA fixture_enrollment FROM PUBLIC;
GRANT USAGE ON SCHEMA fixture_enrollment TO fixture_enroller,fixture_runtime;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA fixture_enrollment TO fixture_enroller;
GRANT SELECT ON fixture_enrollment.users TO fixture_runtime;
RESET ROLE;
