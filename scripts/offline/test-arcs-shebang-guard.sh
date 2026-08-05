#!/usr/bin/env bash
# ============================================================================
#  Guard test: every ARCS certify-script curl DOWNLOAD in kojie-hub.ts
#              includes the shebang guard (head -1 ... | grep -q '^#!')
#              before the downloaded script is executed.
#
#  PURPOSE
#  -------
#  When a Pi downloads the ARCS certification script from the hub and the hub
#  returns an HTML error page instead of a real script, the installer must NOT
#  execute that HTML as a shell script.  The canonical guard is:
#
#    head -1 "$GP_ARC_TMP" | grep -q '^#!'
#
#  embedded in the same curl condition line.  This test reads the raw
#  TypeScript source and asserts that every line that performs an actual
#  certify-script curl download (identifiable by having both -o and
#  certify-script on the same line) ALSO contains the shebang guard.
#
#  Advisory echo/warn lines that mention the URL but don't download are
#  intentionally excluded.
#
#  TESTS
#  -----
#  T1  (source scan)   Every certify-script curl download line has the
#                      shebang guard on the same line.
#  T2  (count guard)   The number of shebang-guard download lines equals the
#                      number of certify-script download lines (1:1 ratio).
#  T3  (mock HTML)     An ARCS block fixture with a curl stub that writes
#                      "<!DOCTYPE html>..." exits 0, does not execute the HTML
#                      content (guard fires and branches to the error path),
#                      and leaves no /tmp/arcs-*.sh residue.
#
#  Usage:
#    bash scripts/offline/test-arcs-shebang-guard.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
# ============================================================================
set -euo pipefail

PASS=0; FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_eq() {
  local got="$1" want="$2" label="$3"
  if [ "$got" = "$want" ]; then
    pass "$label"
  else
    fail "$label"
    printf '       want: %s\n' "$want" >&2
    printf '       got : %s\n' "$got"  >&2
  fi
}

assert_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected substring: %s\n' "$pattern" >&2
    printf '       actual output:\n' >&2
    printf '%s\n' "$text" | sed 's/^/         /' >&2
  fi
}

TS_SOURCE="artifacts/api-server/src/routes/kojie-hub.ts"

if [ ! -f "$TS_SOURCE" ]; then
  printf ' FAIL Source file not found: %s\n' "$TS_SOURCE" >&2
  exit 1
fi

# ── Pattern that identifies a real ARCS certify-script download curl line ────
#
# Advisory echo/warn lines look like:
#   echo "... curl -fsSL '.../certify-script' | bash ..."
#   warn "... curl -fsSL '.../certify-script' | sudo bash"
#
# Real download lines look like:
#   if curl -fsSL ... ".../certify-script" -o "$GP_ARC_TMP" ...
#
# Discriminator: real download lines contain "-o " (output file flag) AND
# "certify-script" but do NOT start with whitespace+echo or whitespace+warn.
# We use the "-o " filter as the primary discriminator.

# ============================================================================
# T1: Every certify-script curl DOWNLOAD line has the shebang guard
# ============================================================================
printf '\n--- T1: Shebang guard present on every certify-script download line ---\n'

# Select only real download lines: contain both "certify-script" and "-o "
# (the output-file flag that distinguishes downloads from echo/warn mentions)
DOWNLOAD_LINES="$(grep -n 'certify-script' "$TS_SOURCE" | grep -F -- '-o ' || true)"

if [ -z "$DOWNLOAD_LINES" ]; then
  fail "T1: no certify-script download lines found in $TS_SOURCE — is the file correct?"
else
  DOWNLOAD_COUNT=0
  while IFS= read -r LINE; do
    LINENUM="${LINE%%:*}"
    LINECONTENT="${LINE#*:}"
    DOWNLOAD_COUNT=$((DOWNLOAD_COUNT+1))
    # The guard: head -1 ... | grep -q '^#!'  must appear on the same line
    if printf '%s\n' "$LINECONTENT" | grep -qF -- "head -1" && \
       printf '%s\n' "$LINECONTENT" | grep -q -- "grep -q '\^#!'"; then
      pass "T1: line $LINENUM — certify-script download has shebang guard"
    else
      fail "T1: line $LINENUM — certify-script download is MISSING the shebang guard"
      printf '       line (truncated): %.180s\n' "$LINECONTENT" >&2
    fi
  done <<< "$DOWNLOAD_LINES"
  printf '  (scanned %d download line(s))\n' "$DOWNLOAD_COUNT"
fi

# ============================================================================
# T2: Count of certify-script downloads == count with shebang guard (1:1)
# ============================================================================
printf '\n--- T2: Every download line has a matching shebang guard (1:1 ratio) ---\n'

CURL_DOWNLOAD_COUNT="$(grep -c 'certify-script' "$TS_SOURCE" | xargs)" 2>/dev/null || true
# Re-count download-only lines (with -o flag)
CURL_REAL_COUNT="$(grep 'certify-script' "$TS_SOURCE" | grep -cF -- '-o ' || true)"
# Count download lines that ALSO have the shebang guard
GUARDED_COUNT="$(grep 'certify-script' "$TS_SOURCE" | grep -F -- '-o ' | grep -c "grep -q '\^#!'" || true)"

printf '  certify-script download lines (with -o): %d\n' "$CURL_REAL_COUNT"
printf '  download lines with shebang guard       : %d\n' "$GUARDED_COUNT"

assert_eq "$GUARDED_COUNT" "$CURL_REAL_COUNT" \
  "T2: all ${CURL_REAL_COUNT} certify-script download line(s) have a shebang guard"

# ============================================================================
# T3: Mock HTML server — guard rejects HTML content, block exits 0
#
#  We run a self-contained ARCS block fixture that mirrors the canonical
#  pattern in kojie-hub.ts.  A mock curl stub copies an HTML file into the
#  tmp location; the shebang guard detects the missing '#!' on line 1 and
#  branches to the error path without executing the HTML.  We verify:
#    a) exit code is 0 (installer continues, guard is non-fatal)
#    b) the error message is printed
#    c) no /tmp/arcs-*.sh residue is left behind
# ============================================================================
printf '\n--- T3: Mock HTML server — guard rejects HTML, installer exits 0 ---\n'

_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"; rm -f /tmp/arcs-*.sh 2>/dev/null || true' EXIT

MOCK_BIN="$_TMPDIR/bin"
mkdir -p "$MOCK_BIN"

# ── HTML response file (what a misconfigured server might return) ──────────
HTML_RESPONSE="$_TMPDIR/html-response.html"
cat > "$HTML_RESPONSE" <<'HTML'
<!DOCTYPE html>
<html><head><title>503 Service Unavailable</title></head>
<body><h1>Service Unavailable</h1></body>
</html>
HTML

# ── mock curl: writes the HTML response to the -o target, exits 0 ─────────
# (curl exit 0 = "download succeeded" — the guard must still check content)
cat > "$MOCK_BIN/curl" <<STUB
#!/bin/sh
_OUT=""
while [ \$# -gt 0 ]; do
  case "\$1" in
    -o) _OUT="\$2"; shift 2 ;;
    *)  shift ;;
  esac
done
if [ -n "\$_OUT" ]; then
  cp "${HTML_RESPONSE}" "\$_OUT"
fi
exit 0
STUB
chmod +x "$MOCK_BIN/curl"

# ── mock systemctl / tee / node — suppress side-effects ───────────────────
for _cmd in systemctl node; do
  printf '#!/bin/sh\nexit 0\n' > "$MOCK_BIN/$_cmd"
  chmod +x "$MOCK_BIN/$_cmd"
done
cat > "$MOCK_BIN/tee" <<'STUB'
#!/bin/sh
dest="${@: -1}"
case "$dest" in
  /etc/systemd/*) cat > /dev/null ;;
  *)              exec /usr/bin/tee "$@" ;;
esac
STUB
chmod +x "$MOCK_BIN/tee"

export PATH="$MOCK_BIN:$PATH"

# ── The ARCS block fixture (canonical pattern extracted from kojie-hub.ts) ─
ARCS_FIXTURE="$_TMPDIR/arcs-block.sh"
cat > "$ARCS_FIXTURE" <<'FIXTURE'
#!/bin/sh
# Simulate the heartbeat returning 200 so we proceed to the download path.
_ARCS_HB="200"
GP_BASE="http://mock.local"

if [ "$_ARCS_HB" = "200" ]; then
  GP_ARC_TMP=$(mktemp /tmp/arcs-XXXXXX.sh)
  if curl -fsSL --max-time 15 "${GP_BASE}/api-server/api/arc/certify-script" \
       -o "$GP_ARC_TMP" 2>/dev/null \
      && [ -s "$GP_ARC_TMP" ] \
      && head -1 "$GP_ARC_TMP" | grep -q '^#!'; then
    chmod +x "$GP_ARC_TMP"
    bash "$GP_ARC_TMP" --hub-url "${GP_BASE}/api-server" --node-domain "test-pi" 2>&1 | tail -6 || true
    rm -f "$GP_ARC_TMP"
    echo "  ARCS receipt issued"
  else
    rm -f "$GP_ARC_TMP" 2>/dev/null || true
    echo "  ARCS script download failed — shebang guard rejected the response"
  fi
else
  echo "  Hub unreachable — ARCS certification skipped"
fi
exit 0
FIXTURE

_output="" _rc=0
_output="$(sh "$ARCS_FIXTURE" 2>&1)" || _rc=$?

assert_eq "$_rc" "0" \
  "T3: ARCS block exits 0 when server returns HTML (guard is non-fatal)"

assert_contains "$_output" "shebang guard rejected" \
  "T3: guard error message printed when server returns HTML"

# Verify no /tmp/arcs-*.sh residue leaked
_residue="$(ls /tmp/arcs-*.sh 2>/dev/null || true)"
if [ -z "$_residue" ]; then
  pass "T3: no /tmp/arcs-*.sh tmp file leaked after guard rejection"
else
  fail "T3: /tmp/arcs-*.sh residue found after guard rejection: $_residue"
  rm -f /tmp/arcs-*.sh
fi

# ============================================================================
# Summary
# ============================================================================
echo ""
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
