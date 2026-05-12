import { useEffect, useRef } from "react";

const BASE = "https://kojie.works/kojie-tools";
const DEFAULT_IMAGE = `${BASE}/opengraph.jpg`;

interface SiteMetaProps {
  title: string;
  description: string;
  canonical?: string;
  url?: string;
  ogImage?: string;
  keywords?: string;
  jsonLd?: object | object[];
  type?: string;
  breadcrumbs?: unknown;
  faqs?: unknown;
  /** Convenience alias — appended to BASE to form the canonical URL (e.g. "arc-flash-calculator"). */
  slug?: string;
  /** Convenience alias — appended to BASE to form the canonical URL (e.g. "/arc-flash-calculator"). */
  path?: string;
}

export default function SiteMeta({
  title,
  description,
  canonical,
  url,
  ogImage,
  keywords,
  jsonLd,
  slug,
  path,
}: SiteMetaProps) {
  const scriptIds = useRef<string[]>([]);

  useEffect(() => {
    document.title = title;

    const setMeta = (nameOrProp: string, content: string, isProp = false) => {
      const attr = isProp ? "property" : "name";
      let el = document.querySelector(`meta[${attr}="${nameOrProp}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, nameOrProp);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    const image = ogImage ?? DEFAULT_IMAGE;
    const slugPath = slug ? `${BASE}/${slug}` : path ? `${BASE}${path.startsWith("/") ? path : "/" + path}` : null;
    const resolvedUrl = canonical ?? url ?? slugPath ?? `${BASE}/`;

    // Primary meta
    setMeta("description", description);
    if (keywords) setMeta("keywords", keywords);

    // Robots — always reassert indexable on every real page, so a prior 404
    // visit (or any other route that set noindex) cannot leak across SPA
    // navigations and trip Lighthouse "Page is blocked from indexing".
    setMeta("robots", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");

    // Open Graph
    setMeta("og:title", title, true);
    setMeta("og:description", description, true);
    setMeta("og:type", "website", true);
    setMeta("og:url", resolvedUrl, true);
    setMeta("og:image", image, true);
    setMeta("og:image:alt", title, true);
    setMeta("og:site_name", "Verified AI Systems", true);
    setMeta("og:locale", "en_US", true);

    // Twitter / X
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", title);
    setMeta("twitter:description", description);
    setMeta("twitter:image", image);
    setMeta("twitter:image:alt", title);
    setMeta("twitter:site", "@KojieWorks");

    // Canonical link
    let linkEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!linkEl) {
      linkEl = document.createElement("link");
      linkEl.rel = "canonical";
      document.head.appendChild(linkEl);
    }
    linkEl.href = resolvedUrl;

    // JSON-LD injection — remove scripts injected by previous render
    scriptIds.current.forEach(id => {
      document.getElementById(id)?.remove();
    });
    scriptIds.current = [];

    if (jsonLd) {
      const schemas = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
      schemas.forEach((schema, i) => {
        const id = `sitemeta-ld-${i}`;
        let script = document.getElementById(id) as HTMLScriptElement | null;
        if (!script) {
          script = document.createElement("script");
          script.type = "application/ld+json";
          script.id = id;
          document.head.appendChild(script);
        }
        script.text = JSON.stringify(schema);
        scriptIds.current.push(id);
      });
    }

    return () => {
      scriptIds.current.forEach(id => {
        document.getElementById(id)?.remove();
      });
      scriptIds.current = [];
    };
  }, [title, description, canonical, url, slug, path, ogImage, keywords, JSON.stringify(jsonLd)]);

  return null;
}
