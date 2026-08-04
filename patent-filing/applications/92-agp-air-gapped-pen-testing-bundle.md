# Non-Provisional Utility Application Packet — #92 Air-Gapped Autonomous Pen Testing System with Tamper-Evident Disconnected Evidence Chain

> Source: `inventions/92-agp-air-gapped-pen-testing-bundle.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `92-agp-air-gapped-pen-testing-bundle-drawings.pdf` (4 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
AIR-GAPPED AUTONOMOUS PENETRATION TESTING SYSTEM WITH CRYPTOGRAPHIC DISCONNECTED EVIDENCE CHAIN, PHYSICAL ACCESS ATTESTATION, AND OFFLINE-VERIFIABLE SCAN RECEIPTS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA Chain Binding),
GP-NP-45 (AHAC Anchor), GP-NP-64 (Core Pen Testing Pi — FAM-PTP), GP-NP-65 (Hub
Training Tier — FAM-PTH), and GP-NP-67 (Remediation Chain — FAM-PTR). Claims the
specific air-gapped evidence chain mechanisms, physical access attestation, offline CVE
cache binding, removable media exfiltration receipt, isolation zone sentinel, and
relay-independent local anchor described herein, which are not claimed in those applications.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to autonomous penetration testing systems for
air-gapped networks, specifically a set of cryptographic receipt mechanisms that maintain
a tamper-evident evidence chain entirely offline, with no internet connectivity required
during or after a pen testing engagement.

**Problem.** Air-gapped networks — including nuclear power plant control systems (regulated
under NRC 10 CFR 73.54), classified government networks (NIST SP 800-53 SC-8), operational
technology/industrial control systems (ICS-CERT advisories), and financial trading
infrastructure — require penetration testing under conditions where the testing tool has
no internet connectivity whatsoever. Existing autonomous pen testing platforms (including
commercial products and open-source frameworks such as Metasploit, Cobalt Strike, and
CALDERA) assume connectivity to cloud-hosted CVE databases, command-and-control servers,
and report delivery endpoints. When deployed against air-gapped targets:

(1) CVE database queries fail or use stale local caches without sealed version attestation;
(2) Scan findings accumulate without tamper-evident chain binding before exfiltration;
(3) No physical access proof is produced — no receipt seals the moment the tester entered
    the facility and gained physical proximity to the target network;
(4) Report exfiltration to removable media leaves no tamper-evident hash chain linking the
    original scan session to the exported artifact;
(5) Network isolation cannot be continuously monitored and attested — an inadvertent
    egress event (e.g., a tester's device connecting to a rogue Wi-Fi AP in an adjacent
    room) cannot be detected and sealed into the evidence chain in real time.

No prior system provides all five of these mechanisms in a unified, offline-verifiable
receipt chain. The present disclosure closes this gap.

### Brief Summary of the Invention
An air-gapped autonomous penetration testing system (AGP) is disclosed, comprising ten
cryptographic receipt chain mechanisms all executable without network connectivity:

(1) **Air-Gap Verification Receipt (AGVR):** probes all network interfaces; seals
    interface inventory hash, egress path count, and isolation verdict (ISOLATED or
    BREACH\_DETECTED) before the scan begins.

(2) **SpiderClaw Air-Gap Scan Receipt (SCAG):** seals each SpiderClaw scan session with
    the session ID, target scope hash, scan phase, finding count, and tool version hash —
    linked to the preceding AGVR tag.

(3) **Offline CVE Cache Receipt (OLCV):** seals the CVE bundle identifier, bundle version
    hash, bundle age, and age-compliance verdict (COMPLIANT or STALE) — no NVD API call
    is made; the sealed bundle version hash proves which CVE dataset was used.

(4) **Physical Access Attestation Receipt (PXAR):** seals the tester identity, facility
    identifier, access credential hash, access timestamp, and escort status
    (UNESCORTED or ESCORTED) — proves physical proximity at scan time.

(5) **Offline Evidence Queue Receipt (OQER):** seals the queue head, item count, queue
    size, and oldest item timestamp — proves accumulated evidence was held intact pending
    authorized exfiltration.

(6) **Removable Media Evidence Dump Receipt (RMED):** seals the media serial hash, dump
    hash, dump size, media type, and authorizing party — proves the evidence written to
    removable media matches the original accumulated queue.

(7) **Air-Gapped CRTA Anchor (AGCA):** local-only anchor — seals the CRTA chain head
    with a local monotonic counter and node clock hash; relay-independence is provable;
    the sealed counter prevents replay of an earlier chain state.

(8) **SpiderClaw Discovery Chain (SCDC):** seals each discovered host, its open ports,
    service hash, and banner hash as an individual CRTA chain receipt — discovery
    completeness (expected scope vs. discovered scope) is attestable.

(9) **Isolation Zone Network Sentinel (IZNS):** seals a checkpoint index, egress event
    count, and isolation status (INTACT or COMPROMISED) at each monitoring interval
    during the engagement — inadvertent egress is permanently recorded in the chain.

(10) **Air-Gapped Report Export Receipt (AGRE):** seals the report hash, report size,
     export format, and signing key fingerprint — the exported report is offline-verifiable
     without internet connectivity.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a system architecture diagram: AGVR → PXAR → OLCV → (SpiderClaw scan loop:
SCAG, SCDC) → IZNS checkpoints → OQER → RMED → AGCA (local anchor) → AGRE.

**FIG. 2** is the AGVR + IZNS data-flow diagram: interface probe → egressPathCount → AGVR
tag; IZNS checkpoint monitoring loop → egressEventCount → ISOLATED vs. COMPROMISED.

**FIG. 3** is the SCAG + SCDC chain diagram: SpiderClaw session → per-host SCDC receipts
(discoveredHost, ports, serviceHash, bannerHash) chained → SCAG session receipt links to
SCDC tail head; scope gap = expected_hosts − discovered_hosts.

**FIG. 4** is the exfiltration chain diagram: evidence queue → OQER receipt → dump to
removable media → RMED receipt seals dumpHash; RMED.dumpHash must match SHA-256 of media
contents to confirm integrity.

### Detailed Description of the Invention

#### Section I — Pre-Scan Phase

**AGVR tag construction.** At engagement start, before any scan activity:

    interfaceInventoryHash = SHA-256(sort(interfaces).join("\x00"))
    probeMethodHash        = SHA-256(probeMethod)
    isolationVerdict       = "ISOLATED"   iff egressPathCount = 0
                           = "BREACH_DETECTED"  iff egressPathCount > 0
    AGVR-n = HMAC(K, nodeId ∥ interfaceInventoryHash ∥ egressPathCount
                      ∥ isolationVerdict ∥ probeMethodHash ∥ issuedAt ∥ prevAgvrTag)

Any BREACH\_DETECTED verdict terminates the air-gapped engagement automatically; the
AGVR receipt is preserved as an immutable record of the failed isolation.

**PXAR tag construction.** Physical access sealed before scan:

    accessCredentialHash = SHA-256(accessCredential)
    PXAR-n = HMAC(K, testerId ∥ facilityId ∥ accessCredentialHash
                      ∥ accessTimestamp ∥ escortStatus ∥ issuedAt ∥ prevPxarTag)

**OLCV tag construction.** CVE bundle version sealed at scan start:

    ageCompliance = "COMPLIANT" iff bundleAgeHours ≤ policyMaxAgeHours
                  = "STALE"     iff bundleAgeHours > policyMaxAgeHours
    OLCV-n = HMAC(K, cveBundleId ∥ cveBundleVersionHash ∥ bundleAgeHours
                      ∥ policyMaxAgeHours ∥ ageCompliance ∥ issuedAt ∥ prevOlcvTag)

A STALE OLCV verdict is chained and reported; it does not silently permit the scan to
proceed as if the CVE database were current.

#### Section II — Active Scan Phase

**SCAG tag construction.** Per scan phase:

    targetScopeHash = SHA-256(sort(targetScope).join("\x00"))
    SCAG-n = HMAC(K, sessionId ∥ targetScopeHash ∥ scanPhase ∥ findingCount
                      ∥ toolVersionHash ∥ linkedAgvrTag ∥ issuedAt ∥ prevScagTag)

The `linkedAgvrTag` field chains the scan session to the pre-scan isolation verification,
proving the scan was conducted under the verified isolation state.

**SCDC tag construction.** Per discovered host:

    portList    = sort(ports).join(",")
    serviceHash = SHA-256(portList ∥ discoveredHost)
    bannerHash  = SHA-256(serviceBanner)
    SCDC-n = HMAC(K, sessionId ∥ discoveredHost ∥ portList ∥ serviceHash
                      ∥ bannerHash ∥ issuedAt ∥ prevScdcTag)

An auditor computing the scope gap: `expected_hosts − {discoveredHost : SCDC-i.sessionId = sessionId}`
obtains the set of hosts expected to be scanned but not found — a non-empty gap may
indicate scan evasion or network segmentation not present in the engagement scope.

**IZNS tag construction.** At each monitoring checkpoint:

    monitoringInterfaceHash = SHA-256(sort(monitoringInterfaces).join("\x00"))
    isolationStatus = "INTACT"      iff egressEventCount = 0
                    = "COMPROMISED" iff egressEventCount > 0
    IZNS-n = HMAC(K, sessionId ∥ checkpointIndex ∥ egressEventCount
                      ∥ isolationStatus ∥ monitoringInterfaceHash ∥ issuedAt ∥ prevIznsTag)

A COMPROMISED verdict is permanently sealed; the `egressEventCount` field captures the
magnitude of the isolation failure.

#### Section III — Post-Scan Evidence Chain

**OQER tag construction.** Evidence queue sealed:

    OQER-n = HMAC(K, queueId ∥ queueHead ∥ itemCount ∥ queueSizeBytes
                      ∥ oldestItemTimestamp ∥ issuedAt ∥ prevOqerTag)

**RMED tag construction.** Exfiltration to removable media:

    mediaSerialHash = SHA-256(mediaSerial)
    RMED-n = HMAC(K, mediaSerialHash ∥ dumpHash ∥ dumpSizeBytes
                      ∥ mediaType ∥ authorizedBy ∥ issuedAt ∥ prevRmedTag)

The `dumpHash` must match the SHA-256 hash of the media contents computed post-dump to
confirm the exfiltrated evidence matches the accumulated offline queue.

**AGCA tag construction.** Local-only anchor, no relay:

    localCounter   = monotonically_incrementing_integer
    nodeClockHash  = SHA-256(nodeClockISO ∥ localCounter)
    AGCA-n = HMAC(K, chainId ∥ chainHead ∥ localCounter ∥ nodeClockHash
                      ∥ "false" ∥ issuedAt ∥ prevAgcaTag)

The hardcoded `"false"` field in the AGCA tag makes relay-independence verifiable:
an AGCA receipt with `relayUsed = true` would produce a different tag, preventing
silent re-classification of a relay-anchored receipt as relay-independent.

**AGRE tag construction.** Report export:

    AGRE-n = HMAC(K, sessionId ∥ reportHash ∥ reportSizeBytes
                      ∥ exportFormat ∥ signingKeyFingerprint ∥ issuedAt ∥ prevAgreTag)

#### Section IV — Offline Verification

An auditor with the HMAC key and all ten receipt chains can verify the complete
engagement chain without internet connectivity:

1. Read AGVR-n: `isolationVerdict = "ISOLATED"` — confirms pre-scan isolation.
2. Read PXAR-n: verify `testerId + facilityId + accessTimestamp` — confirms physical access.
3. Read OLCV-n: `ageCompliance = "COMPLIANT"` — confirms CVE bundle was current.
4. Read SCAG receipts: `linkedAgvrTag` matches AGVR chain head — scan linked to isolation.
5. Read SCDC receipts: reconstruct discovered scope; compute gap vs. engagement scope.
6. Read IZNS receipts: all `isolationStatus = "INTACT"` — no inadvertent egress.
7. Read OQER-n: `queueHead` matches SCDC chain head — evidence queue intact.
8. Read RMED-n: `dumpHash` matches SHA-256 of media — exfiltration was faithful.
9. Read AGCA-n: `localCounter` monotonically increasing — no replay.
10. Read AGRE-n: `reportHash` matches SHA-256 of the exported report — report unmodified.

**Best mode.** All receipts produced synchronously during engagement by the SpiderClaw
pen testing agent running on a Raspberry Pi 5 in offline mode. AGCA counters persisted
to local encrypted storage using the KISS compression chain (GP-NP-61). RMED dump hash
computed by the SpiderClaw agent before media ejection. OLCV bundle age computed from
bundle manifest timestamp vs. engagement start timestamp.

### Claims

**Claim 1 (AGVR — Air-Gap Verification Receipt).** A computer-implemented system for
verifying and attesting network isolation in an air-gapped penetration testing engagement,
comprising: a network probe module configured to enumerate all network interfaces and count
egress routing paths; and a receipt construction module configured to compute a message
authentication code tag over a concatenation comprising a node identifier, a hash of the
enumerated interface inventory, an egress path count, an isolation verdict derived
therefrom, a hash of the probe method, a timestamp, and a preceding chain tag, such that
any network interface producing an egress path causes a BREACH\_DETECTED verdict to be
sealed in the receipt and chained.

**Claim 2 (PXAR — Physical Access Attestation).** The system of claim 1, further
comprising a physical access attestation module configured to compute a message
authentication code tag over a concatenation comprising a tester identifier, a facility
identifier, a cryptographic hash of an access credential, an access timestamp, an escort
status indicator, a timestamp, and a preceding chain tag, such that the tester's physical
presence at the facility is cryptographically linked to the subsequent air-gapped scan.

**Claim 3 (OLCV — Offline CVE Cache).** The system of claim 1, further comprising an
offline CVE cache binding module configured to compute a message authentication code tag
over a concatenation comprising a CVE bundle identifier, a hash of the CVE bundle artifact,
a bundle age in hours, a policy maximum age in hours, a compliance verdict derived
therefrom, a timestamp, and a preceding chain tag, wherein a STALE verdict is chained and
not suppressed, and the sealed bundle version hash proves which CVE dataset was used.

**Claim 4 (SCAG+SCDC — SpiderClaw Air-Gap Scan + Discovery Chain).** The system of claim
1, further comprising a scan receipt module configured to, for each scan phase, compute a
message authentication code tag sealing the scan session identifier, a hash of the target
scope, a scan phase identifier, a finding count, a tool version hash, and the preceding
air-gap verification tag; and a discovery chain module configured to, for each discovered
host, compute a message authentication code tag sealing the session identifier, discovered
host, port list, a service hash, and a banner hash, such that the set of sealed discovered
hosts enables computation of a discovery scope gap against the declared engagement scope.

**Claim 5 (IZNS — Isolation Zone Network Sentinel).** The system of claim 1, further
comprising a continuous network sentinel module configured to, at each monitoring
checkpoint, compute a message authentication code tag sealing a session identifier, a
checkpoint index, an egress event count, an isolation status derived therefrom
(INTACT or COMPROMISED), and a hash of the monitored interfaces, such that any
inadvertent egress event is permanently sealed with its checkpoint index and egress count.

**Claim 6 (RMED — Removable Media Evidence Dump).** The system of claim 1, further
comprising a removable media exfiltration receipt module configured to compute a message
authentication code tag sealing a hash of the removable media serial number, a hash of the
dump contents, the dump size, the media type, and an authorizing party identifier, such
that the authenticity of the exfiltrated evidence is verifiable by comparing the sealed
dump hash to the SHA-256 hash of the media contents post-exfiltration.

**Claim 7 (AGCA — Air-Gapped CRTA Anchor).** The system of claim 1, further comprising a
relay-independent anchor module configured to, without internet connectivity, compute a
message authentication code tag sealing a chain identifier, a current CRTA chain head, a
local monotonic counter, a hash of the local node clock and counter, a hardcoded relay-
independence indicator, a timestamp, and a preceding chain tag, such that replay of an
earlier chain state is detectable from counter regression.

**Claim 8 (AGRE — Air-Gapped Report Export).** The system of claim 1, further comprising
a report export receipt module configured to compute a message authentication code tag
sealing a session identifier, a hash of the pen test report at generation time, the report
size, the export format, and a signing key fingerprint, such that post-export modification
of the report is detectable by comparing the sealed report hash to the SHA-256 hash of the
exported document.

**Claim 9.** A method for producing a complete tamper-evident evidence chain for an
air-gapped autonomous penetration test, comprising: verifying network isolation and
sealing an air-gap verification receipt; sealing physical access and CVE bundle version
receipts before scanning; sealing each scan phase and each discovered host in chained
receipts linked to the isolation receipt; sealing isolation sentinel checkpoints during
scanning; sealing an evidence queue receipt, a removable media exfiltration receipt,
a local anchor receipt, and a report export receipt post-scan; and verifying the chain
entirely offline by sequential receipt tag recomputation.

**Claim 10.** The method of claim 9, wherein the physical access attestation receipt, the
air-gap verification receipt, the offline CVE cache receipt, the scan session receipts, the
discovery chain receipts, the isolation sentinel receipts, the exfiltration receipts, and
the report export receipt are produced by a single autonomous agent running on a
disconnected edge device without any cloud dependency throughout the engagement.

### Abstract of the Disclosure
An air-gapped autonomous penetration testing system is disclosed, comprising ten
cryptographic receipt chain mechanisms. Before scanning: an Air-Gap Verification Receipt
(AGVR) seals network isolation; a Physical Access Attestation Receipt (PXAR) seals tester
presence; an Offline CVE Cache Receipt (OLCV) seals CVE bundle version. During scanning:
a SpiderClaw Air-Gap Scan Receipt (SCAG) seals each scan phase; a SpiderClaw Discovery
Chain (SCDC) seals each discovered host; an Isolation Zone Sentinel (IZNS) seals periodic
egress checks. Post-scan: an Offline Evidence Queue Receipt (OQER) seals accumulated
evidence; a Removable Media Evidence Dump Receipt (RMED) seals the exfiltration event; an
Air-Gapped CRTA Anchor (AGCA) provides relay-independent anchoring; an Air-Gapped Report
Export Receipt (AGRE) seals the exported report hash. The entire chain is verifiable
offline without internet connectivity, addressing the critical evidence integrity gap in
air-gapped penetration testing for nuclear, classified, and industrial control environments.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): System architecture — 10-receipt engagement timeline.
**FIG. 2** (Sheet 2): AGVR + IZNS data-flow (interface probe + continuous sentinel).
**FIG. 3** (Sheet 3): SCAG + SCDC chain (scan phases + per-host discovery receipts).
**FIG. 4** (Sheet 4): Exfiltration chain (OQER → RMED → AGCA → AGRE).
Total: 4 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** AIR-GAPPED AUTONOMOUS PENETRATION TESTING SYSTEM WITH CRYPTOGRAPHIC DISCONNECTED EVIDENCE CHAIN, PHYSICAL ACCESS ATTESTATION, AND OFFLINE-VERIFIABLE SCAN RECEIPTS
- **Docket:** GP-NP-92 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 4 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces specific data structures solving the tamper-
  evident evidence integrity problem in air-gapped pen testing; not abstract.
- **§103:** SpiderClaw pen testing (GP-NP-64/65) exists. CRTA chains (GP-NP-01) exist.
  Air-gapped deployment of pen testing tools (CALDERA offline mode) exists. The novel
  combination: AGVR physical isolation proof + PXAR physical access proof + OLCV CVE
  bundle version sealing + SCDC per-host discovery chain + IZNS continuous isolation
  sentinel + RMED exfiltration dump hash chain + AGCA relay-independent local anchor —
  all producing a unified offline-verifiable chain — is not in prior pen testing literature.
- **KSR:** Each mechanism individually is defensible; the unified chain producing offline
  verifiability from isolation through report export is non-obvious and non-predictable.
  Physical access attestation combined with CVE bundle version sealing + relay-independent
  anchor produces a defense-in-depth evidence structure not suggested by any single prior art.

---

## PART E — IDS REFERENCES
- NRC 10 CFR 73.54 (Protection of digital computer and communication systems) — NPL
- NIST SP 800-53 Rev.5 SC-8 (Transmission Confidentiality and Integrity) — NPL
- NIST SP 800-115 (Technical Guide to Information Security Testing and Assessment) — NPL
- ICS-CERT Advisory ICSA-15-246-01 (air-gapped ICS attack methodology) — NPL
- Byres, E. (2012, "Air-gapped ICS networks: myth vs. reality") — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-55, GP-NP-64, GP-NP-65, GP-NP-67 — NPL
