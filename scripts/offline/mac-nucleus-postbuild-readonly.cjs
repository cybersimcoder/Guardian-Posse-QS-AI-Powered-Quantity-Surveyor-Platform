"use strict";
// Read-only inventory verification with opt-in source and output-completeness checks.
// Never executes candidate code or writes on the Mac.
function collect({ binding, home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, node: Number(process.versions.node.split(".")[0]), uid: process.getuid?.(),
}, budgetBytes = 2 * 1024 ** 3, budgetMs = 120000,
verifyAllSource = false, scanUnlisted = false, captureBindingsOnly = false, entryBudget = 100000 } = {}) {
  const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const guard = require("./mac-generated-timestamp-guard.cjs");
  const fail = code => { throw Object.assign(Error(code), { code }); };
  const hex = s => /^[a-f0-9]{64}$/.test(s || "");
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  if (!binding || !/^[a-f0-9]{40}$/.test(binding.sourceCommit || "") ||
      !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(binding.stageFolder || "") ||
      !hex(binding.artifactInventorySha256) || !Number.isSafeInteger(binding.artifactCount) ||
      binding.artifactCount < 1 || !Number.isSafeInteger(binding.stepCount) || binding.stepCount < 1 ||
      !Number.isSafeInteger(binding.targetCount) || binding.targetCount < 1 ||
      !Array.isArray(binding.timestampPreimages) || binding.timestampPreimages.length !== 2)
    fail("INVALID_POSTBUILD_BINDING");
  if (typeof verifyAllSource !== "boolean" || typeof scanUnlisted !== "boolean" ||
      typeof captureBindingsOnly !== "boolean" ||
      !Number.isSafeInteger(entryBudget) || entryBudget < 1 || entryBudget > 100000)
    fail("INVALID_COMPLETENESS_OPTIONS");
  if (captureBindingsOnly && (verifyAllSource || scanUnlisted))
    fail("BINDING_CAPTURE_SCOPE_CONFLICT");
  if ((verifyAllSource || scanUnlisted) &&
      (!hex(binding.receiptSha256) || !hex(binding.sourceInventorySha256) ||
      !hex(binding.postbuildSourceInventorySha256)))
    fail("COMPLETENESS_REQUIRES_EXTERNAL_BINDINGS");
  if ((binding.buildParentFolder !== undefined &&
      !/^GuardianPosseHub-build-[a-f0-9]{12}$/.test(binding.buildParentFolder)) ||
      (binding.temporaryFolder !== undefined &&
      (!binding.buildParentFolder || !/^gp-tmp\.[A-Za-z0-9]{6}$/.test(binding.temporaryFolder))) ||
      ["receiptSha256", "sourceInventorySha256", "postbuildSourceInventorySha256"]
        .some(key => binding[key] !== undefined && !hex(binding[key])))
    fail("INVALID_POSTBUILD_BINDING");
  if (!Number.isSafeInteger(budgetBytes) || budgetBytes < 0 || budgetBytes > 2 * 1024 ** 3 ||
      !Number.isSafeInteger(budgetMs) || budgetMs < 0 || budgetMs > 120000) fail("INVALID_VERIFICATION_BUDGET");
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid <= 0) fail("NATIVE_MAC_NODE22_USER_REQUIRED");
  function dir(p) {
    const s = fs.lstatSync(p);
    if (!s.isDirectory() || s.isSymbolicLink() || s.uid !== host.uid) fail("UNSAFE_POSTBUILD_DIRECTORY");
  }
  dir(home); home = fs.realpathSync(home);
  const parent = binding.buildParentFolder ? path.join(home, binding.buildParentFolder) : home;
  dir(parent);
  const stage = path.join(parent, binding.stageFolder); dir(stage);
  const source = path.join(stage, "source"); dir(source);
  const launcher = "artifacts/api-server/node_modules/.bin/nucleus-field";
  function safe(p, artifact = false) {
    if (typeof p !== "string" || p.length > 1024 || path.isAbsolute(p) || /[\\\x00-\x1f\x7f]/.test(p) ||
        p.split("/").some(s => !s || s === "." || s === "..")) fail("UNSAFE_INVENTORY_PATH");
    const parts = p.split("/"), name = parts.at(-1);
    if (parts.some(s => [".git", ".local", ".ssh", ".aws", ".gnupg", ".guardianposse", ".gp-nucleus"].includes(s)) ||
        (parts.includes("node_modules") && !(artifact && p === launcher)) ||
        ((name === ".env" || name.startsWith(".env.")) && !/\.(example|sample|template)$/.test(name)) ||
        /\.(keychain|key|p12|pfx)$/i.test(name) || (!artifact && /\.tsbuildinfo$/i.test(name)) ||
        (/\.pem$/i.test(name) && !/(\.pub\.pem$|public)/i.test(name))) fail("FORBIDDEN_INVENTORY_PATH");
  }
  const start = Date.now(); let bytesRead = 0;
  function open(root, relative, max, artifact = false) {
    safe(relative, artifact); const parts = relative.split("/");
    for (let i = 0; i < parts.length; i++) dir(path.join(root, ...parts.slice(0, i)));
    const p = path.join(root, relative), before = fs.lstatSync(p);
    if (!before.isFile() || before.isSymbolicLink() || before.uid !== host.uid || before.size > max)
      fail("UNSAFE_POSTBUILD_FILE");
    const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const same = s => s.isFile() && s.uid === before.uid && s.dev === before.dev &&
      s.ino === before.ino && s.size === before.size && s.mtimeMs === before.mtimeMs && s.ctimeMs === before.ctimeMs;
    try {
      if (!same(fs.fstatSync(fd))) fail("POSTBUILD_FILE_CHANGED");
      return { fd, before, finish() {
        if (!same(fs.fstatSync(fd)) || !same(fs.lstatSync(p))) fail("POSTBUILD_FILE_CHANGED");
      } };
    } catch (e) { fs.closeSync(fd); throw e; }
  }
  function consume(n) {
    if (bytesRead + n > budgetBytes || Date.now() - start > budgetMs) fail("POSTBUILD_VERIFICATION_BUDGET_REACHED");
    bytesRead += n;
  }
  function metadata(relative, max = 16 * 1024 * 1024) {
    const f = open(stage, relative, max);
    try {
      consume(f.before.size); const bytes = Buffer.alloc(f.before.size);
      let offset = 0;
      while (offset < bytes.length) {
        const n = fs.readSync(f.fd, bytes, offset, bytes.length - offset, offset);
        if (!n) fail("POSTBUILD_FILE_CHANGED"); offset += n;
      }
      f.finish(); return bytes;
    } finally { fs.closeSync(f.fd); }
  }
  const receiptBytes = metadata("build-receipt.json", 1024 * 1024);
  if (binding.receiptSha256 && sha(receiptBytes) !== binding.receiptSha256)
    fail("BUILD_RECEIPT_HASH_MISMATCH");
  const receipt = JSON.parse(receiptBytes);
  if (receipt.schema !== "gp.mac-hub.isolated-build.v1" || receipt.stage !== stage ||
      receipt.sourceCommit !== binding.sourceCommit || receipt.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" ||
      receipt.productionReady !== false || receipt.originalSourceReverification !== "PASS" ||
      receipt.artifactCount !== binding.artifactCount || receipt.artifactInventorySha256 !== binding.artifactInventorySha256 ||
      !Array.isArray(receipt.steps) || receipt.steps.length !== binding.stepCount || receipt.steps.some(s => s.status !== "PASS") ||
      !Array.isArray(receipt.targets) || receipt.targets.length !== binding.targetCount ||
      receipt.targets.some(t => t.status !== "COMPILED_NOT_ACCEPTED")) fail("SUCCESSFUL_BUILD_BINDING_MISMATCH");
  if (binding.temporaryFolder) {
    const temporary = path.join(parent, binding.temporaryFolder);
    if (receipt.buildTemporaryDirectory !== temporary ||
        receipt.temporaryDirectoryPolicy !== "PRIVATE_SHORT_SIBLING_RETAINED")
      fail("TEMPORARY_DIRECTORY_BINDING_MISMATCH");
    dir(temporary);
    if ((fs.lstatSync(temporary).mode & 0o077) || fs.realpathSync(temporary) !== temporary ||
        Buffer.byteLength(path.join(temporary, "tsx-4294967295/2147483647.pipe")) >= 104)
      fail("UNSAFE_TEMPORARY_DIRECTORY");
  }
  const artifactBytes = metadata("build-artifact-inventory.json"),
    beforeBytes = metadata("source-inventory.json"), afterBytes = metadata("postbuild-source-inventory.json");
  if (sha(artifactBytes) !== binding.artifactInventorySha256) fail("ARTIFACT_INVENTORY_HASH_MISMATCH");
  if (!hex(receipt.sourceInventorySha256) || sha(beforeBytes) !== receipt.sourceInventorySha256 ||
      !hex(receipt.postbuildSourceInventorySha256) || sha(afterBytes) !== receipt.postbuildSourceInventorySha256)
    fail("SOURCE_INVENTORY_HASH_MISMATCH");
  if ((binding.sourceInventorySha256 && sha(beforeBytes) !== binding.sourceInventorySha256) ||
      (binding.postbuildSourceInventorySha256 && sha(afterBytes) !== binding.postbuildSourceInventorySha256))
    fail("EXTERNAL_SOURCE_INVENTORY_HASH_MISMATCH");
  function rows(bytes, sourceRows) {
    const a = JSON.parse(bytes), names = new Set();
    if (!Array.isArray(a) || !a.length || a.length > 100000) fail("INVALID_INVENTORY");
    for (const r of a) {
      if (!r || typeof r !== "object") fail("INVALID_INVENTORY");
      safe(r.path, !sourceRows);
      if (names.has(r.path) || !hex(r.sha256) || !Number.isSafeInteger(r.bytes) || r.bytes < 0 ||
          (sourceRows && !["100644", "100755", "120000"].includes(r.mode))) fail("INVALID_INVENTORY");
      if (!sourceRows && r.path !== launcher &&
          !/^(?:lib\/nucleus-sdk\/dist\/|artifacts\/[a-z0-9-]+\/dist\/|isolated-governance-monitor\/).+/.test(r.path))
        fail("UNAPPROVED_ARTIFACT_ROOT");
      names.add(r.path);
    }
    return a;
  }
  const artifacts = rows(artifactBytes, false), before = rows(beforeBytes, true), after = rows(afterBytes, true);
  if (artifacts.length !== binding.artifactCount || before.length !== after.length) fail("INVENTORY_COUNT_MISMATCH");
  const oldByPath = new Map(before.map(r => [r.path, r])), nextByPath = new Map(after.map(r => [r.path, r]));
  const changed = [];
  for (const r of after) {
    const old = oldByPath.get(r.path);
    if (!old || r.mode !== old.mode) fail("SOURCE_INVENTORY_SHAPE_CHANGED");
    if (r.sha256 !== old.sha256 || r.bytes !== old.bytes) changed.push(r.path);
  }
  const changes = receipt.generatedSourceChanges;
  if (!Array.isArray(changes) || changes.some(c => !c || typeof c !== "object") ||
      changes.length > 80 || changes.length !== changed.length ||
      new Set(changes.map(c => c.path)).size !== changes.length) fail("GENERATED_CHANGE_RECEIPT_MISMATCH");
  // All paths and change classifications are checked before reading output/source payloads.
  for (const c of changes) {
    safe(c.path); const old = oldByPath.get(c.path), next = nextByPath.get(c.path);
    if (!changed.includes(c.path) || c.beforeSha256 !== old?.sha256 || c.afterSha256 !== next?.sha256)
      fail("GENERATED_CHANGE_RECEIPT_MISMATCH");
    if (guard.isGeneratedTimestampPath(c.path)) {
      if (c.validation !== "TIMESTAMP_ONLY_EXACT_PINNED_PREIMAGE") fail("MISSING_TIMESTAMP_VALIDATION");
    } else if (c.path !== "artifacts/api-server/src/services/legalVerifyVerifierAssets.generated.ts" &&
      c.path !== "artifacts/guardian-qs/public/product-catalog.json" &&
      !c.path.startsWith("artifacts/guardianposse-grid/public/")) fail("UNAPPROVED_SOURCE_CHANGE");
  }
  const originals = new Map();
  for (const p of binding.timestampPreimages) {
    if (!p || typeof p.json !== "string") fail("TIMESTAMP_PREIMAGE_BINDING_MISMATCH");
    const bytes = Buffer.from(p.json, "utf8"), old = oldByPath.get(p.path);
    if (!guard.isGeneratedTimestampPath(p.path) || originals.has(p.path) || !old ||
        bytes.length > 8192 || bytes.length !== old.bytes || sha(bytes) !== old.sha256)
      fail("TIMESTAMP_PREIMAGE_BINDING_MISMATCH");
    originals.set(p.path, bytes);
  }
  if (captureBindingsOnly) {
    // Capture only the four already-declared metadata files. Do not rehash
    // previously verified output payloads or read any candidate source bodies.
    for (const [name, original] of [["build-receipt.json", receiptBytes],
      ["build-artifact-inventory.json", artifactBytes], ["source-inventory.json", beforeBytes],
      ["postbuild-source-inventory.json", afterBytes]])
      if (!metadata(name).equals(original)) fail("POSTBUILD_METADATA_CHANGED");
    return {
      schema: "gp.mac-nucleus.postbuild-bindings.v1", status: "POSTBUILD_METADATA_BINDINGS_CAPTURED",
      sourceCommit: binding.sourceCommit, stageFolder: binding.stageFolder,
      ...(binding.buildParentFolder ? { buildParentFolder: binding.buildParentFolder } : {}),
      receiptSha256: sha(receiptBytes), sourceInventorySha256: sha(beforeBytes),
      postbuildSourceInventorySha256: sha(afterBytes),
      artifactInventorySha256: binding.artifactInventorySha256,
      artifactCount: artifacts.length, stepCount: receipt.steps.length,
      targetCount: receipt.targets.length, sourceInventoryRows: before.length,
      metadataConsistency: "PASS", observation: "CURRENT_LOCAL_METADATA_HASHES_NOT_SIGNATURES",
      bytesRead, sourcePayloadsRehashed: false, outputPayloadsRehashed: false,
      unlistedFiles: "NOT_SCANNED", dependencyTreesScanned: false,
      completenessVerification: "NOT_PERFORMED", writesPerformed: false,
      subprocessesStarted: false, servicesRestarted: false,
      signing: "NOT_VERIFIED", nativeRuntimeAcceptance: "NOT_VERIFIED", productionReady: false,
    };
  }
  const buffer = Buffer.alloc(65536);
  const observedFiles = new Map();
  function verify(row, capture = false, artifact = false, sourceMode = false) {
    const f = open(source, row.path, capture ? 8192 : 512 * 1024 * 1024, artifact);
    try {
      if (artifact && row.path === launcher && (f.before.mode & 0o777) !== 0o700)
        fail("SDK_LAUNCHER_MODE_CHANGED");
      if (sourceMode && Boolean(f.before.mode & 0o111) !== (row.mode === "100755"))
        fail("SOURCE_EXECUTABLE_MODE_CHANGED");
      if (f.before.size !== row.bytes) fail("INVENTORIED_FILE_SIZE_MISMATCH");
      const hash = crypto.createHash("sha256"), chunks = []; let offset = 0;
      while (offset < row.bytes) {
        consume(Math.min(buffer.length, row.bytes - offset));
        const n = fs.readSync(f.fd, buffer, 0, Math.min(buffer.length, row.bytes - offset), offset);
        if (!n) fail("POSTBUILD_FILE_CHANGED");
        hash.update(buffer.subarray(0, n)); if (capture) chunks.push(Buffer.from(buffer.subarray(0, n))); offset += n;
      }
      f.finish(); if (hash.digest("hex") !== row.sha256) fail("INVENTORIED_FILE_HASH_MISMATCH");
      if (verifyAllSource || scanUnlisted) observedFiles.set(row.path, f.before);
      return capture ? Buffer.concat(chunks) : null;
    } finally { fs.closeSync(f.fd); }
  }
  for (const r of artifacts) {
    try { verify(r, false, true); }
    catch (e) { e.inventoryPath = r.path; throw e; }
  }
  for (const c of changes) if (!guard.isGeneratedTimestampPath(c.path)) verify(nextByPath.get(c.path));
  let timestamps = 0;
  for (const [p, original] of originals) {
    const current = verify(nextByPath.get(p), true);
    if (!guard.isTimestampOnlyGeneratedChange(p, original, current)) fail("SUBSTANTIVE_GENERATED_SOURCE_CHANGE");
    if (changed.includes(p)) timestamps++;
  }
  function atPath(p, operation) {
    try { return operation(); } catch (e) { if (!e.inventoryPath) e.inventoryPath = p; throw e; }
  }
  let sourceFiles = 0, sourceLinks = 0;
  const observedLinks = new Map(), observedDirectories = new Map();
  if (verifyAllSource) for (const row of after) atPath(row.path, () => {
    consume(0);
    if (row.mode !== "120000") {
      verify(row, false, false, true); sourceFiles++; return;
    }
    if (row.path !== "artifacts/guardian-qs/public/kojie-tools") fail("UNAPPROVED_SOURCE_LINK");
    const parts = row.path.split("/");
    for (let i = 0; i < parts.length; i++) dir(path.join(source, ...parts.slice(0, i)));
    const file = path.join(source, row.path), stat = fs.lstatSync(file);
    if (!stat.isSymbolicLink() || stat.uid !== host.uid) fail("EXPECTED_SOURCE_LINK_MISSING");
    const text = fs.readlinkSync(file);
    if (text !== "../../kojie-tools/public") fail("SOURCE_LINK_TEXT_CHANGED");
    const target = path.join(source, "artifacts/kojie-tools/public");
    for (const relative of ["artifacts", "artifacts/kojie-tools", "artifacts/kojie-tools/public"])
      dir(path.join(source, relative));
    if (fs.realpathSync(file) !== fs.realpathSync(target)) fail("SOURCE_LINK_TARGET_CHANGED");
    const bytes = Buffer.from(text); consume(bytes.length);
    if (bytes.length !== row.bytes || sha(bytes) !== row.sha256) fail("SOURCE_LINK_HASH_MISMATCH");
    observedLinks.set(row.path, stat); sourceLinks++;
  });
  let entriesScanned = 0, rootsScanned = 0, emptyDirectories = 0;
  if (scanUnlisted) {
    const roots = new Set(), listed = new Set(artifacts.map(r => r.path));
    for (const target of receipt.targets) {
      let root;
      if (target.id === "nucleus-sdk") root = "lib/nucleus-sdk/dist";
      else if (target.id === "governance-monitor") root = "isolated-governance-monitor";
      else if (/^[a-z0-9-]+$/.test(target.id || "") &&
          [ `artifacts/${target.id}/dist`, `artifacts/${target.id}/dist/public` ].includes(target.output))
        root = target.output;
      else fail("UNAPPROVED_COMPILED_OUTPUT_ROOT");
      if (roots.has(root)) fail("DUPLICATE_COMPILED_OUTPUT_ROOT");
      safe(root, true); roots.add(root);
    }
    for (const row of artifacts)
      if (row.path !== launcher && ![...roots].some(root => row.path.startsWith(root + "/")))
        fail("ARTIFACT_OUTSIDE_DECLARED_OUTPUT_ROOTS");
    for (const root of roots) {
      if (!artifacts.some(row => row.path.startsWith(root + "/"))) fail("EMPTY_COMPILED_OUTPUT_INVENTORY");
      const walk = (relative, depth) => atPath(relative, () => {
        consume(0); safe(relative, true);
        if (depth > 64 || ++entriesScanned > entryBudget) fail("COMPLETENESS_TRAVERSAL_BUDGET_REACHED");
        const parts = relative.split("/");
        for (let i = 0; i < parts.length; i++) dir(path.join(source, ...parts.slice(0, i)));
        const absolute = path.join(source, relative), stat = fs.lstatSync(absolute);
        if (stat.isSymbolicLink()) fail("COMPILED_OUTPUT_LINK_FOUND");
        if (stat.uid !== host.uid) fail("UNOWNED_COMPILED_OUTPUT");
        if (stat.isFile()) {
          if (!listed.has(relative)) fail("UNLISTED_COMPILED_FILE");
          return;
        }
        if (!stat.isDirectory()) fail("SPECIAL_COMPILED_OUTPUT_FOUND");
        observedDirectories.set(relative, stat);
        const directory = fs.opendirSync(absolute); let children = 0;
        try {
          for (let entry; (entry = directory.readSync()) !== null;) {
            consume(0); children++;
            walk(relative + "/" + entry.name, depth + 1);
          }
        } finally { directory.closeSync(); }
        // The producer inventories files, not directories; empty directories
        // contain no unlisted files and are reported rather than silently deleted.
        if (!children) emptyDirectories++;
      });
      walk(root, 0); rootsScanned++;
    }
  }
  if (verifyAllSource || scanUnlisted) {
    function stable(p, old, kind) {
      const current = fs.lstatSync(path.join(source, p));
      if (!current[kind]() || current.uid !== old.uid || current.dev !== old.dev ||
          current.ino !== old.ino || current.size !== old.size ||
          current.mtimeMs !== old.mtimeMs || current.ctimeMs !== old.ctimeMs ||
          current.mode !== old.mode) fail("COMPLETENESS_OBSERVATION_CHANGED");
    }
    for (const [p, stat] of observedFiles) atPath(p, () => { consume(0); stable(p, stat, "isFile"); });
    for (const [p, stat] of observedLinks) atPath(p, () => {
      consume(0); stable(p, stat, "isSymbolicLink");
      if (fs.readlinkSync(path.join(source, p)) !== "../../kojie-tools/public") fail("SOURCE_LINK_TEXT_CHANGED");
    });
    for (const [p, stat] of observedDirectories) atPath(p, () => {
      consume(0); stable(p, stat, "isDirectory");
    });
  }
  // Detect metadata rewritten during the observation; do not overwrite or seal receipts.
  for (const [name, original] of [["build-receipt.json", receiptBytes], ["build-artifact-inventory.json", artifactBytes],
    ["source-inventory.json", beforeBytes], ["postbuild-source-inventory.json", afterBytes]])
    if (!metadata(name).equals(original)) fail("POSTBUILD_METADATA_CHANGED");
  return { schema: "gp.mac-nucleus.postbuild-readonly.v1",
    status: verifyAllSource && scanUnlisted ? "SOURCE_AND_OUTPUT_COMPLETENESS_VERIFIED" : "INVENTORIED_OUTPUTS_VERIFIED",
    sourceCommit: binding.sourceCommit, stageFolder: binding.stageFolder, artifactsVerified: artifacts.length,
    ...(binding.buildParentFolder ? { buildParentFolder: binding.buildParentFolder } : {}),
    receiptBinding: binding.receiptSha256 ? "OPERATOR_RETURNED_HASH_VERIFIED" : "LOCAL_RECEIPT_ONLY",
    artifactInventorySha256: binding.artifactInventorySha256,
    sourceInventoryMetadata: binding.sourceInventorySha256 && binding.postbuildSourceInventorySha256
      ? "EXTERNAL_BINDINGS_AND_LOCAL_RECEIPT_HASHES_VERIFIED" : "LOCAL_RECEIPT_HASHES_VERIFIED",
    sourceInventoryRows: before.length, allSourcePayloadsRehashed: verifyAllSource,
    sourceRegularFilesRehashed: sourceFiles, sourceLinksVerified: sourceLinks,
    generatedChangesVerified: changes.length, timestampOnlyChangesVerified: timestamps, bytesRead,
    unlistedFiles: scanUnlisted ? "NONE_IN_DECLARED_COMPILED_OUTPUT_ROOTS" : "NOT_SCANNED",
    compiledOutputRootsScanned: rootsScanned, compiledEntriesScanned: entriesScanned,
    emptyCompiledDirectoriesObserved: emptyDirectories,
    dependencyTreesScanned: false, sourceUnlistedFiles: "NOT_SCANNED",
    originalReviewSource: "NOT_RECHECKED_RECEIPT_REPORTS_PASS", writesPerformed: false, subprocessesStarted: false,
    servicesRestarted: false, signing: "NOT_VERIFIED", nativeRuntimeAcceptance: "NOT_VERIFIED",
    buildProcessTermination: "NOT_INDEPENDENTLY_VERIFIED", productionReady: false };
}
module.exports = { collect };
