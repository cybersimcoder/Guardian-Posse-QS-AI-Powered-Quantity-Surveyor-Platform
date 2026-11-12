---
name: Tailscale policy concurrency
description: Keep provider-side conditional updates when connector ETags are rejected.
---

Never drop the concurrency precondition to make a tailnet policy update succeed.

**Why:** A weak ETag exposed through the connected API was rejected by Tailscale
as an invalid old hash. The documented quoted `ts-default` condition succeeded
for the still-untouched default, without allowing an unconditional replacement.

**How to apply:** Re-read and compare the complete policy with the operator's
approved baseline before any write. Use the provider's documented ETag contract;
do not blindly strip or reinterpret a weak ETag. The quoted `ts-default`
alternative is appropriate only for an untouched default and must remain
provider-enforced. For any other policy, stop if a valid conditional version
cannot be obtained. Preserve unrelated rules, then read back the entire saved
policy and run its tests against the active configuration. Configuration tests
do not establish live packet enforcement, SSH authentication or receipt custody.
