// Installed only by explicit, authenticated capture enablement. No subscription
// is installed at boot. SQL identifiers and function bodies are repository-owned.
import type { ObserverClient } from "./governanceObserver.js";

export async function installRevisionCapture(client: ObserverClient): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('observer-revision-infrastructure',0))");
  await client.query(`
    CREATE OR REPLACE FUNCTION public.observer_pi_revision_append(
      capture text, kind text, source_id integer, before_state jsonb, after_state jsonb, reason text
    ) RETURNS void LANGUAGE plpgsql AS $fn$
    DECLARE c public.observer_revision_sources%ROWTYPE; preimage text; digest text; n bigint;
    BEGIN
      SELECT * INTO STRICT c FROM public.observer_revision_sources WHERE id=capture FOR UPDATE;
      n := c.sequence+1;
      IF octet_length(COALESCE(before_state::text,''))>8192 THEN
        before_state := '{"stateUnavailable":"OVERSIZED_METADATA"}'::jsonb;
      END IF;
      IF octet_length(COALESCE(after_state::text,''))>8192 THEN
        after_state := '{"stateUnavailable":"OVERSIZED_METADATA"}'::jsonb;
      END IF;
      preimage := jsonb_build_object(
        'schema','gp-observer-pi-revision-entry-v1',
        'serialization','POSTGRES_JSONB_TEXT_UTF8_V1',
        'streamId',c.stream_id,'captureId',c.id,'sequence',n::text,
        'previousHash',c.hash,'sourceNodeId',c.public_node_id,
        'sourceRowId',source_id::text,'kind',kind,'reason',reason,
        'beforeState',before_state,'afterState',after_state,
        'observedAt',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'captureExpiresAt',to_char(c.expires_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'independentVerification','NOT_POSSIBLE_METADATA_ONLY'
      )::text;
      digest := encode(sha256(convert_to(preimage,'UTF8')),'hex');
      INSERT INTO public.observer_revision_events(capture_id,sequence,canonical_entry,hash)
        VALUES(c.id,n,preimage,digest);
      UPDATE public.observer_revision_sources SET sequence=n,hash=digest WHERE id=c.id;
    END $fn$;

    CREATE OR REPLACE FUNCTION public.observer_pi_revision_state(p public.pi_telemetry_packets)
    RETURNS jsonb LANGUAGE sql STABLE AS $fn$
      SELECT jsonb_build_object(
        'epochSequence',p.epoch_seq::text,'receiptHash',p.receipt_hash,
        'previousReceiptHash',p.prev_receipt_hash,'formatVersion',p.receipt_version,
        'sourceKeyId',p.key_id,'issuedAt',p.issued_at,'receivedAt',p.received_at,
        'sourceRecordedCryptoStatus',p.crypto_status,'sourceAccepted',p.accepted,
        'sourceVerifiedAt',p.verified_at,
        'signaturePresent',(p.signature IS NOT NULL AND p.signature<>''),
        'payloadExcluded',true
      )
    $fn$;

    CREATE OR REPLACE FUNCTION public.observer_pi_revision_capture()
    RETURNS trigger LANGUAGE plpgsql AS $fn$
    DECLARE b jsonb; a jsonb; bo text; bn text; ao text; an text;
      c public.observer_revision_sources%ROWTYPE; sid integer; kind text;
    BEGIN
      IF TG_OP<>'INSERT' THEN
        bo:=OLD.owner_id; bn:=OLD.node_id; sid:=OLD.id;
      END IF;
      IF TG_OP<>'DELETE' THEN
        ao:=NEW.owner_id; an:=NEW.node_id; sid:=NEW.id;
      END IF;
      -- No raw payload reference; do not even build metadata for inactive sources.
      FOR c IN SELECT * FROM public.observer_revision_sources
        WHERE closed_at IS NULL AND
          ((owner_id=bo AND node_id=bn) OR (owner_id=ao AND node_id=an))
        ORDER BY id FOR UPDATE
      LOOP
        IF c.expires_at<=clock_timestamp() OR c.sequence>=10000 THEN
          kind:=CASE WHEN c.expires_at<=clock_timestamp() THEN 'EXPIRED' ELSE 'EVENT_LIMIT' END;
          PERFORM public.observer_pi_revision_append(c.id,'CAPTURE_CLOSED',NULL,NULL,NULL,kind);
          UPDATE public.observer_revision_sources SET closed_at=clock_timestamp(),close_reason=kind WHERE id=c.id;
          CONTINUE;
        END IF;
        b:=NULL; a:=NULL;
        IF TG_OP<>'INSERT' AND c.owner_id=bo AND c.node_id=bn THEN
          b:=public.observer_pi_revision_state(OLD);
        END IF;
        IF TG_OP<>'DELETE' AND c.owner_id=ao AND c.node_id=an THEN
          a:=public.observer_pi_revision_state(NEW);
        END IF;
        IF b IS NOT DISTINCT FROM a THEN CONTINUE; END IF;
        kind:=CASE WHEN b IS NULL THEN 'SOURCE_ADDED' WHEN a IS NULL THEN 'SOURCE_REMOVED' ELSE 'SOURCE_CHANGED' END;
        PERFORM public.observer_pi_revision_append(c.id,kind,sid,b,a,NULL);
      END LOOP;
      RETURN NULL;
    END $fn$;
  `);
  // Install once, transactionally; do not create a gap by dropping an active trigger.
  await client.query(`DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.pi_telemetry_packets'::regclass
      AND tgname='observer_pi_revision_capture' AND NOT tgisinternal) THEN
      CREATE TRIGGER observer_pi_revision_capture AFTER INSERT OR UPDATE OR DELETE
        ON public.pi_telemetry_packets FOR EACH ROW EXECUTE FUNCTION public.observer_pi_revision_capture();
    END IF;
  END $do$`);
}
