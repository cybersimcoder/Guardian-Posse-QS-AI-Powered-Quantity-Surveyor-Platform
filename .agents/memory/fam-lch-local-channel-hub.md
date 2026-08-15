---
name: FAM-LCH Local Channel Hub
description: curl-first local IPC daemon — no auth, SSE live feed, CRTA-sealed, named channels; GP-#2290–#2299, GP-NP-138
---

## Invention Registry
GP-#2290–#2299 · Patent GP-NP-138 · "Sovereign Local IPC Integrity Channel"

- LCHA GP-#2290 Local HTTP Daemon (no auth, localhost trust)
- LCHB GP-#2291 SSE Live Feed (EventSource, SACL pattern)
- LCHC GP-#2292 curl Command Generator (pre-built copy-paste in UI)
- LCHD GP-#2293 Process Registry (named senders, callback URLs)
- LCHE GP-#2294 CRTA Integrity Seal (SHA-256 chain, single in-memory prevTag)
- LCHF GP-#2295 Channel Router (ops / alert / status / custom)
- LCHG GP-#2296 Offline Buffer
- LCHH GP-#2297 Local Audit Log (DB-persisted lch_messages)
- LCHI GP-#2298 SXC Bridge
- LCHQ GP-#2299 Evidence Export

Next free GP number: #2300

## Patent claim
Sovereign local IPC integrity channel — a no-auth localhost HTTP daemon that CRTA-seals every locally-originated message into a continuous hash chain and broadcasts in real time via SSE, making local process communication provably tamper-evident without requiring any SDK or authentication overhead.

## DB tables
- `lch_messages` — id, channel, sender_process, message, priority, crta_tag, subscriber_count, sent_at
  - Indexes: lch_messages_channel_idx, lch_messages_sent_idx
- `lch_subscribers` — id, process_name (UNIQUE), callback_url, channels (JSONB), registered_at, last_seen_at

## Route mounting (CRITICAL)
- `lchPublicRouter` — mounted BEFORE protectedRouter (public, no auth): POST /api/lch/send, GET /api/lch/feed (SSE), GET /api/lch/status, POST /api/lch/subscribe
- `lchProtectedRouter` — mounted INSIDE protectedRouter: GET /api/lch/messages, GET /api/lch/subscribers
- Both exported as named exports from lch.ts: `export const lchPublicRouter`, `export const lchProtectedRouter`
- Import in routes/index.ts: `import { lchPublicRouter, lchProtectedRouter } from "./lch.js"`

## SSE pattern
- Same as SACL: `Set<SseSender>` of response write functions, `broadcastLch(event, data)`
- EventSource URL: GET /api/lch/feed?channel=ops (optional channel filter)
- Heartbeat every 15s with `:heartbeat\n\n`
- On connect: sends `event: connected` with subscriber count + totalMessages

## CRTA chain
- Single in-memory `prevTag` (module-level) — reset on server restart
- Each message: SHA-256(prevTag + ":lch:" + channel + sender + message + timestamp)
- Not Merkle-linked to LNA or SXC chains — independent sovereign chain

## UI surfaces
- `/local-channel-hub` — four-tab dashboard:
  - **Live Feed** — SSE-driven, messages appear in real time with channel badge, priority dot, CRTA seal, subscriber count
  - **Curl Commands** (LCHC) — pre-built copy blocks: send, feed stream, register, one-liners for shell scripts and process watchdogs
  - **History** — DB-backed, filterable by channel
  - **Processes** — SSE subscriber count + registered named processes
- Quick-send bar at top: channel selector + text input (no auth needed from UI either)
- GlobalNav: "Local Channel Hub" under ⌘ Command → Operations, Radio icon

## Priority levels
- normal (emerald dot) · high (red pulse) · critical (red pulse) · low (slate dot)

**Why:** Operators running Pi fleets and Desktop Agents need to instrument local processes with zero friction. curl is the most established communication tool on every machine — no SDK, no auth token, no setup. The CRTA chain means every local event is provably tamper-evident even without a secure channel. This closes the "how do I instrument my local sovereign stack" gap without requiring any new tooling.
