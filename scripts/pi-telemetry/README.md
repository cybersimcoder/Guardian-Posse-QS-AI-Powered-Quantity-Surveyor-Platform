# Secure Pi enrollment (MacBook Pro M5 Hub + Mac Mini Edge)

Physical connectivity is not cloud enrollment. A Pi is shown online only after
the API accepts its Ed25519-signed v1 heartbeat and authenticated freshness is
within the dashboard window.

1. On the already-connected MacBook Pro M5 Hub, sign in as an administrator and
   open **Pi Fleet → Add a Pi**. Choose **Sovereign Pi** (stable
   `pi1-sovereign`) or **Pentesting Pi** (stable `pi2-pentesting`).
2. Set **Mac Hub / cloud API base URL** to the operator's actual reachable API
   base. Do not guess a public hostname. HTTPS is required for cloud URLs.
   HTTP is accepted only for an explicit private/loopback Hub address and is
   warned as cleartext.
3. Copy the installer instruction separately from the ticket. On the target
   Raspberry Pi, from a checked-out product repository, run the installer as
   root. It creates an Ed25519 key locally under `/var/lib/pi-fleet` with
   mode 0600; the private key is never uploaded.
4. At the installer's silent prompt, paste the ticket. Tickets are single-use
   and expire after 30 minutes. Never put one in a command, URL, environment
   variable, file, or process arguments.
5. The agent enrolls once at `/api/telemetry/pi2/enroll`, then sends signed
   canonical v1 receipts to `/api/telemetry/ingest`. Sequence and prior receipt
   hash are persisted atomically; a failed receipt stays in the immutable spool
   and is retried byte-for-byte.
6. Keep the Pi, MacBook Hub, and Mac Mini Edge on their intended LAN/VLAN.
   The Edge does not replace enrollment: it may relay traffic, but only
   accepted signed heartbeats make either Pi online.

To associate the Sovereign Pi with an owner-created Home ID, copy the ID shown
under **Home Networking → Small office**. On the *physical Sovereign Pi*, with
the signed fleet agent installed, run `sudo pi-fleet-agent set-home-id HOME-ID`
and then `sudo systemctl restart pi-fleet-agent.service`. Check
`sudo pi-fleet-agent identity-status` to confirm the ID was saved. This changes
only the local protected agent configuration; it does not change Wi-Fi or the
router. The next verified heartbeat signs the Home ID. It is the node's claim
of association, not independent proof of its physical location or Mac Hub link.
Never configure the Home ID on a different office's Pi.

If a ticket expires or enrollment fails, return to the signed-in dashboard and
issue a new ticket. Never reuse a consumed ticket.