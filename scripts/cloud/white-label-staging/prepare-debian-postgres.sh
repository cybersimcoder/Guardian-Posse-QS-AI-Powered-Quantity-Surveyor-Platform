#!/usr/bin/env bash
# Connected Cloud Shell only. Downloads into a private directory, never installs.
set -euo pipefail
umask 077
[[ $# == 3 && -s "$1" && -s "$2" && ! -e "$3" && ! -L "$3" ]] ||
  { echo 'Usage: prepare-debian-postgres.sh guest-dpkg-status guest-debian-keyring.gpg new-output-directory' >&2; exit 2; }
status=$(realpath "$1")
keyring=$(realpath "$2")
out=$(realpath -m "$3")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{lists/partial,cache/archives/partial,etc/apt.conf.d}
cp "$status" "$work/status"
cp "$keyring" "$work/debian-keyring.gpg"
cat >"$work/etc/sources.list" <<EOF
deb [arch=amd64 signed-by=$work/debian-keyring.gpg] https://deb.debian.org/debian bookworm main
deb [arch=amd64 signed-by=$work/debian-keyring.gpg] https://deb.debian.org/debian bookworm-updates main
deb [arch=amd64 signed-by=$work/debian-keyring.gpg] https://deb.debian.org/debian-security bookworm-security main
EOF
cat >"$work/apt.conf" <<EOF
APT::Architecture "amd64";
APT::Architectures { "amd64"; };
APT::Sandbox::User "$(id -un)";
Dir::Etc "$work/etc";
Dir::Etc::sourcelist "sources.list";
Dir::Etc::sourceparts "-";
Dir::State "$work";
Dir::State::status "$work/status";
Dir::State::Lists "$work/lists";
Dir::Cache "$work/cache";
Dir::Cache::Archives "$work/cache/archives";
Debug::NoLocking "true";
APT::Update::Error-Mode "any";
Acquire::Languages "none";
EOF
export APT_CONFIG="$work/apt.conf"
apt-get update
apt-get --yes --no-install-recommends --no-remove --download-only install postgresql-15 postgresql-client-15
shopt -s nullglob
packages=("$work/cache/archives/"*.deb)
(( ${#packages[@]} > 0 )) || { echo 'No prerequisite packages were downloaded.' >&2; exit 1; }
mkdir "$out"
cp -- "${packages[@]}" "$out/"
(cd "$out"; sha256sum -- *.deb > SHA256SUMS)
printf 'DEBIAN_POSTGRES_PACKAGE_SET_READY: %s package files\n' "${#packages[@]}"
