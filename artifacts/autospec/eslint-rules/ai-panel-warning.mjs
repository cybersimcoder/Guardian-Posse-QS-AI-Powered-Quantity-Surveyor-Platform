import {
  AI_ENDPOINT_PATTERNS,
  AI_MODE_HOOK_NAMES,
  CALLEE_NAMES,
} from "./ai-panel-shared.mjs";

/**
 * ESLint rule: any file that fetches an AI-ish endpoint must also
 * reference the local-model slow-warning hook (`useIsLocalAiMode` from
 * `@/lib/aiConfig`).
 *
 * Mirrors guardian-qs's `ai-panel-warning` rule (Task #139), scoped to
 * this artifact's own AI endpoint(s) and hook list via
 * `ai-panel-shared.mjs`. See `.agents/memory/eslint-scoped-adoption.md`.
 *
 * Deliberately a blunt call-site scan (matches the URL argument of a
 * `fetch(...)` / `safeFetchJson(...)` call against a keyword list, then
 * checks whether the mode-hook name appears anywhere else in the file)
 * rather than full call-graph analysis, so it can false-positive on
 * genuinely-unrelated endpoints that merely match a keyword. If that
 * happens, either rename the endpoint to not look AI-ish, or add a
 * justified exemption via this rule's `exempt` option (see
 * `eslint.config.js`) — do NOT loosen the keyword list, since that's what
 * keeps this guard meaningful.
 */

function isStringOrTemplateLiteral(node) {
  return (
    (node.type === "Literal" && typeof node.value === "string") ||
    node.type === "TemplateLiteral"
  );
}

function getLiteralText(node, sourceCode) {
  // Use the raw source text (covers template literals with expressions,
  // e.g. `${API_BASE}/api/autospec-ai`) rather than trying to evaluate it.
  return sourceCode.getText(node);
}

function isTargetCallee(node) {
  if (node.type === "Identifier") {
    return CALLEE_NAMES.includes(node.name);
  }
  // e.g. `window.fetch(...)`
  if (node.type === "MemberExpression" && node.property.type === "Identifier") {
    return CALLEE_NAMES.includes(node.property.name);
  }
  return false;
}

export default {
  meta: {
    type: "problem",
    docs: {
      description:
        "AI-ish fetch calls must wire in the local-model slow-warning hook from @/lib/aiConfig",
    },
    schema: [
      {
        type: "object",
        properties: {
          exempt: {
            type: "boolean",
            description:
              "Set true (via an override in eslint.config.js) to exempt this file, with a reason in the override's comments.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missingWarningHook:
        "This file calls an AI-ish endpoint ({{url}}) but never references useIsLocalAiMode from @/lib/aiConfig, so local-model users (Ollama/LM Studio/mlx_lm.server, up to ~2 min/response) won't see a loading warning. Wire in that hook, or add a justified exemption override in eslint.config.js.",
    },
  },
  create(context) {
    const options = context.options[0] || {};
    if (options.exempt) {
      return {};
    }

    const sourceCode = context.sourceCode ?? context.getSourceCode();
    /** @type {{node: import("estree").Node, url: string}[]} */
    const aiCalls = [];
    let hasModeHookReference = false;

    return {
      Identifier(node) {
        if (AI_MODE_HOOK_NAMES.includes(node.name)) {
          hasModeHookReference = true;
        }
      },
      CallExpression(node) {
        if (!isTargetCallee(node.callee)) return;
        const [arg] = node.arguments;
        if (!arg || !isStringOrTemplateLiteral(arg)) return;

        const text = getLiteralText(arg, sourceCode);
        const isAiEndpoint = AI_ENDPOINT_PATTERNS.some((p) => p.test(text));
        if (!isAiEndpoint) return;

        aiCalls.push({ node, url: text });
      },
      "Program:exit"() {
        if (hasModeHookReference) return;
        for (const { node, url } of aiCalls) {
          context.report({ node, messageId: "missingWarningHook", data: { url } });
        }
      },
    };
  },
};
