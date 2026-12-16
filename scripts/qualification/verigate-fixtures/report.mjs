import { createHash } from "node:crypto";

export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const keys = (value, expected) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).sort().join("|") === [...expected].sort().join("|");
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function validateFixtures(value) {
  if (!keys(value, ["schema", "classification", "goldenArtifactApproval",
    "integrationProfile", "sourcePins", "byteVector"]) ||
      value.schema !== "gp.verigate.fixture-pack.v1" ||
      value.classification !== "SYNTHETIC_SOFTWARE_FIXTURE_ONLY" ||
      value.goldenArtifactApproval !== "NOT_PROVIDED" ||
      value.integrationProfile !== "NOT_IMPLEMENTED" ||
      !keys(value.sourcePins, ["codec", "fastCodec", "codebookBuilder"]) ||
      !Object.values(value.sourcePins).every(digest) ||
      !keys(value.byteVector, ["hex", "sha256", "expectationMethod"]) ||
      typeof value.byteVector.hex !== "string" ||
      !/^(?:[a-f0-9]{2}){1,4096}$/.test(value.byteVector.hex) ||
      !digest(value.byteVector.sha256) ||
      sha256(Buffer.from(value.byteVector.hex, "hex")) !== value.byteVector.sha256 ||
      value.byteVector.expectationMethod !==
        "SHA-256 independently calculated with Python hashlib; exact input bytes are the restoration oracle")
    throw Error("INVALID_BUNDLED_FIXTURES");
  return value;
}

export function outcome({ controls, component, boundary, selfTest }) {
  if (boundary.violated || controls.length === 0 ||
      controls.some(c => c.status !== "PASS") || component.status === "FAIL")
    return { overall: "FAIL", exitCode: 1 };
  return selfTest
    ? { overall: "CONTROL_CHECKS_PASSED_NOT_ACCEPTANCE", exitCode: 0 }
    : { overall: "BLOCKED", exitCode: 2 };
}
