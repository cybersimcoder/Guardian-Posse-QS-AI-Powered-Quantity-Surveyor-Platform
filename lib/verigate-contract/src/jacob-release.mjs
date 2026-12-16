/** Source contract only. Neither version labels nor this evaluator grant authority. */
export function validateJacobRelease(contract) {
  const fail = reason => { throw new Error(`Invalid Jacob release: ${reason}`); };
  if (!contract || contract.schema !== "gp.jacob.release.v1" ||
      contract.protocolVersion !== 1 || contract.qualification !== "candidate" ||
      contract.entryPath !== "/jacob" ||
      contract.bundleId !== "works.kojie.guardian-posse-offline") fail("unsupported identity or schema");
  const version = value => typeof value === "string" && /^[a-z0-9][a-z0-9.-]{0,99}$/.test(value);
  if (!version(contract.releaseId) || !version(contract.desktopRelease)) fail("release identifier");
  if (contract.desktopRelease === "hub-shell-1.1.0" || contract.desktopDelivery) {
    const d = contract.desktopDelivery, agent = d?.nativeAgent;
    if (d?.version !== "1.1.0" || d.mode !== "full-application" ||
        JSON.stringify(d.platforms) !== JSON.stringify(["darwin-arm64", "win32-x64"]) ||
        agent?.version !== "0.1.0" || agent.bundleId !== "com.guardianposse.lsoa" ||
        agent.manifest !== "desktop/jacob-native-agent/payload.json" ||
        agent.activation !== "explicit-native-menu" ||
        agent.isolation !== "separate-electron-process") fail("full desktop delivery");
  }
  if (!Array.isArray(contract.components) || !contract.components.length ||
      contract.components.length > 100) fail("component inventory");
  const ids = new Set();
  const kinds = new Set(["native-app", "installer", "web-assets", "service", "library",
    "native-helper", "device-agent", "external-prerequisite", "release-evidence"]);
  for (const item of contract.components) {
    if (!item || !version(item.id) || ids.has(item.id) || !kinds.has(item.kind) ||
        typeof item.signing !== "string" || !item.signing.trim() ||
        typeof item.delivery !== "string" || !item.delivery.trim()) fail("component fields or duplicate");
    ids.add(item.id);
  }
  for (const id of ["hub-shell", "hub-installer", "api-server", "jacob-native", "payload-manifest"]) {
    if (!ids.has(id)) fail(`missing ${id}`);
  }
  if (contract.frontendDelivery) {
    const d = contract.frontendDelivery;
    const expected = contract.components.filter(x => x.kind === "web-assets" && x.id !== "guardian-qs").map(x => x.id).sort();
    if (d.mode !== "single-frontend" || d.id !== "guardian-qs" ||
        d.output !== "artifacts/guardian-qs/dist/public" || !Array.isArray(d.moduleIds) ||
        JSON.stringify([...d.moduleIds].sort()) !== JSON.stringify(expected)) fail("frontend delivery");
  }
  if (!Array.isArray(contract.compatibility) || contract.compatibility.length > 100) fail("compatibility inventory");
  const pairs = new Set();
  for (const pair of contract.compatibility) {
    if (!pair || typeof pair !== "object") fail("compatibility record");
    const key = JSON.stringify([pair.desktopRelease, pair.cloudRelease, pair.protocolVersion]);
    if (!version(pair.desktopRelease) || !version(pair.cloudRelease) ||
        pair.protocolVersion !== 1 || pair.qualification !== "candidate" || pairs.has(key)) fail("unqualified or duplicate compatibility record");
    pairs.add(key);
  }
  if (!pairs.has(JSON.stringify([contract.desktopRelease, contract.releaseId, contract.protocolVersion]))) {
    fail("missing current candidate pairing");
  }
  return contract;
}

export function jacobCompatibility(contract, desktopRelease, cloudRelease, protocolVersion = 1) {
  validateJacobRelease(contract);
  if (!desktopRelease || !cloudRelease) return "unknown";
  if (protocolVersion !== contract.protocolVersion) return "incompatible";
  const pair = contract.compatibility.find(row => row.desktopRelease === desktopRelease &&
    row.cloudRelease === cloudRelease && row.protocolVersion === protocolVersion);
  // Version equality is candidate evidence, never qualification.
  if (pair) return "candidate";
  const knownDesktop = contract.compatibility.some(row => row.desktopRelease === desktopRelease);
  const knownCloud = contract.compatibility.some(row => row.cloudRelease === cloudRelease);
  return knownDesktop && knownCloud ? "incompatible" : "unknown";
}

export function jacobReleaseObservation(contract, desktopRelease) {
  validateJacobRelease(contract);
  return {
    schema: contract.schema, releaseId: contract.releaseId, protocolVersion: contract.protocolVersion,
    qualification: contract.qualification, entryPath: contract.entryPath,
    compatibilityStatus: jacobCompatibility(contract, desktopRelease, contract.releaseId),
    components: contract.components.map(({ id, kind, signing, delivery }) => ({ id, kind, signing, delivery })),
  };
}
