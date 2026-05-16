import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { FIELD_MODE_CATALOG } from "../fieldModeCatalog";
import { ROLE_LANDINGS } from "../roleLandings";

/**
 * Sanitize TS/TSX source before regex extraction so we don't accept paths/
 * slugs that live in dead code, comments, or string literals. Without this,
 * a commented `<Route path="/foo" />` OR a string like
 * `const s = '<Route path="/foo" component={X} />'` would silently extend
 * the "valid" set and mask real catalog drift — exactly the failure mode the
 * drift guard exists to prevent.
 *
 * Two passes, applied in order:
 *   1. Strip comments: block (/* * /), JSX-comment leftover `{}`, line (//)
 *   2. Strip string/template literals: "..."  '...'  `...`  (escapes honored)
 *
 * Comments are stripped first so a string sitting inside a comment doesn't
 * survive the string-stripping pass.
 */
function stripCommentsAndStrings(src: string): string {
  const noComments = src
    .replace(/\/\*[\s\S]*?\*\//g, "")          // /* block */ and JSX-inner /* */
    .replace(/\{\s*\}/g, "")                    // empty {} left over from {/* */}
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");      // // line (avoid http://)

  // Neutralize ONLY string literals whose contents look code-like — i.e.
  // contain `<`, `{`, `}`, or a nested quote. Legitimate route paths and
  // kit slugs are slash-and-hyphen-and-alphanumeric only, so they survive.
  // Doc/snippet strings like `'<Route path="/x" component={Y} />'` or
  // `'slug: "ghost", name: "x"'` get wiped to empty before the consumer
  // regexes run, so they cannot pollute the extracted set.
  const suspicious = /[<{}"']/;
  const neutralize = (delim: string) => (m: string, body: string) =>
    suspicious.test(body) ? `${delim}${delim}` : m;

  return noComments
    .replace(/"((?:[^"\\\n]|\\.)*)"/g, neutralize('"'))
    .replace(/'((?:[^'\\\n]|\\.)*)'/g, neutralize("'"))
    .replace(/`((?:[^`\\]|\\.)*)`/g, neutralize("`"));
}

// ─────────────────────────────────────────────────────────────────────────────
// Organizational-layer integrity test.
//
// The static catalogs (fieldModeCatalog + roleLandings) reference:
//   • mirrored /calc/* paths in artifacts/guardian-qs/src/routes/calcRoutes.tsx
//   • project-scoped pages in artifacts/guardian-qs/src/App.tsx
//   • workflow kit slugs seeded in artifacts/api-server/src/lib/seedCalcWorkflows.ts
//
// If anyone renames or removes a path/slug without updating the catalog,
// this test fails loudly BEFORE the dead link reaches the user. This is the
// CI-guard the architect recommended after reviewing features #4 and #5.
// ─────────────────────────────────────────────────────────────────────────────

const REPO_ROOT      = resolve(__dirname, "../../../../..");
const CALC_ROUTES_FP = resolve(REPO_ROOT, "artifacts/guardian-qs/src/routes/calcRoutes.tsx");
const APP_TSX_FP     = resolve(REPO_ROOT, "artifacts/guardian-qs/src/App.tsx");
const SEED_WF_FP     = resolve(REPO_ROOT, "artifacts/api-server/src/lib/seedCalcWorkflows.ts");

function extractCalcPaths(src?: string): Set<string> {
  const text = stripCommentsAndStrings(src ?? readFileSync(CALC_ROUTES_FP, "utf8"));
  // calcRoutes.tsx is auto-generated and declares routes as
  //   <Route path="/alara-calculator" component={AlaraCalculator} />
  // i.e. paths are bare slugs (not prefixed with /calc). The catalogs store
  // the path as it appears in the route definition. We anchor on the
  // `component=` attribute that immediately follows `path=` in the generated
  // output so plain string literals like `const x = "/foo"` can't slip in.
  const set = new Set<string>();
  const re = /<Route\s+path="([^"]+)"\s+component=/g;
  for (const m of text.matchAll(re)) set.add(m[1]!);
  return set;
}

function extractProjectPagePaths(src?: string): Set<string> {
  const text = stripCommentsAndStrings(src ?? readFileSync(APP_TSX_FP, "utf8"));
  // Routes look like  <Route path="/projects/:id/marssim" ...>
  // We capture the trailing segment(s) after /projects/:id.
  const set = new Set<string>();
  // Anchor the project root itself (no trailing segment) so role data can also
  // reference "" if it ever wants to land on the dashboard root.
  set.add("");
  const re = /<Route\s+path="\/projects\/:id(\/[a-z0-9-]+)"/g;
  for (const m of text.matchAll(re)) set.add(m[1]!);
  return set;
}

function extractSeededKitSlugs(src?: string): Set<string> {
  const text = stripCommentsAndStrings(src ?? readFileSync(SEED_WF_FP, "utf8"));
  // Kit objects in seedCalcWorkflows.ts look like
  //   { slug: "decom-survey", name: "Decommissioning Survey", description: ... }
  // and we only want top-level kit slugs, not step slugs. Match `slug:` that
  // is followed (within the same object literal) by `name:` — step records
  // use different sibling keys (stepTitle/order) so this disambiguates.
  const set = new Set<string>();
  const re = /slug:\s*"([a-z0-9-]+)"\s*,\s*name:/g;
  for (const m of text.matchAll(re)) set.add(m[1]!);
  return set;
}

describe("organizational-layer catalog integrity", () => {
  const calcPaths    = extractCalcPaths();
  const projectPages = extractProjectPagePaths();
  const kitSlugs     = extractSeededKitSlugs();

  it("calcRoutes.tsx exposes the full mirrored calc surface (parser sanity check)", () => {
    // Sanity-check the parser before we trust set membership in subsequent tests.
    // The mirror is 274 routes per the project goal; allow a small floor for
    // future additions but fail loudly if the regex is silently broken.
    expect(calcPaths.size).toBeGreaterThanOrEqual(270);
  });

  describe("FIELD_MODE_CATALOG", () => {
    it("every path exists in the mirrored calc routes", () => {
      const missing = FIELD_MODE_CATALOG
        .map((c) => c.path)
        .filter((p) => !calcPaths.has(p));
      expect(missing, `Field-mode catalog references nonexistent /calc paths: ${missing.join(", ")}`).toEqual([]);
    });

    it("every entry carries a non-empty whyFieldReady (HONESTY rule)", () => {
      const empty = FIELD_MODE_CATALOG.filter((c) => !c.whyFieldReady?.trim());
      expect(empty.map((c) => c.path)).toEqual([]);
    });

    it("paths are unique (no duplicates within the catalog)", () => {
      const paths = FIELD_MODE_CATALOG.map((c) => c.path);
      expect(paths.length).toBe(new Set(paths).size);
    });
  });

  describe("ROLE_LANDINGS", () => {
    it("every dailyCalcs path exists in the mirrored calc routes", () => {
      const missing: string[] = [];
      for (const role of ROLE_LANDINGS) {
        for (const c of role.dailyCalcs) {
          if (!calcPaths.has(c.path)) missing.push(`${role.slug} → ${c.path}`);
        }
      }
      expect(missing, `Role-landing dailyCalcs reference nonexistent /calc paths: ${missing.join(", ")}`).toEqual([]);
    });

    it("every projectPages path exists under /projects/:id/*", () => {
      const missing: string[] = [];
      for (const role of ROLE_LANDINGS) {
        for (const p of role.projectPages) {
          if (!projectPages.has(p.path)) missing.push(`${role.slug} → ${p.path}`);
        }
      }
      expect(missing, `Role-landing projectPages reference nonexistent /projects/:id paths: ${missing.join(", ")}`).toEqual([]);
    });

    it("every recommendedKit.slug references a seeded workflow kit", () => {
      const missing: string[] = [];
      for (const role of ROLE_LANDINGS) {
        if (role.recommendedKit && !kitSlugs.has(role.recommendedKit.slug)) {
          missing.push(`${role.slug} → ${role.recommendedKit.slug}`);
        }
      }
      expect(missing, `Role landings recommend non-seeded kit slugs: ${missing.join(", ")}`).toEqual([]);
    });

    it("role slugs are unique", () => {
      const slugs = ROLE_LANDINGS.map((r) => r.slug);
      expect(slugs.length).toBe(new Set(slugs).size);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Negative parser tests — confirm the comment-stripping + anchored regexes
  // do NOT accept dead code as a valid route/slug. Without these guards, a
  // commented-out <Route path="/ghost" /> would silently extend the "valid"
  // set, defeating the whole purpose of this drift guard.
  // ───────────────────────────────────────────────────────────────────────────
  describe("parser robustness (negative fixtures)", () => {
    it("ignores commented-out <Route> lines (//, /* */, JSX {/* */})", () => {
      const fixture = `
        <Route path="/real-route" component={Real} />
        // <Route path="/ghost-line-comment" component={Ghost} />
        /* <Route path="/ghost-block-comment" component={Ghost} /> */
        {/* <Route path="/ghost-jsx-comment" component={Ghost} /> */}
      `;
      const paths = extractCalcPaths(fixture);
      expect(paths.has("/real-route")).toBe(true);
      expect(paths.has("/ghost-line-comment")).toBe(false);
      expect(paths.has("/ghost-block-comment")).toBe(false);
      expect(paths.has("/ghost-jsx-comment")).toBe(false);
    });

    it("ignores plain string literals that happen to look like paths", () => {
      // Without the `component=` anchor, a `const url = "/api/foo"` would
      // be misread as a valid route. Confirm that doesn't happen.
      const fixture = `
        const url = "/foo-string-literal";
        const msg = "Visit /bar-in-prose for help";
        <Route path="/real-route" component={Real} />
      `;
      const paths = extractCalcPaths(fixture);
      expect(paths.has("/real-route")).toBe(true);
      expect(paths.has("/foo-string-literal")).toBe(false);
      expect(paths.has("/bar-in-prose")).toBe(false);
    });

    it("ignores commented-out kit slug entries in seed source", () => {
      const fixture = `
        const KITS = [
          { slug: "real-kit", name: "Real Kit", description: "x" },
          // { slug: "ghost-kit", name: "Ghost", description: "x" },
          /* { slug: "block-ghost", name: "Ghost", description: "x" }, */
        ];
      `;
      const slugs = extractSeededKitSlugs(fixture);
      expect(slugs.has("real-kit")).toBe(true);
      expect(slugs.has("ghost-kit")).toBe(false);
      expect(slugs.has("block-ghost")).toBe(false);
    });

    it("ignores route-like JSX embedded inside a string literal", () => {
      // A documentation/example string that happens to contain a full
      // `<Route path="/x" component={Y} />` must NOT enter the valid set.
      const fixture = `
        const docExample = '<Route path="/ghost-in-string" component={X} />';
        const docExample2 = "<Route path=\\"/ghost-in-dq-string\\" component={Y} />";
        <Route path="/real-route" component={Real} />
      `;
      const paths = extractCalcPaths(fixture);
      expect(paths.has("/real-route")).toBe(true);
      expect(paths.has("/ghost-in-string")).toBe(false);
      expect(paths.has("/ghost-in-dq-string")).toBe(false);
    });

    it("ignores slug:/name: patterns embedded inside a string literal", () => {
      // A code-snippet string that quotes a fake kit entry must NOT enter
      // the seeded-slug set.
      const fixture = `
        const snippet = 'slug: "ghost-from-snippet", name: "x"';
        const KITS = [
          { slug: "real-kit", name: "Real Kit", description: "x" },
        ];
      `;
      const slugs = extractSeededKitSlugs(fixture);
      expect(slugs.has("real-kit")).toBe(true);
      expect(slugs.has("ghost-from-snippet")).toBe(false);
    });

    it("does not collect step-level slugs as kit slugs", () => {
      // Step records have `slug:` but are followed by other keys, not `name:`.
      const fixture = `
        const KITS = [
          { slug: "real-kit", name: "Real Kit", description: "x",
            steps: [
              { slug: "step-one", stepTitle: "First", order: 1 },
              { slug: "step-two", stepTitle: "Second", order: 2 },
            ] },
        ];
      `;
      const slugs = extractSeededKitSlugs(fixture);
      expect(slugs.has("real-kit")).toBe(true);
      expect(slugs.has("step-one")).toBe(false);
      expect(slugs.has("step-two")).toBe(false);
    });
  });
});
