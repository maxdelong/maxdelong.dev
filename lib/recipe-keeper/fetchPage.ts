import { lookup } from "node:dns/promises";
import { bareHost, isIpLiteral, isPublicAddress, parseImportUrl } from "./safeUrl";
import type { ImportFailureReason } from "./types";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; maxdelong.dev Recipe Keeper; +https://maxdelong.dev/recipe-keeper)",
  Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
  "Accept-Language": "en-US,en;q=0.8",
};

export type FetchPageResult =
  | { ok: true; html: string; finalUrl: string }
  | { ok: false; reason: ImportFailureReason };

async function resolvesToPublicAddress(url: URL): Promise<"ok" | "private" | "dns-failed"> {
  const host = bareHost(url.hostname);
  if (isIpLiteral(host)) return isPublicAddress(host) ? "ok" : "private";
  try {
    const addresses = await lookup(host, { all: true, verbatim: true });
    if (addresses.length === 0) return "dns-failed";
    return addresses.every(({ address }) => isPublicAddress(address)) ? "ok" : "private";
  } catch {
    return "dns-failed";
  }
}

function charsetOf(contentType: string): string {
  const charset = contentType.match(/charset=["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").encoding;
  } catch {
    return "utf-8";
  }
}

async function readCapped(response: Response): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Fetches a public web page safely: checked addresses, limited redirects, time and size. */
export async function fetchPage(input: string): Promise<FetchPageResult> {
  let url = parseImportUrl(input);
  if (!url) return { ok: false, reason: "invalid-url" };
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    for (let redirects = 0; ; redirects++) {
      const address = await resolvesToPublicAddress(url);
      if (address === "private") return { ok: false, reason: "invalid-url" };
      if (address === "dns-failed") return { ok: false, reason: "unreachable" };

      const response = await fetch(url, { headers: HEADERS, redirect: "manual", signal, cache: "no-store" });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location || redirects >= MAX_REDIRECTS) return { ok: false, reason: "unreachable" };
        const next = parseImportUrl(new URL(location, url).href);
        if (!next) return { ok: false, reason: "invalid-url" };
        url = next;
        continue;
      }

      if (response.status === 401 || response.status === 403 || response.status === 429) {
        await response.body?.cancel();
        return { ok: false, reason: "blocked" };
      }
      if (!response.ok) {
        await response.body?.cancel();
        return { ok: false, reason: "unreachable" };
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        await response.body?.cancel();
        return { ok: false, reason: "not-html" };
      }

      const bytes = await readCapped(response);
      if (!bytes) return { ok: false, reason: "too-large" };
      return { ok: true, html: new TextDecoder(charsetOf(contentType)).decode(bytes), finalUrl: url.href };
    }
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}
