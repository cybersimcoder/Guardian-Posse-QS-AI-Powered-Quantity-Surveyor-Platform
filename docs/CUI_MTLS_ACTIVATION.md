# Secure Messaging Enclave mTLS activation

The CRM may send CUI only to the standalone zero-egress enclave. It must not
proxy plaintext through the general API server.

## 1. Request certificates from the approved CA

Run the CSR helper on the approved issuance workstation, not in the project
repository:

```bash
bash scripts/cui-pki-create-csrs.sh \
  --server-host enclave.example.gov \
  --client-name crm-operator-01
```

Submit the two `.csr` files to the organizational CA. Request:

- Server certificate: exact DNS SAN for the enclave hostname and `serverAuth`.
- Operator certificate: `clientAuth`, individual identity, expiration, and a
  documented revocation process.
- A dedicated client CA or issuing intermediate accepted only for authorized
  enclave operators.

The script deliberately does not create or self-sign a CA.

## 2. Verify the issued set

```bash
bash scripts/cui-pki-verify.sh \
  --server-host enclave.example.gov \
  --server-cert /secure/enclave-server.crt \
  --server-key /secure/enclave-server.key \
  --client-ca /secure/client-ca.crt \
  --client-cert /secure/operator.crt \
  --client-key /secure/operator.key
```

Do not continue unless every check passes.

## 3. Configure enclave secrets

Store PEM values in the deployment secret store; never commit them:

- `CUI_TLS_CERT_PEM` — issued enclave server certificate and required chain.
- `CUI_TLS_KEY_PEM` — matching enclave server private key.
- `CUI_TLS_CLIENT_CA_PEM` — client CA/intermediate used to verify operators.

File-path configuration remains supported with `CUI_TLS_CERT_PATH`,
`CUI_TLS_KEY_PATH`, and `CUI_TLS_CLIENT_CA_PATH`. Use one mode only.

Also configure:

- `CUI_UI_ORIGINS=https://<exact-crm-origin>` — no wildcard or URL path.
- `ENCLAVE_OFFLINE=1`.
- `CUI_ENCLAVE_STATE_DIR` on encrypted, persistent enclave-local storage.
- The same `SESSION_SECRET` authority used to issue the CRM session JWT.

For a validated deployment requiring FIPS mode, set `CUI_REQUIRE_FIPS=true`
only when the deployed Node/OpenSSL runtime is actually operating in that mode.
The process fails closed if the requirement is asserted but inactive.

## 4. Configure the CRM build

Set:

```text
VITE_CUI_ENCLAVE_BASE_URL=https://enclave.example.gov/api
```

This is a public endpoint location, not a secret. Rebuild the CRM after setting
it because Vite embeds public variables at build time.

## 5. Enroll browser operators

Import each issued client certificate and private key into the managed browser
or OS certificate store. Use device management to control exportability,
expiration, and revocation. Shared client certificates are not acceptable.

## 6. Acceptance gate

1. The enclave posture reports zero-egress enforcement installed.
2. CRM status reports direct mTLS configured and client certificate verified.
3. An authenticated operator stores a bounded test document.
4. CRM receives metadata and a receipt, never plaintext.
5. A different authorized reviewer accepts the local non-certifying mapping.
6. The document is sealed and queued to a registered recipient.
7. The recipient retrieves and acknowledges with its registered mTLS identity.
8. Revoked, expired, anonymous, cross-tenant, and certificate-mismatch attempts
   fail closed and produce no plaintext response.