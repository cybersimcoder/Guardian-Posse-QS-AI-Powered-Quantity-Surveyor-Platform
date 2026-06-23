---
name: Verifier signing-message shared lib
description: Single home for the offline-verifier-hashes signed-message format shared by server + browser.
---
The canonical message that gets ed25519-signed over the offline-verifier sha256
hash list (buildVerifierHashesSigningMessage, VerifierHashEntry,
VERIFIER_SIGNATURE_ALGORITHM, VERIFIER_SIGNING_MESSAGE_SPEC) lives ONLY in the
pure workspace lib `@workspace/verifier-signing` (lib/verifier-signing).

**Why:** it was duplicated in the api-server service and the verified-legal-ai
browser lib; two copies of a security-critical wire format can drift, making an
honest signature look forged (or hiding a real one). The lib is intentionally
crypto-free / I/O-free so both Node and the browser bundle can import it.

**How to apply:** any change to the signed bytes goes in the shared lib, never in
a consumer. The server service legalVerifyVerifierSigning.ts re-exports the shared
symbols (so existing importers — gen script, route, bundle, drift test — keep
working) and adds the Node-only verify (node:crypto). The browser
verifierSignature.ts imports the builder and adds Web Crypto verify + committed-key
logic. Both consumers list @workspace/verifier-signing as a workspace dep.
