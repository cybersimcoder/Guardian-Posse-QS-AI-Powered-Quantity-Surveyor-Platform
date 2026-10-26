# Cybersecurity precision and failure containment

## Operating rule

Fail closed at the affected action or trust boundary. Missing authority, failed
integrity, unavailable required mathematics or an unavailable receiver must not
silently permit that action. They also must not trigger unrelated network
isolation, firewall changes, global middleware denial or service restarts.

Preserve independently healthy services and observations. Report an unavailable
dependency as unavailable, an old observation as historical, and an unknown risk
as unknown. These are requirements to qualify, not a claim that every product
and installed release already meets them.

## Precision of evidence

Keep these separate:

- Observed outcome and operational impact.
- Threat seriousness and confidence in the threat assessment.
- Model/method version, inputs, limitations, freshness and uncertainty.
- Policy authorization and explicit approval for system changes.
- Signature validity against an independently approved public key.
- Sender transmission, HTTP acceptance, receiver retention and verified receipt.

An HTTP denial is not proof of a high-severity attack. A successful request is
not proof of security. A signature authenticates evidence; it cannot make a
failed mathematical check pass. Missing evidence must not become a zero risk
score, an invented confidence percentage, or a compliant status.

## Implemented first boundary: SIEM receipt bridge

The existing `/api/siem` adapter exports JSON and CEF over HTTPS. Its current
assessment is `http-observation/v1`: a deterministic HTTP-outcome mapping, not a
calibrated threat model or Sovereign mathematics. Denied and other client
requests are INFO observations; server errors are MEDIUM operational
observations. Threat severity remains UNKNOWN, risk/confidence remain null,
and mathematical/signature verification is not claimed.

CEF values escape delimiters, backslashes and line breaks. Zero latency stays
zero; missing observation time stays missing. CMMC domains are path-based hints,
not demonstrated control satisfaction. Global audit events and previews require
both authentication and administrator authorization.

### Receiver approval

Before a push, configure `GP_SIEM_ALLOWED_ORIGINS` through the owning
environment's configuration process. It is a comma-separated list of exact HTTPS
origins including non-default ports where applicable, for example:

```text
https://collector.example.test,https://siem.internal.example.test:8443
```

These are documentation examples, not configured or contacted receivers.
Do not put intake paths, query tokens, passwords or credentials in this setting.
Approval is origin-scoped, not path-scoped. Explicit internal receivers are
permitted; operators remain responsible for DNS, TLS trust and target ownership.
This is not DNS/IP pinning or proof against every form of SSRF.

Without valid approval, only the push is denied before audit queries or network
I/O. The adapter does not change network policy. No environment configuration
was automatically added by the source change.

### Delivery limits and truthful results

- The admin push uses a five-second deadline and aborts only its HTTP request.
- Authenticated redirects are forbidden; there is no automatic retry.
- Header overrides cannot change routing, content framing or cookies.
- URLs with user information or fragments are rejected.
- Receiver paths, query tokens, credentials, bodies and raw network exceptions
  are not reflected in delivery results or failure logs.
- Single-event mode serializes and counts one event. Empty exports send nothing.
- HTTP acceptance is `HTTP_ACCEPTED_UNVERIFIED`, not durable storage or receipt
  verification. HTTP 207 remains partial/unknown.
- Timeouts and network failures have an unknown remote outcome. A retry may
  duplicate events; reconcile with the receiver before operator-approved retry.

The UI explains these limits, carries the existing platform bearer on pushes,
masks intake credentials and clears them when an attempt settles.

## Verification and remaining acceptance

Focused tests cover the formatter, blocked receivers, malformed headers,
database/upstream failures, a hung sender, absence of retries, denial of
non-admin audit access, accurate counts and UI controls. Tests use disposable
fixtures and mocked receivers; they do not prove vendor compatibility or native
network behavior.

The approved customer receiver still needs live CEF/JSON parsing and acceptance
testing, including timeout/rejection/redirect behavior and independent readback.
The Mac startup catalog conflict needs an independently scoped concurrency
repair. The approved Sovereign signer/trust anchor and actual mathematical
decision bindings remain separate work. Do not copy the private identity to
other platforms, activate enforcement, publish or update the physical Hub/Pis
solely because these source tests pass.
