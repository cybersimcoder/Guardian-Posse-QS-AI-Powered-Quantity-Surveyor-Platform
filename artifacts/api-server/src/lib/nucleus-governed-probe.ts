import { GOVERNED_NC2_CODEC_FINGERPRINT } from "./governedNucleusRuntime.js";
import { runNucleusProbeWithProfile } from "./nucleus-probe-core.js";
export { isNucleusProbePayload, NUCLEUS_PROBE_TOOL, NUCLEUS_PROBE_ACTION } from "./nucleus-probe-core.js";

/** Fixed public input only. This adapter cannot ingest CUI, arbitrary text,
 * paths, URLs, commands, field-server destinations or external codebooks. */
export function runNucleusGovernedProbe(payload: unknown) {
  return runNucleusProbeWithProfile(payload, {
    codec: "nucleus-embedded-nc2", version: "2", fingerprint: GOVERNED_NC2_CODEC_FINGERPRINT,
    externalFullModeCodebook: false,
  });
}
