import pages from "../src/lib/public-seo.json" with { type: "json" };

export const PUBLIC_ORIGIN = "https://guardianposse.com";
const escape = value => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

// Shared shell is deliberately neutral for non-company routes. Known public
// routes receive identical source/rendered metadata, including non-JS previews.
export function publicDocument(html, pathname) {
  const route = pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "") || "/";
  const page = pages[route];
  if (!page) {
    return html.replace(/<link rel="canonical"[^>]*>/, "")
      .replace(/<script type="application\/ld\+json" id="public-identity">[\s\S]*?<\/script>/, "")
      .replace(/<!-- Accessible fallback[\s\S]*?<\/noscript>/, '<noscript><p>Enable JavaScript to open this application route. <a href="/">Guardian Posse home</a></p></noscript>');
  }
  const url = `${PUBLIC_ORIGIN}${route === "/" ? "/" : route}`;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escape(page.title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  for (const [key, value] of Object.entries({
    description: page.description, "og:description": page.description, "twitter:description": page.description,
    "og:title": page.title, "twitter:title": page.title,
    "og:image:alt": page.title, "twitter:image:alt": page.title, "og:url": url,
  })) {
    html = html.replace(new RegExp(`(<meta (?:name|property)="${key}" content=")[^"]*(")`), `$1${escape(value)}$2`);
  }
  if (route !== "/") {
    html = html.replace(/<!-- Accessible fallback[\s\S]*?<\/noscript>/,
      `<noscript><main><h1>${escape(page.title)}</h1><p>${escape(page.description)}</p><p>Enable JavaScript for this page's full content.</p><a href="/">Guardian Posse home</a></main></noscript>`);
  }
  return html;
}

export function publicSeoPlugin() {
  return {
    name: "public-company-seo",
    enforce: "post",
    transformIndexHtml(html, ctx) {
      // Dedicated customer documents have their own identity and policy.
      if (ctx.filename?.includes("brown-federal-")) return html;
      return publicDocument(html, (ctx.originalUrl ?? ctx.path).split("?")[0]);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const route = req.url?.split("?")[0];
        if (route && route !== "/" && pages[route]) {
          req.url = req.url.replace(route, `${route}/index.html`);
        }
        next();
      });
    },
    generateBundle(_options, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") throw new Error("Missing company HTML shell");
      for (const route of Object.keys(pages).filter(route => route !== "/")) {
        this.emitFile({ type: "asset", fileName: `${route.slice(1)}/index.html`, source: publicDocument(String(index.source), route) });
      }
    },
  };
}
