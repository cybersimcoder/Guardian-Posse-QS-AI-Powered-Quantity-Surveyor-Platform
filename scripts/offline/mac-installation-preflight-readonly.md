# Read-only Mac installation preflight

Run the standalone observer on the operator's Apple Silicon Mac, without sudo,
using the existing trusted Node 22+ installation. Its observation deliberately
remains NOT_READY; exit 20 means a report was returned, not installation success.
Exit 21 is a sanitized collector failure. Native observation is still required.

To prepare a self-contained handoff without requiring new Mac helper files:

```sh
node -e 'process.stdout.write(require("./scripts/offline/render-mac-installation-preflight-readonly.cjs").build().command)'
```

Copy the returned entire heredoc into Mac Terminal. The renderer embeds exact
observer bytes and their SHA-256. That checksum is not an independent signature.
It removes NODE_OPTIONS/NODE_PATH from the observer invocation. It never installs
or upgrades Node, pnpm or native tools.

The protected working root is `$HOME/GuardianPosseHub`, not the tool checkout.
The source reference is the independently observed GitHub master commit used
when preparing this handoff. A different installed checkout stays intact:
DIFFERENT_PRESERVE is not an instruction to pull, reset, build or cut over.
The known completed retained stage stays ineligible for rebuild/resume.

Observation scope: native architecture/UID/Node version, owner/type/permission
metadata for fixed existing folders and the private config file, free space,
read-only Git checkout/commit identity, FileVault status, and passive listener metadata
for the separately labeled 8080/18080 profiles. No configuration contents,
credentials, private keys, candidate application code, SQL, HTTP, Pi requests,
package-manager operations, archive bodies or service mutation.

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
