#!/usr/bin/env bash
set -u

usage() {
  cat <<'EOF'
Verify an issued CUI enclave mTLS certificate set before activation.

Usage:
  bash scripts/cui-pki-verify.sh \
    --server-host enclave.example.gov \
    --server-cert /secure/enclave-server.crt \
    --server-key /secure/enclave-server.key \
    --client-ca /secure/client-ca.crt \
    --client-cert /secure/operator.crt \
    --client-key /secure/operator.key
EOF
}

server_host=""; server_cert=""; server_key=""; client_ca=""; client_cert=""; client_key=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-host) server_host="${2:-}"; shift 2 ;;
    --server-cert) server_cert="${2:-}"; shift 2 ;;
    --server-key) server_key="${2:-}"; shift 2 ;;
    --client-ca) client_ca="${2:-}"; shift 2 ;;
    --client-cert) client_cert="${2:-}"; shift 2 ;;
    --client-key) client_key="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

for value in "$server_host" "$server_cert" "$server_key" "$client_ca" "$client_cert" "$client_key"; do
  if [[ -z "$value" ]]; then usage >&2; exit 2; fi
done
for file in "$server_cert" "$server_key" "$client_ca" "$client_cert" "$client_key"; do
  if [[ ! -r "$file" ]]; then echo "Unreadable PKI file: $file" >&2; exit 3; fi
done

server_cert_pub="$(openssl x509 -in "$server_cert" -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256)"
server_key_pub="$(openssl pkey -in "$server_key" -pubout -outform DER | openssl dgst -sha256)"
client_cert_pub="$(openssl x509 -in "$client_cert" -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256)"
client_key_pub="$(openssl pkey -in "$client_key" -pubout -outform DER | openssl dgst -sha256)"

[[ "$server_cert_pub" == "$server_key_pub" ]] || { echo "Server certificate does not match server key." >&2; exit 4; }
[[ "$client_cert_pub" == "$client_key_pub" ]] || { echo "Client certificate does not match client key." >&2; exit 4; }

openssl x509 -in "$server_cert" -checkhost "$server_host" -noout >/dev/null ||
  { echo "Server certificate SAN does not match $server_host." >&2; exit 5; }
openssl x509 -in "$server_cert" -checkend 2592000 -noout >/dev/null ||
  { echo "Server certificate expires in less than 30 days." >&2; exit 6; }
openssl x509 -in "$client_cert" -checkend 2592000 -noout >/dev/null ||
  { echo "Client certificate expires in less than 30 days." >&2; exit 6; }
openssl verify -purpose sslclient -CAfile "$client_ca" "$client_cert" >/dev/null ||
  { echo "Client certificate does not verify against the client CA for sslclient." >&2; exit 7; }

openssl x509 -in "$server_cert" -text -noout | grep -q "TLS Web Server Authentication" ||
  { echo "Server certificate is missing serverAuth EKU." >&2; exit 8; }
openssl x509 -in "$client_cert" -text -noout | grep -q "TLS Web Client Authentication" ||
  { echo "Client certificate is missing clientAuth EKU." >&2; exit 8; }

echo "PASS: certificate/key pairs match"
echo "PASS: server SAN matches $server_host"
echo "PASS: certificates remain valid for at least 30 days"
echo "PASS: client certificate chains to the configured client CA"
echo "PASS: serverAuth and clientAuth EKUs are present"