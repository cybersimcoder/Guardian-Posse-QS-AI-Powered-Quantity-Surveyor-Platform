BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $migration$
DECLARE
  target_schema text := current_schema();
  parent_table regclass;
  child_table regclass;
  table_name text;
  project_column smallint;
  parent_column smallint;
  fk record;
  fk_count integer;
BEGIN
  parent_table := format('%I.qs_projects', target_schema)::regclass;
  EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', parent_table);
  SELECT attnum INTO STRICT parent_column FROM pg_attribute
    WHERE attrelid = parent_table AND attname = 'id' AND NOT attisdropped;

  FOREACH table_name IN ARRAY ARRAY[
    'guardian_governor_agents', 'guardian_governor_tools',
    'guardian_governor_policies', 'guardian_governor_proposals',
    'guardian_governor_approvals', 'guardian_governor_receipts'
  ] LOOP
    child_table := format('%I.%I', target_schema, table_name)::regclass;
    EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', child_table);
    SELECT attnum INTO STRICT project_column FROM pg_attribute
      WHERE attrelid = child_table AND attname = 'project_id' AND NOT attisdropped;
    SELECT count(*) INTO fk_count FROM pg_constraint
      WHERE conrelid = child_table AND contype = 'f' AND project_column = ANY(conkey);
    IF fk_count <> 1 THEN
      RAISE EXCEPTION 'Governor retention migration refused: unexpected project foreign keys on %', child_table;
    END IF;
    SELECT * INTO STRICT fk FROM pg_constraint
      WHERE conrelid = child_table AND contype = 'f' AND project_column = ANY(conkey);
    IF fk.confrelid <> parent_table OR fk.conkey <> ARRAY[project_column]
      OR fk.confkey <> ARRAY[parent_column] OR fk.confdeltype NOT IN ('c', 'r')
      OR fk.confupdtype <> 'a' OR fk.confmatchtype <> 's'
      OR fk.condeferrable OR NOT fk.convalidated THEN
      RAISE EXCEPTION 'Governor retention migration refused: unexpected project constraint on %', child_table;
    END IF;
    IF fk.confdeltype = 'c' THEN
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', child_table, fk.conname);
      EXECUTE format(
        'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (project_id) REFERENCES %s(id) ON DELETE RESTRICT',
        child_table, fk.conname, parent_table
      );
    END IF;
  END LOOP;
END
$migration$;

COMMIT;
