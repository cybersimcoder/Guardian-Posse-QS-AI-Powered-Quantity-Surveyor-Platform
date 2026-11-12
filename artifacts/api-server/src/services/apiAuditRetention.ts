export const API_AUDIT_RETENTION_POLICY = {
  policyId: "gp.api-audit.minimum-one-year.v1",
  minimumPeriod: "P1Y",
  basis: "organization-selected",
  enforcementReference: "database-created-at",
  automaticDisposal: false,
} as const;

/** No purge job. Protect only the new API audit schema and API-linked AUR family. */
export const API_AUDIT_RETENTION_FUNCTION_SQL = `
  CREATE OR REPLACE FUNCTION gp_protect_api_audit_retention() RETURNS trigger LANGUAGE plpgsql AS $guard$
  DECLARE protected_record boolean;
  BEGIN
    IF TG_TABLE_NAME = 'qs_audit_logs' THEN
      protected_record := COALESCE(OLD.metadata->'audit'->>'schema' = 'gp.api-audit.v2', false);
    ELSIF TG_TABLE_NAME = 'audit_trail_receipts' THEN
      protected_record := OLD.resource_id ~ '^api-audit:[0-9]+$';
    ELSE
      RAISE EXCEPTION 'Unsupported audit retention relation' USING ERRCODE = '55000';
    END IF;
    IF protected_record THEN
      IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'API audit originals and their linked receipts cannot be updated' USING ERRCODE = '55000';
      END IF;
      IF OLD.created_at IS NULL OR OLD.created_at + INTERVAL '1 year' > CURRENT_TIMESTAMP THEN
        RAISE EXCEPTION 'Approved minimum one-year API audit retention has not elapsed' USING ERRCODE = '55000';
      END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END $guard$;
`;
export const API_AUDIT_RETENTION_INSTALL_SQL = API_AUDIT_RETENTION_FUNCTION_SQL + `
  DROP TRIGGER IF EXISTS gp_api_audit_retention_guard ON qs_audit_logs;
  CREATE TRIGGER gp_api_audit_retention_guard BEFORE UPDATE OR DELETE ON qs_audit_logs
    FOR EACH ROW EXECUTE FUNCTION gp_protect_api_audit_retention();
  DROP TRIGGER IF EXISTS gp_api_aur_retention_guard ON audit_trail_receipts;
  CREATE TRIGGER gp_api_aur_retention_guard BEFORE UPDATE OR DELETE ON audit_trail_receipts
    FOR EACH ROW EXECUTE FUNCTION gp_protect_api_audit_retention();
`;
