---
name: FAM-SXC Sovereign Exchange Channel
description: Sovereign communications with Merkle-chained, CRTA-sealed messages routed through Pi relay; GP-#2280–#2289, GP-NP-137
---

## Invention Registry
GP-#2280–#2289 · Patent GP-NP-137 · "Sovereign Communications Integrity Chain"

- SXCA GP-#2280 Encrypted Message Composer
- SXCB GP-#2281 Sovereign Relay Router (Pi fleet, no external cloud)
- SXCC GP-#2282 Channel Identity Attestation (participants chain-verified)
- SXCD GP-#2283 Message Integrity Chain (Merkle-chained, tamper-evident)
- SXCE GP-#2284 Delivery Receipt Sealer (CRTA-sealed per message)
- SXCF GP-#2285 Ephemeral Key Exchange (simulated ML-KEM-768; real in Desktop Agent phase 2)
- SXCG GP-#2286 Group Channel Governance (direct/group/sovereign-ops types)
- SXCH GP-#2287 Offline Message Queue
- SXCI GP-#2288 Channel Audit Export (GET /api/sxc/channels/:id/audit)
- SXCQ GP-#2289 Sovereign Comms Report

Next free GP number: #2290

## Patent claim
Sovereign communications channel where each message is chained to the previous via SHA-256 Merkle links, every send/deliver event is CRTA-sealed at the server, delivery is routed through an operator-controlled Pi relay (no external cloud required), and the full chain can be exported as a legally defensible evidence package.

## DB tables
- `sxc_channels` — id, name, participants (JSONB), channel_type (direct/group/sovereign-ops), created_by, crta_tag (genesis seal), created_at
- `sxc_messages` — id, channel_id (FK→sxc_channels CASCADE), sender_email, plaintext, ciphertext (SXC:ML-KEM-768:nonce:base64), prev_crta_tag, crta_tag, delivery_status, delivery_route, sent_at, delivered_at, read_at
- Indexes: sxc_messages_channel_idx, sxc_channels_created_idx

## API routes (all inside protectedRouter → requireAuth)
- POST /api/sxc/channels — create channel (with genesis CRTA seal)
- GET /api/sxc/channels — list caller's channels (ILIKE participants JSON)
- POST /api/sxc/channels/:id/messages — send + CRTA-seal message
- GET /api/sxc/channels/:id/messages — thread with chainValid flag
- GET /api/sxc/channels/:id/audit — full sealed audit export (SXCI)

## Architecture notes
- SXCD Merkle chain: each message's crta_tag = SHA-256(prev_crta_tag + "msg:" + channel + sender + ciphertext_prefix + timestamp); genesis = 64 zeros
- chainValid is checked client-side by comparing prev_crta_tag of each message to crta_tag of previous row — O(n) walk on read
- SXCF encryption: dev mode stores "SXC:ML-KEM-768:{nonce}:{base64}" as ciphertext — plaintext is ALSO stored for web demo; real Desktop Agent will encrypt before sending (server never sees plaintext in phase 2)
- ciphertext field is designed so Desktop Agent can POST real encrypted bytes; plaintext field becomes empty string in that mode
- Channel types: direct (◈), group (◆), sovereign-ops (⚡ amber)

## UI surfaces
- `/sovereign-exchange` — two-panel layout: left sidebar (channel list with message count + last-message time), right thread panel
- Compose bar: textarea (Enter=send, Shift+Enter=newline), "Send & Seal" button
- Each message bubble: CRTA seal badge (12-char truncated, hover shows full tag), chain-gap warning if prev_crta_tag mismatch, delivery route label if non-direct
- New channel modal: name + participants (comma-sep emails) + type picker
- Export Audit button opens GET /api/sxc/channels/:id/audit in new tab
- GlobalNav: "Sovereign Exchange" under ⌘ Command → Operations, Lock icon

**Why:** Operators managing Pi fleets and Desktop Agents need communication that is provably tamper-evident — not just encrypted, but chain-sealed so that any insertion, deletion, or reordering of messages is immediately detectable. This closes the last gap in the local sovereignty stack: you see your LAN (LNA), govern agent actions (LAG), and now communicate with cryptographic proof of integrity (SXC).
