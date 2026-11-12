# Local CMMC / GP read-only evaluation

This is a bounded evaluation tool, not a trained model, approved regulatory
corpus, mitigation adapter or production-acceptance receipt. Start on the
existing Mac Hub encoder and decoder. Sovereign Pi 1 comes **after** evaluation
of that Mac test, never as an implicit simultaneous target.

Use the existing Guardian Posse Operations Manual as the installation/SOP
starting point. This work instruction does not install or restart the Hub.

## Candidate and review

The prepared pack retains exact GP-maintained operating text and a derived
110-requirement, 14-family CMMC Level 2 / NIST SP 800-171 Revision 2 index.
The index is not the official regulation or assessment guide. Primary-source
admission, applicability and independent case review remain required before
normative or customer reliance. It deliberately omits platform MET labels,
customer documents, credentials, inventories and raw device telemetry.

Review `pack.json`, its source hashes, questions and expected assertion terms.
The source commit identifies the workspace parent, not the installed release;
the exact source hashes also bind uncommitted candidate content.

On the selected Mac, in a separate private evaluation directory containing the
reviewed candidate, record deliberate local review:

```sh
node cmmc-knowledge-pilot.mjs review pack.json --reviewed-readonly-pack review.json
```

This creates a new, seven-day, operator-asserted review record bound to the
exact pack. It is not a signature, authenticated-person attestation, regulated
corpus admission, training approval or permission to make corrective changes.
Existing review/report files are never overwritten.

## Measure an already-installed model

Use an exact installed model name from the existing local Ollama application.
Do not download a model, change services or substitute a cloud model.

```text
node cmmc-knowledge-pilot.mjs evaluate pack.json review.json INSTALLED_MODEL report.json
```

`INSTALLED_MODEL` is a required operator selection, not a default model claim.
The client contacts only the loopback Ollama API at port 11434, never a hosted
model. It does not request shell tools, remediation or model training. Local
inference may load/unload a model in memory and consume CPU/RAM; stop other
evaluation workloads before running. OS-level egress isolation is not attested.

The report retains actual answers, elapsed timings, source/case checks and the
Ollama-reported model digest observed before and after. That reported digest
is not independent attestation of loaded model bytes. Automated term and
citation-ID assertions are not independent factual accuracy or citation
entailment measurements; review every answer before relying on it.

No approval or changed/expired source means no inference. Failed requests and
malformed output remain failed cases. A pass never marks CMMC controls MET,
closes findings, qualifies hardware or authorizes a mitigation.

## Encoder / decoder acceptance is separate

A verified local installation operator may run the existing bounded Mac
capture action. Verify actual input/restored hashes, exact bytes, encoder and
decoder receipt references, then independently validate retained signatures,
issuer/owner binding, continuity, freshness and VeriGate disposition. A local
health response or source regression test cannot complete this physical test.
Do not create an administrator account to work around an old frontend-session
contract. Do not remove the server's local, native-Mac or signature checks.
