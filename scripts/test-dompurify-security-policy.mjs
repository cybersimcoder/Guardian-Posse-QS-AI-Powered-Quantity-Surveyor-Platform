import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const app = createRequire(new URL("../artifacts/guardian-qs/package.json", import.meta.url));
const { JSDOM } = app("jsdom");

// Follow both actual consumers, not a possibly stale root or store resolution.
for (const consumer of ["jspdf", "posthog-js"]) {
  const fromConsumer = createRequire(app.resolve(consumer));
  const createDOMPurify = fromConsumer("dompurify");

  test(`${consumer} resolves the patched DOMPurify release`, () => {
    assert.equal(createDOMPurify.version, "3.5.1");
  });

  test(`${consumer} preserves safe markup and removes script entry points`, () => {
    const { window } = new JSDOM("");
    try {
      const purify = createDOMPurify(window);
      const clean = purify.sanitize(
        '<p>Retain <strong>reviewed text</strong></p><script>forbidden()</script>' +
        '<img src="x" onerror="forbidden()"><a href="javascript:forbidden()">link</a>',
      );
      const output = window.document.createElement("div");
      output.innerHTML = clean;
      assert.equal(output.querySelector("strong")?.textContent, "reviewed text");
      assert.equal(output.querySelector("script"), null);
      assert.equal(output.querySelector("img")?.hasAttribute("onerror"), false);
      assert.equal(output.querySelector("a")?.hasAttribute("href"), false);
    } finally {
      window.close();
    }
  });

  test(`${consumer} does not reassemble template expressions after reparsing`, () => {
    const { window } = new JSDOM("");
    try {
      const purify = createDOMPurify(window);
      // GHSA-hrxw-jjj6-2g2j's nested-form shape, with an inert marker only.
      // No template engine or script execution is enabled in this fixture.
      for (const input of [
        "<p>{{auditMarker}}</p>",
        "<form><div>{</form><form>{auditMarker}</form>}",
      ]) {
        const clean = purify.sanitize(input, { SAFE_FOR_TEMPLATES: true });
        const output = window.document.createElement("div");
        output.innerHTML = clean;
        assert.doesNotMatch(output.textContent, /\{\{|\}\}/);
      }
    } finally {
      window.close();
    }
  });
}
