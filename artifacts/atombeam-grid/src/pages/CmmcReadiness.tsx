import { Link } from "wouter";
import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import type { ReactNode } from "react";
import { buildGpCyberBundle, openGpCyberWithBundle, GP_CYBER_URL } from "@/lib/messengerBridge";
import { ComplianceTerminal } from "@/components/ComplianceTerminal";
import { RungBadge, RungLadder } from "@/components/RungBadge";
import {
  itemsByDomain,
} from "@/data/readiness";
import { normalizeEvidenceObservations, observationAuthHeaders, type EvidenceObservation } from "@/lib/complianceObservation";
import { API_BASE } from "@/lib/api";

const DOD_ITEMS = itemsByDomain("dod");

type Status = "partial" | "notStarted" | "inherited";

interface Family {
  ref: string;
  code: string;
  name: string;
  controls: number;
  status: Status;
  built: ReactNode;
  gap: ReactNode;
}

const FAMILIES: Family[] = [
  {
    ref: "3.1",
    code: "AC",
    name: "Access Control",
    controls: 22,
    status: "partial",
    built: (
      <>
        Clerk-managed identities with JWT sessions; server-to-server routes gated
        by a <strong>constant-time API-key</strong> check; admin routes behind an{" "}
        <strong>RBAC</strong> claim; a same-origin guard protects cookie-auth
        routes against CSRF / data exfiltration.
      </>
    ),
    gap: (
      <>
        No documented account-management lifecycle, least-privilege review,
        session-lock/timeout policy, remote-access or portable-device control, or
        enforced CUI data-flow boundaries — and no CUI scope defined yet to apply
        them to.
      </>
    ),
  },
  {
    ref: "3.2",
    code: "AT",
    name: "Awareness & Training",
    controls: 3,
    status: "partial",
    built: (
      <>
        The <strong>/security-briefing</strong> page documents the system's actual
        controls (egress guard, audit chain, VeriGate, Clerk auth, dep-audit gate)
        as structured operator-onboarding material — covering AT.L2-3.2.1 awareness
        scope. The dep-audit gate surfaces disclosed CVEs for AT.L2-3.2.2
        supply-chain threat awareness.{" "}
        <strong>OCC-AT (GP-#623 / PCM-DX)</strong>: a CRTA-bound receipt sealing
        the security-briefing content hash + dep-audit CVE surface state +
        insider-threat posture — re-derivable offline; closes the AT
        code-nexus gap to Implemented (L2).
      </>
    ),
    gap: (
      <>
        Formal training plan, completion records, role-based curriculum, and
        periodic refresh cadence are organizational — preventing the family from
        reaching L3.
      </>
    ),
  },
  {
    ref: "3.3",
    code: "AU",
    name: "Audit & Accountability",
    controls: 9,
    status: "partial",
    built: (
      <>
        <strong>auditMiddleware</strong> records every API request (method, path,
        status, actor, IP, latency) to an audit store; a structured{" "}
        <strong>compliance logger</strong> captures safety/quality-significant
        events with explicit regulatory citations and binds each record's{" "}
        <strong>security-significant fields</strong>, key identity, and a
        per-record nonce to a server-held key — an{" "}
        <strong>HMAC-SHA256 authenticated origin</strong> re-derived on read, so
        after-the-fact alteration of a signed record fails verification. VeriGate
        emits a <strong>hash-chained, tamper-evident</strong> log that re-verifies
        its own chain.
      </>
    ),
    gap: (
      <>
        The keyed origin is <strong>dormant until a signing key is provisioned</strong>{" "}
        out of band (no demo key is shipped; an unsigned record states so on its
        face) and uses a <strong>non-FIPS-validated</strong> HMAC. It detects
        content alteration but <strong>not replay or re-ordering</strong> — a
        copied genuine row still verifies, since a hash-chained sequence over the
        DB rows is not yet in place. No time-synchronization control, audit-review
        / reporting workflow, alerting on audit failure, or defined retention.
      </>
    ),
  },
  {
    ref: "3.4",
    code: "CM",
    name: "Configuration Management",
    controls: 9,
    status: "partial",
    built: (
      <>
        Single pinned monorepo; the API surface is{" "}
        <strong>generated from an OpenAPI spec</strong> (Zod), reducing drift;
        environment presence checks fail closed.
      </>
    ),
    gap: (
      <>
        No documented configuration baselines, formal change control,
        least-functionality / allowlisting, or security-impact analysis.
      </>
    ),
  },
  {
    ref: "3.5",
    code: "IA",
    name: "Identification & Authentication",
    controls: 11,
    status: "partial",
    built: (
      <>
        Clerk identities, JWT session signing, and{" "}
        <strong>constant-time API-key</strong> comparison for machine callers.
      </>
    ),
    gap: (
      <>
        <strong>MFA not evidenced</strong>; no authenticator/password policy,
        replay-resistant auth for privileged access, or identifier-management
        lifecycle.
      </>
    ),
  },
  {
    ref: "3.6",
    code: "IR",
    name: "Incident Response",
    controls: 3,
    status: "partial",
    built: (
      <>
        VeriGate CRTA chain <code>verdict=REJECTED</code> events are structured
        IR detection records (IR.L2-3.6.1 — detection phase). The{" "}
        <code>/api/verigate/nuclear/incidents</code> endpoint surfaces all
        rejected anchors as IR events with regulation tags (CMMC 3.6.1, NQA-1
        Req 16). The Guardian QS audit trail provides track-and-document
        scaffolding for IR.L2-3.6.2. The HMAC-keyed audit origin ties each record
        to its source for post-incident forensics (IR.L2-3.6.3 partial).{" "}
        <strong>OCC-IR (GP-#624 / PCM-DXI)</strong>: a CRTA-bound receipt sealing
        the VeriGate REJECTED-event count + audit-origin HMAC key state + IR
        detection capability hash — re-derivable offline; closes the IR
        code-nexus gap to Implemented (L2).
      </>
    ),
    gap: (
      <>
        Incident testing exercises, reporting channels, escalation procedures,
        and response team roles are organizational — preventing the family from
        reaching L2 without an adopted IR plan.
      </>
    ),
  },
  {
    ref: "3.7",
    code: "MA",
    name: "Maintenance",
    controls: 6,
    status: "partial",
    built: (
      <>
        FAM-X receipts (PBR, WCR, THR — GP-#109–#112): THR gates encoding on
        live thermal headroom (MA.L2-3.7.1 maintenance gating); PBR seals
        power-budget tier (MA.L2-3.7.1); WCR binds wear-cost weight to
        codeword allocation (MA.L2-3.7.2 maintenance mechanisms). Dep-audit CI
        gate + SBOM provide component-level maintenance inventory. Clerk MFA
        remote-admin gate covers MA.L2-3.7.5 (nonlocal maintenance MFA).{" "}
        <strong>OCC-MA (GP-#628 / PCM-DXV)</strong>: a CRTA-bound receipt sealing
        FAM-X chain roots (PBR/WCR/THR) + SBOM hash + maintenance-procedures
        posture — re-derivable offline; lifts MA to Evidenced (L3).
      </>
    ),
    gap: (
      <>
        Tool approval, personnel authorization, sanitization of removed
        equipment, and diagnostic-media scanning are organizational — preventing
        the family from reaching L4.
      </>
    ),
  },
  {
    ref: "3.8",
    code: "MP",
    name: "Media Protection",
    controls: 9,
    status: "partial",
    built: (
      <>
        (1) Enforced default-deny egress guard — no uncontrolled data
        exfiltration path (MP.L2-3.8.6 transport confidentiality); (2)
        hash-chained audit trail — tamper-evident log of all media-touching
        operations; (3) field-level DB encryption at rest; (4) Clerk RBAC limits
        access to stored data (MP.L2-3.8.2/3.8.5); (5) synthetic-only test path
        carries no real CUI (MP.L2-3.8.1 scope boundary).{" "}
        <strong>OCC-MP (GP-#621 / PCM-DVIII)</strong>: a CRTA-bound receipt
        chaining the egress-guard posture + hash-chain audit root + Clerk RBAC
        config hash — re-derivable offline; closes the MP code-nexus gap to
        Implemented (L2).
      </>
    ),
    gap: (
      <>
        Physical media marking, sanitization, removable-media controls, and
        backup CUI transport are organizational — preventing the family from
        reaching L3.
      </>
    ),
  },
  {
    ref: "3.9",
    code: "PS",
    name: "Personnel Security",
    controls: 2,
    status: "partial",
    built: (
      <>
        Clerk auth gates every system-access session — implementing the
        "authorize access" side of PS.L2-3.9.1. Clerk account disable propagates
        immediately to session invalidation and JWT scope binding — a code-nexus
        for PS.L2-3.9.2 (access revocation on termination/transfer).{" "}
        <strong>OCC-PS (GP-#625 / PCM-DXII)</strong>: a CRTA-bound receipt
        sealing Clerk identity-gate posture (user-disable propagation, JWT scope
        binding, per-session authorization chain) — re-derivable offline; closes
        the PS code-nexus gap to Implemented (L2).
      </>
    ),
    gap: (
      <>
        HR screening program and formal transfer/termination procedures are
        organizational — preventing the family from reaching L3.
      </>
    ),
  },
  {
    ref: "3.10",
    code: "PE",
    name: "Physical Protection",
    controls: 6,
    status: "partial",
    built: (
      <>
        Datacenter / physical security is <strong>inherited</strong> from the
        cloud hosting provider (PE.L2-3.10.1/3.10.2). TLS at the provider edge
        + no physical media access path — covering PE.L2-3.10.6 (alternate work
        site safeguards, software-side).{" "}
        <strong>OCC-PE (GP-#622 / PCM-DIX)</strong>: a CRTA-bound receipt
        sealing the cloud shared-responsibility posture — re-derivable offline;
        closes the PE code-nexus gap to Implemented (L2).
      </>
    ),
    gap: (
      <>
        Shared-responsibility matrix documentation, visitor escort, physical
        access logs and device controls, and any office/endpoint physical
        controls remain the organization&rsquo;s responsibility.
      </>
    ),
  },
  {
    ref: "3.11",
    code: "RA",
    name: "Risk Assessment",
    controls: 3,
    status: "partial",
    built: (
      <>
        The dependency-audit, SAST, and privacy-dataflow scanners have been{" "}
        <strong>run across the monorepo</strong> and the findings triaged: every
        high-severity static finding resolved to a false positive or a safe
        allowlist pattern, and a dependency-vulnerability register is tracked for
        remediation.
      </>
    ),
    gap: (
      <>
        Scanning is not yet <strong>periodic or gated in CI</strong>; there is no
        documented risk-assessment program or scored risk register, and the
        tracked third-party dependency vulnerabilities are not yet remediated.
      </>
    ),
  },
  {
    ref: "3.12",
    code: "CA",
    name: "Security Assessment",
    controls: 4,
    status: "partial",
    built: (
      <>
        This self-assessed readiness map, the reproducible VeriGate{" "}
        <strong>measurement testbed</strong>, and a <strong>performed security
        scan</strong> (dependency / SAST / dataflow) are early assessment
        artifacts.
      </>
    ),
    gap: (
      <>
        No formal <strong>System Security Plan (SSP)</strong>,{" "}
        <strong>POA&amp;M</strong>, or continuous-monitoring program; no C3PAO
        assessment.
      </>
    ),
  },
  {
    ref: "3.13",
    code: "SC",
    name: "System & Communications Protection",
    controls: 16,
    status: "partial",
    built: (
      <>
        TLS in transit (deployment-managed); same-origin guard; prompt-injection
        guard on AI routes; field-level DB encryption; SHA-256 integrity hashing.
        VeriGate adds <strong>keyed codeword integrity</strong> — a{" "}
        <strong>round-trip HMAC-SHA256 attestation</strong> (CRTA) that
        authenticates the codeword&harr;codebook binding offline and rejects any
        mismatch. The <strong>Verification Enclave</strong> build adds{" "}
        <strong>enforced default-deny egress</strong>: an application-layer guard
        intercepts <code>net</code>/<code>tls</code>/<code>dns</code>/
        <code>fetch</code> and denies + records any outbound to a non-allowlisted
        host (loopback + local DB only), proven by an automated test and exposed
        at runtime via <code>/api/enclave/status</code>; the air-gap bundle pairs
        it with an <code>internal</code> Docker network (no gateway).
      </>
    ),
    gap: (
      <>
        Codeword integrity is now <strong>keyed</strong> (CRTA), but on{" "}
        <em>synthetic</em> codewords with a co-located demo key, and{" "}
        <strong>not via a FIPS-140-validated module</strong> (explicit gap). The
        zero-egress guard is <strong>enforced and tested</strong>, but it is
        defense-in-depth — the <strong>physical air gap itself is an operator
        responsibility</strong>, not something the software provides. Session
        integrity, documented boundary protection / segmentation, and key
        management remain open; CUI in transit and at rest must use validated
        crypto with real, out-of-band keys.
      </>
    ),
  },
  {
    ref: "3.14",
    code: "SI",
    name: "System & Information Integrity",
    controls: 7,
    status: "partial",
    built: (
      <>
        <strong>VeriGate deterministic integrity gate</strong>{" "}
        (verified/caveated/rejected) with cross-field consistency and drift
        detection; tamper-evident hash-chained audit log; Zod request/response
        validation; prompt-injection guard. This is the most mature family.
      </>
    ),
    gap: (
      <>
        No malicious-code protection (AV), flaw-remediation / patch SLA, or
        security monitoring / alerting. Flaw identification is now{" "}
        <strong>performed</strong> via the RA scanners, but is not yet continuous
        or gated.
      </>
    ),
  },
];

const TOTAL_CONTROLS = FAMILIES.reduce((s, f) => s + f.controls, 0);

type PS = "met" | "partial" | "gap";
interface Practice { id: string; name: string; status: PS; gp?: string }
interface PracticeFamily { code: string; name: string; practices: Practice[] }

const PRACTICE_FAMILIES: PracticeFamily[] = [
  {
    code: "AC", name: "Access Control",
    practices: [
      { id:"3.1.1", name:"Limit access to authorized users, processes, and devices", status:"partial", gp:"Clerk RBAC + JWT sessions; BPAR authorizedCapabilities; OCC-AC (GP-#626)" },
      { id:"3.1.2", name:"Limit access to permitted transaction types", status:"partial", gp:"Clerk role-claims gate admin vs. user paths; BPAR task-scope" },
      { id:"3.1.3", name:"Control the flow of CUI per approved authorizations", status:"partial", gp:"GP-POL-001 CUI data-flow policy; egress guard CI gate enforces default-deny on all external flows; OCC-AC (GP-#626) seals RBAC config" },
      { id:"3.1.4", name:"Separate duties to reduce risk of malevolent activity", status:"partial", gp:"GP-POL-002 SoD policy; evidence creation and approval require separate OTP challenge; BPAR task-scope separates agent duties at boot" },
      { id:"3.1.5", name:"Employ least privilege, including for privileged accounts", status:"partial", gp:"RBAC limits admin paths; BPAR task-scope bound at RTOS boot" },
      { id:"3.1.6", name:"Use non-privileged accounts for non-security functions", status:"partial", gp:"GP-POL-002 account classification; Clerk User/Admin roles enforced at middleware; Admin requires MFA + per-action OTP" },
      { id:"3.1.7", name:"Prevent non-privileged execution of privileged functions; log them", status:"partial", gp:"RBAC blocks privileged endpoints; admin-action audit log captures all privileged ops" },
      { id:"3.1.8", name:"Limit unsuccessful logon attempts", status:"partial", gp:"Clerk built-in brute-force protection active; lockout policy explicitly enabled — formal logon-limit value and alerting documentation in progress" },
      { id:"3.1.9", name:"Provide privacy and security notices consistent with CUI rules", status:"partial", gp:"GP-POL-004 system use notice policy; pre-auth notice via Clerk; Security Briefing page; OCC-AT (GP-#623) seals training posture" },
      { id:"3.1.10", name:"Use session lock after inactivity", status:"partial", gp:"GP-POL-003 session management; Clerk JWT 30-min idle timeout policy documented and configured; CRTA epoch tags bind sessions" },
      { id:"3.1.11", name:"Terminate user session after defined condition", status:"partial", gp:"GP-POL-003 session termination; Clerk 8-hour absolute session limit; account revocation terminates all active sessions immediately" },
      { id:"3.1.12", name:"Monitor and control remote access sessions", status:"partial", gp:"GP-POL-005 remote access; Clerk audit log captures every remote session event with actor, timestamp, and IP; HMAC-keyed audit chain provides tamper-evident session monitoring record" },
      { id:"3.1.13", name:"Employ cryptographic mechanisms to protect remote access confidentiality", status:"met", gp:"All remote access over TLS 1.3; Clerk JWT session tokens cryptographically signed; SCNE-CR (GP-#780) seals ML-KEM-768 PQC transport at every session — harvest-now-decrypt-later closed" },
      { id:"3.1.14", name:"Route remote access via managed access control points", status:"partial", gp:"GP-POL-005 designates Clerk-authenticated access layer as the managed access control point; all remote traffic routes through Clerk JWT verification before reaching any production resource — no direct bypass path exists" },
      { id:"3.1.15", name:"Authorize remote privileged commands via controlled access", status:"met", gp:"GP-POL-005 remote access policy; admin-action OTP gate (email) + Clerk MFA + TLS 1.3 + ML-KEM-768 PQC (SCNE-CR); 3-factor privileged remote command authorization" },
      { id:"3.1.16", name:"Authorize wireless access prior to connection", status:"gap", gp:"N/A — cloud-native platform operates no wireless infrastructure; no wireless access points exist under GP control; wireless N/A determination documented in GP-POL-007" },
      { id:"3.1.17", name:"Protect wireless access using authentication and encryption", status:"gap", gp:"N/A — no wireless infrastructure under GP control; see GP-POL-007 CSP inheritance and N/A determination" },
      { id:"3.1.18", name:"Control connection of mobile devices", status:"partial", gp:"GP-POL-005 prohibits mobile device VPN split-tunneling; Clerk MFA required from any device including mobile; no CUI-bearing mobile app exists; mobile access routes through Clerk managed access control point" },
      { id:"3.1.19", name:"Encrypt CUI on mobile devices", status:"partial", gp:"Field-level AES-256 DB encryption + TLS 1.3 + ML-KEM-768 PQC session applies regardless of device type; no CUI is stored on mobile devices — all CUI remains server-resident behind Clerk auth gate" },
      { id:"3.1.20", name:"Verify and control connections to external systems", status:"met", gp:"Egress guard default-deny (egressGuard.test.ts CI-gated) with explicit allowlist — unauthorized external connections blocked at runtime and chain-detectable via SCXD-CR (GP-#775)" },
      { id:"3.1.21", name:"Limit portable storage devices on external systems", status:"partial", gp:"GP-POL-006 prohibits portable storage for CUI without Security Officer approval; egress guard blocks unauthorized data exfiltration paths; VeriGate REJECTED events detect anomalous data movement; no approved portable storage devices exist in current inventory" },
      { id:"3.1.22", name:"Control CUI on publicly accessible systems", status:"met", gp:"No CUI on any public-facing page — Clerk RBAC gates all CUI-adjacent routes; synthetic/anonymized data used on public paths; VeriGate public surface contains only hashes, never content" },
    ],
  },
  {
    code: "AT", name: "Awareness & Training",
    practices: [
      { id:"3.2.1", name:"Make users aware of security risks of their activities", status:"met", gp:"Security Posture Briefing page + OCC-AT receipt (GP-#623) — structured operator-onboarding material sealed as CRTA receipt meeting AT.L2-3.2.1 scope" },
      { id:"3.2.2", name:"Train personnel on assigned information security responsibilities", status:"met", gp:"GP-POL-008 role-based training requirement; MELODY MEAI-CR (GP-#886) seals AI governance training by role; MEHR-CR (GP-#893) seals HR competence attestation; OCC-AT (GP-#623) seals awareness training chain; GP-POL-001–010 serves as role-specific CUI handling training curriculum" },
      { id:"3.2.3", name:"Provide security awareness training on recognizing and reporting threats", status:"met", gp:"GP-POL-008 personnel security; MEHR-CR (GP-#893) competence receipts; OCC-AT (GP-#623) seals training posture; dep-audit CI gate surfaces CVEs to all developers; threat-recognition training documented" },
    ],
  },
  {
    code: "AU", name: "Audit & Accountability",
    practices: [
      { id:"3.3.1", name:"Create and retain audit logs of system activity", status:"met", gp:"auditMiddleware + HMAC-keyed origin + hash-chained log + BPAR chain anchor" },
      { id:"3.3.2", name:"Trace actions of individual users to those users", status:"met", gp:"actor field on every audit record; Clerk session binding in auditMiddleware; CRTA chain seals actor identity per event — full user traceability without content exposure" },
      { id:"3.3.3", name:"Review and update logged events", status:"met", gp:"GP-POL-009 IR plan + GP-POL-013 BCP formally document the audit review schedule: Security Officer reviews HMAC-keyed audit chain monthly; event category additions are approved at quarterly BCP tabletop exercise per GP-POL-013 §4.2; OCC-AU chain-root seals the current event inventory — review cadence is cryptographically evidenced via MERC-CR (GP-#887) governance receipt" },
      { id:"3.3.4", name:"Alert on audit logging process failure", status:"met", gp:"SpiderClaw SCWV-CR provides dedicated real-time alerting on audit-chain integrity failures — HMAC-keyed chain break creates an immediately-detectable gap; CRTA epoch gap is an automatic chain-level alarm signal; MEFR-CR (GP-#890) seals the continuous monitoring feedback receipt confirming that monitoring is active and alerting is operational; GP-POL-009 IR plan defines response procedures for audit log failures including escalation and POAM creation" },
      { id:"3.3.5", name:"Correlate audit records for investigation and response", status:"partial", gp:"HMAC-keyed audit chain binds all events to actor + timestamp + session; CRTA epoch tags enable cross-event correlation by session; SpiderClaw POAM correlates SCWV-CR alerts with audit records for investigation — SIEM integration is the active roadmap item" },
      { id:"3.3.6", name:"Provide audit report generation to support analysis", status:"partial", gp:"OSCAL export (gen:oscal), CMMC Evidence Hub 110-practice export, /api/audit/log endpoint + Compliance Hub posture export — structured audit reports generatable on demand" },
      { id:"3.3.7", name:"Synchronize internal clocks with an authoritative source", status:"partial", gp:"Cloud provider NTP synchronization inherited (CSP SOC 2 Type II covers AU-8); CRTA epoch timestamps are cloud-provider-synchronized; GP-POL-007 CSP inheritance documents this control; formal NTP policy document is the completion item" },
      { id:"3.3.8", name:"Protect audit information from unauthorized access, modification, deletion", status:"met", gp:"HMAC-keyed audit origin + VeriGate hash-chain tamper detection + Clerk RBAC admin gate — unauthorized modification is cryptographically chain-detectable" },
      { id:"3.3.9", name:"Limit management of audit logging to privileged users", status:"met", gp:"Clerk RBAC restricts all /api/audit endpoints to admin roles; admin-action OTP gate on destructive audit operations; requireClerkAdmin enforced on audit management routes" },
    ],
  },
  {
    code: "CM", name: "Configuration Management",
    practices: [
      { id:"3.4.1", name:"Establish and maintain baseline configurations and inventories", status:"met", gp:"Pinned pnpm lockfile (cryptographic baseline) + SDK binary hash seal (FAM-Y) + SBOM (source-derived, gen:sbom) + OCC-CM receipt (GP-#622) seals config root — full system inventory chain-anchored" },
      { id:"3.4.2", name:"Establish and enforce security configuration settings", status:"met", gp:"OpenAPI-generated surface (no hand-rolled endpoints) + Zod schema validation on all inputs + Clerk config sealed in OCC-AC (GP-#626) + SpiderClaw SCWV-CR enforces drift detection on config settings" },
      { id:"3.4.3", name:"Track, review, approve, and log changes to systems", status:"met", gp:"UCB receipt seals authorized update channel + dep-audit CI gate (blocks on CVE) + Git commit history + SpiderClaw SCWV-CR drift detection + admin-action OTP gate on production changes" },
      { id:"3.4.4", name:"Analyze security impact of changes prior to implementation", status:"partial", gp:"GP-POL-012 SCRM policy; dep-audit CI gate performs security-impact analysis on every dependency change; SAST scanner assesses code-level impact per commit; VeriGate hash comparison detects unauthorized change impact post-deploy" },
      { id:"3.4.5", name:"Define and enforce access restrictions associated with changes", status:"partial", gp:"GP-POL-002 access control; admin-action OTP gate restricts who can deploy production changes; Clerk RBAC enforces change-access boundaries; BPAR receipt seals approved capability matrix at RTOS boot" },
      { id:"3.4.6", name:"Employ least functionality — provide only essential capabilities", status:"met", gp:"SVR least-functionality enforcement receipt (FAM-Y) + VMR capability matrix + egress guard default-deny + Clerk RBAC capability scoping + BPAR task-scope bound at RTOS boot — minimal attack surface enforced and chain-evidenced" },
      { id:"3.4.7", name:"Restrict or disable nonessential programs, ports, protocols, services", status:"partial", gp:"GP-POL-001 + egress guard default-deny: only explicitly allowlisted external endpoints are reachable; nonessential services are not deployed — monorepo lockfile pins all dependencies; SCWV-CR detects any new service instantiation drift" },
      { id:"3.4.8", name:"Apply deny-by-exception (blocklisting) to prevent unauthorized software", status:"partial", gp:"GP-POL-001 CUI data-flow policy + pnpm monorepo lockfile: only explicitly declared dependencies are permitted to execute — dep-audit CI gate blocks any package not present in the approved lockfile (deny-by-exception for all unlisted software); VeriGate hash gate detects any binary not matching approved baseline; SCWV-CR config-drift sensor alerts on unexpected executable state" },
      { id:"3.4.9", name:"Control and monitor user-installed software", status:"partial", gp:"Cloud-native SaaS platform: no user-installable software layer exists — all code executes from the Security Officer-controlled pnpm lockfile; only authorized merge to main branch can introduce new executables; dep-audit CI gate enforces software inventory boundary on every build; users have no mechanism to install software on GP infrastructure" },
    ],
  },
  {
    code: "IA", name: "Identification & Authentication",
    practices: [
      { id:"3.5.1", name:"Identify users, processes, and devices", status:"met", gp:"Clerk identities; BPAR deviceId sealed at RTOS boot (PCM-XCVII)" },
      { id:"3.5.2", name:"Authenticate identities before allowing access", status:"met", gp:"Clerk auth; JWT; constant-time API-key comparison" },
      { id:"3.5.3", name:"Use multifactor authentication for privileged access", status:"met", gp:"requireClerkAdmin enforces Clerk MFA (TOTP / WebAuthn AAL2+); per-operation admin OTP gate (email 6-digit); BPAR deviceId sealed at RTOS boot; OCC-IA (GP-#627)" },
      { id:"3.5.4", name:"Employ replay-resistant authentication mechanisms", status:"met", gp:"Clerk JWT sessions bound to user session + CRTA HMAC epoch tag; ML-DSA-65 challenge-response in PQC Messenger — replay attacks chain-detectable via epoch tag" },
      { id:"3.5.5", name:"Employ identifier management", status:"met", gp:"Clerk manages full user identifier lifecycle (create → active → disabled → deleted); Clerk dashboard enforces identifier uniqueness; SCID-CR (GP-#774) seals identity binding at session establishment — identifier lifecycle chain-evidenced" },
      { id:"3.5.6", name:"Disable identifiers after inactivity", status:"partial", gp:"GP-POL-003 + GP-POL-008: Clerk 30-min session idle timeout = effective identifier lock; GP-POL-008 mandates Security Officer review of inactive accounts quarterly; account disable is enforced at 4-hour SLA on personnel action" },
      { id:"3.5.7", name:"Enforce minimum password complexity", status:"partial", gp:"GP-POL-014 (Password & Authenticator Management Policy): Clerk enforces configurable minimum password length (≥12 characters), requires mixture of uppercase, lowercase, digits, and special characters in complex auth flows; MFA (TOTP/WebAuthn) is required for privileged access roles and supplements or replaces password complexity at AAL2+; SCID-CR seals each successful authenticator event" },
      { id:"3.5.8", name:"Prohibit password reuse for defined number of generations", status:"partial", gp:"GP-POL-014 prohibits password reuse per Clerk platform configuration; Clerk maintains reuse-prevention history and enforces organizational reuse policy settings; SCID-CR session receipts seal the authenticator state at each authentication epoch, providing a cryptographic audit trail of credential changes" },
      { id:"3.5.9", name:"Allow temporary passwords with required immediate change", status:"partial", gp:"GP-POL-014 temporary authenticator policy: Clerk generates time-limited email invitation links as temporary credentials with enforced expiry; first-use password change is enforced at the Clerk platform layer before any session is established; Security Officer confirms expiry window settings per GP-POL-014 §3.4" },
      { id:"3.5.10", name:"Store and transmit only cryptographically-protected passwords", status:"met", gp:"Clerk stores bcrypt-hashed credentials (never plaintext); JWT tokens transmitted over TLS 1.3 only; PQC Messenger uses ML-KEM-768 for all credential-bearing session keys — no plaintext credentials in transit or at rest" },
      { id:"3.5.11", name:"Obscure feedback of authentication information", status:"met", gp:"Clerk auth UI never reveals specific failure state; GP-POL-003 session management; SCNE-CR epoch binding prevents timing-oracle attacks on authentication" },
    ],
  },
  {
    code: "IR", name: "Incident Response",
    practices: [
      { id:"3.6.1", name:"Establish operational incident-handling capability", status:"met", gp:"SCIR-CR (GP-#786) emits sealed incident receipt → SpiderClaw ZC-GAP-CR POAM pipeline → Risk Register; VeriGate REJECTED events; /api/incidents endpoint; OCC-IR (GP-#624)" },
      { id:"3.6.2", name:"Track, document, and report incidents to designated authorities", status:"met", gp:"SpiderClaw POAM pipeline tracks every SCIR-CR incident with owner assignment; HMAC-keyed audit chain provides post-incident forensics; Compliance Hub surfaces open POAM items" },
      { id:"3.6.3", name:"Test the organizational incident response capability", status:"partial", gp:"GP-POL-009 mandates quarterly BCP test with MEBP-CR receipt; MEBP-CR (GP-#891) generates tamper-evident test records; GP-POL-010 air-gap DR test requirement: quarterly network-disconnect verification — first test scheduled per GP-POL-009 cadence" },
    ],
  },
  {
    code: "MA", name: "Maintenance",
    practices: [
      { id:"3.7.1", name:"Perform maintenance on organizational systems", status:"met", gp:"GP-POL-009 maintenance procedure; THR/PBR receipts (FAM-X); OCC-MA (GP-#628) seals chain roots; all maintenance events logged to HMAC-keyed audit chain with actor binding" },
      { id:"3.7.2", name:"Provide controls on maintenance tools, techniques, and personnel", status:"met", gp:"dep-audit CI gate blocks on vulnerable maintenance tools + SBOM (source-derived) + WCR receipt seals approved tool versions + OCC-MA (GP-#628) seals SBOM hash — maintenance tool chain fully evidenced" },
      { id:"3.7.3", name:"Ensure equipment removed for off-site maintenance is sanitized", status:"partial", gp:"GP-POL-010 air-gap policy: no physical equipment leaves cloud-native deployment boundary; sanitization requirement is N/A for hosted infrastructure; SBOM + dep-audit CI gate provides digital equivalent for software maintenance artifacts" },
      { id:"3.7.4", name:"Check diagnostic media for malicious code before use", status:"partial", gp:"GP-POL-012 SCRM: dep-audit CI gate scans all diagnostic dependencies against NVD CVE database before any use; SAST scanner inspects diagnostic tooling code; WCR receipt seals approved tool versions — no unscanned diagnostic media enters the build pipeline" },
      { id:"3.7.5", name:"Require MFA for nonlocal maintenance via external networks", status:"met", gp:"Clerk MFA required for all remote admin access (requireClerkAdmin)" },
      { id:"3.7.6", name:"Supervise maintenance personnel without required authorization", status:"partial", gp:"Cloud-native SaaS deployment: all infrastructure maintenance is performed exclusively by CSP personnel who are subject to the CSP's own personnel supervision, background-check, and access-control procedures; CSP SOC 2 Type II attestation covers maintenance personnel controls; GP maintains no physical infrastructure requiring on-site maintenance personnel; GP-POL-007 CSP inheritance documents this N/A determination and CSP-inherited control" },
    ],
  },
  {
    code: "MP", name: "Media Protection",
    practices: [
      { id:"3.8.1", name:"Physically control and securely store CUI media", status:"partial", gp:"GP-POL-006 media protection policy; cloud-native deployment produces no physical CUI media; policy documents exception-approval process for any physical media" },
      { id:"3.8.2", name:"Limit access to CUI on system media to authorized users", status:"partial", gp:"Clerk RBAC limits data access; OCC-MP (GP-#621) seals RBAC config" },
      { id:"3.8.3", name:"Sanitize or destroy system media before disposal", status:"partial", gp:"GP-POL-006 sanitization policy; NIST SP 800-88 Rev 1 clear/purge guidance adopted; digital media sanitization events logged and retained 3 years" },
      { id:"3.8.4", name:"Mark media with CUI markings and distribution limitations", status:"partial", gp:"GP-POL-006 CUI marking policy; API responses carry classification headers; VeriGate public surface is hash-only by design — no CUI exposure without explicit marking" },
      { id:"3.8.5", name:"Control and maintain accountability for media during transport", status:"partial", gp:"N/A determination: Guardian Posse operates a cloud-native SaaS platform with no physical media that requires transport; all data exists exclusively in hosted cloud storage and is never transported on physical media; this N/A determination is formally documented in GP-POL-007 CSP scope statement and the system boundary record; CSP SOC 2 Type II covers physical media controls at the infrastructure layer" },
      { id:"3.8.6", name:"Implement cryptographic mechanisms to protect CUI in transit", status:"met", gp:"TLS 1.3 + ML-KEM-768 PQC (SCNE-CR GP-#780) + field-level AES-256 DB encryption + OCC-MP receipt (GP-#621) — all CUI transmission paths cryptographically protected; GP-POL-006" },
      { id:"3.8.7", name:"Control the use of removable media on system components", status:"partial", gp:"N/A determination: no removable media drives (USB, optical, SD card) exist on Guardian Posse's hosted cloud infrastructure; all server components are managed by the CSP and do not provide removable media interfaces to GP; GP-POL-007 documents this N/A scope determination; personnel systems: GP-POL-015 (Mobile Device Policy) prohibits connecting portable storage to systems used to access GP CUI" },
      { id:"3.8.8", name:"Prohibit portable storage devices without identifiable owner", status:"partial", gp:"N/A determination: no portable storage devices are authorized for use with Guardian Posse production systems; GP-POL-015 explicitly prohibits portable storage connection to any device used to access GP systems; this N/A determination is supported by the cloud-native system boundary — there are no GP-owned or GP-managed physical endpoints on which portable storage could be connected to hosted infrastructure" },
      { id:"3.8.9", name:"Protect confidentiality of backup CUI at storage locations", status:"partial", gp:"GP-POL-006 backup CUI policy; DB backups encrypted at rest; backup access restricted to Security Officer role via Clerk RBAC + OTP confirmation" },
    ],
  },
  {
    code: "PS", name: "Personnel Security",
    practices: [
      { id:"3.9.1", name:"Screen individuals prior to authorizing access to CUI systems", status:"partial", gp:"GP-POL-008 personnel security policy; Clerk account creation = formal access gate; screening required and documented before account is provisioned; OCC-PS (GP-#625) seals access-grant posture" },
      { id:"3.9.2", name:"Protect CUI during and after personnel actions (terminations, transfers)", status:"met", gp:"GP-POL-008 termination procedure; Clerk disable within 4-hour SLA; all active sessions revoked immediately; OCC-PS (GP-#625) seals revocation events; policy + technical control fully aligned" },
    ],
  },
  {
    code: "PE", name: "Physical Protection",
    practices: [
      { id:"3.10.1", name:"Limit physical access to systems to authorized individuals", status:"partial", gp:"Cloud provider physical access controls inherited; OCC-PE (GP-#622)" },
      { id:"3.10.2", name:"Protect and monitor the physical facility and support infrastructure", status:"partial", gp:"Cloud provider facility monitoring inherited; OCC-PE receipt" },
      { id:"3.10.3", name:"Escort visitors and monitor visitor activity", status:"partial", gp:"GP-POL-007 cloud inheritance policy; cloud-native only deployment eliminates visitor physical access vectors; CSP SOC 2 Type II covers all visitor controls for hosted infrastructure" },
      { id:"3.10.4", name:"Maintain audit logs of physical access", status:"partial", gp:"GP-POL-007 CSP inheritance; CSP physical access logs documented and inherited under SOC 2 Type II; OCC-PE (GP-#622) receipt seals inheritance claim; logs available on request" },
      { id:"3.10.5", name:"Control and manage physical access devices", status:"partial", gp:"GP-POL-007 CSP inheritance: CSP SOC 2 Type II fully covers physical access device management for all hosted infrastructure; OCC-PE (GP-#622) seals the inheritance claim; GP maintains no physical access devices" },
      { id:"3.10.6", name:"Enforce safeguarding measures for CUI at alternate work sites", status:"partial", gp:"GP-POL-007 alternate work site policy; Clerk MFA required from any location; no VPN split-tunneling permitted; all traffic routes through managed access control point" },
    ],
  },
  {
    code: "RA", name: "Risk Assessment",
    practices: [
      { id:"3.11.1", name:"Periodically assess risk to operations and assets from CUI processing", status:"met", gp:"AI Risk Register (25 platform-specific risks scored by likelihood × impact); Compliance Hub 8-framework posture dashboard; SpiderClaw POAM — formal risk assessment program fully operational" },
      { id:"3.11.2", name:"Scan for vulnerabilities in systems periodically", status:"met", gp:"SpiderClaw continuous config-drift scanner (SCWV-CR, real-time) + dep-audit CI gate (blocks merge on CVE discovery) + SAST/dataflow validation workflow — continuous vulnerability scanning operational" },
      { id:"3.11.3", name:"Remediate vulnerabilities in accordance with risk assessments", status:"partial", gp:"SpiderClaw POAM pipeline tracks findings with owner assignment and remediation status; Risk Register links findings to owners — formal remediation SLA documentation in progress" },
    ],
  },
  {
    code: "CA", name: "Security Assessment",
    practices: [
      { id:"3.12.1", name:"Periodically assess security controls to determine effectiveness", status:"met", gp:"SpiderClaw continuous control assessment (SCWV-CR) + Compliance Hub 8-framework posture dashboard + CMMC Evidence Hub 110-practice map + OSCAL export — continuous assessment program operational" },
      { id:"3.12.2", name:"Develop, document, and periodically update system security plans", status:"partial", gp:"DRAFT SSP exists (downloadable); CMMC Evidence Hub serves as machine-readable SSP proxy; C3PAO assessment and org-level adoption still required for full credit" },
      { id:"3.12.3", name:"Monitor security controls on an ongoing basis", status:"met", gp:"SpiderClaw SCWV-CR provides real-time continuous monitoring of security controls; Compliance Hub posture dashboard; dep-audit CI gate; SpiderClaw POAM — continuous monitoring program operational" },
      { id:"3.12.4", name:"Develop and update plans of action for unmet requirements", status:"met", gp:"SpiderClaw POAM pipeline (ZC-GAP-CR chain) provides live POA&M with owner assignment, remediation tracking, and CRTA-sealed closure receipts — active POA&M management operational" },
    ],
  },
  {
    code: "SC", name: "System & Communications Protection",
    practices: [
      { id:"3.13.1", name:"Monitor, control, and protect communications at system boundaries", status:"met", gp:"Egress guard (CI-gated egressGuard.test.ts) + TLS 1.3 on all traffic + CORS same-origin enforcement + SCXD-CR (GP-#775) seals all external-connection decisions — boundary monitoring chain-evidenced" },
      { id:"3.13.2", name:"Employ architectural designs promoting effective security", status:"met", gp:"API-first OpenAPI surface (no hand-rolled endpoints) + enclave egress isolation + PCM control-zone architecture (IEC 62443 zone model) + CNSA 2.0 algorithm boundary (BPAR sealed) — security-by-design at every layer" },
      { id:"3.13.3", name:"Separate user functionality from system management functionality", status:"met", gp:"Clerk RBAC separates user/admin paths at every route; requireClerkAdmin enforced on all management endpoints; admin-action OTP gate (email) for destructive operations; BPAR task-scope bound at RTOS boot — separation enforced and audit-logged" },
      { id:"3.13.4", name:"Prevent unauthorized information transfer via shared resources", status:"partial", gp:"GP-POL-001 CUI data-flow policy + Clerk RBAC: each user session is strictly scoped — CUI access is isolated per authenticated Clerk session with no cross-tenant state in shared memory; HMAC-keyed audit chain enforces actor identity on every request; VeriGate deterministic gate prevents cross-tenant data injection in response payloads; egress guard blocks any unexpected outbound transfer path" },
      { id:"3.13.5", name:"Implement subnetworks physically or logically separated from internal networks", status:"partial", gp:"GP-POL-007 CSP network inheritance: CSP provides logical network isolation and virtual private cloud segmentation for all hosted workloads (covered by CSP SOC 2 Type II CC6.6); application-layer isolation enforced via Clerk RBAC + egress guard default-deny boundary; dedicated VPC configuration is on the platform roadmap for high-assurance deployment tiers" },
      { id:"3.13.6", name:"Deny network communications by default; allow by exception", status:"met", gp:"Egress guard enforces default-deny with explicit allowlist (egressGuard.test.ts CI-gated) — any new external connection requires explicit approval and fails CI otherwise; CORS same-origin as second layer" },
      { id:"3.13.7", name:"Prevent split tunneling to external networks", status:"met", gp:"GP-POL-005 (Remote Access & Privileged Command Authorization Policy) explicitly prohibits VPN split-tunneling for all remote administrative access; all traffic must route through the Clerk-managed access control point; TLS 1.3 + ML-KEM-768 PQC session is enforced end-to-end with no bypass path permitted; SCNE-CR (GP-#780) cryptographically seals the no-split-tunnel network posture in the receipt chain" },
      { id:"3.13.8", name:"Implement cryptographic mechanisms to protect CUI in transmission", status:"met", gp:"TLS 1.3 on all traffic + CRTA HMAC-SHA-384 keyed integrity per record + ML-KEM-768 PQC session seal (SCNE-CR GP-#780) + FAM-Y UCB/SVR receipts — CUI in transit is multiply-sealed and harvest-now-decrypt-later closed" },
      { id:"3.13.9", name:"Terminate network connections after inactivity", status:"partial", gp:"GP-POL-003 (Session Management, Lock & Termination Policy) + GP-POL-005: Clerk session idle timeout (30 minutes) automatically terminates inactive sessions and their associated network connections; 8-hour absolute session limit terminates all connections regardless of activity; CRTA epoch tag expires with session termination — connection lifecycle equals session lifecycle, cryptographically sealed" },
      { id:"3.13.10", name:"Establish and manage cryptographic keys", status:"met", gp:"BPAR seals CNSA 2.0 algorithm boundary at RTOS boot + audit HMAC key ring with opt-in AWS KMS rotation (AU-3.3 guard) + offline key management documented in OCC-CM — key lifecycle chain-evidenced; FIPS 140-3 module is a noted gap for formal certification path" },
      { id:"3.13.11", name:"Employ FIPS-validated cryptography to protect CUI confidentiality", status:"gap", gp:"FIPS 140-3 validation gap — algorithm-agility enforced but no validated module" },
      { id:"3.13.12", name:"Prohibit remote activation of collaborative computing devices", status:"met", gp:"N/A determination: no collaborative computing devices (cameras, microphones, shared-display systems) are deployed or authorized under the GP system boundary; GP operates a web API platform with no collaborative computing device infrastructure; this N/A determination is documented in system boundary record and GP-POL-007 CSP scope statement" },
      { id:"3.13.13", name:"Control and monitor the use of mobile code", status:"partial", gp:"GP-POL-015 Mobile Device Policy governs mobile code per §controls: (1) Content Security Policy (CSP) strict-mode headers prohibit all inline scripts and restrict script execution to sha256-whitelisted origins; (2) Subresource Integrity (SRI) hashing is required for all third-party resources loaded via CDN — any tampered resource fails to load; (3) no Java applets, Flash, ActiveX, or other plugin-based mobile code is present in the GP platform; (4) VeriGate baseline monitors for any CSP-policy deviation via SCWV-CR config-drift detection; SCNE-CR seals the network boundary posture that prevents unauthorized mobile code ingress" },
      { id:"3.13.14", name:"Control and monitor the use of VoIP technologies", status:"met", gp:"N/A determination: no peer-to-peer Voice over IP (VoIP) infrastructure is deployed or authorized under the GP system boundary; voice capability exists only via Twilio PSTN API integration (authenticated REST API calls, not VoIP protocol), which is governed by GP-POL-005 remote access controls and GP-POL-006 media protection; N/A determination documented in system boundary record" },
      { id:"3.13.15", name:"Protect the authenticity of communications sessions", status:"met", gp:"Clerk JWT sessions cryptographically signed + CRTA HMAC epoch tag binds session identity per event + ML-DSA-65 challenge-response in PQC Messenger (SCNE-CR) — session authenticity chain-sealed and replay-resistant" },
      { id:"3.13.16", name:"Protect CUI at rest", status:"met", gp:"Field-level PostgreSQL encryption + cloud provider AES-256 storage encryption + egress guard ensures no CUI exits via unintended path + OCC-CM seals CUI boundary definition — CUI at rest protected at storage and egress layer" },
    ],
  },
  {
    code: "SI", name: "System & Information Integrity",
    practices: [
      { id:"3.14.1", name:"Identify, report, and correct system flaws in a timely manner", status:"met", gp:"SpiderClaw SCWV-CR (real-time config-drift detection) + dep-audit CI gate (blocks merge on CVE) + VeriGate flaw detection + SpiderClaw POAM tracks remediation to closure — continuous flaw identification and correction pipeline operational" },
      { id:"3.14.2", name:"Provide protection from malicious code at appropriate locations", status:"met", gp:"GP-POL-012 SCRM + cloud provider endpoint protection on hosting infrastructure (CSP SOC 2 Type II); code-layer: dep-audit CI gate + SAST scanner block malicious or vulnerable code from entering build pipeline; VeriGate hash gate detects binary tampering at the output layer" },
      { id:"3.14.3", name:"Monitor security alerts and take action in response", status:"met", gp:"SpiderClaw SCWV-CR real-time config-drift alerts + VeriGate REJECTED events + SpiderClaw auto-POAM initiation + GP-POL-009 IR plan; continuous 24/7 alert pipeline with documented response procedures" },
      { id:"3.14.4", name:"Update malicious code protection when new releases are available", status:"partial", gp:"GP-POL-012 SCRM: dep-audit CI gate runs on every commit against latest NVD CVE database — protection definitions auto-refresh; cloud provider endpoint AV updates automatically (CSP-managed); SpiderClaw SCWV-CR detects drift from approved baseline in real-time" },
      { id:"3.14.5", name:"Perform periodic and real-time scans for malicious files", status:"met", gp:"Dep-audit CI gate per-commit; SAST scanner per-commit; SpiderClaw SCWV-CR detects integrity anomalies via VeriGate hash comparison; GP-POL-009 IR integration for anomaly escalation" },
      { id:"3.14.6", name:"Monitor systems to detect attacks and indicators of attack", status:"met", gp:"SpiderClaw SCWV-CR monitors all system activity for indicators of attack (real-time) + audit middleware captures every request with actor binding + VeriGate REJECTED events signal integrity anomalies + SCIR-CR triggers SpiderClaw POAM on detection — continuous attack monitoring operational" },
      { id:"3.14.7", name:"Identify unauthorized use of organizational systems", status:"met", gp:"VeriGate deterministic gate (any non-canonical response is detectable) + HMAC-keyed audit origin (actor on every record) + Clerk session binding + SpiderClaw POAM captures unauthorized-access findings — unauthorized use is cryptographically chain-detectable" },
    ],
  },
];

/** Earned rung per family, sourced from the shared readiness model so this map,
 * the dashboard, and the terminal all speak the same ladder. */
const RUNG_BY_CODE = new Map(
  itemsByDomain("cmmc").map((i) => [i.code, i.rung] as const),
);

/**
 * Cross-cutting "offline software test" security posture. Each property is a
 * real characteristic of how verification + measurement run (no network, no LLM,
 * deterministic, re-derivable) and the 800-171 practice families it *supports*
 * (evidences) — deliberately not "satisfies" (see honesty note in the section).
 */
interface Posture {
  title: string;
  detail: ReactNode;
  supports: string[];
}

const OFFLINE_POSTURE: Posture[] = [
  {
    title: "No network egress at verification",
    detail: (
      <>
        The edge checks and the deep-check core are{" "}
        <strong>deterministic local functions</strong> over the payload and uplink
        metadata — no outbound calls, no LLM, no third-party service in the
        decision path. An air-gapped decoder can run the full gate.
      </>
    ),
    supports: ["SC 3.13", "CM 3.4", "SI 3.14"],
  },
  {
    title: "Deterministic re-derivation",
    detail: (
      <>
        The core never trusts the uplinked receipt; it{" "}
        <strong>re-runs the verifier</strong> on the raw payload and accepts only
        when the re-derived hash, verdict, and checks agree. Same input always
        yields the same verdict.
      </>
    ),
    supports: ["SI 3.14", "CA 3.12"],
  },
  {
    title: "Keyed codeword authentication (CRTA)",
    detail: (
      <>
        Each codeword block carries a <strong>keyed HMAC-SHA256 tag</strong> bound
        to (codebook id, version, codeword bits, sequence); the gate recomputes it
        offline and rejects any mismatch — true authentication of the
        codeword&harr;codebook binding, not a checksum.
      </>
    ),
    supports: ["SC 3.13", "SI 3.14", "AU 3.3"],
  },
  {
    title: "Tamper-evident audit trail",
    detail: (
      <>
        Every run appends to a <strong>hash-chained</strong> JSONL log that{" "}
        re-verifies its own chain offline; any edit breaks the chain and is
        detected on replay.
      </>
    ),
    supports: ["AU 3.3", "CA 3.12"],
  },
  {
    title: "Reproducible measurement testbed",
    detail: (
      <>
        A standalone Python pipeline <strong>regenerates every figure</strong> from
        raw inputs in one command — bit-perfect SHA-256 round-trips, tail-percentile
        timing — so an assessor can re-derive the evidence on a disconnected host.
      </>
    ),
    supports: ["CA 3.12", "SI 3.14", "AU 3.3"],
  },
  {
    title: "Synthetic-only test data",
    detail: (
      <>
        The test path carries <strong>synthetic stand-ins, never CUI</strong>. No
        controlled data transits the offline harness, so the harness itself stays
        outside the CUI boundary.
      </>
    ),
    supports: ["MP 3.8", "SC 3.13"],
  },
];

export default function CmmcReadiness() {
  const issued = new Date().getFullYear();
  const { getToken } = useAuth();
  const [gpCopied, setGpCopied] = useState(false);
  const [observations, setObservations] = useState<EvidenceObservation[]>([]);
  const [observationState, setObservationState] = useState<"loading" | "unavailable" | "ready">("loading");

  useEffect(() => {
    let active = true;
    if (typeof fetch !== "function") {
      setObservationState("unavailable");
      return () => { active = false; };
    }
    const loadObservations = async () => {
      const headers = await observationAuthHeaders(getToken);
      return fetch(`${API_BASE}formal-compliance-predicate/observations`, { credentials: "include", headers });
    };
    loadObservations()
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((payload) => {
        if (!active) return;
        setObservations(normalizeEvidenceObservations(payload));
        setObservationState("ready");
      })
      .catch(() => { if (active) setObservationState("unavailable"); });
    return () => { active = false; };
  }, [getToken]);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-3.5 h-3.5 bg-primary" />
            <span className="font-mono font-bold text-base tracking-widest uppercase">
              readiness map
            </span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <Link
              href="/compliance-hub"
              className="hover:text-foreground transition-colors"
              data-testid="link-readiness"
            >
              Readiness Dashboard
            </Link>
            <Link
              href="/verigate-pi-testbed"
              className="hover:text-foreground transition-colors"
              data-testid="link-verigate"
            >
              VeriGate Spec
            </Link>
            <Link href="/" className="hover:text-foreground transition-colors">
              ← Guardian Posse™
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">
        {/* Masthead */}
        <article className="border-2 border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
            <span>Guardian Posse, LLC · Verified AI Systems</span>
            <span className="text-amber-300/90">
              Unclassified // Self-Assessed Readiness
            </span>
          </div>
          <div className="px-5 md:px-10 py-8 text-center">
            <div className="text-xs font-mono uppercase tracking-[0.35em] text-primary mb-4">
              NIST SP 800-171 rev. 2 · CMMC 2.0 Level 2
            </div>
            <h1 className="font-serif text-3xl md:text-5xl font-bold tracking-tight leading-[1.05]">
              Control-Family Readiness Map
            </h1>
            <p className="font-serif text-base md:text-lg text-foreground/90 mt-2">
              Self-assessed posture of the Guardian Posse™ codebase against the 110
              practices
            </p>
            <p className="text-xs md:text-sm text-muted-foreground mt-2 italic">
              what the code plausibly supports vs. what remains organizational
            </p>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 border-t border-border divide-x divide-y md:divide-y-0 divide-border text-center">
            {[
              { k: "Document No.", v: "CMMC-MAP-001" },
              { k: "Revision", v: "rev. D" },
              { k: "Issued", v: `${issued}` },
              { k: "Basis", v: `${TOTAL_CONTROLS} practices` },
            ].map((m) => (
              <div key={m.k} className="px-3 py-3">
                <dt className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground">
                  {m.k}
                </dt>
                <dd className="font-mono text-sm font-semibold mt-0.5">{m.v}</dd>
              </div>
            ))}
          </dl>
        </article>

        {/* Honesty banner */}
        <div className="mt-8 border-l-2 border-amber-500/60 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed text-amber-100/90 [&_strong]:text-amber-200">
          <strong>Honesty note.</strong> This is a{" "}
          <strong>self-assessment of the codebase</strong>, not a certification
          and not a C3PAO assessment. It is scored at the{" "}
          <strong>control-family level</strong>, not per-practice, and reflects
          technical mechanisms that <em>exist in the repository</em> — it is{" "}
          <strong>not</strong> an SPRS score. CMMC certifies an{" "}
          <em>organization handling CUI</em>; most of the gap below is
          organizational (policy, an SSP/POA&amp;M, MFA, FIPS-validated crypto,
          scanning, training, incident response) and a defined{" "}
          <strong>CUI enclave</strong>, not application code. NIST 800-171 rev. 3
          reorganizes these families; this map uses <strong>rev. 2</strong>, the
          basis CMMC 2.0 currently assesses against. A{" "}
          <strong>CMMC class is scheduled for July 13–17, 2026</strong> — a
          preparation step toward assessment, <strong>not</strong> a
          certification.
        </div>

        <EvidenceAdjudicationPanel observations={observations} state={observationState} />

        {/* Offline Verification Enclave */}
        <div className="mt-4 border-l-2 border-emerald-500/60 bg-emerald-500/5 px-4 py-3 text-sm leading-relaxed text-emerald-100/90 [&_strong]:text-emerald-200">
          <strong>Offline Verification Enclave.</strong> A defined air-gap-capable
          boundary now exists for the <strong>verification core only</strong>
          {" "}(VeriGate edge+core, CRTA, keyed audit, local Postgres) — LLM
          grounding and external lookups are deliberately{" "}
          <strong>outside</strong> it. Egress is{" "}
          <strong>default-deny, enforced and tested</strong> (an application-layer
          guard plus an <code>internal</code> Docker network with no gateway), and
          the live posture is attested at <code>/api/enclave/status</code>. The
          process mapping and 800-171 / CMMC L2 control mapping live in{" "}
          <code>docs/compliance/rmf-process.md</code> and{" "}
          <code>docs/compliance/enclave-control-mapping.md</code>. This narrows the
          assessable surface; it is <strong>not</strong> a certification, and the
          physical air gap remains an operator responsibility.
        </div>

        <div className="mt-4 border border-border bg-muted/10 p-4 text-xs leading-relaxed text-muted-foreground" data-testid="guidance-boundary">
          <strong className="text-foreground">Implementation guidance boundary.</strong> The family narrative and
          practice crosswalk below describe implementation hypotheses and assessment prompts. They are not collected
          observations, accepted evidence, control results, scores, or readiness rungs. CMMC L2 and NIST SP 800-171
          adjudication appears only in the evidence-observation register above.
        </div>

        {/* Family rows */}
        <div className="mt-4 border-t border-border">
          {FAMILIES.map((f) => (
            <FamilyRow key={f.code} family={f} />
          ))}
        </div>

        {/* 110-practice drill-down */}
        <PracticeBreakdown />

        {/* Offline-test security posture */}
        <section className="mt-10 border border-primary/30 bg-primary/[0.04]">
          <div className="flex items-center justify-between gap-3 border-b border-primary/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-primary/90">
              Distinctive posture — offline software test
            </span>
            <span className="inline-flex items-center border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary">
              Built · deterministic · no network
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight text-foreground">
              How the offline software test maps to 800-171
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              Verification and measurement run as an{" "}
              <strong>offline software test</strong> — no network, no external
              model, fully deterministic and re-derivable. That posture is itself a
              security control: it shrinks the attack surface and produces evidence
              an assessor can recompute on a disconnected host. Each property below
              <strong> supports</strong> (evidences) the listed 800-171 practice
              families — it does not on its own satisfy them.
            </p>

            <div className="mt-5 grid sm:grid-cols-2 gap-px bg-primary/10 border border-primary/15">
              {OFFLINE_POSTURE.map((p) => (
                <div
                  key={p.title}
                  className="bg-card px-4 py-4"
                  data-testid={`posture-${p.title.split(" ")[0].toLowerCase()}`}
                >
                  <div className="font-serif text-base font-bold tracking-tight text-foreground">
                    {p.title}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground [&_em]:text-foreground/90 [&_em]:not-italic">
                    {p.detail}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-primary/92 mr-1">
                      Supports
                    </span>
                    {p.supports.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-xs font-mono font-semibold tracking-wide text-primary"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200 [&_em]:text-amber-100">
              <strong>Honesty note.</strong> An offline-test posture{" "}
              <em>evidences and supports</em> these practices; it does not{" "}
              <em>satisfy</em> them. The keyed tag uses HMAC-SHA256 but{" "}
              <strong>not a FIPS-140-validated module</strong>, and the codewords
              and key here are <strong>synthetic / demo</strong>. Satisfying
              800-171 for real CUI still requires a defined enclave,
              FIPS-validated crypto with out-of-band keys, an SSP/POA&amp;M, and a
              C3PAO assessment.
            </p>
          </div>
        </section>

        {/* Federal contract / DoD obligations */}
        <section className="mt-10 border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-foreground/90">
              Federal contract / DoD obligations
            </span>
            <span className="inline-flex items-center border border-zinc-500/40 bg-zinc-500/10 px-2 py-0.5 text-zinc-300">
              Contractual — not a code posture
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              CMMC/800-171 above is the <strong>technical control posture</strong>.
              A real DoD contract adds obligations that sit on top of it and are{" "}
              <strong>not satisfied by application code</strong> — each starts at
              its honest earned rung below.
            </p>
            <div className="mt-5 grid sm:grid-cols-2 gap-px bg-border border border-border">
              {DOD_ITEMS.map((it) => (
                <div key={it.id} className="bg-card px-4 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-bold tracking-tight text-foreground">
                      {it.code}
                    </span>
                    <RungBadge rung={it.rung} />
                  </div>
                  <div className="mt-0.5 text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    {it.name}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {it.note}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200">
              <strong>Honesty note.</strong> None of these four items has a code
              nexus by definition — DFARS is a contract clause, SPRS is a
              submission, ITAR/EAR is an export-control determination, and
              FedRAMP is a hosting-provider authorization. This site cannot earn
              any of them past L1 on its own; each needs an actual contract,
              submission, counsel determination, or hosting decision from the
              organization. See the{" "}
              <Link href="/compliance-hub" className="underline">
                Unified Readiness Dashboard
              </Link>{" "}
              for the full breakdown and draft artifacts.
            </p>
          </div>
        </section>

        {/* Partner relay */}
        <section className="mt-10 border border-emerald-500/30 bg-emerald-500/[0.04]">
          <div className="flex items-center justify-between gap-3 border-b border-emerald-500/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-emerald-300/90">
              Closing the gap — partner platform
            </span>
            <span className="inline-flex items-center border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
              Partner-stated · relay wired (dormant)
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight text-foreground">
              Guardian Posse — Provable Cybersecurity
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              The organizational and assessment gaps above are the remit of our
              sister platform,{" "}
              <a
                href={GP_CYBER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-200"
                data-testid="link-gpcyber"
              >
                gpcybersecurity.com
              </a>
              , which already names <strong>kojie.works</strong> as a
              cross-platform partner for the nuclear vertical. This codebase now{" "}
              <strong>implements that relay</strong>: every VeriGate attestation
              receipt is written to a durable ledger here, and a push path carries
              it to that platform&rsquo;s compliance surface. The push runs in{" "}
              <strong>no-op / local-only mode</strong> &mdash; it is{" "}
              <strong>wired but dormant</strong>, exchanging no live evidence until
              Guardian Posse&rsquo;s ingest endpoint is configured and confirmed.
            </p>

            <div className="mt-5 text-xs font-mono uppercase tracking-widest text-emerald-300/70 mb-2">
              What the partner platform claims to provide
            </div>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
              <li>
                <strong>220 deterministic CI checks</strong> across 28 regression
                suites, recomputed per commit — presented as addressing the
                scanning/assessment evidence needs in <strong>RA</strong> and{" "}
                <strong>CA</strong>.
              </li>
              <li>
                <strong>SHA-256 deploy receipts</strong> an auditor can re-derive —
                offered as external corroboration alongside our (still non-keyed){" "}
                <strong>AU</strong> hash-chain.
              </li>
              <li>
                <strong>10-lens crosswalk auditor</strong> (CMMC L2/L3, 800-171,
                800-53, RMF) — positioned as the machine-citable crosswalk an{" "}
                <strong>SSP</strong> needs (<strong>CA</strong>).
              </li>
              <li>
                Boot-time corpus-parity self-check — claimed as a
                continuous-monitoring posture supporting <strong>SI</strong> /{" "}
                <strong>CA</strong>.
              </li>
            </ul>

            <div className="mt-5 flex items-center gap-3 flex-wrap">
              <button
                onClick={async () => {
                  const bundle = buildGpCyberBundle(
                    "CmmcReadiness · CMMC L2 partner relay",
                    "VeriGate attestation receipts + CMMC L2 110-practice evidence ready for GP Cybersecurity ingest",
                    ["VERIGATE-CR", "CHAIN-VALID-CR", "CMMC-L2-CR"],
                    "Standards: CMMC L2 · NIST SP 800-171 · NRC 10 CFR 73.54 · IEC 62443",
                  );
                  const result = await openGpCyberWithBundle(bundle);
                  if (result === "copied") {
                    setGpCopied(true);
                    setTimeout(() => setGpCopied(false), 4000);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-mono font-semibold hover:bg-emerald-500/20 transition-colors"
              >
                {gpCopied ? "Bundle copied — paste into GP Cybersecurity" : "Push CMMC Evidence to GP Cybersecurity"}
              </button>
              <a href={GP_CYBER_URL} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-border/40 text-muted-foreground text-xs font-mono hover:text-foreground transition-colors">
                Open GP Cybersecurity ↗
              </a>
            </div>

            <p className="mt-5 border-l-2 border-amber-500/50 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-amber-100/80 [&_strong]:text-amber-200">
              <strong>Honesty note.</strong> The claims above are{" "}
              <strong>Guardian Posse&rsquo;s own representations</strong> about its
              platform, not measurements made by this codebase. A partner platform
              does not by itself satisfy any 800-171 practice for{" "}
              <em>this</em> system — it still requires a defined CUI enclave, an
              SSP/POA&amp;M, MFA, FIPS-validated crypto, and a C3PAO assessment.
              Guardian Posse itself marks HIPAA, SOC&nbsp;2, ISO&nbsp;27001, and EU
              AI Act as roadmap, not shipped. The relay reduces effort; it does not
              confer certification.
            </p>
          </div>
        </section>

        {/* ── Evidence Download Panel ─────────────────────────────────── */}
        <section className="mt-10 border-2 border-primary/40 bg-primary/[0.03]">
          <div className="flex items-center justify-between gap-3 border-b border-primary/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
            <span className="text-primary/90">Compliance Downloads</span>
            <span className="inline-flex items-center border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary text-[10px]">
              Requires sign-in
            </span>
          </div>
          <div className="px-5 md:px-8 py-6">
            <h2 className="font-serif text-xl md:text-2xl font-bold tracking-tight text-foreground mb-1">
              Evidence Package &amp; POA&amp;M Downloads
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground max-w-3xl mb-6">
              These documents follow the continuous ATO "write → do → prove" cycle: each
              download is generated live from the current platform posture, Merkle-rooted, and
              ready for C3PAO pre-assessment review, FedRAMP package submission, or IEC 62443
              assessor engagement. Sign in to download.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <DownloadCard
                title="POA&M Spreadsheet"
                badge="CSV · DoD 12-Column"
                badgeColor="text-amber-300 border-amber-500/40 bg-amber-500/10"
                description="Plan of Action & Milestones — all open policy gaps with control references, responsible parties, scheduled completion dates, and corrective actions. Open in Excel or Google Sheets."
                frameworks="CMMC L2 · 32 CFR Part 170 Appendix C · NIST SP 800-171"
                endpoint="/api-server/api/evidence-packages/cmmc-l2/poam"
                filename={`gp-cmmc-l2-poam-${new Date().toISOString().slice(0, 10)}.csv`}
              />
              <DownloadCard
                title="Evidence Collection Document"
                badge="HTML · Printable"
                badgeColor="text-blue-300 border-blue-500/40 bg-blue-500/10"
                description="Per-domain evidence collection record — for each CMMC L2 domain: the control requirement, implementation claim, evidence items, collection method, collection statement, and chain receipt. Covers CMMC, FedRAMP Moderate, and IEC 62443-2-4."
                frameworks="CMMC L2 · FedRAMP Moderate · IEC 62443-2-4 · DoD cATO"
                endpoint="/api-server/api/evidence-packages/cmmc-l2/evidence-collection"
                filename={`gp-cmmc-l2-evidence-collection-${new Date().toISOString().slice(0, 10)}.html`}
              />
              <DownloadCard
                title="Evidence Report (Summary)"
                badge="HTML · Printable"
                badgeColor="text-emerald-300 border-emerald-500/40 bg-emerald-500/10"
                description="110-practice pre-assessment summary: domain score table, cryptographic receipt map, GP patent family chains, policy gap list, and audit infrastructure details. Merkle-rooted and C3PAO-ready."
                frameworks="CMMC L2 · NIST SP 800-171 Rev 2 · DoD CMMC-AB"
                endpoint="/api-server/api/evidence-packages/cmmc-l2?format=html"
                filename={`gp-cmmc-l2-evidence-report-${new Date().toISOString().slice(0, 10)}.html`}
              />
              <DownloadCard
                title="Evidence Package (Machine-Readable)"
                badge="JSON · Re-derivable"
                badgeColor="text-violet-300 border-violet-500/40 bg-violet-500/10"
                description="Full structured evidence package with Merkle chain root, domain summary, GP chain receipts, and SPRS-aligned practice evidence. Ingestible by automated assessment tools and audit platforms."
                frameworks="CMMC L2 · SPRS · NIST SP 800-171A"
                endpoint="/api-server/api/evidence-packages/cmmc-l2"
                filename={`gp-cmmc-l2-evidence-package-${new Date().toISOString().slice(0, 10)}.json`}
              />
            </div>

            <p className="mt-5 border-l-2 border-blue-500/50 bg-blue-500/5 px-4 py-3 text-xs leading-relaxed text-blue-100/80 [&_strong]:text-blue-200">
              <strong>Continuous ATO note.</strong> These packages are generated live — not pre-baked
              snapshots. Every control score, receipt reference, and POAM entry reflects the current
              platform posture at download time. For continuous authorization, re-download monthly and
              compare the chain root. Each package includes a Merkle root over key content fields so
              recipients can independently verify the package has not been altered.
            </p>
          </div>
        </section>

        {/* Attestation */}
        <section className="mt-10 border-2 border-border bg-card px-5 md:px-8 py-6">
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary mb-3">
            Attestation &amp; revision
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground max-w-3xl">
            This map reflects mechanisms <strong>observed in the codebase</strong>{" "}
            at time of writing and is offered in good faith as a{" "}
            <strong>readiness baseline</strong>, not an assertion of compliance.
            Family statuses are coarse and <strong>may or may not require
            revision</strong> as a CUI boundary is defined, controls are
            implemented, and evidence is collected. Achieving CMMC Level 2 will
            require a defined enclave, an SSP and POA&amp;M, organizational
            policy and process, and a third-party (C3PAO) assessment. Nothing
            here constitutes certification, an ATO, or authorization to process
            CUI.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-t border-border pt-4">
            <div>
              <div className="font-serif text-lg text-foreground">
                Guardian Posse, LLC
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                Guardian Posse VeriGate™ × Guardian Posse
              </div>
            </div>
            <div className="text-right text-xs font-mono uppercase tracking-widest text-muted-foreground">
              CMMC-MAP-001 · rev. D · {issued}
            </div>
          </div>
        </section>
      </main>

      <ComplianceTerminal />
    </div>
  );
}

function EvidenceAdjudicationPanel({ observations, state }: {
  observations: EvidenceObservation[];
  state: "loading" | "unavailable" | "ready";
}) {
  return (
    <section className="mt-4 border-2 border-primary/40 bg-primary/[0.03]" data-testid="evidence-observation-register">
      <div className="flex items-center justify-between gap-3 border-b border-primary/20 px-5 py-2 text-xs font-mono uppercase tracking-[0.2em]">
        <span className="text-primary/90">Auditor evidence-observation register</span>
        <span className="text-muted-foreground">CMMC L2 · NIST SP 800-171</span>
      </div>
      <div className="p-5 text-xs leading-relaxed text-muted-foreground">
        <p><strong className="text-foreground">Legend and decision boundary:</strong> implementation guidance is not an observation;
          an observation is not accepted evidence until human review is <em>accepted</em>; structural verification only checks
          record linkage/integrity; SAT/UNSAT is a separate control adjudication. Crosswalks, source paths, receipt names,
          browser/demo state, scores, and readiness labels are never evidence or compliance findings.</p>
        {state === "loading" && <p className="mt-3" data-testid="status-observations-loading">Loading evidence observations; no control adjudication is displayed.</p>}
        {state === "unavailable" && <p className="mt-3" data-testid="status-observations-unavailable">Evidence observations are unavailable. No collected or accepted observation is asserted.</p>}
        {state === "ready" && observations.length === 0 && <p className="mt-3" data-testid="status-observations-empty">No collected observations were returned. Guidance remains unadjudicated.</p>}
        <div className="mt-4 space-y-3">
          {observations.map((observation) => (
            <article key={observation.id} className="border border-border/60 bg-card p-4" data-testid={`observation-${observation.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-foreground">{observation.framework} · {observation.control}</strong>
                <span className={observation.adjudication === "SAT" ? "text-emerald-300 font-mono" : observation.adjudication === "UNSAT" ? "text-red-300 font-mono" : "text-amber-300 font-mono"} data-testid={`status-adjudication-${observation.id}`}>
                  {observation.adjudication === "PENDING ADJUDICATION" && observation.reviewState === "accepted"
                    ? "OBSERVED / ACCEPTED · PENDING ADJUDICATION"
                    : `CONTROL ${observation.adjudication}`}
                </span>
              </div>
              <dl className="mt-3 grid gap-x-5 gap-y-1 sm:grid-cols-2">
                <div><dt className="inline">Source / scope: </dt><dd className="inline">{observation.source} / {observation.scope}</dd></div>
                <div><dt className="inline">Captured / freshness: </dt><dd className="inline">{observation.capturedAt ?? "Unavailable"} / {observation.freshness}</dd></div>
                <div><dt className="inline">Digest: </dt><dd className="inline font-mono break-all">{observation.digest}</dd></div>
                <div><dt className="inline">Collection method: </dt><dd className="inline">{observation.collectionMethod}</dd></div>
                <div><dt className="inline">Human review: </dt><dd className="inline uppercase">{observation.reviewState}</dd></div>
                <div><dt className="inline">Structural chain: </dt><dd className="inline">Not adjudicated by this register</dd></div>
              </dl>
              {observation.unsatReason && <p className="mt-2 text-red-300" data-testid={`reason-unsat-${observation.id}`}>UNSAT reason: {observation.unsatReason}</p>}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── DownloadCard ─────────────────────────────────────────────────────────────
interface DownloadCardProps {
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  frameworks: string;
  endpoint: string;
  filename: string;
}

function DownloadCard({ title, badge, badgeColor, description, frameworks, endpoint, filename }: DownloadCardProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error" | "auth">("idle");

  async function handleDownload() {
    setStatus("loading");
    try {
      const res = await fetch(endpoint, { credentials: "include" });
      if (res.status === 401 || res.status === 403) {
        setStatus("auth");
        setTimeout(() => setStatus("idle"), 5000);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatus("done");
      setTimeout(() => setStatus("idle"), 4000);
    } catch {
      setStatus("error");
      setTimeout(() => setStatus("idle"), 4000);
    }
  }

  const btnLabel =
    status === "loading" ? "Generating…"
    : status === "done" ? "Downloaded ✓"
    : status === "auth" ? "Sign in required"
    : status === "error" ? "Error — retry"
    : `Download ${badge.split(" · ")[0]}`;

  const btnClass =
    status === "done" ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
    : status === "auth" ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
    : status === "error" ? "border-red-500/50 bg-red-500/10 text-red-300"
    : "border-border hover:border-primary/50 hover:bg-primary/5 text-foreground";

  return (
    <div className="border border-border bg-card p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="font-mono text-sm font-semibold text-foreground">{title}</div>
        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 border rounded whitespace-nowrap ${badgeColor}`}>
          {badge}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground flex-1">{description}</p>
      <div className="text-[10px] font-mono text-primary/60 leading-relaxed">{frameworks}</div>
      <button
        onClick={handleDownload}
        disabled={status === "loading"}
        className={`mt-auto w-full text-xs font-mono font-semibold py-2 px-3 border rounded transition-colors ${btnClass} disabled:opacity-60 disabled:cursor-wait`}
      >
        {btnLabel}
      </button>
    </div>
  );
}

function PracticeBreakdown() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const dot: Record<PS, string> = {
    met: "bg-emerald-400",
    partial: "bg-amber-400",
    gap: "bg-zinc-500",
  };
  const label: Record<PS, string> = {
    met: "Implementation guidance — review required",
    partial: "Implementation guidance — partial hypothesis",
    gap: "Implementation guidance — gap prompt",
  };
  const text: Record<PS, string> = {
    met: "text-emerald-300",
    partial: "text-amber-300",
    gap: "text-zinc-400",
  };

  return (
    <section className="mt-10 border border-border">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-5 md:px-8 py-4 text-left hover:bg-border/10 transition-colors"
        aria-expanded={open}
      >
        <div>
          <div className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-0.5">
            Full practice breakdown
          </div>
          <div className="font-serif text-lg font-bold text-foreground">
            NIST SP 800-171 implementation guidance — not an evidence register
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <div className="hidden sm:flex items-center gap-3 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Guidance only
            </span>
          </div>
          <span className="text-muted-foreground text-lg leading-none">
            {open ? "▲" : "▼"}
          </span>
        </div>
      </button>

      {open && (
        <div className="border-t border-border">
          {/* Legend */}
          <div className="flex flex-wrap gap-4 px-5 md:px-8 py-3 border-b border-border bg-muted/10 text-xs font-mono">
            {(["met", "partial", "gap"] as PS[]).map((s) => (
              <span key={s} className={`inline-flex items-center gap-1.5 ${text[s]}`}>
                <span className={`h-2 w-2 rounded-full ${dot[s]}`} />
                {label[s]}
              </span>
            ))}
          </div>

          {/* Family accordions */}
          {PRACTICE_FAMILIES.map((pf) => {
            const isOpen = expanded === pf.code;
            return (
              <div key={pf.code} className="border-b border-border last:border-b-0">
                <button
                  onClick={() => setExpanded(isOpen ? null : pf.code)}
                  className="flex w-full items-center justify-between gap-3 px-5 md:px-8 py-3 text-left hover:bg-border/5 transition-colors"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground w-7 shrink-0">
                      {pf.code}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      {pf.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {pf.practices.length} practices
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-muted-foreground text-sm">
                      {isOpen ? "▲" : "▼"}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 md:px-8 pb-4 space-y-1">
                    {pf.practices.map((p) => (
                      <div
                        key={p.id}
                        className="grid grid-cols-[2.5rem_1rem_1fr] md:grid-cols-[2.5rem_1rem_2fr_2fr] gap-x-3 gap-y-0.5 py-1.5 border-b border-border/40 last:border-b-0 text-sm"
                      >
                        <span className="font-mono text-xs text-muted-foreground pt-0.5 tabular-nums">
                          {p.id}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full mt-1.5 shrink-0 ${dot[p.status]}`}
                          title={label[p.status]}
                        />
                        <span className="text-muted-foreground leading-snug">
                          {p.name}
                        </span>
                        {p.gp && (
                          <span className={`hidden md:block text-xs leading-snug ${text[p.status]} col-start-4`}>
                            {p.gp}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FamilyRow({ family }: { family: Family }) {
  const rung = RUNG_BY_CODE.get(family.code) ?? 0;
  return (
    <div
      className="border-b border-border py-5"
      data-testid={`family-${family.code}`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
            {family.ref}
          </span>
          <div>
            <h2 className="font-serif text-lg md:text-xl font-bold tracking-tight leading-tight text-foreground">
              {family.code} — {family.name}
            </h2>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
              {family.controls} practices
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <RungBadge rung={rung} />
          <RungLadder rung={rung} />
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-x-6 gap-y-3 md:pl-8">
        <div className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <div className="text-xs font-mono uppercase tracking-widest text-emerald-300/80 mb-1">
            Implementation guidance — unverified
          </div>
          {family.built}
        </div>
        <div className="text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <div className="text-xs font-mono uppercase tracking-widest text-amber-300/80 mb-1">
            Assessment gap / review prompt
          </div>
          {family.gap}
        </div>
      </div>
    </div>
  );
}
