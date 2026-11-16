---
name: SQL export result encoding
description: Safely decode structured production query results without printing exported customer records.
---

The SQL callback's textual output can be CSV, including a quoted JSON cell
with doubled quotes and embedded newlines. Do not JSON-parse everything after
the header as though the callback returned raw JSON.

**Why:** A read-only project export returned valid JSON inside CSV encoding;
direct JSON parsing failed even though the query succeeded. Broad
information-schema joins also exceeded the production query budget.

**How to apply:** Narrow metadata queries to the required domain and decode CSV
before JSON. For a known single-column, single-row result, strip the CSV header
and decode the quoted cell; use a real CSV parser for general results. Keep
customer row contents out of logs and report only counts, sizes and hashes.
