import { useEffect } from "react";

// Always the real public address, so a test or preview copy never claims to be the original page.
export const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://urbaniabangalore.com").replace(/\/$/, "");
export const SITE_NAME = "Urbania Bangalore";
export const DEFAULT_IMAGE = SITE_URL + "/featured/1.jpeg";

export const absUrl = (u) => {
  if (!u) return DEFAULT_IMAGE;
  try {
    return new URL(u, SITE_URL + "/").href;
  } catch {
    return DEFAULT_IMAGE;
  }
};

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

/** Sets the title, description, share card, canonical address and (optionally) structured data for the current page. */
export function useSeo({ title, description, path, image, noindex = false, jsonLd, skip = false }) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : "";
  useEffect(() => {
    if (skip) return; // this page sets its own details
    const full = title ? (title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`) : SITE_NAME;
    document.title = full;
    const url = SITE_URL + (path === undefined ? window.location.pathname : path);
    setMeta("name", "description", description);
    setMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
    setMeta("property", "og:title", full);
    setMeta("property", "og:description", description);
    setMeta("property", "og:url", url);
    setMeta("property", "og:image", absUrl(image));
    setMeta("name", "twitter:title", full);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", absUrl(image));
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = url;
    let script = document.getElementById("page-jsonld");
    if (ld) {
      if (!script) {
        script = document.createElement("script");
        script.id = "page-jsonld";
        script.type = "application/ld+json";
        document.head.appendChild(script);
      }
      script.textContent = ld;
    } else script?.remove();
  }, [title, description, path, image, noindex, ld, skip]);
}
