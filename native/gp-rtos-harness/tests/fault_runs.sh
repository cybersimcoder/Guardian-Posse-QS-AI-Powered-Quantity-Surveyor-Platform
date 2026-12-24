#!/bin/sh
# End-to-end fault runs under the FreeRTOS POSIX port. Usage: fault_runs.sh BINARY
bin=$1
export ASAN_OPTIONS=detect_leaks=0
key=0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20
out=$(mktemp) || exit 1
trap 'rm -f "$out"' EXIT
failures=0

check() { # name expected-exit sealed(yes|no) env...
    name=$1; want=$2; sealed=$3; shift 3
    env -u GP_CRTA_HMAC_KEY_HEX -u GP_CRTA_ALLOW_DEMO_KEY -u GP_FAULT "$@" "$bin" >"$out" 2>/dev/null
    got=$?
    ok=1
    [ "$got" -eq "$want" ] || ok=0
    if [ "$sealed" = yes ]; then
        grep -Eq '"epochSeal" : +\{' "$out" || ok=0
    else
        grep -Eq '"epochSeal" : +\{' "$out" && ok=0
        grep -Eq '"sovereigntyDeclaration" : +\{' "$out" && ok=0
    fi
    if [ $ok -eq 1 ]; then echo "  ok   $name"; else echo "  FAIL $name (exit $got)"; failures=1; fi
}

check "clean run is sealed"          0 yes GP_CRTA_HMAC_KEY_HEX=$key
check "explicit demo key runs"       0 yes GP_CRTA_ALLOW_DEMO_KEY=1
check "missing key refuses"          3 no
check "short key refuses"            3 no  GP_CRTA_HMAC_KEY_HEX=abcd
check "bad key beats demo switch"    3 no  GP_CRTA_HMAC_KEY_HEX=zz GP_CRTA_ALLOW_DEMO_KEY=1
for fault in tamper drop overrun roundtrip; do
    check "$fault withholds the seal" 1 no GP_CRTA_HMAC_KEY_HEX=$key GP_FAULT=$fault
done
exit $failures
