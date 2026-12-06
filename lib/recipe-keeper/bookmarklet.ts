import { draftFromFacts } from "./importPage";
import { isHttpUrl, resolveHttpUrl } from "./text";
import type { BookmarkPayload, DraftResult } from "./types";

export const HASH_PREFIX = "#import=";
const MAX_TEXT = 60_000;
const MAX_BLOCK = 400_000;
const MAX_BLOCKS = 20;

/**
 * Runs on the recipe page the visitor is viewing. It only reads the page and opens
 * Recipe Keeper with the result in the URL hash, which browsers never send to a server.
 */
function pageScript(origin: string): string {
  return `(() => {
  const meta = (key) => {
    const el = document.querySelector('meta[property="' + key + '"], meta[name="' + key + '"]');
    return (el && el.getAttribute("content")) || "";
  };
  const blocks = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
    .map((el) => el.textContent || "")
    .filter((text) => text.indexOf("Recipe") !== -1)
    .slice(0, ${MAX_BLOCKS});
  const root = document.querySelector("article") || document.querySelector("main") || document.body;
  const payload = {
    v: 1,
    url: location.href,
    jsonLd: blocks,
    title: meta("og:title") || document.title,
    image: meta("og:image"),
    description: meta("og:description"),
    text: blocks.length ? "" : ((root && root.innerText) || "").slice(0, ${MAX_TEXT}),
  };
  const target = ${JSON.stringify(origin)} + "/recipe-keeper${HASH_PREFIX}" + encodeURIComponent(JSON.stringify(payload));
  if (!window.open(target, "_blank")) location.href = target;
})();`;
}

export function buildBookmarklet(origin: string): string {
  return `javascript:${encodeURIComponent(pageScript(origin))}`;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** Reads `#import=…` from the address bar. Anything malformed gives null. */
export function parseBookmarkPayload(hash: string): BookmarkPayload | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(hash.slice(HASH_PREFIX.length)));
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const raw = data as Record<string, unknown>;
  if (raw.v !== 1) return null;
  const jsonLd = Array.isArray(raw.jsonLd)
    ? raw.jsonLd
        .filter((block): block is string => typeof block === "string")
        .slice(0, MAX_BLOCKS)
        .map((block) => block.slice(0, MAX_BLOCK))
    : [];
  return {
    v: 1,
    url: text(raw.url, 2_000),
    jsonLd,
    title: text(raw.title, 300),
    image: text(raw.image, 2_000),
    description: text(raw.description, 5_000),
    text: text(raw.text, MAX_TEXT),
  };
}

export function draftFromBookmark(payload: BookmarkPayload): DraftResult | null {
  const pageUrl = isHttpUrl(payload.url) ? payload.url : "";
  return draftFromFacts({
    pageUrl,
    jsonLd: payload.jsonLd,
    title: payload.title,
    siteName: "",
    image: resolveHttpUrl(payload.image, pageUrl),
    description: payload.description,
    canonical: null,
    lines: payload.text.split(/\r?\n/),
  });
}
