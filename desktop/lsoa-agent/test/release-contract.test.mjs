import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, "..");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"),
);
const builder = fs.readFileSync(path.join(packageRoot, "electron-builder.yml"), "utf8");
const workflow = fs.readFileSync(
  path.resolve(packageRoot, "../../.github/workflows/release-lsoa-agent.yml"),
  "utf8",
);
const smoke = fs.readFileSync(
  path.join(packageRoot, "scripts", "smoke-macos-release.sh"),
  "utf8",
);
const linuxPackageCheck = fs.readFileSync(
  path.join(packageRoot, "scripts", "check-linux-x64-package.sh"),
  "utf8",
);
const linuxArm64PackageCheck = fs.readFileSync(
  path.join(packageRoot, "scripts", "check-linux-arm64-package.sh"),
  "utf8",
);
const linuxSignScript = fs.readFileSync(
  path.join(packageRoot, "scripts", "sign-linux-release.sh"),
  "utf8",
);
const windowsPackageCheck = fs.readFileSync(
  path.join(packageRoot, "scripts", "check-windows-x64-package.mjs"),
  "utf8",
);
const releaseHashCheck = fs.readFileSync(
  path.join(packageRoot, "scripts", "verify-release-hash.mjs"),
  "utf8",
);
const mainSource = fs.readFileSync(
  path.join(packageRoot, "src-main", "main.ts"),
  "utf8",
);

test("macOS release is Apple Silicon-only and has a clean-Mac smoke command", () => {
  assert.match(packageJson.scripts["dist:mac"], /--arm64/);
  assert.match(packageJson.scripts["smoke:macos"], /smoke-macos-release\.sh/);
  assert.match(builder, /arch: \[arm64\]/);
  assert.match(builder, /^publish: null$/m);
  assert.match(packageJson.scripts["dist:mac"], /--publish never/);
  assert.match(workflow, /softprops\/action-gh-release@v2/);
  assert.match(smoke, /codesign --verify --deep --strict/);
  assert.match(smoke, /spctl --assess --type execute/);
  assert.match(smoke, /xcrun stapler validate/);
});

test("tagged releases refuse the unsigned fallback", () => {
  assert.match(workflow, /APPLE_CERTIFICATE_BASE64/);
  assert.match(workflow, /APPLE_APP_SPECIFIC_PASSWORD/);
  assert.match(workflow, /GITHUB_REF.*refs\/tags/);
  assert.match(workflow, /Refusing tagged publication without complete Apple signing/);
  assert.match(workflow, /smoke-macos-release\.sh/);
  assert.match(workflow, /GITHUB_REF:-.*refs\/tags\/\*.*\|\|.*ALLOW_UNSIGNED:-false.*!= "true"/);
});

test("manual Mac QA is separate from tagged registry admission and publication", () => {
  assert.match(workflow, /default: macos/);
  assert.match(workflow, /options:\n\s+- macos\n\s+- all/);
  for (const job of ["linux", "windows-x64"]) {
    const section = workflow.split(`  ${job}:\n`)[1].split(/\n  (?=\S)/)[0];
    assert.match(section, /if: startsWith\(github\.ref, 'refs\/tags\/'\) \|\| inputs\.target == 'all'/);
  }
  const mac = workflow.split("  macos-arm64:\n")[1].split("\n  publish:")[0];
  const tagged = mac.split("- name: Verify registered Mac archive before tagged release")[1];
  assert.ok(tagged, "Tagged Mac archive gate must exist");
  assert.match(tagged.split("- name: Hash release files")[0],
    /if: startsWith\(github\.ref, 'refs\/tags\/'\)\s+run: node .*verify-release-hash\.mjs --platform macos/);
  assert.doesNotMatch(mac.split("- name: Verify registered Mac archive before tagged release")[0], /verify-release-hash\.mjs/);
  assert.match(workflow.split("  publish:\n")[1], /if: startsWith\(github\.ref, 'refs\/tags\/'\)/);
});

test("all Mac artifacts receive source parity and signed status follows Apple checks", () => {
  const mac = workflow.split("  macos-arm64:\n")[1].split("\n  publish:")[0];
  const parity = mac.split("- name: Verify packaged source parity for every Mac build")[1]
    .split("- name: Verify signed release acceptance")[0];
  assert.match(parity, /check-macos-payload\.py --app/);
  assert.doesNotMatch(parity, /\n\s+if:/);
  assert.ok(mac.indexOf('echo "status=signed-and-notarized"') > mac.indexOf("xcrun stapler validate"));
  assert.match(mac, /smoke-macos-release\.sh --skip-launch/);
  assert.doesNotMatch(mac, /release\/\*\.(?:zip|dmg)/);
});

test("Mac CI retains a frozen install using the source workspace pnpm generation", () => {
  const mac = workflow.split("  macos-arm64:\n")[1].split("\n  publish:")[0];
  assert.match(mac, /name: Setup pnpm\n\s+uses: pnpm\/action-setup@v4\n\s+with:\n\s+version: 10\.26\.1/);
  assert.match(mac, /run: pnpm install --frozen-lockfile/);
  assert.doesNotMatch(mac, /--no-frozen-lockfile/);
});
test("native release surface does not reference admin credentials", () => {
  for (const source of [packageJson, builder, workflow, smoke, linuxPackageCheck, linuxArm64PackageCheck, linuxSignScript, windowsPackageCheck, releaseHashCheck]) {
    assert.doesNotMatch(JSON.stringify(source), /ADMIN_KEY|SESSION_SECRET|RELAY_OPERATOR_KEY/);
  }
  assert.doesNotMatch(
    `${smoke}\n${linuxPackageCheck}\n${linuxSignScript}`,
    /process\.env|ADMIN_KEY|SESSION_SECRET|RELAY_OPERATOR_KEY/,
  );
});

test("Linux releases expose architecture-specific non-launch package contracts", () => {
  assert.match(packageJson.scripts["dist:linux:x64"], /electron-builder --linux tar\.gz --x64/);
  assert.match(packageJson.scripts["check:linux:x64-package"], /check-linux-x64-package\.sh/);
  assert.match(builder, /linux:\n\s+target:\n\s+- target: tar\.gz\n\s+arch: \[x64, arm64\]/);
  assert.match(builder, /executableName: guardian-posse-lsoa/);
  assert.match(builder, /GuardianPosse-LSOA-\$\{version\}-linux-\$\{arch\}\.\$\{ext\}/);
  assert.match(linuxPackageCheck, /requires Linux tooling/);
  assert.match(linuxPackageCheck, /"\$\{1:-\}" == "--"/);
  assert.match(linuxPackageCheck, /resources\/app\.asar/);
  assert.match(linuxPackageCheck, /Advanced Micro Devices X86-64/);
  assert.match(linuxPackageCheck, /PACKAGE_STAGED_NOT_RUNNING/);
  assert.match(linuxPackageCheck, /does not launch or claim the GUI is running/);
  assert.match(linuxPackageCheck, /no Ollama endpoint or trained-model support is claimed/);
  assert.match(packageJson.scripts["dist:linux:arm64"], /electron-builder --linux tar\.gz --arm64/);
  assert.match(packageJson.scripts["check:linux:arm64-package"], /check-linux-arm64-package\.sh/);
  assert.match(builder, /arch: \[x64, arm64\]/);
  assert.match(linuxArm64PackageCheck, /requires Linux tooling/);
  assert.match(linuxArm64PackageCheck, /AArch64/);
  assert.match(windowsPackageCheck, /from "node:os"/);
  assert.match(windowsPackageCheck, /0x8664/);
  assert.match(mainSource, /os: process\.platform/);
});

test("tagged releases publish every declared target only after manifest hash verification", () => {
  assert.match(workflow, /verify-release-hash\.mjs --platform linux --architecture x86_64/);
  assert.match(workflow, /verify-release-hash\.mjs --platform linux --architecture aarch64/);
  assert.match(workflow, /verify-release-hash\.mjs --platform macos --architecture aarch64/);
  assert.match(workflow, /verify-release-hash\.mjs --platform windows --architecture x86_64/);
  assert.match(workflow, /needs: \[linux, windows-x64, macos-arm64\]/);
  assert.match(workflow, /actions\/download-artifact@v4/);
  assert.match(workflow, /merge-multiple: true/);
  assert.match(workflow, /release-artifacts\/GuardianPosse-LSOA-\*/);
  assert.match(workflow, /release-artifacts\/sovereign-package-manifest\.json/);
  assert.match(workflow, /\$hash  GuardianPosse-LSOA-0\.1\.0-win-x64\.zip/);
  assert.match(releaseHashCheck, /deliveryIntegrity/);
  assert.match(releaseHashCheck, /SHA-256 mismatch/);
});

test("Linux CI release job signs tarballs and checksums with fail-closed GPG verification", () => {
  assert.match(packageJson.scripts["sign:linux"], /sign-linux-release\.sh/);
  const linux = workflow.split("  linux:\n")[1].split("\n  windows-x64:")[0];
  assert.match(linux, /GPG_PRIVATE_KEY_BASE64:\s*\$\{\{\s*secrets\.GPG_PRIVATE_KEY_BASE64\s*\}\}/);
  assert.match(linux, /GPG_PASSPHRASE:\s*\$\{\{\s*secrets\.GPG_PASSPHRASE\s*\}\}/);
  assert.match(linux, /GPG_KEY_ID:\s*\$\{\{\s*secrets\.GPG_KEY_ID\s*\}\}/);
  assert.match(linux, /ALLOW_UNSIGNED:\s*\$\{\{\s*inputs\.allow_unsigned\s*\}\}/);
  assert.match(linux, /bash desktop\/lsoa-agent\/scripts\/sign-linux-release\.sh/);
  assert.match(linux, /LINUX-SHA256SUMS\.txt\*/);
  assert.match(workflow.split("  publish:\n")[1], /release-artifacts\/\*-SHA256SUMS\.txt\*/);
  assert.match(linuxSignScript, /--passphrase-file/);
  assert.match(linuxSignScript, /--detach-sign/);
  assert.match(linuxSignScript, /--verify/);
  assert.match(linuxSignScript, /Refusing unsigned Linux release/);
});