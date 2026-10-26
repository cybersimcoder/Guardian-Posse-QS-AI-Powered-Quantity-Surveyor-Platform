# CMMC Level 2: Zo review and local SpiderClaw documentation

## Where to work

AI Governance Evidence is the CMMC system of record. Open its Evidence
Collection Center → **CMMC Documents**, or its Report Studio.
Guardian QS's Evidence Collection Center links to this owner workspace rather
than implementing a second CMMC store.

Compilation and packet preparation require the verified local Hub installation-
operator session. Cloud sessions cannot create evidence about a physical Hub.
The cloud view explains this restriction instead of pretending to run locally.

## Operator workflow

1. Select existing, retained evidence owned by the current Hub operator.
   Project visibility alone does not transfer artifact ownership.
2. Supply the real organization, system, boundary and handling classification.
3. Link an owner-authored implementation narrative to at least one selected
   artifact's accepted, reviewed CMMC mapping. Use the actual catalog ID,
   such as `AC.L1-3.1.1`; Level 2 includes the Level 1 requirements.
4. Optionally prepare a Zo review packet. Preparation sends nothing. Review the
   projection before explicitly downloading it. The file contains `packet` and
   `packetSha256`, with evidence hashes and practice IDs but not evidence bytes,
   filenames, source paths, organization names or implementation narratives.
5. Transfer only that approved file to Zo using the authorized process.
   A truly air-gapped Hub cannot have a simultaneous live cloud connection.
   Zo returns JSON:

   ```json
   {
     "packetSha256": "<the exact prepared packet digest>",
     "recommendations": [
       {"controlId": "AC.L1-3.1.1", "text": "<draft question or suggestion>"}
     ]
   }
   ```

   Import the return into the local form. It is operator-imported drafting
   assistance, not provider-authenticated evidence or authority. The server
   rechecks the packet against the current owner, selected artifact hashes and
   mapping review bindings. Changed evidence requires a fresh packet.
6. If actual deficiencies are known, enter each finding, corrective action,
   responsible owner, target date and its reviewed evidence mapping. Explicitly
   attest that the findings were reviewed. Missing assessments are not findings.
7. Compile and save. SSP and POA&M workspaces plus immutable first revisions
   commit together. Each retains the same exact-byte evidence index. A save
   failure rolls back the whole package.
8. Reopen the package through CMMC Documents. Download the readable SSP/POA&M
   HTML and the evidence-index JSON. Exports verify the stored revision hashes
   before returning bytes; HTML can also be printed to PDF by the operator.
   Compiled packages are read-only in the generic report editor. To change
   inputs, create a new package; existing documents/history are not overwritten.
   Existing human review controls remain separate.

## Evidence and authority limits

- The baseline remains 110 requirements in 14 families, NIST SP 800-171 Rev. 2.
- All requirements remain `NOT_ASSESSED` in these documentation drafts.
  Evidence mapping, authored prose and generated documents never establish MET.
- The compiler indexes retained source records and their recorded hashes; it
  does **not** re-read source artifact bytes, verify signatures or establish
  physical source custody. Source-file access/verification remains separate.
- Confirmed POA&M entries are attested by the local installation operator.
  The compiler does not independently establish human identity or an assessor's
  findings. Report approval/certification is never automatic.
- No raw evidence is uploaded, no external model is invoked, and no Zo token or
  device credential is needed by this workflow.
- No new Pi collector role, active scan or remote command authority is granted.
- No automatic deletion or rewrite of existing evidence is performed.
- Source-level and isolated-database tests do not qualify the installed Mac or
  prove that its upstream evidence intake works while disconnected.

## Verification

Backend tests cover owner isolation, packet freshness, rendering/escaping,
missing evidence, attested findings, exact-byte exports and transaction rollback.
The integration test creates a uniquely named disposable PostgreSQL schema,
uses only synthetic records there, and drops it after checking save/list/reload.
It does not insert fixtures into real evidence or report workspaces.

Native acceptance remains an operator-run check: on the selected Hub, save
from real approved evidence, reopen after restarting the Hub, and independently
compare each delivered document/index digest. Do not call the installed workflow
qualified before retaining those observations.
