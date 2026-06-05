---
name: Enclave egress-guard arg parsing
description: Two non-obvious Node argument-shape traps that silently defeat a net/tls/dns egress allowlist guard.
---

# Egress-guard host extraction traps

When monkey-patching `net.Socket.prototype.connect` / `tls.connect` to enforce an
egress allowlist, the host can hide in argument shapes that a naive parser
mis-reads as `localhost` and **silently allows** — turning a "default-deny" guard
into a bypass. Two traps, both found the hard way:

1. **`net.connect()` / `net.createConnection()` pre-normalize their args** into a
   single array `[options, cb]` before calling `Socket.prototype.connect`. So in
   the patched `connect`, `args[0]` is that array, not the options object — you
   must unwrap `Array.isArray(args[0]) ? args[0][0] : args[0]` before reading
   `.host`.
2. **The `(port, options)` overload** — `tls.connect(443, { host })` and
   `net.connect(443, { host })` — puts the host in the *second* arg as an object.
   A parser that only treats `args[1]` as a host when it's a **string** defaults
   to localhost and allows the external connection. Inspect `args[1]` when it's an
   object too (`.host ?? .hostname`, honor `.path` as IPC).

**Why:** both produce a guard that passes its happy-path tests yet leaks egress.
The architect review caught the TLS one; the net-array one caused the raw-TCP
proof test to not throw.

**How to apply:** any change to `extractHostPort` in
`artifacts/api-server/src/enclave/egressGuard.ts` must keep regression tests for
`net.connect(port,host)`, `tls.connect(port,host)`, `tls.connect(port,{host})`,
`tls.connect({port,host})`, and `dns.lookup`/`dns.promises.lookup` deny+allow.
Claiming "net/tls/dns/fetch tested" requires a test per surface, not just fetch.
