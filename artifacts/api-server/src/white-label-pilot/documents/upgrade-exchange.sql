-- OPERATOR-ONLY additive guard, after a verified backup and suspended writes.
-- Not run at startup. Apply ONLY to a confirmed existing dedicated document DB.
-- NOT VALID preserves old rows; the exchange-aware writer supplies the default
-- outbox on its first normal transaction. Every future write is checked.
ALTER TABLE wl_document_workspace
  ADD CONSTRAINT wl_document_exchange_writer CHECK (
    metadata ? 'notifications' AND jsonb_typeof(metadata->'notifications') = 'array'
  ) NOT VALID;
-- Do not remove this guard to run an older metadata writer. Use an independently
-- admitted exchange-aware rollback release, or leave the document room closed.
