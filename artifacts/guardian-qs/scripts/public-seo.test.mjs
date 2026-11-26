import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import pages from "../src/lib/public-seo.json" with { type: "json" };
import { publicDocument, publicSeoPlugin } from "./public-seo.mjs";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");

test("public shell makes no free, patent, compliance, performance or invented offer claims", () => {
  assert.doesNotMatch(html, /263|504|patent.pending|free calculators|no latency|priceCurrency|FAQPage|BreadcrumbList|SoftwareApplication/i);
  const ld = JSON.parse(html.match(/id="public-identity">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(ld["@graph"].map(item => item["@type"]), ["Organization", "WebSite"]);
  assert.match(html, /Products and calculator packages are paid offerings/);
});

test("every sitemap entry is a reviewed canonical public page without made-up dates", () => {
  const sitemap = read("public/sitemap.xml");
  const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(locations, Object.keys(pages).map(path => `https://guardianposse.com${path}`));
  assert.doesNotMatch(sitemap, /:id|:slug|lastmod|\/projects?\/|preview|sandbox|sign-in|dashboard|llms\.txt/);
  const robots = read("public/robots.txt");
  assert.equal((robots.match(/User-agent:/g) ?? []).length, 1);
  assert.match(robots, /Disallow: \/guardian-qs\/projects\//);
  assert.match(robots, /Sitemap: https:\/\/guardianposse.com\/sitemap.xml/);
});

test("source metadata matches the shared rendered metadata for each public route", () => {
  for (const [path, page] of Object.entries(pages)) {
    const result = publicDocument(html, path);
    const escaped = page.title.replaceAll("&", "&amp;");
    assert.ok(result.includes(`<title>${escaped}</title>`));
    assert.ok(result.includes(`rel="canonical" href="https://guardianposse.com${path}"`));
    assert.ok(result.includes(`property="og:url" content="https://guardianposse.com${path}"`));
    assert.equal((result.match(/rel="canonical"/g) ?? []).length, 1);
  }
  const other = publicDocument(html, "/projects/123/marssim");
  assert.doesNotMatch(other, /rel="canonical"|id="public-identity"|Governed from Project/);
});

test("production emits real public documents with bundled assets and preserves customer HTML", () => {
  const files = [];
  const plugin = publicSeoPlugin();
  plugin.generateBundle.call({ emitFile: file => files.push(file) }, {}, {
    "index.html": { type: "asset", source: html.replace("/src/main.tsx", "/assets/app.js") },
  });
  assert.equal(files.length, Object.keys(pages).length - 1);
  for (const file of files) {
    assert.match(file.source, /\/assets\/app\.js/);
    assert.ok(file.source.includes(`https://guardianposse.com/${file.fileName.replace("/index.html", "")}`));
  }
  assert.equal(plugin.transformIndexHtml("CUSTOMER", { filename: "/app/brown-federal-demo/index.html", path: "/brown-federal-demo" }), "CUSTOMER");
  const dev = plugin.transformIndexHtml(html, { filename: "/app/index.html", path: "/index.html", originalUrl: "/about?source=test" });
  assert.match(dev, /rel="canonical" href="https:\/\/guardianposse.com\/about"/);
});

test("clean public routes select their documents before the protected SPA fallback", () => {
  const manifest = read(".replit-artifact/artifact.toml");
  const rewrites = [...manifest.matchAll(/from = "([^"]+)"\s+to = "([^"]+)"/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(rewrites, [
    ...Object.keys(pages).filter(p => p !== "/").map(p => [p, `${p}/index.html`]),
    ["/*", "/index.html"],
  ]);
  let middleware;
  publicSeoPlugin().configurePreviewServer({ middlewares: { use: fn => { middleware = fn; } } });
  const known = { url: "/about?source=test" };
  const workspace = { url: "/projects/17/marssim" };
  const signIn = { url: "/sign-in/factor-one" };
  for (const req of [known, workspace, signIn]) middleware(req, {}, () => {});
  assert.equal(known.url, "/about/index.html?source=test");
  assert.equal(workspace.url, "/projects/17/marssim");
  assert.equal(signIn.url, "/sign-in/factor-one");
});
