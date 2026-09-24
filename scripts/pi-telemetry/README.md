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
   variable, file, or process arguments. Press Enter to finish an offline
   installation without enrolling; the local Ed25519 identity is prepared and
   enrollment remains pending until the installer is rerun with a valid ticket.
5. After enrollment is accepted at `/api/telemetry/pi2/enroll`, the agent sends
   signed canonical v1 receipts to `/api/telemetry/ingest`. Sequence and prior
   receipt hash are persisted atomically; a failed receipt stays in the
   immutable spool and is retried byte-for-byte.
6. Keep the Pi, MacBook Hub, and Mac Mini Edge on their intended LAN/VLAN.
   The Edge does not replace enrollment: it may relay traffic, but only
   accepted signed heartbeats make either Pi online.

On Linux, after local identity preparation the installer also writes the
root-owned Avahi service `/etc/avahi/services/gp-pi.service` when
`avahi-daemon` is already available. It advertises `_gp-pi._tcp` on port 22
with only `version=1` and the validated `role` TXT values, and asks systemd to
enable and start Avahi. This is a spoofable Bonjour discovery hint only: it
does not identify or authenticate a Pi and does not prove SSH is ready. It
contains no node/Home ID, key, ticket, or URL. Missing Avahi, an offline/systemd
failure, or a file setup problem produces a warning and does not interrupt
fleet-agent installation. The installer does not install packages or require
network access for this optional announcement.

To associate the Sovereign Pi with an owner-created Home ID, copy the ID shown
under **Home Networking → Small office**. On the *physical Sovereign Pi*, with
the signed fleet agent installed, run `sudo pi-fleet-agent set-home-id HOME-ID`
and then `sudo systemctl restart pi-fleet-agent.service`. Check
`sudo pi-fleet-agent identity-status` to confirm the ID was saved. This changes
only the local protected agent configuration; it does not change Wi-Fi or the
router. The next verified heartbeat signs the Home ID. It is the node's claim
of association, not independent proof of its physical location or Mac Hub link.
Never configure the Home ID on a different office's Pi.

At completion, the installer reports the configured role/node ID and the
locally derived public-key SHA-256 fingerprint. It separately reports whether
its root-owned local state has a recent API acceptance for an Ed25519 heartbeat.
Confirm current reporting independently on the Hub. An
offline, unenrolled, or stale heartbeat is shown as pending/stale and does not
fail installation. This local status does not discover the peer Pi or prove
physical location. The read-only `pi-fleet-agent identity-status` command shows
the same local identity and last accepted heartbeat evidence.

If a ticket expires or enrollment fails, return to the signed-in dashboard and
issue a new ticket. Never reuse a consumed ticket.
