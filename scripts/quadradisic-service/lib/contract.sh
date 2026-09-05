#!/usr/bin/env bash
qgx_die(){ printf 'quadradisic-service: ERROR: %s\n' "$*" >&2; exit 1; }
qgx_init(){
  QGX_PORT="${QGX_PORT:-8091}"
  case "$QGX_PORT" in *[!0-9]*|'') qgx_die "QGX_PORT must be numeric";; esac
  [ "$QGX_PORT" -gt 0 ] && [ "$QGX_PORT" -lt 65536 ] || qgx_die "QGX_PORT must be 1..65535"
  QGX_ROOT="${QGX_SERVICE_ROOT:-/}"
  QGX_CONFIG="${QGX_ROOT%/}/etc/quadradisic-governor"
  QGX_LOG="${QGX_ROOT%/}/var/log/quadradisic-governor"
  QGX_INSTALL="${QGX_INSTALL_DIR:-${QGX_ROOT%/}/opt/quadradisic-governor/current}"
  QGX_EXEC="${QGX_EXECUTABLE:-$QGX_INSTALL/runtime/run-api.sh}"
  QGX_UNIT="${QGX_ROOT%/}/etc/systemd/system/quadradisic-governor.service"
}
qgx_status(){
  local process=false governance=false
  curl -fsS --connect-timeout 2 --max-time 4 "http://127.0.0.1:${QGX_PORT}/health" >/dev/null 2>&1 && process=true
  if [ -n "${QGX_OPERATOR_TOKEN:-}" ]; then
    curl -fsS --connect-timeout 2 --max-time 6 -H "Authorization: Bearer ${QGX_OPERATOR_TOKEN}" \
      "http://127.0.0.1:${QGX_PORT}/api/quadradisic/readiness" | grep -q '"ready":true' && governance=true
  fi
  printf '{"service":"quadradisic-governor","processReady":%s,"governanceReady":%s,"ready":%s}\n' \
    "$process" "$governance" "$([ "$process" = true ] && [ "$governance" = true ] && printf true || printf false)"
  [ "$process" = true ] && [ "$governance" = true ]
}