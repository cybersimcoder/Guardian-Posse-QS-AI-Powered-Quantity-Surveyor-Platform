import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "The initial host-routing script must exist");

function redirects(hostname, pathname = "/", search = "", hash = "") {
  const destinations = [];
  runInNewContext(script, {
    location: { hostname, pathname, search, hash, replace: url => destinations.push(url) },
  }, { timeout: 1000 });
  return destinations;
}

test("Guardian Posse stays on its own domain, including deep links", () => {
  for (const host of ["guardianposse.com", "www.guardianposse.com"]) {
    assert.deepEqual(redirects(host, "/sign-in", "?next=%2Fdashboard", "#return"), []);
  }
});

test("Kojie legacy aliases still preserve paths, query strings and fragments", () => {
  for (const host of ["kojieai.com", "www.kojieai.com", "kojak.works", "www.kojak.works"]) {
    assert.deepEqual(redirects(host, "/dashboard", "?project=42", "#evidence"), [
      "https://kojie.works/dashboard?project=42#evidence",
    ]);
  }
});

test("Kojie, preview and local hosts remain unaffected", () => {
  for (const host of ["kojie.works", "localhost", "127.0.0.1", "example.replit.dev"]) {
    assert.deepEqual(redirects(host), []);
  }
});

test("Address-bar preservation does not change the search-engine canonical", () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/kojie\.works\/"\s*\/?>/);
});
