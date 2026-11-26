// Public, read-only observations. No sign-in, cookies, private project data or
// Search Console access. Measurements are one-run lab observations, NOT CrUX.
import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";

const origin = process.argv[2];
if (!origin || !/^https?:\/\//.test(origin)) throw new Error("Supply an explicit approved public or preview origin");
const pages = JSON.parse(await readFile(new URL("../artifacts/guardian-qs/src/lib/public-seo.json", import.meta.url)));
const out = process.argv[3] || "generated-artifacts/search-readiness/audit.json";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--no-sandbox"] });
const throttle = process.env.SEO_THROTTLE === "1";
const results = { observedAt: new Date().toISOString(), origin, methodology: `Chromium, unauthenticated; 390x844 mobile 1x; ${throttle ? "4x CPU, 1.6 Mbps down/750 Kbps up, 150 ms latency for root only" : "no CPU or network throttling"}; 15-second root observation after DOMContentLoaded. No field or INP claim.`, pages: [] };
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  for (const route of [...Object.keys(pages), "/search-readiness-nonexistent-2227", "/dashboard", "/projects/17/marssim", "/sign-in"]) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    await page.addInitScript(() => {
      window.__lab = { lcpMs: null, cls: 0, longTaskMs: 0 };
      for (const type of ["largest-contentful-paint", "layout-shift", "longtask"]) {
        try {
          new PerformanceObserver(list => list.getEntries().forEach(e => {
            if (type === "largest-contentful-paint") window.__lab.lcpMs = e.startTime;
            if (type === "layout-shift" && !e.hadRecentInput) window.__lab.cls += e.value;
            if (type === "longtask") window.__lab.longTaskMs += e.duration;
          })).observe({ type, buffered: true });
        } catch {}
      }
    });
    if (route === "/" && throttle) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1600000 / 8, uploadThroughput: 750000 / 8 });
    }
    try {
      const address = new URL(route, origin).href;
      const sourceResponse = await context.request.get(address);
      const initial = await sourceResponse.text();
      const response = await page.goto(address, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(route === "/" ? 15000 : 3000);
      const observed = await page.evaluate(() => ({
        finalUrl: location.href, title: document.title,
        canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
        description: document.querySelector('meta[name="description"]')?.content ?? null,
        robots: document.querySelector('meta[name="robots"]')?.content ?? null,
        socialImage: document.querySelector('meta[property="og:image"]')?.content ?? null,
        headings: [...document.querySelectorAll("h1,h2,h3")].map(h => ({ level: h.tagName, text: h.textContent.trim() })),
        viewport: innerWidth, documentWidth: document.documentElement.scrollWidth,
        crawlableLinks: document.querySelectorAll("a[href]").length,
        unnamedButtons: [...document.querySelectorAll("button")].filter(b => !b.innerText.trim() && !b.getAttribute("aria-label") && !b.getAttribute("title")).length,
        images: [...document.images].map(img => ({
          src: new URL(img.src).pathname, alt: img.getAttribute("alt"),
          width: img.getAttribute("width"), height: img.getAttribute("height"), loading: img.loading,
          naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
          belowFold: img.getBoundingClientRect().top >= innerHeight,
        })),
        lab: { ...window.__lab, fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null, ttfbMs: performance.getEntriesByType("navigation")[0]?.responseStart ?? null },
      }));
      results.pages.push({ route, status: response.status(), contentType: response.headers()["content-type"], initialCanonical: initial.match(/rel="canonical" href="([^"]+)"/)?.[1] ?? null, initialRobots: initial.match(/name="robots" content="([^"]+)"/)?.[1] ?? null, initialDescription: initial.match(/name="description" content="([^"]+)"/)?.[1] ?? null, staleSourceClaims: /263 free|504 patent|"price":\s*"0"|no latency penalty/i.test(initial), ...observed, errors });
    } catch (err) {
      results.pages.push({ route, error: err.message });
    } finally { await page.close(); }
  }
  const imageResponse = await context.request.get(new URL("/opengraph.jpg", origin).href);
  const imagePage = await context.newPage();
  await imagePage.goto(new URL("/opengraph.jpg", origin).href);
  results.socialImage = { status: imageResponse.status(), contentType: imageResponse.headers()["content-type"], bytes: (await imageResponse.body()).length, dimensions: await imagePage.locator("img").evaluate(i => [i.naturalWidth, i.naturalHeight]) };
  await mkdir(new URL(".", `file://${process.cwd()}/${out}`).pathname, { recursive: true });
  await writeFile(out, JSON.stringify(results, null, 2) + "\n");
  console.log(JSON.stringify({ output: out, socialImage: results.socialImage, pages: results.pages.map(({ route, status, title, canonical, initialCanonical, robots, finalUrl, viewport, documentWidth, lab, error }) => ({ route, status, title, canonical, initialCanonical, robots, finalUrl, viewport, documentWidth, lab: route === "/" ? lab : undefined, error })) }, null, 2));
} finally { await browser.close(); }
