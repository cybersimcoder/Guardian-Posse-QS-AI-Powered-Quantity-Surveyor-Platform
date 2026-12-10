-- Operator-admitted additive schema, not a publisher-signed application update.
-- Derived from canonical routes/white-label-registry.ts and lib/createIndexes.ts.
-- The existing runtime search_path is "$user", public. An owner-controlled
-- schema named for that runtime role supplies ONLY the missing service tables;
-- it cannot shadow a pre-existing public relation. No seed/import/network work.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(714633208651);

DO $guard$
DECLARE relation_name text;
BEGIN
  IF current_database() <> 'gp_pilot_synthetic' OR session_user <> 'postgres' THEN
    RAISE EXCEPTION 'wrong database or migration operator';
  END IF;
  IF to_regclass('public.gp_cloud_schema_admission') IS NULL
     OR to_regclass('public.platform_users') IS NULL
     OR to_regclass('public.qs_projects') IS NULL THEN
    RAISE EXCEPTION 'existing admitted core is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gp_pilot_owner' AND NOT rolcanlogin)
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gp_pilot_app'
       AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
    RAISE EXCEPTION 'existing least-privilege roles are required';
  END IF;
  IF has_schema_privilege('gp_pilot_app','public','CREATE') THEN
    RAISE EXCEPTION 'runtime already has unexpected schema authority';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_db_role_setting s, unnest(s.setconfig) setting
    WHERE s.setrole IN (0,(SELECT oid FROM pg_roles WHERE rolname='gp_pilot_app'))
      AND s.setdatabase IN (0,(SELECT oid FROM pg_database WHERE datname=current_database()))
      AND setting LIKE 'search_path=%'
  ) THEN
    RAISE EXCEPTION 'custom runtime search path requires separate review';
  END IF;
  IF to_regnamespace('gp_pilot_app') IS NOT NULL THEN
    RAISE EXCEPTION 'service schema exists; inspect retained admission instead of repeating';
  END IF;
  FOREACH relation_name IN ARRAY ARRAY[
    'white_label_partners','kev_catalog','kev_control_map','owner_stage_catalog_admission'
  ] LOOP
    IF to_regclass('public.'||relation_name) IS NOT NULL THEN
      RAISE EXCEPTION 'public relation collision; explicit reconciliation required';
    END IF;
  END LOOP;
  PERFORM set_config('gp.owner_stage_public_before', (
    SELECT md5(string_agg(c.relname||':'||a.attname||':'||a.atttypid||':'||a.attnotnull,
      '|' ORDER BY c.relname,a.attnum))
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_attribute a ON a.attrelid=c.oid
    WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped
  ), true);
END
$guard$;

CREATE SCHEMA gp_pilot_app AUTHORIZATION gp_pilot_owner;
REVOKE ALL ON SCHEMA gp_pilot_app FROM PUBLIC;
SET LOCAL ROLE gp_pilot_owner;
SET LOCAL search_path = gp_pilot_app, pg_catalog;

CREATE TABLE white_label_partners (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  abbrev TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  logo_svg TEXT,
  primary_color TEXT NOT NULL DEFAULT '#1A6FD6',
  secondary_color TEXT NOT NULL DEFAULT '#C0CEDD',
  bg_color TEXT NOT NULL DEFAULT '#050D1A',
  licensed_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  compliance_frameworks JSONB NOT NULL DEFAULT '[]'::jsonb,
  pi_nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  desktop_nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
  contact_name TEXT,
  contact_email TEXT,
  status TEXT NOT NULL DEFAULT 'onboarding',
  artifact_path TEXT,
  crm_company_id INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE kev_catalog (
  id SERIAL PRIMARY KEY,
  cve_id TEXT NOT NULL UNIQUE,
  vendor_project TEXT,
  product TEXT,
  vuln_name TEXT,
  date_added DATE,
  short_description TEXT,
  required_action TEXT,
  due_date DATE,
  known_ransomware BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  cvss_score NUMERIC(4,1),
  fetched_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE kev_control_map (
  id SERIAL PRIMARY KEY,
  cve_id TEXT NOT NULL REFERENCES kev_catalog(cve_id) ON DELETE CASCADE,
  framework TEXT NOT NULL,
  control_id TEXT NOT NULL,
  control_name TEXT,
  severity TEXT NOT NULL DEFAULT 'medium',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT kev_control_map_unique UNIQUE(cve_id,framework,control_id)
);
CREATE TABLE owner_stage_catalog_admission (
  id INTEGER PRIMARY KEY CHECK(id=1),
  admission_kind TEXT NOT NULL CHECK(admission_kind='operator-admitted-readonly-service-schema'),
  public_schema_snapshot TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
REVOKE ALL ON ALL TABLES IN SCHEMA gp_pilot_app FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA gp_pilot_app FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA gp_pilot_app FROM gp_pilot_app;
GRANT USAGE ON SCHEMA gp_pilot_app TO gp_pilot_app;
GRANT SELECT ON white_label_partners,kev_catalog,kev_control_map TO gp_pilot_app;
INSERT INTO owner_stage_catalog_admission(id,admission_kind,public_schema_snapshot)
VALUES(1,'operator-admitted-readonly-service-schema',current_setting('gp.owner_stage_public_before'));
RESET ROLE;

-- Do not change a role's persistent search_path or widen its privileges.
-- Test the actual existing default under that role. A nonstandard default
-- causes the transaction to abort instead of changing configuration.
SET LOCAL search_path TO DEFAULT;
SET LOCAL ROLE gp_pilot_app;
DO $verify$
BEGIN
  IF to_regclass('white_label_partners') IS DISTINCT FROM
       to_regclass('gp_pilot_app.white_label_partners')
     OR to_regclass('kev_catalog') IS DISTINCT FROM to_regclass('gp_pilot_app.kev_catalog')
     OR to_regclass('kev_control_map') IS DISTINCT FROM to_regclass('gp_pilot_app.kev_control_map')
     OR to_regclass('qs_projects') IS DISTINCT FROM to_regclass('public.qs_projects')
     OR to_regclass('platform_users') IS DISTINCT FROM to_regclass('public.platform_users') THEN
    RAISE EXCEPTION 'existing search path does not resolve the isolated service schema safely';
  END IF;
  IF has_schema_privilege(current_user,'public','CREATE')
     OR has_schema_privilege(current_user,'gp_pilot_app','CREATE')
     OR has_table_privilege(current_user,'gp_pilot_app.white_label_partners',
       'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege(current_user,'gp_pilot_app.kev_catalog',
       'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege(current_user,'gp_pilot_app.kev_control_map',
       'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
    RAISE EXCEPTION 'runtime privileges are wider than read-only catalog access';
  END IF;
  PERFORM id,slug,name,abbrev,tagline,description,website,primary_color,secondary_color,bg_color,
    licensed_modules,compliance_frameworks,status,artifact_path,created_at,updated_at
    FROM white_label_partners WHERE status!='archived';
  PERFORM COUNT(*),COUNT(*) FILTER(WHERE date_added>=NOW()-INTERVAL '7 days'),
    COUNT(*) FILTER(WHERE known_ransomware=true),
    (SELECT COUNT(DISTINCT cve_id) FROM kev_control_map WHERE severity='critical')
    FROM kev_catalog;
END
$verify$;
RESET ROLE;

DO $unchanged$
DECLARE after_snapshot text;
BEGIN
  SELECT md5(string_agg(c.relname||':'||a.attname||':'||a.atttypid||':'||a.attnotnull,
    '|' ORDER BY c.relname,a.attnum)) INTO after_snapshot
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_attribute a ON a.attrelid=c.oid
    WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped;
  IF after_snapshot IS DISTINCT FROM current_setting('gp.owner_stage_public_before') THEN
    RAISE EXCEPTION 'original public schema changed; rolling back';
  END IF;
END
$unchanged$;
COMMIT;
SELECT json_build_object(
  'status','OWNER_STAGE_SERVICE_SCHEMA_APPLIED',
  'authority','operator-admitted-not-publisher-signed',
  'publicSchemaUnchanged',true,'runtimeCanCreateSchema',false,
  'runtimeCatalogAccess','SELECT only','seedRowsInserted',0,
  'existingAccountsChanged',false,'projectDataChanged',false);
