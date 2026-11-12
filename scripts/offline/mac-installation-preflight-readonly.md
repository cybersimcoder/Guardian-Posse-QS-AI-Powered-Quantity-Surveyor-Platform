# Read-only Mac installation preflight

Run the standalone observer on the operator's Apple Silicon Mac, without sudo,
using the existing trusted Node 22+ installation. Its observation deliberately
remains NOT_READY; exit 20 means a report was returned, not installation success.
Exit 21 is a sanitized collector failure. Native observation is still required.

To prepare a self-contained handoff without requiring new Mac helper files:

```sh
node -e 'process.stdout.write(require("./scripts/offline/render-mac-installation-preflight-readonly.cjs").build().command)'
```

For the verified retained candidate, use the bound preparation instead:

```sh
node -e 'const fs=require("node:fs"); const candidateBinding=JSON.parse(fs.readFileSync("generated-artifacts/mac-hub/postbuild-v8Lsk5-completeness-readonly/binding.json","utf8")); process.stdout.write(require("./scripts/offline/render-mac-installation-preflight-readonly.cjs").build({candidateBinding}).command)'
```

These are workspace preparation examples, not commands that need to find helper
files on the Mac. Deliver the rendered HTML supplement using the same binding.
The bound command validates the four fixed metadata files against all four
operator-returned receipt/inventory hashes, checks their stability and then
collects installation metadata. It does not repeat the completed source/output
payload audit. Metadata reads are capped at 96 MiB with a 30-second budget
checked during collection. A changed binding stops before OS probes.

Copy the returned entire heredoc into Mac Terminal. The renderer embeds exact
observer bytes and their SHA-256. That checksum is not an independent signature.
It removes NODE_OPTIONS/NODE_PATH from the observer invocation. It never installs
or upgrades Node, pnpm or native tools.

The protected working root is `$HOME/GuardianPosseHub`, not the tool checkout.
The bound handoff's source reference is the operator's verified candidate,
not live master or installed runtime identity. The unbound observer retains a
historical master reference and must not silently substitute for an approved
candidate handoff. A different installed checkout stays intact:
DIFFERENT_PRESERVE is not an instruction to pull, reset, build or cut over.
The known completed retained stage stays ineligible for rebuild/resume.
The conventional working root is not discovered process identity.

Observation scope: native architecture/UID/Node version, owner/type/permission
metadata for fixed existing folders and the private config file, free space,
read-only Git checkout/commit identity, FileVault status, and passive listener metadata
for the separately labeled 8080/18080 profiles. No configuration contents,
credentials, private keys, candidate application code, SQL, HTTP, Pi requests,
package-manager operations, archive bodies or service mutation.
The two reference ports do not cover all frontend ports or prove availability.
At most five OS subprocesses run, each with a ten-second timeout and 64 KiB
output cap. FileVault, Git and listener commands are observations, not
application startup. Database/recovery state is explicitly unqueried and
unaccepted; the existence of a recovery folder is not a backup or restore test.

The command writes no target files. Git uses optional locks disabled and
fsmonitor/hooks disabled; subprocesses have bounded output/time and a sanitized
environment. Git may read its own metadata/configuration; credential values are
not requested or emitted. Worktree status/diff is deliberately omitted because
repository-defined filters can execute code. Changed-source and effective ACL
access checks remain unverified. Raw errors/private filenames are not emitted. Symlinked/unsafe
parents are not traversed. Missing/unavailable/foreign-user observations remain
MISSING, UNSAFE or UNKNOWN, never fabricated passes.

Return only final sanitized JSON. This does not inspect all source/output
payloads, certify a listener's binary, establish the configured port, approve
recovery, verify signing, or prove native workflows, governance or Pi identity.
Those gates and explicit installation authority remain separate.

The prepared current-candidate HTML is
`generated-artifacts/mac-hub/install-preflight-v8Lsk5/installation-preflight.html`.
The focused installation-preflight, postbuild and release-gate checks passed
43 tests, including bound self-contained delivery through read-only descriptors,
unchanged metadata/private-config sentinels, checksum/tampered-receipt refusal,
candidate-reference selection and actual unsupported-host shell refusal.
These are source/fixture checks, not execution on the operator's Mac.
