// Trusted parser driver only. API text is parsed as data, never imported/evaluated.
import { createHash } from "node:crypto";
import { isBuiltin } from "node:module";

const digest = value => createHash("sha256").update(value).digest("hex");
const safeSpecifier = /^[A-Za-z0-9_@./:+-]{1,300}$/;
const literal = node => node?.type === "Literal" && typeof node.value === "string" ? node.value :
  node?.type === "TemplateLiteral" && node.expressions.length === 0 ? node.quasis[0].value.cooked : null;

function analyze(acorn, file) {
  let ast;
  try {
    ast = acorn.parse(file.code, {
      ecmaVersion: "latest",
      sourceType: file.path.endsWith(".cjs") ? "script" : "module",
      allowReturnOutsideFunction: file.path.endsWith(".cjs"),
    });
  } catch (error) {
    // Never echo parser messages, tokens or source snippets.
    return { path: file.path, sha256: file.sha256, status: "PARSE_FAILED",
      failure: { position: Number.isInteger(error.pos) ? error.pos : null,
        line: error.loc?.line ?? null, column: error.loc?.column ?? null } };
  }
  const facts = new Map();
  const unresolved = { nonliteralDynamicImports: 0, nonliteralRequireCalls: 0,
    loaderAliasInitializers: 0, requireResolveCalls: 0, withheldSpecifiers: 0 };
  let visited = 0, templateExpressionsParsed = 0, regexLiteralsParsed = 0;
  const add = (kind, source) => {
    if (typeof source !== "string" || !safeSpecifier.test(source) ||
        source.startsWith("/") || source.includes("://")) {
      unresolved.withheldSpecifiers++;
      return;
    }
    facts.set(kind + "\0" + source, { kind, specifier: source, builtin: isBuiltin(source) });
  };
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (++visited > 12000000) throw Error("AST_BOUND");
    if (node.type === "ImportDeclaration") add("import-statement", node.source.value);
    if ((node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") && node.source)
      add("export-from", node.source.value);
    if (node.type === "ImportExpression") {
      const source = literal(node.source);
      if (source === null) unresolved.nonliteralDynamicImports++;
      else add("dynamic-import", source);
    }
    if (node.type === "CallExpression" && node.callee.type === "Identifier" &&
        /^(require|__require\d*)$/.test(node.callee.name)) {
      const source = node.arguments.length === 1 ? literal(node.arguments[0]) : null;
      if (source === null) unresolved.nonliteralRequireCalls++;
      else add("require-call-syntactic", source);
    }
    if (node.type === "CallExpression" && node.callee.type === "MemberExpression" &&
        node.callee.object.type === "Identifier" && node.callee.object.name === "require" &&
        node.callee.property.type === "Identifier" && node.callee.property.name === "resolve")
      unresolved.requireResolveCalls++;
    if (node.type === "VariableDeclarator" && node.init &&
        ((node.init.type === "Identifier" && /require/i.test(node.init.name)) ||
         (node.init.type === "CallExpression" && node.init.callee.type === "Identifier" &&
          /createRequire/i.test(node.init.callee.name))))
      unresolved.loaderAliasInitializers++;
    if (node.type === "TemplateLiteral") templateExpressionsParsed += node.expressions.length;
    if (node.type === "Literal" && node.regex) regexLiteralsParsed++;
    for (const key of Object.keys(node)) {
      if (key === "start" || key === "end") continue;
      const value = node[key];
      if (Array.isArray(value)) {
        for (const child of value) if (child && typeof child === "object" && typeof child.type === "string")
          stack.push(child);
      } else if (value && typeof value === "object" && typeof value.type === "string") stack.push(value);
    }
  }
  if (facts.size > 4096) throw Error("FACT_BOUND");
  return { path: file.path, sha256: file.sha256, status: "AST_PARSED",
    imports: [...facts.values()].sort((a, b) => a.specifier.localeCompare(b.specifier) || a.kind.localeCompare(b.kind)),
    unresolved, templateExpressionsParsed, regexLiteralsParsed };
}

try {
  let input = "";
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input) > 300 * 1024 * 1024) throw Error("INPUT_BOUND");
  }
  const request = JSON.parse(input);
  if (process.platform !== request.requiredPlatform || process.arch !== request.requiredArchitecture ||
      Number(process.versions.node.split(".")[0]) < 22) throw Error("NODE_RUNTIME");
  if (digest(request.parserSource) !== request.parserSha256 || request.parserSource.length > 1024 * 1024)
    throw Error("PARSER_PIN");
  const acorn = await import("data:text/javascript;base64," + Buffer.from(request.parserSource).toString("base64"));
  if (acorn.version !== request.parserVersion || request.parserVersion !== "8.16.0") throw Error("PARSER_VERSION");
  if (!Array.isArray(request.files) || request.files.length > 4096) throw Error("FILE_BOUND");
  const files = [];
  for (const file of request.files) {
    if (!/^artifacts\/api-server\/dist\/[A-Za-z0-9_./+-]+\.[cm]?js$/.test(file.path) ||
        Buffer.byteLength(file.code) > 32 * 1024 * 1024 || digest(file.code) !== file.sha256)
      throw Error("FILE_PIN");
    files.push(analyze(acorn, file));
  }
  const result = { schema: "gp.mac-hub.ast-parser-result.v1", parser: "acorn",
    parserVersion: acorn.version, nodeVersion: process.versions.node,
    platform: process.platform, architecture: process.arch, files };
  const output = JSON.stringify(result);
  if (Buffer.byteLength(output) > 8 * 1024 * 1024) throw Error("OUTPUT_BOUND");
  process.stdout.write(output + "\n");
} catch {
  process.stdout.write(JSON.stringify({schema: "gp.mac-hub.ast-parser-result.v1", status: "PARSER_STOPPED"}) + "\n");
  process.exitCode = 1;
}
