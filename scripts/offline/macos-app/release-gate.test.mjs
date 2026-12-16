import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { releaseGateFailures } from "./release-gate.mjs";

const packageJson = {
  dependencies: {},
  devDependencies: { electron: "^43.0.0", "electron-builder": "^26.15.3" },
};
const builder = {
  mac: {
    target: [{ target: "dmg", arch: ["arm64"] }, { target: "zip", arch: ["arm64"] }],
    hardenedRuntime: true,
    notarize: true,
  },
  win: { verifyUpdateCodeSignature: true },
  publish: [{ provider: "github", owner: "kojie-works", repo: "guardian-posse" }],
};
const releaseEnv = { APPLE_TEAM_ID: "ABCDEFGHIJ", CSC_NAME: "Developer ID Application: Guardian Posse" };

test("accepts only signed, notarized Apple Silicon release inputs", () => {
  assert.deepEqual(releaseGateFailures({ packageJson, builder, env: releaseEnv, platform: "darwin", arch: "arm64" }), []);
});

test("blocks old dependencies, x64 release hosts, and unnotarized builds", () => {
  const insecure = structuredClone(builder);
  insecure.mac.notarize = false;
  const outdated = structuredClone(packageJson);
  outdated.devDependencies.electron = "^31.0.0";
  outdated.dependencies["electron-updater"] = "^6.3.9";
  const failures = releaseGateFailures({
    packageJson: outdated, builder: insecure, env: { ...releaseEnv, SKIP_NOTARIZE: "1" }, platform: "darwin", arch: "x64",
  });
  assert.match(failures.join("\n"), /Electron must be at least 39\.8\.10/);
  assert.match(failures.join("\n"), /electron-updater must not be present/);
  assert.match(failures.join("\n"), /notarization/);
  assert.match(failures.join("\n"), /Apple Silicon/);
  assert.match(failures.join("\n"), /ALLOW_UNVERIFIED_LOCAL_BUILD/);
});

test("requires explicit local-QA acknowledgement for an unnotarized build", () => {
  const failures = releaseGateFailures({
    packageJson,
    builder,
    env: { ...releaseEnv, SKIP_NOTARIZE: "1", ALLOW_UNVERIFIED_LOCAL_BUILD: "1" },
    platform: "darwin",
    arch: "arm64",
  });
  assert.deepEqual(failures, []);
});

test("build contract verifies the signed arm64 output and uses the clean-Mac acceptance script", () => {
  const buildScript = fs.readFileSync(new URL("../build-macos-app.sh", import.meta.url), "utf8");
  const smokeScript = fs.readFileSync(new URL("./smoke-macos-release.sh", import.meta.url), "utf8");
  assert.match(buildScript, /codesign --verify --deep --strict/);
  assert.match(buildScript, /APP_ARCHITECTURES=.*lipo -archs/);
  assert.match(buildScript, /\[ "\$APP_ARCHITECTURES" = "arm64" \]/);
  assert.match(buildScript, /smoke-macos-release\.sh"\s+--skip-launch/);
  assert.match(buildScript, /--publish never/);
  assert.doesNotMatch(buildScript, /--publish always/);
  assert.match(buildScript, /BUILD_MARKER=.*gp-macos-build-marker/);
  assert.match(buildScript, /-newer "\$BUILD_MARKER"/);
  assert.match(buildScript, /Expected exactly one app bundle created by this build/);
  assert.match(buildScript, /Expected exactly one DMG created by this build/);
  assert.ok(
    buildScript.indexOf("xcrun notarytool submit") < buildScript.indexOf("gh release upload"),
    "release upload must occur after notarization",
  );
  assert.ok(
    buildScript.indexOf("smoke-macos-release.sh") < buildScript.indexOf("gh release upload"),
    "release upload must occur after clean-Mac artifact validation",
  );
  assert.match(smokeScript, /hdiutil attach -nobrowse -readonly/);
  assert.match(smokeScript, /spctl --assess --type execute/);
  assert.match(smokeScript, /\[\[ "\$APP_ARCHITECTURES" == "arm64" \]\]/);
});

test("normal macOS package commands cannot bypass the controlled release script", () => {
  const packageJson = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8"));
  assert.equal(packageJson.scripts.build, "bash ../build-macos-app.sh");
  assert.equal(packageJson.scripts["build:dmg"], "bash ../build-macos-app.sh");
  assert.match(packageJson.scripts["build:all"], /controlled release workflows/);
});
test("bundle exclusions never drop a file the installer's source inventory requires", async () => {
  const config = JSON.parse(fs.readFileSync(new URL("./electron-builder.json", import.meta.url), "utf8"));
  const filter = config.extraResources.find(r => r.to === "app").filter;
  const manifest = JSON.parse(fs.readFileSync(new URL("../../../source-manifest.json", import.meta.url), "utf8"));
  const excluded = filter.filter(f => f.startsWith("!")).map(f => f.slice(1));
  const matches = (pattern, file) => {
    const body = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*\//g, "@@DIR@@").replace(/\*\*/g, "@@ANY@@").replace(/\*/g, "[^/]*")
      .replace(/@@DIR@@/g, "(?:.*/)?").replace(/@@ANY@@/g, ".*");
    return new RegExp(`^${body}$`).test(file);
  };
  const dropped = manifest.files.map(f => f.path).filter(p => excluded.some(x => matches(x, p)));
  assert.deepEqual(dropped, []);
});
