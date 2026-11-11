// Whitelisted projections only: never persist resume bytes, extracted text,
// parsed resumes, storage paths, or mail bodies into the shared CRM ledger.
export const CANDIDATE_CAPTURE_DDL = `
CREATE OR REPLACE FUNCTION gp_capture_candidate_record(tab TEXT, rowdata JSONB, operation TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
  b RECORD; contact_id INTEGER; source_owner TEXT; payload JSONB;
  event_title TEXT; event_time TIMESTAMPTZ; version_key TEXT;
BEGIN
  IF tab = 'recruiting_candidate_applications' THEN
    IF rowdata->>'candidate_key' !~ '^contact:[1-9][0-9]*$' THEN RETURN; END IF;
    contact_id := substring(rowdata->>'candidate_key' from 9)::INTEGER;
    source_owner := rowdata->>'owner_key';
    payload := jsonb_build_object('jobId',rowdata->'job_id','jobKey',rowdata->'job_key',
      'jobTitle',rowdata->'job_title','companyName',rowdata->'company_name',
      'resumeKey',rowdata->'resume_key','resumeFilename',rowdata->'resume_filename',
      'status',rowdata->'status','appliedAt',rowdata->'applied_at',
      'notes',rowdata->'notes','provenance',rowdata->'source');
    event_title := 'Application status recorded';
    event_time := (rowdata->>'updated_at')::TIMESTAMPTZ;
  ELSIF tab = 'recruiting_pipeline' THEN
    contact_id := (rowdata->>'contact_id')::INTEGER;
    source_owner := rowdata->>'owner_email';
    payload := jsonb_build_object('jobId',rowdata->'job_id','stage',rowdata->'stage',
      'provenance','operator_pipeline_record','lastActivityAt',rowdata->'last_activity_at');
    event_title := 'Pipeline stage recorded';
    event_time := (rowdata->>'last_activity_at')::TIMESTAMPTZ;
  ELSIF tab = 'recruiting_resumes' THEN
    IF rowdata->>'is_self_apply' <> 'false' THEN RETURN; END IF;
    contact_id := (rowdata->>'contact_id')::INTEGER;
    source_owner := rowdata->>'owner_key';
    IF rowdata->>'scout_id' IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM recruiter_sequences s WHERE s.id=(rowdata->>'scout_id')::INTEGER
        AND s.created_by=source_owner AND s.created_by NOT LIKE 'boot-seed%'
    ) THEN RETURN; END IF;
    payload := jsonb_build_object('resumeKey','scout:' || (rowdata->>'id'),
      'filename',rowdata->'filename','scoutId',rowdata->'scout_id',
      'receivedApplicationId',rowdata->'received_application_id',
      'objectSha256',rowdata->'object_sha256','provenance','retained_resume_metadata');
    event_title := 'Resume version recorded (file access remains protected)';
    event_time := (rowdata->>'created_at')::TIMESTAMPTZ;
  ELSIF tab = 'recruiter_messages' THEN
    IF rowdata->>'status' NOT IN ('sent','replied','inbound','bounced') THEN RETURN; END IF;
    IF rowdata->>'status' IN ('sent','replied') AND rowdata->>'sent_at' IS NULL THEN RETURN; END IF;
    contact_id := (rowdata->>'contact_id')::INTEGER;
    SELECT s.created_by INTO source_owner FROM recruiter_sequences s
      WHERE s.id=(rowdata->>'sequence_id')::INTEGER AND s.created_by NOT LIKE 'boot-seed%';
    payload := jsonb_build_object('scoutId',rowdata->'sequence_id','subject',rowdata->'subject',
      'status',rowdata->'status','channel',rowdata->'channel','sentAt',rowdata->'sent_at',
      'provenance','stored_mail_record');
    event_title := CASE WHEN rowdata->>'status'='inbound' THEN 'Inbound message recorded'
      WHEN rowdata->>'status'='bounced' THEN 'Bounce recorded'
      ELSE 'Outbound message recorded (not proof of delivery)' END;
    event_time := CASE WHEN rowdata->>'status'='replied' THEN NULL
      ELSE COALESCE((rowdata->>'sent_at')::TIMESTAMPTZ,(rowdata->>'created_at')::TIMESTAMPTZ) END;
  ELSIF tab = 'recruiting_contacts' THEN
    contact_id := (rowdata->>'id')::INTEGER;
    source_owner := rowdata->>'owner_email';
    payload := jsonb_build_object('candidateName',rowdata->'full_name','email',rowdata->'email',
      'phone',rowdata->'phone','company',rowdata->'company_name','title',rowdata->'title',
      'location',rowdata->'location','provenance',rowdata->'source');
    event_title := 'Talent Scout contact details recorded (CRM details not overwritten)';
    event_time := (rowdata->>'updated_at')::TIMESTAMPTZ;
  ELSIF tab = 'recruiting_notes' THEN
    IF rowdata->>'parent_type' <> 'contact' THEN RETURN; END IF;
    contact_id := (rowdata->>'parent_id')::INTEGER;
    source_owner := rowdata->>'author_email';
    payload := jsonb_build_object('notes',rowdata->'body','provenance','operator_candidate_note');
    event_title := 'Candidate note recorded';
    event_time := CASE WHEN operation='UPDATE' THEN NULL ELSE (rowdata->>'created_at')::TIMESTAMPTZ END;
  ELSIF tab = 'crm_contacts' THEN
    payload := jsonb_build_object('firstName',rowdata->'first_name','lastName',rowdata->'last_name',
      'email',rowdata->'email','phone',rowdata->'phone','company',rowdata->'company','title',rowdata->'title');
    event_title := 'CRM contact details recorded';
    event_time := (rowdata->>'updated_at')::TIMESTAMPTZ;
  ELSE RETURN;
  END IF;
  IF tab <> 'crm_contacts' AND NOT EXISTS (
    SELECT 1 FROM recruiting_contacts c WHERE c.id=contact_id AND c.owner_email=source_owner
      AND COALESCE(c.source,'') !~* '(^|[_:-])(demo|sample|test|seed|synthetic|fixture)([_:-]|$)'
  ) THEN RETURN; END IF;
  version_key := operation || ':' || COALESCE(event_time::TEXT,'unknown') || ':' || md5(payload::TEXT);
  -- md5 is only an idempotency discriminator, never a signature or integrity claim.
  FOR b IN SELECT * FROM crm_candidate_bridges
    WHERE (tab='crm_contacts' AND crm_contact_id=(rowdata->>'id')::INTEGER)
      OR (tab<>'crm_contacts' AND source_contact_id=contact_id AND source_owner_email=source_owner)
  LOOP
    INSERT INTO crm_candidate_events
      (bridge_id,kind,title,notes,occurred_at,source_type,source_id,source_version,details)
    VALUES (b.id,CASE WHEN operation='BASELINE' THEN 'source_baseline'
      WHEN operation='DELETE' THEN 'source_removed' ELSE 'source_update' END,
      CASE WHEN operation='DELETE' THEN 'Source record removed'
        WHEN operation='BASELINE' THEN 'Historical baseline: ' || event_title ELSE event_title END,
      payload->>'notes',event_time,tab,rowdata->>'id',version_key,payload)
    ON CONFLICT (bridge_id,source_type,source_id,source_version) DO NOTHING;
  END LOOP;
END $$;
CREATE OR REPLACE FUNCTION gp_candidate_source_trigger() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE rowdata JSONB; olddata JSONB;
BEGIN
  IF TG_OP='DELETE' THEN rowdata := to_jsonb(OLD); ELSE rowdata := to_jsonb(NEW); END IF;
  IF TG_OP='UPDATE' THEN
    olddata := to_jsonb(OLD);
    -- Pure matching/draft generation never becomes candidate lifecycle activity.
    IF TG_TABLE_NAME='recruiting_resumes' AND
      (rowdata - ARRAY['fit_score','fit_breakdown','outbound_draft','parsed','extracted_text'])
      = (olddata - ARRAY['fit_score','fit_breakdown','outbound_draft','parsed','extracted_text']) THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='recruiter_messages' AND rowdata->'status'=olddata->'status'
      AND rowdata->'sent_at'=olddata->'sent_at' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='crm_contacts' AND
      (rowdata - ARRAY['updated_at','omega_score','crta_receipt_hash','cmmc_posture','tags','notes','stage'])
      = (olddata - ARRAY['updated_at','omega_score','crta_receipt_hash','cmmc_posture','tags','notes','stage']) THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='recruiting_contacts' AND
      rowdata->'full_name'=olddata->'full_name' AND rowdata->'email'=olddata->'email'
      AND rowdata->'phone'=olddata->'phone' AND rowdata->'company_name'=olddata->'company_name'
      AND rowdata->'title'=olddata->'title' AND rowdata->'location'=olddata->'location'
      AND rowdata->'owner_email'=olddata->'owner_email' THEN RETURN NEW; END IF;
  END IF;
  PERFORM gp_capture_candidate_record(TG_TABLE_NAME,rowdata,TG_OP);
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
`;

export const CAPTURE_TABLES = [
  "recruiting_candidate_applications", "recruiting_pipeline",
  "recruiting_resumes", "recruiter_messages", "crm_contacts",
  "recruiting_contacts", "recruiting_notes",
] as const;
