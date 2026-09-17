# Guardian Posse AI Governor (v1)

This admin-only, authenticated surface is project scoped under
`/api/guardian-governor`. Agents and tools are independently revocable.
Policies are immutable, versioned documents; only one enabled version is used
for deterministic evaluation. Payloads are canonicalized (sorted object keys)
and SHA-256 hashed before proposal, approval, and execution.

Approvals bind the project, agent, tool, action, exact payload hash, policy
version/digest, and a governance receipt. Execution claims a short-lived lease
atomically before calling an adapter, so replay and mutation fail closed.
The only v1 adapters are deterministic validation adapters: `echo.record`
returns the exact supplied payload, and `hash.sha256` hashes a supplied text
string. They do not perform general execution or network/filesystem/shell
side effects.

Receipts are appended to the existing tamper-evident governance stream. Chain
integrity is operational evidence, not independent certification. Evidence
export inherits that limitation. Deployments must provision the tables with
`pnpm --filter @workspace/db run push` (no startup DDL is performed).

Future adapters require an explicit allowlisted implementation, deterministic
input/output contract, resource limits, tests, and a receipt-backed rollback
or failure model; arbitrary shell, network, email, payment, and delete
adapters are out of scope.