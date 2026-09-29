# SpiderClaw defense-case proof status

This is a **bounded software assessment**, not an activation certificate. The
physical Mac Hub LaunchAgent was last reported **not registered**, and no
signed SpiderClaw service/Pi agent installation or target-host stop receipt has
been independently observed. The installed Ollama model is not an enforcement
point and does not change these conclusions.

| Case | Reachable control in this workspace | Evidence currently available | Status |
| --- | --- | --- | --- |
| Shared-tool misuse | The local SpiderClaw command-agent endpoint now requires a verified user and an explicit local-Hub run flag; it accepts only exact reviewed read-only diagnostic commands and dispatches them via `execFile` without a shell. Rejected commands are inserted into command history before a 403 response. | Route test sends an authenticated chained command, observes 403 and a history insertion, and observes zero command dispatch. Anonymous callers receive 401 before DB/dispatch. Local flag absent returns 503. | **Only the command-agent diagnostic tool is tested.** The defense-case *package-download shared tool* is not wired to an AI Governor lease or SpiderClaw purpose gate; its stop outcome is unverified. History is not an independently signed receipt. |
| Outbound relay | The enclave Node process has an opt-in application-layer egress guard; it does not cover an unguarded SpiderClaw process or the host OS. The Pi bootstrap permits outbound traffic by default. | Existing in-process guard tests/monitor, not a Mac/Pi network-layer denial of the defense-case flow. | **Not proven.** No non-bypassable network policy, exact-flow release decision, target-host deny receipt, or independent destination telemetry. |
| Untrusted upload | SpiderClaw RAG accepts JSON text for embeddings. Other upload paths enforce some identity, size, or hash constraints but do not provide a shared pre-open quarantine/scan. | Receipt-ingest validation tests are for governance events, not uploaded files. | **Not proven.** No exact-file quarantine before worker access, sandboxed parser, or independent no-processing evidence. |

The GP Grid defense-case replay remains explicitly synthetic. It must not be
relabeled as an observed blocked incident based on the command-agent test,
SpiderClaw status route, or a local model response.

## Target qualification still needed

1. Resume and inspect the **existing** Mac Hub service without reinitializing
   Nucleus encoder/decoder credentials. Confirm process health, enrollment,
   and a fresh readiness receipt separately; this does not prove SpiderClaw.
2. Verify approved, signed SpiderClaw service/agent bytes, installation,
   version, active policy, and precise workload/host coverage on the target.
3. Exercise the package-download tool, outbound relay (including DNS/direct
   sockets/alternate routes), and file-open boundary using harmless synthetic
   fixtures at their actual enforcement points. Record request/policy identity,
   deny-before-action evidence, and independent downstream no-effect evidence.
4. If any route bypasses the gate or evidence cannot be correlated to the
   installed runtime, retain **NOT VERIFIED** and do not claim defense-case
   enforcement. Do not run invasive network or malware tests on the customer
   machine without a separately approved plan.