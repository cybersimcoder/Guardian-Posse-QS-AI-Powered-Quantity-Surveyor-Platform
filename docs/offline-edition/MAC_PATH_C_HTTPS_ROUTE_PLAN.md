# Mac Hub HTTPS `/path-c/receive` route plan — Gate C planning only

**Disposition: NOT_READY — design and rollback specification only. No nginx file, certificate, or Mac service was modified.**

## 1. Observed Mac Hub baseline (preserve intact)

Read-only Mac Hub inspection established:

- `hub-decoder` is live on loopback `127.0.0.1:7341` (`mode: "decoder"`,
  `credentialId: "00919bb6-2785-4635-baaf-6293486d63e6"`, public fingerprint
  `a748a2f809066089b259a42a8777dce2eeb51987ab72beedb4049bf291ca2cfe`).
- `hub-encoder` is live on loopback `127.0.0.1:7340` (`mode: "encoder"`).
- Homebrew `nginx` owns `*:8080` (17 configuration files checked under
  `/opt/homebrew/etc/nginx`).
- No `/path-c/receive` route and no `443` or `8443` TLS listener exist yet.

Preserve `127.0.0.1:7340`, `127.0.0.1:7341`, and `*:8080` unchanged. Do **not**
bind `hub-decoder` directly to `0.0.0.0` or add an unencrypted HTTP fallback.

## 2. Isolated TLS proxy design (dedicated port 8443)

Path C (`lib/nucleus-sdk/src/pathCRuntime.ts`) enforces:

- `https:` scheme only (no HTTP fallback);
- exact path `/path-c/receive` (no query string, fragment, or redirects);
- `Authorization: Bearer <NUCLEUS_FIELD_API_TOKEN>` forwarded to `hub-decoder`;
- full TLS certificate validation on Pi 1 (never disable TLS verification).

When exact-target Gate C cutover is separately approved, add a dedicated nginx
server block on TLS port `8443` that exposes **only** `/path-c/receive` to the
approved LAN/management subnet and proxies exclusively to `127.0.0.1:7341`:

```nginx
# Reference template only — do not install without exact-target approval
# and verified TLS certificate/CA trust on Pi 1.
server {
    listen 8443 ssl;
    http2 on;
    server_name <approved-mac-hub-lan-host>;

    ssl_certificate     <approved-private-server-cert.pem>;
    ssl_certificate_key <approved-private-server-key.pem>;
    ssl_protocols       TLSv1.2 TLSv1.3;

    client_max_body_size 12m;

    location = /path-c/receive {
        proxy_pass http://127.0.0.1:7341/path-c/receive;
        proxy_http_version 1.1;
        proxy_redirect off;
        proxy_set_header Host $host;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header Content-Type $http_content_type;
        proxy_read_timeout 35s;
    }

    location / {
        return 404;
    }
}
```

### TLS trust requirement on Pi 1

- Use an owner-approved private CA or internal certificate whose SAN matches
  the exact Mac Hub hostname or IP in Pi 1's `receiverUrl`
  (`https://<approved-mac-hub-lan-host>:8443/path-c/receive`).
- Install only the **public CA certificate** in Pi 1's trust store (or
  `NODE_EXTRA_CA_CERTS` for the encoder service). Never copy the Mac server's
  private TLS key to Pi 1 and never set `NODE_TLS_REJECT_UNAUTHORIZED=0`.

## 3. Backup and rollback boundary (mandatory)

Follow the Mac nginx backup boundary strictly:

1. **Never place backup files inside `/opt/homebrew/etc/nginx` or any included
   directory.** Include globs can match `.backup-*` suffixes and break reload
   or rollback.
2. Create a private backup directory outside nginx includes (for example
   `$HOME/gp-nginx-backups/<timestamp>`, mode `0700`) and copy any existing
   configuration files there before staging changes.
3. Validate the complete effective nginx configuration with
   `/opt/homebrew/opt/nginx/bin/nginx -t` **before** any reload.
4. On any validation failure or unexpected port 8080 impact, remove the new
   staged server file, restore any modified file from the private backup, re-run
   `nginx -t`, and confirm port 8080 plus `127.0.0.1:7340` / `127.0.0.1:7341`
   remain healthy.

## 4. Mac Hub decoder Path C policy boundary

Enabling Path C on `hub-decoder` requires a separate owner-only (`0600`) policy
JSON file (`NUCLEUS_PATH_C_POLICY_FILE`) pinning:

- `owner`: `GUARDIAN POSSE`
- `workspace`: `Pi1-Sovereign`
- `sourceNode`: `pi1-nucleus-encoder`
- `receiverNode`: `hub-decoder`
- `sourcePublicKey`: Pi 1 encoder public Ed25519 PEM (after approved Step 1)
- `receiverPublicKey`: Mac `hub-decoder` public Ed25519 PEM
- `operatorPublicKey`: independent operator public Ed25519 PEM
- `stateDirectory`: dedicated absolute owner-only (`0700`) directory on Mac Hub
- `activeAdmissionHashes`: `[]` until Gate E just-in-time admission (max 5 min)

Keep `hub-decoder`'s existing Keychain credential, codebooks, and historical
receipts unchanged.

## 5. Managed-service promotion after physical acceptance

Physical acceptance used an isolated Path C decoder on `127.0.0.1:7342`
behind the nginx TLS route on `8443`, leaving `hub-decoder` (`7341`),
`hub-encoder` (`7340`) and nginx (`8080`) unchanged. To make that receiver
persistent, use the
[managed-service promotion procedure](../../scripts/offline/nucleus-service-promotion/README.md).
It installs a per-user LaunchAgent for the receiver only, after exact-target
approval, and verifies clean start, restart and rollback while checking that
`8080`, `7340` and `7341` stay unchanged. It does not edit nginx, stop the
isolated process for you, or activate an admission.
