#!/usr/bin/env bash
set -u

usage() {
  cat <<'EOF'
Generate CUI enclave server and browser-client CSRs without creating a CA.

Usage:
  bash scripts/cui-pki-create-csrs.sh \
    --server-host enclave.example.gov \
    --client-name crm-operator-01 \
    [--out /secure/non-repository/path]

The output contains private keys. The script refuses to write beneath the
project workspace. Submit only the .csr files to the approved organizational CA.
EOF
}

server_host=""
client_name=""
out_dir="${HOME}/.local/share/gp-cui-pki/requests/$(date -u +%Y%m%dT%H%M%SZ)"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --server-host) server_host="${2:-}"; shift 2 ;;
    --client-name) client_name="${2:-}"; shift 2 ;;
    --out) out_dir="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ ! "$server_host" =~ ^[A-Za-z0-9.-]+$ ]] || [[ "$server_host" != *.* ]]; then
  echo "A valid DNS hostname is required for --server-host." >&2
  exit 2
fi
if [[ ! "$client_name" =~ ^[A-Za-z0-9._-]{3,64}$ ]]; then
  echo "--client-name must be 3-64 letters, digits, dots, underscores, or hyphens." >&2
  exit 2
fi

workspace="$(pwd -P)"
mkdir -p "$out_dir"
out_dir="$(cd "$out_dir" && pwd -P)"
case "$out_dir/" in
  "$workspace/"*) echo "Refusing to write private keys inside the project workspace." >&2; exit 3 ;;
esac

umask 077
server_key="$out_dir/enclave-server.key"
server_csr="$out_dir/enclave-server.csr"
client_key="$out_dir/${client_name}.key"
client_csr="$out_dir/${client_name}.csr"

openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-384 -out "$server_key"
openssl req -new -sha384 -key "$server_key" -out "$server_csr" \
  -subj "/CN=${server_host}/O=Guardian Posse/OU=CUI Enclave" \
  -addext "subjectAltName=DNS:${server_host}" \
  -addext "keyUsage=critical,digitalSignature,keyAgreement" \
  -addext "extendedKeyUsage=serverAuth"

openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-384 -out "$client_key"
openssl req -new -sha384 -key "$client_key" -out "$client_csr" \
  -subj "/CN=${client_name}/O=Guardian Posse/OU=Authorized CUI Operators" \
  -addext "keyUsage=critical,digitalSignature,keyAgreement" \
  -addext "extendedKeyUsage=clientAuth"

chmod 600 "$server_key" "$client_key" "$server_csr" "$client_csr"
printf 'Created private keys and CSRs in: %s\n' "$out_dir"
printf 'Submit these CSRs to the approved CA:\n  %s\n  %s\n' "$server_csr" "$client_csr"
printf 'Do not upload or commit these private keys:\n  %s\n  %s\n' "$server_key" "$client_key"