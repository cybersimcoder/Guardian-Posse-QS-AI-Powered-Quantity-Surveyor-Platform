// Disposable copies only. The production installers have no testing bypass.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const source = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(source, "../..");
const policy = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const ps = process.env.GP_TEST_POWERSHELL || "pwsh";
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
const configuration = `DATABASE_URL="postgresql://operator:synthetic-password@localhost:5432/gp_fixture"
PORT=9090
AI_LOCAL_MODEL=fixture:small
AI_PROVIDER_DEFAULT=local
SESSION_SECRET=${"s".repeat(64)}
NOTE=Unicode ™ and dollar $1
`;

// These stubs live only in a temporary copied module. Every external effect is
// traced; the real command runner and receipt tools are exercised separately.
const mocks = `
function Assert-InstallWindows {}
function Assert-InstallAdministrator {}
function Record([string]$Label, $Values) {
    $record = @{ label=$Label; values=@($Values) } | ConvertTo-Json -Compress -Depth 5
    [IO.File]::AppendAllText((Join-Path $RepoRoot "trace.jsonl"), $record + "\`n")
}
Set-Item Function:Invoke-ActualNative (Get-Item Function:Invoke-InstallNative).ScriptBlock
function Invoke-InstallNative {
    param([string]$FilePath, [string[]]$Arguments=@(), [string]$Label="Command", [switch]$Capture)
    Record $Label $Arguments
    if ($Label -eq $env:GP_FIXTURE_FAILURE) { throw "SYNTHETIC_FAILURE: $Label" }
    switch ($Label) {
        "Node version" { return $env:GP_FIXTURE_NODE }
        "pnpm version" { return $env:GP_FIXTURE_PNPM }
        "Workspace dependency installation" { return }
        "Workspace runtime policy" { return }
        "Application database authentication/target check" { return }
        "Database schema application" { return }
        "Post-schema application connection" { return }
        "Application database connection" { return }
        "Database connection verification" { return }
        "Governed Nucleus manifest provisioning" { return }
        "Session secret generation" { return ("f" * 64) }
        "Installation receipt" { Invoke-ActualNative $FilePath $Arguments $Label; return }
        default { throw "Unexpected attempted external command: $Label" }
    }
}
function pnpm { $global:LASTEXITCODE=0; return $env:GP_FIXTURE_PNPM }
function ollama { $global:LASTEXITCODE=0; return "fixture-ollama" }
function git { $global:LASTEXITCODE=0; return "fixture-source" }
function psql { $global:LASTEXITCODE=0; return "PostgreSQL fixture" }
function pg_isready { $global:LASTEXITCODE=0 }
function Get-Service { param([string]$Name) return [pscustomobject]@{ Name=$Name; Status="Running" } }
function Read-Host { return (ConvertTo-SecureString "synthetic-local-password" -AsPlainText -Force) }
function Invoke-WebRequest { return [pscustomobject]@{ StatusCode=200; Content='{}' } }
function Invoke-RestMethod { return [pscustomobject]@{ models=@([pscustomobject]@{ name="fixture:small" }) } }
function Get-NetIPAddress { return [pscustomobject]@{ AddressState="Preferred"; IPAddress="192.168.56.7" } }
function Get-NetFirewallRule {
    param([string]$Name, [string]$DisplayName)
    if ($env:GP_FIXTURE_FIREWALL -eq "existing" -and $Name) {
        return [pscustomobject]@{ Name=$Name; Group="GuardianPosse-Hub" }
    }
    if ($env:GP_FIXTURE_FIREWALL -eq "ambiguous" -and $Name) {
        return [pscustomobject]@{ Name=$Name; Group="Another owner" }
    }
    if ($env:GP_FIXTURE_FIREWALL -eq "legacy" -and $DisplayName -eq "GP-Ollama-Inbound") {
        return [pscustomobject]@{ Name="legacy-fixture"; DisplayName=$DisplayName; Description="Ollama Local AI" }
    }
}
function Disable-NetFirewallRule {
    [CmdletBinding()]param([Parameter(ValueFromPipeline=$true)]$InputObject)
    process { Record "disable-firewall" @($InputObject.Name) }
}
function New-NetFirewallRule { Record "new-firewall" $args }
function Set-NetFirewallRule { Record "set-firewall" $args }
`;

function run({ hub = false, args = [], failure = "", node, pnpm, firewall = "", fresh = false, initial = configuration } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "gp-win-install-fixture-"));
  const scripts = path.join(directory, "scripts/offline");
  mkdirSync(scripts, { recursive: true });
  for (const file of ["install-windows.ps1", "install-windows-hub.ps1", "Get-DatabaseUrl.ps1",
    "windows-install-common.ps1", "installation-receipt.mjs", "verify-installation-receipt.mjs"]) {
    cpSync(path.join(source, file), path.join(scripts, file));
  }
  writeFileSync(path.join(scripts, "windows-install-common.ps1"),
    readFileSync(path.join(scripts, "windows-install-common.ps1"), "utf8") + mocks);
  writeFileSync(path.join(directory, "package.json"), JSON.stringify(policy));
  writeFileSync(path.join(directory, "pnpm-lock.yaml"), "synthetic fixture");
  if (!fresh) writeFileSync(path.join(directory, ".env.offline"), initial);
  const programs = path.join(directory, "programs");
  mkdirSync(path.join(programs, "Git/bin"), { recursive: true });
  writeFileSync(path.join(programs, "Git/bin/bash.exe"), "");
  const runner = path.join(directory, "runner.ps1");
  const flags = args.map((arg) => /^-[A-Za-z]+$/.test(arg) ? arg : quote(arg)).join(" ");
  writeFileSync(runner, `$ErrorActionPreference="Stop"
try {
    & ${quote(path.join(scripts, hub ? "install-windows-hub.ps1" : "install-windows.ps1"))} ${flags}
    exit $LASTEXITCODE
} catch { Write-Host $_; exit 1 }
`);
  // Never pass the workspace's database URL, receipt location or credentials.
  const env = Object.fromEntries(["PATH", "SystemRoot", "COMSPEC", "PATHEXT", "HOME", "USERPROFILE",
    "DOTNET_ROOT", "SSL_CERT_FILE"].filter((key) => process.env[key]).map((key) => [key, process.env[key]]));
  Object.assign(env, { TEMP: directory, TMP: directory, ProgramFiles: programs,
    GP_FIXTURE_NODE: node ?? policy.engines.node.match(/>=(\S+)/)[1],
    GP_FIXTURE_PNPM: pnpm ?? policy.engines.pnpm, GP_FIXTURE_FAILURE: failure,
    GP_FIXTURE_FIREWALL: firewall });
  const result = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-File", runner],
    { encoding: "utf8", cwd: directory, env, timeout: 30000 });
  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  const trace = existsSync(path.join(directory, "trace.jsonl"))
    ? readFileSync(path.join(directory, "trace.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : [];
  const config = existsSync(path.join(directory, ".env.offline"))
    ? readFileSync(path.join(directory, ".env.offline"), "utf8") : "";
  const receiptFile = path.join(directory, ".guardian-posse/installation-readiness.json");
  const receipt = existsSync(receiptFile) ? JSON.parse(readFileSync(receiptFile, "utf8")) : null;
  rmSync(directory, { recursive: true, force: true });
  return { ...result, output, trace, config, receipt };
}
function succeeded(result) { assert.equal(result.status, 0, result.output); }
function failed(result) { assert.notEqual(result.status, 0, result.output); }

test("configuration-only rerun preserves URL, model, port, secret and Unicode; emits NOT_READY", () => {
  const result = run({ args: ["-NoModelPull"] });
  succeeded(result);
  assert.equal(result.config, configuration);
  assert.ok(result.receipt);
  assert.match(result.output, /NOT_READY/);
  assert.match(result.output, /BLOCKED/);
  assert.doesNotMatch(result.output, /synthetic-password/);
  assert.ok(!result.trace.some((x) => x.label === "Database schema application"));
});
test("fresh explicit target creates a persistent secret only after connection verification", () => {
  const result = run({ fresh: true, args: ["-NoModelPull", "-DbUrl", "postgresql://operator:synthetic-password@localhost/gp_fixture"] });
  succeeded(result);
  assert.match(result.config, /HOST=127\.0\.0\.1/);
  assert.match(result.config, /SESSION_SECRET=f{64}/);
  assert.doesNotMatch(result.output, /synthetic-password/);
});
test("fresh default target uses explicit PostgreSQL role and confirmed local creation", () => {
  const result = run({ fresh: true, args: ["-NoModelPull", "-ApplySchema", "-ConfirmDatabaseName", "guardian_posse_local"] });
  succeeded(result);
  assert.match(result.config, /postgresql:\/\/postgres:synthetic-local-password@localhost:5432\/guardian_posse_local/);
  assert.ok(result.trace.find((entry) => entry.label === "Application database authentication/target check").values.includes("--create-local"));
  assert.doesNotMatch(result.output, /synthetic-local-password/);
});
test("explicit model change is saved while unrelated configuration is preserved", () => {
  const result = run({ args: ["-NoModelPull", "-Model", "fixture:other"] });
  succeeded(result);
  assert.match(result.config, /AI_LOCAL_MODEL=fixture:other/);
  assert.match(result.config, /PORT=9090/);
  assert.match(result.config, /SESSION_SECRET=s{64}/);
});
test("repair verifies the explicit replacement before changing only its URL", () => {
  const replacement = "postgresql://operator:synthetic-replacement@localhost:5432/other_fixture";
  const result = run({ args: ["-UpdateUrl", "-DbUrl", replacement] });
  succeeded(result);
  assert.equal(result.config, configuration.replace("postgresql://operator:synthetic-password@localhost:5432/gp_fixture", replacement));
  assert.doesNotMatch(result.output, /synthetic-replacement/);
  assert.equal(result.trace.length, 1);
  for (const options of [
    { args: ["-UpdateUrl"] },
    { args: ["-UpdateUrl", "-DbUrl", replacement], failure: "Database connection verification" },
  ]) {
    const failedRepair = run(options);
    failed(failedRepair);
    assert.equal(failedRepair.config, configuration);
  }
});
for (const failure of ["Workspace dependency installation", "Application database authentication/target check", "Database schema application"]) {
  test(`${failure} failure stops without a receipt, config overwrite or misleading completion`, () => {
    const result = run({ failure, args: ["-NoModelPull", "-ApplySchema", "-ConfirmDatabaseName", "gp_fixture", "-Port", "8081"] });
    failed(result);
    assert.equal(result.config, configuration);
    assert.equal(result.receipt, null);
    assert.doesNotMatch(result.output, /Preparation complete/);
    if (failure !== "Database schema application") {
      assert.ok(!result.trace.some((x) => x.label === "Database schema application"));
    }
  });
}
test("schema execution follows explicit preparation and post-schema verification", () => {
  const result = run({ args: ["-NoModelPull", "-ApplySchema", "-ConfirmDatabaseName", "gp_fixture", "-Port", "8081"] });
  succeeded(result);
  const labels = result.trace.map((x) => x.label);
  assert.ok(labels.indexOf("Database schema application") > labels.indexOf("Application database authentication/target check"));
  assert.ok(labels.indexOf("Post-schema application connection") > labels.indexOf("Database schema application"));
  assert.match(result.config, /PORT=8081/);
});
test("missing schema confirmation and incompatible tools stop before dependency effects", () => {
  for (const options of [{ args: ["-ApplySchema"] }, { node: "24.0.0" }, { pnpm: "9.0.0" }]) {
    const result = run(options);
    failed(result);
    assert.ok(!result.trace.some((x) => x.label === "Workspace dependency installation"));
    assert.equal(result.config, configuration);
  }
});
test("Hub defaults to loopback, preserves port, and creates no inbound rules", () => {
  const result = run({ hub: true });
  succeeded(result);
  assert.match(result.config, /HOST=127\.0\.0\.1/);
  assert.match(result.config, /PORT=9090/);
  assert.ok(!result.trace.some((x) => /new-firewall|set-firewall/.test(x.label)));
  assert.match(result.output, /NOT_READY/);
});
test("explicit LAN uses selected interface, confirmed port and restricted firewall scope", () => {
  const result = run({ hub: true, args: ["-EnableLanAccess", "-HubIp", "192.168.56.7", "-HubPort", "9091"] });
  succeeded(result);
  assert.match(result.config, /HOST=192\.168\.56\.7/);
  assert.match(result.config, /PORT=9091/);
  const rules = result.trace.filter((x) => x.label === "new-firewall");
  assert.equal(rules.length, 1);
  assert.ok(rules[0].values.includes("LocalSubnet"));
  assert.match(JSON.stringify(rules), /Private.*Domain/);
  assert.doesNotMatch(JSON.stringify(rules), /11434|7340|7341/);
});
test("rerun reconciles owned firewall rules and disables legacy Ollama exposure", () => {
  const updated = run({ hub: true, firewall: "existing", args: ["-EnableLanAccess", "-HubPort", "9092"] });
  succeeded(updated);
  assert.equal(updated.trace.filter((x) => x.label === "set-firewall").length, 1);
  const legacy = run({ hub: true, firewall: "legacy" });
  succeeded(legacy);
  assert.ok(legacy.trace.some((x) => x.label === "disable-firewall" && x.values[0] === "legacy-fixture"));
});
test("Hub refuses foreign rule ownership and unassigned addresses", () => {
  failed(run({ hub: true, firewall: "ambiguous", args: ["-EnableLanAccess"] }));
  const result = run({ hub: true, args: ["-EnableLanAccess", "-HubIp", "192.168.56.99"] });
  failed(result);
  assert.equal(result.config, configuration);
});
