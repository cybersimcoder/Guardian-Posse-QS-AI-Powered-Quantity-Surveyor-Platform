import { PI_DESKTOP_ICON, PI_DESKTOP_PYTHON } from "./piDesktopAssets.generated.js";

/** Presentation-only shortcuts; never claim a GUI for an agent-only profile. */
export function attachPiDesktopInstaller(script: string, target: string): string {
  if (["pentest-linux", "pentest-mac", "mac-wifi-defense", "mac-hub", "mac-mini-edge"].includes(target)) {
    return script;
  }
  const role = target === "pi1" ? "pi1"
    : ["pi2", "pentest-pi", "pentest-pi-elite"].includes(target) ? "pi2" : "generic";
  // These are actual GUI listeners installed by these profiles. Other profiles
  // accept an approved address at install time; their telemetry API is not a GUI.
  const defaultUrl = target === "pi1" ? "http://127.0.0.1/"
    : target === "ghn-home-network" ? "http://127.0.0.1:9090/" : "";
  return `${script}
# Desktop shortcut is part of this installation (not a post-install command).
(
set -eu
_gp_desktop_stage="$(mktemp -d)"
trap 'rm -rf "$_gp_desktop_stage"' EXIT
cat > "$_gp_desktop_stage/install-pi-desktop-launcher.py" <<'GP_PI_DESKTOP_PY'
${PI_DESKTOP_PYTHON}
GP_PI_DESKTOP_PY
cat > "$_gp_desktop_stage/guardian-posse-pi-launcher.svg" <<'GP_PI_DESKTOP_SVG'
${PI_DESKTOP_ICON}
GP_PI_DESKTOP_SVG
python3 "$_gp_desktop_stage/install-pi-desktop-launcher.py" install-auto --role ${role} --url "\${GP_DESKTOP_APP_URL:-${defaultUrl}}" \\
  --evidence-dir "\${GP_DESKTOP_EVIDENCE_DIR:-$HOME/.local/state/guardian-posse/pi-desktop-outcomes}"
)
`;
}
