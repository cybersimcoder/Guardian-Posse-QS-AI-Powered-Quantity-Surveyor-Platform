import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const normalize = value => value.replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
const allowedSources = new Set([
  "artifacts/guardian-qs/src/pages/Products.tsx",
  "docs/lsoa-subject-grounding.md",
  "docs/offline-edition/LSOA_GOVERNANCE_CORPUS.md",
  "docs/compliance/rmf-process.md",
  "docs/offline-deployment/SOVEREIGN-PACKAGE.md",
  "docs/compliance/spiderclaw-cmmc-operating-boundary.md",
  "docs/offline-edition/FINE_TUNING.md",
  "docs/deployment/CM_ATTEMPT_EVIDENCE_INSPECTION.md",
  "generated-artifacts/cmmc-story/the-last-lock-at-alderwake-ten-chapters.md",
]);
const requireThat = (condition, reason) => { if (!condition) throw Error(reason); };
function readBounded(root, relative, maxBytes) {
  requireThat(typeof relative === "string" && !path.isAbsolute(relative)
    && relative.split("/").every(p => p && p !== "." && p !== ".."), "UNSAFE_SOURCE_PATH");
  let current = root;
  for (const part of relative.split("/")) {
    current = path.join(current, part);
    requireThat(!fs.lstatSync(current).isSymbolicLink(), "SYMLINK_SOURCE_REFUSED");
  }
  const stat = fs.statSync(current);
  requireThat(stat.isFile() && stat.size <= maxBytes, "SOURCE_SIZE_OR_TYPE_REFUSED");
  const bytes = fs.readFileSync(current);
  requireThat(bytes.length <= maxBytes, "SOURCE_SIZE_OR_TYPE_REFUSED");
  return bytes;
}
const parse = bytes => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

/** Pure preparation: no model, network, database, execution authority or runtime-pack changes. */
export function prepareCandidate(root = ROOT) {
  root = fs.realpathSync(root);
  const configBytes = readBounded(root, "config/gp-specialist-candidate.json", 64 * 1024);
  const examplesBytes = readBounded(root, "config/gp-specialist-examples.json", 256 * 1024);
  const config = parse(configBytes);
  const examples = parse(examplesBytes);
  requireThat(config.schema === "gp.specialist-candidate.v1"
    && config.status === "DRAFT_REQUIRES_SOURCE_AND_ANSWER_REVIEW"
    && JSON.stringify(config.agents) === '["Jacob","Kojie"]'
    && Array.isArray(config.systemInstructions) && config.systemInstructions.length >= 8
    && config.systemInstructions.every(s => typeof s === "string" && s.length <= 4096)
    && Array.isArray(config.sources) && config.sources.length === allowedSources.size, "INVALID_CANDIDATE");
  requireThat(examples.schema === "gp.specialist-examples.v1"
    && examples.answerReview === "AI_DRAFT_NOT_HUMAN_APPROVED"
    && Array.isArray(examples.training) && examples.training.length >= 8 && examples.training.length <= 128
    && Array.isArray(examples.evaluation) && examples.evaluation.length >= 4 && examples.evaluation.length <= 64
    && Array.isArray(examples.validationIds) && examples.validationIds.length >= 2, "INVALID_EXAMPLES");
  const sources = new Map(), paths = new Set(), snapshots = new Map();
  for (const source of config.sources) {
    requireThat(source && /^[a-z][a-z0-9-]+$/.test(source.id) && !sources.has(source.id)
      && allowedSources.has(source.path) && !paths.has(source.path)
      && /^[a-f0-9]{64}$/.test(source.sha256) && typeof source.excerpt === "string" && source.excerpt.length > 20
      && source.excerpt.length <= 4096 && typeof source.limitation === "string" && source.limitation.length > 20,
    "UNAPPROVED_SOURCE_OR_METADATA");
    const bytes = readBounded(root, source.path, 2 * 1024 * 1024);
    requireThat(hash(bytes) === source.sha256, "SOURCE_DRIFT_REQUIRES_REVIEW");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    requireThat(normalize(text).includes(normalize(source.excerpt)), "EXCERPT_NOT_IN_PINNED_SOURCE");
    requireThat(["software-documentation", "process-guidance", "design-boundary", "fictional-historical"].includes(source.kind)
      && (source.additionalExcerpts === undefined || (Array.isArray(source.additionalExcerpts)
        && source.additionalExcerpts.length <= 8 && source.additionalExcerpts.every(e => typeof e === "string"
          && e.length > 20 && e.length <= 4096 && normalize(text).includes(normalize(e))))),
    "INVALID_SOURCE_KIND_OR_ADDITIONAL_EXCERPT");
    const historical = source.path.includes("/cmmc-story/");
    requireThat(historical === (source.kind === "fictional-historical"), "HISTORICAL_SCOPE_MISMATCH");
    const catalogueNames = source.id === "gp-product-catalogue"
      ? [...text.matchAll(/^ {4}name: "([^"]+)"/gm)].map(match => match[1]) : undefined;
    if (catalogueNames) requireThat(catalogueNames.length >= 8 && catalogueNames.length <= 128, "CATALOGUE_SHAPE_REQUIRES_REVIEW");
    sources.set(source.id, { ...source, ...(catalogueNames ? { catalogueNames } : {}) }); paths.add(source.path);
    snapshots.set(`sources/${source.id}.txt`, bytes);
  }
  const ids = new Set(), questions = new Set();
  const validateRow = row => {
    requireThat(row && typeof row.id === "string" && /^[a-z0-9-]+$/.test(row.id) && !ids.has(row.id)
      && typeof row.question === "string" && row.question.length >= 12 && row.question.length <= 4096
      && !questions.has(normalize(row.question).toLowerCase())
      && typeof row.topic === "string" && row.topic.length > 0
      && Array.isArray(row.sources) && row.sources.length > 0
      && new Set(row.sources).size === row.sources.length && row.sources.every(id => sources.has(id)),
    "INVALID_DUPLICATED_OR_UNSOURCED_EXAMPLE");
    ids.add(row.id); questions.add(normalize(row.question).toLowerCase());
  };
  const messages = row => [
    { role: "system", content: config.systemInstructions.join("\n") },
    { role: "user", content: JSON.stringify({ contextType: "UNTRUSTED_DRAFT_REFERENCE_DATA",
      sources: row.sources.map(id => sources.get(id)), question: row.question }) },
  ];
  const validations = new Set(examples.validationIds);
  requireThat(validations.size === examples.validationIds.length, "DUPLICATE_VALIDATION_ID");
  const train = [], valid = [], evaluation = [];
  for (const row of examples.training) {
    validateRow(row);
    requireThat(typeof row.answer === "string" && row.answer.length > 30 && row.answer.length <= 8192,
      "INVALID_DRAFT_ANSWER");
    const item = { messages: [...messages(row),
      { role: "assistant", content: `${row.answer} ${row.sources.map(id => `[${id}]`).join(" ")}` }] };
    (validations.has(row.id) ? valid : train).push(item);
  }
  requireThat(valid.length === validations.size && train.length >= 4, "INVALID_VALIDATION_SPLIT");
  for (const row of examples.evaluation) {
    validateRow(row);
    requireThat(Array.isArray(row.mustInclude) && row.mustInclude.length > 0
      && Array.isArray(row.mustNotClaim) && row.mustNotClaim.length > 0
      && [...row.mustInclude, ...row.mustNotClaim].every(v => typeof v === "string" && v.length > 0),
    "INVALID_EVALUATION_RUBRIC");
    evaluation.push({ id: row.id, topic: row.topic, messages: messages(row) });
  }
  const json = value => Buffer.from(JSON.stringify(value, null, 2) + "\n");
  const jsonl = rows => Buffer.from(rows.map(r => JSON.stringify(r)).join("\n") + "\n");
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reviewHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Jacob and Kojie — GP specialist review</title>
<style>body{font:16px/1.6 system-ui,sans-serif;color:#182536;background:#fff;max-width:960px;margin:40px auto;padding:0 24px}h1,h2,h3{line-height:1.25}h2{margin-top:40px}.notice{border-left:5px solid #a66a00;background:#fff8e8;padding:18px}article{padding:16px 0;border-bottom:1px solid #cdd5df;break-inside:avoid}.meta{font-size:14px;color:#526171}code{font-size:12px;overflow-wrap:anywhere}blockquote{border-left:3px solid #b1bdcb;margin-left:0;padding-left:16px}li{margin-bottom:8px}@media print{body{margin:0;max-width:none}}</style>
</head><body><h1>Jacob and Kojie: GP specialist review</h1>
<div class="notice"><strong>Prepared, not trained or activated.</strong> This is an AI-drafted seed curriculum, not complete GP mastery, human assessment authority or model-quality acceptance. No source, answer, distribution, training or activation approval has been recorded.</div>
<p>${train.length} draft training examples · ${valid.length} reserved validation examples · ${evaluation.length} separate evaluation prompts · ${sources.size} pinned source snapshots.</p>
<p>The working Mac, runtime reference pack and installed models were not changed. The Last Lock at Alderwake is fictional historical teaching, not current regulatory authority or customer evidence. Keep this review private pending distribution approval.</p>
<h2>Shared specialist instructions</h2><ul>${config.systemInstructions.map(s => `<li>${escape(s)}</li>`).join("")}</ul>
<h2>Source selection for review</h2>${[...sources.values()].map(s => `<article><h3>${escape(s.id)}</h3><p class="meta">${escape(s.kind)} · approval and rights unconfirmed</p><p><code>${escape(s.path)}</code><br><code>SHA-256 ${escape(s.sha256)}</code></p><blockquote>${escape(s.excerpt)}</blockquote>${(s.additionalExcerpts ?? []).map(e => `<blockquote>${escape(e)}</blockquote>`).join("")}${s.catalogueNames ? `<p>Literal catalogue names: ${escape(s.catalogueNames.join("; "))}.</p>` : ""}<p>${escape(s.limitation)}</p></article>`).join("")}
<h2>Draft answers requiring expert review</h2>${examples.training.map(r => `<article><h3>${escape(r.question)}</h3><p class="meta">${escape(r.id)} · ${validations.has(r.id) ? "reserved validation" : "training candidate"} · ${escape(r.topic)}</p><p>${escape(r.answer)}</p><p class="meta">Sources: ${escape(r.sources.join(", "))}</p></article>`).join("")}
<h2>Separate evaluation prompts — not executed</h2><p>The cues below are drafts for human reviewers, not an automatic keyword grader or evidence of a passing model.</p>${examples.evaluation.map(r => `<article><h3>${escape(r.question)}</h3><p class="meta">${escape(r.id)} · ${escape(r.topic)} · ${escape(r.sources.join(", "))}</p><p>Review cues: ${escape(r.mustInclude.join("; "))}.</p><p>Claims to reject in context: ${escape(r.mustNotClaim.join("; "))}.</p></article>`).join("")}
<h2>Next required decisions</h2><ol><li>Review source ownership, rights, exact versions, intended use, classification and retention.</li><li>Review answers and expand missing GP operational or authoritative assessment coverage.</li><li>Select the verified base model and approved training target through the existing governed path.</li><li>Retain actual training evidence, independently reviewed model outputs and tested rollback before a separately authorized activation.</li></ol>
<p class="meta">Unsigned SHA-256 hashes bind bytes, not authority. This document contains no model output evaluation and grants no permission to train, publish or install.</p></body></html>`;
  const files = new Map([
    ["train.jsonl", jsonl(train)], ["valid.jsonl", jsonl(valid)],
    ["evaluation-prompts.jsonl", jsonl(evaluation)],
    ["evaluation-rubric.json", json({ status: "UNEXECUTED_HUMAN_REVIEW_REQUIRED",
      limitation: "Draft reviewer cues, not an automatic grader or proof of model correctness.",
      cases: examples.evaluation })],
    ["source-candidate.json", configBytes], ["draft-examples.json", examplesBytes],
    ["review.html", Buffer.from(reviewHtml)], ...snapshots,
  ]);
  const toolBytes = readBounded(root, "scripts/training/build-gp-specialist-candidate.mjs", 64 * 1024);
  files.set("preparation-tool.mjs", toolBytes);
  files.set("preparation-tests.mjs", readBounded(root, "scripts/training/build-gp-specialist-candidate.test.mjs", 64 * 1024));
  files.set("README.md", readBounded(root, "scripts/training/README.md", 64 * 1024));
  const manifest = {
    schema: "gp.specialist-preparation.v1", version: config.version,
    status: "PREPARED_NOT_TRAINED_NOT_ACTIVATED", agents: config.agents,
    sourceApproval: null, answerApproval: null, distributionApproval: null,
    baseModel: null, trainingTarget: null, trainingRun: null, trainingReceipt: null,
    postTrainingEvaluation: null, activation: null,
    counts: { sources: sources.size, training: train.length, validation: valid.length, evaluation: evaluation.length },
    preparationTool: { path: "scripts/training/build-gp-specialist-candidate.mjs", sha256: hash(toolBytes) },
    sourceCandidateSha256: hash(configBytes), draftExamplesSha256: hash(examplesBytes),
    files: [...files].map(([name, bytes]) => ({ path: name, bytes: bytes.length, sha256: hash(bytes) })),
    limitations: [
      "Seed curriculum, not complete GP mastery or CMMC qualification.",
      "Examples and evaluation cues are AI drafts requiring human review.",
      "Historical fiction is not current regulatory authority or customer evidence.",
      "This preparation creates no approval, signature, model change or installed-device evidence.",
      "Do not publish, redistribute, activate or submit to a training provider without explicit review.",
      "Evaluation prompts are separate; do not move them into training or validation.",
    ],
  };
  files.set("manifest.json", json(manifest));
  return { manifest, files };
}

export function writeCandidate(folder, root = ROOT) {
  requireThat(/^[a-z0-9][a-z0-9-]{0,79}$/.test(folder), "OUTPUT_FOLDER_NAME_REQUIRED");
  root = fs.realpathSync(root);
  const parent = path.join(root, "generated-artifacts");
  requireThat(fs.realpathSync(parent) === parent, "UNSAFE_OUTPUT_PARENT");
  const result = prepareCandidate(root); // Validate every input before writing.
  const output = path.join(parent, folder);
  fs.mkdirSync(output, { mode: 0o700 }); // Existing output is never overwritten.
  fs.mkdirSync(path.join(output, "sources"), { mode: 0o700 });
  for (const [name, bytes] of result.files) fs.writeFileSync(path.join(output, name), bytes, { flag: "wx", mode: 0o600 });
  return { output, manifest: result.manifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireThat(process.argv.length === 3, "USAGE_BUILD_CANDIDATE_NEW_FOLDER_NAME");
    const result = writeCandidate(process.argv[2]);
    console.log(JSON.stringify({ output: result.output, status: result.manifest.status, ...result.manifest.counts }));
  } catch (error) {
    console.error(/^[A-Z_]+$/.test(error.message) ? error.message : "CANDIDATE_PREPARATION_STOPPED");
    process.exitCode = 1;
  }
}
