import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const record = JSON.parse(fs.readFileSync(
  new URL("../../docs/offline-edition/mac-mini-demo-preparation-observation.json", import.meta.url),
  "utf8",
));

test("preparation closeout never grants release admission or hardware readiness", () => {
  assert.equal(record.deliveryScope.operatorSelected, "preparation-only");
  assert.equal(record.deliveryScope.physicalCutoverDeferred, true);
  assert.equal(record.deliveryScope.nativeHardwareAcceptanceDeferred, true);
  assert.equal(record.deliveryScope.workspaceValidationRepairsAuthorized, true);
  assert.equal(record.deliveryScope.validationRepairsEstablishPhysicalReadiness, false);
  assert.equal(record.deliveryScope.sourceOrReleaseAdmissionGranted, false);
  assert.equal(record.deliveryScope.githubMergePerformed, false);
  assert.equal(record.deliveryScope.hostedPublishingPerformed, false);
  assert.equal(record.status, "NOT_READY");
  for (const key of [
    "productionReady", "physicalHostIdentityVerified", "hostChangesPerformed",
    "fullSourceTransferred", "modelChanged", "cutoverApproved", "readyFromInstallerCompletion",
  ]) assert.equal(record[key], false, key);
  assert.equal(record.liveSourceReadback.releaseSignatureVerified, false);
  assert.equal(record.liveSourceReadback.sourceAdmissionAccepted, false);
});

test("Edge script and nginx observations preserve unverified custody boundaries", () => {
  const edge = record.servicePathObservation.edgeHeartbeat;
  assert.equal(edge.protectedEdgeDirectoryHomeRelative, "$HOME/.guardian-posse-edge");
  assert.equal(edge.programArguments1OperatorReportedHomeRelative,
    `${edge.protectedEdgeDirectoryHomeRelative}/heartbeat.js`);
  assert.equal(edge.scriptPathVerified, false);
  assert.equal(edge.stateCustodyVerified, false);
  assert.equal(record.gatewayBoundary.port8080ReservedForObservedNginx, true);
  assert.equal(record.gatewayBoundary.gatewayReplacementApproved, false);
  assert.equal(record.gatewayBoundary.upstreamDestinationVerified, false);
  assert.ok(record.expandedListenerObservation.listeners.some(
    listener => listener.command === "nginx" && listener.port === 8080,
  ));
});

test("retained discovery remains unsigned and does not select or pull a model", () => {
  assert.equal(record.evidenceClass, "operator-supplied-unsigned-preparation-observation");
  assert.equal(record.operatorObservation.status, "NOT_READY");
  assert.equal(record.operatorObservation.productionReady, false);
  assert.equal(record.operatorObservation.proposedModel, "llama3.1:8b");
  assert.equal(record.operatorObservation.modelInstalled, "unverified");
  assert.equal(record.downloadObservation.downloadedSourcePinVerifiedOnTarget, false);
  assert.ok(record.unresolvedGates.length > 0);
});
