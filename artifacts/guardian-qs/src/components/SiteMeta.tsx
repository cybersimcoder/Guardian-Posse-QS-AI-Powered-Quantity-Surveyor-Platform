import { useEffect, useRef } from "react";
import publicPages from "@/lib/public-seo.json";

const BASE = "https://guardianposse.com";
const DEFAULT_IMAGE = `${BASE}/opengraph.jpg`;

interface SiteMetaProps {
  title: string;
  description: string;
  canonical?: string;
  ogImage?: string;
  keywords?: string;
  jsonLd?: object | object[];
  path?: string;
}

export default function SiteMeta({
  title,
  description,
  canonical,
  ogImage,
  keywords,
  jsonLd,
  path,
}: SiteMetaProps) {
  const scriptIds = useRef<string[]>([]);

  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
    const publicPage = publicPages[pathname as keyof typeof publicPages];
    if (publicPage) {
      title = publicPage.title;
      description = publicPage.description;
      canonical = `${BASE}${pathname}`;
    }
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
    const resolvedUrl =
      canonical ?? (path ? `${BASE}${path.startsWith("/") ? path : "/" + path}` : `${BASE}/`);

    setMeta("description", description);
    if (keywords) setMeta("keywords", keywords);

    setMeta("og:title", title, true);
    setMeta("og:description", description, true);
    setMeta("og:type", "website", true);
    setMeta("og:url", resolvedUrl, true);
    setMeta("og:image", image, true);
    setMeta("og:image:alt", title, true);
    setMeta("og:site_name", "Guardian Posse", true);
    setMeta("og:locale", "en_US", true);

    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", title);
    setMeta("twitter:description", description);
    setMeta("twitter:image", image);
    setMeta("twitter:image:alt", title);
    setMeta("twitter:site", "@KojieWorks");

    let linkEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!linkEl) {
      linkEl = document.createElement("link");
      linkEl.rel = "canonical";
      document.head.appendChild(linkEl);
    }
    linkEl.href = resolvedUrl;

    scriptIds.current.forEach(id => document.getElementById(id)?.remove());
    scriptIds.current = [];

    if (jsonLd) {
      const schemas = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
      schemas.forEach((schema, i) => {
        const id = `sitemeta-ld-${i}`;
        const script = document.createElement("script");
        script.type = "application/ld+json";
        script.id = id;
        script.text = JSON.stringify(schema);
        document.head.appendChild(script);
        scriptIds.current.push(id);
      });
    }

    return () => {
      scriptIds.current.forEach(id => document.getElementById(id)?.remove());
      scriptIds.current = [];
    };
  }, [title, description, canonical, path, ogImage, keywords, JSON.stringify(jsonLd)]);

  return null;
}
