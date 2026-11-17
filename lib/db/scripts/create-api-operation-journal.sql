BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE gp_api_operation_journal (
  request_id text PRIMARY KEY,
  method text NOT NULL,
  path text NOT NULL,
  ip_address text,
  user_agent text,
  started_at timestamptz NOT NULL,
  user_email text,
  actor jsonb,
  terminal_at timestamptz,
  completion text,
  status_code integer,
  latency_ms integer,
  delivered_at timestamptz,
  audit_event_id integer,
  CONSTRAINT gp_api_journal_terminal_shape CHECK ((
    (completion IS NULL AND terminal_at IS NULL AND status_code IS NULL AND latency_ms IS NULL)
    OR (terminal_at IS NOT NULL AND latency_ms >= 0 AND
      ((completion = 'completed' AND status_code BETWEEN 100 AND 599)
       OR (completion = 'interrupted' AND status_code IS NULL)))
  ) IS TRUE)
);
CREATE INDEX gp_api_journal_pending_idx ON gp_api_operation_journal(started_at, request_id)
  WHERE delivered_at IS NULL;

COMMIT;
