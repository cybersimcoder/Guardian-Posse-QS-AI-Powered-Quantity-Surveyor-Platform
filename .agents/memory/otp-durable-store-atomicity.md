---
name: OTP durable store atomicity
description: Making a DB-backed OTP/one-time-code store correct under autoscale multi-instance concurrency — single-use verify + resend cooldown must be atomic, not read-then-write.
---

# OTP durable store atomicity (autoscale-safe)

When an OTP/one-time-code store is moved from an in-memory Map to a DB table so codes
mint on one instance and verify on another, the durability is the easy part. The trap
is concurrency: with multiple instances, any read-then-write check is racy.

**Rule 1 — verification must consume the code under a row lock.**
A flow of `SELECT row → increment attempts → compare → DELETE → issue token` lets two
concurrent requests with the *same valid code* both pass the compare before either
DELETE lands, so both mint a session (replay window). Wrap the whole check+consume in a
transaction with `SELECT … FOR UPDATE` (drizzle `.for('update')`). The first correct
request deletes the row and commits; the second blocks on the lock, then sees no row
→ returns no-entry. Single-use is then guaranteed across instances.

**Rule 2 — resend cooldown must be a single conditional statement.**
`SELECT last_sent_at` then `upsert` lets two concurrent sends both pass the cooldown and
email two codes. Use one `INSERT … ON CONFLICT (email) DO UPDATE SET … setWhere
last_sent_at <= NOW() - make_interval(secs => N) RETURNING email`. A brand-new email
always INSERTs (wins); an existing row only UPDATEs when past the window, so an empty
RETURNING means "still in cooldown" → 429. Read `last_sent_at` afterward only to compute
the human wait time (not security-critical).

**Why:** the entire reason to make the store DB-backed is autoscale multi-instance
safety; an atomic table that still does racy app-level checks defeats the purpose.

**How to apply:** any time a one-time secret (OTP, magic-link token, single-use coupon)
lives in a row that must be consumed exactly once or rate-limited, push the check into
the SQL (FOR UPDATE txn for consume, conditional ON CONFLICT setWhere for throttle).
Constant-time hash compare still belongs in app code — do it inside the locked txn so
you keep both timing-safety and atomicity.
