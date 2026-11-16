// An immutable build choice, not an environment-variable activation switch.
declare const __GP_CLOUD_PILOT__: boolean | undefined;

export const CLOUD_PILOT_BUILD =
  typeof __GP_CLOUD_PILOT__ !== "undefined" && __GP_CLOUD_PILOT__ === true;

export function automaticBootPolicy() {
  return {
    schema: "gp.cloud-boot-policy.v1",
    cloudPilotBuild: CLOUD_PILOT_BUILD,
    automaticStartupTasksAllowed: !CLOUD_PILOT_BUILD,
    governedTrainingWorkerAllowed: !CLOUD_PILOT_BUILD,
    mutableRuntimeRelayAllowed: !CLOUD_PILOT_BUILD,
    runtimeOverride: false,
    allImportEffectsQualified: false,
  } as const;
}

export function runAutomaticBootWork(
  startup: () => void,
  training: () => void,
  trainingRequested: boolean,
): void {
  if (CLOUD_PILOT_BUILD) {
    console.log("[boot] cloud pilot: automatic schema/seeds, schedulers and training worker are disabled");
    return;
  }
  startup();
  if (trainingRequested) training();
}
