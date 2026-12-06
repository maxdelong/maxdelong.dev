const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  deg: "°",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  times: "×",
  eacute: "é",
  egrave: "è",
  ntilde: "ñ",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  ccedil: "ç",
};

function codePointToString(code: number): string {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return "";
  return String.fromCodePoint(code);
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const hex = body[1] === "x" || body[1] === "X";
      return codePointToString(parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10));
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ");
}

/** Plain, single-line text: no tags, entities decoded, whitespace collapsed. */
export function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  // Some sites double-encode (`&amp;amp;`), so decode, strip, and decode again.
  return decodeEntities(stripTags(decodeEntities(value)))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseAttributes(tag: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  for (const match of tag.matchAll(pattern)) {
    attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attributes;
}

/** Like `cleanText`, but keeps line breaks, which captions use to separate ingredients and steps. */
function cleanLines(value: string): string {
  return decodeEntities(stripTags(decodeEntities(value)))
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** The `content` of a `<meta property|name="key">` tag, with line breaks kept. */
export function readMeta(html: string, key: string): string {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = parseAttributes(tag);
    const name = attributes.property ?? attributes.name ?? attributes.itemprop;
    if (name?.toLowerCase() === key.toLowerCase() && attributes.content) {
      return cleanLines(attributes.content);
    }
  }
  return "";
}

export function readCanonical(html: string): string {
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = parseAttributes(tag);
    if (attributes.rel?.toLowerCase().split(/\s+/).includes("canonical") && attributes.href) {
      return attributes.href.trim();
    }
  }
  return "";
}

export function readTitle(html: string): string {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return match ? cleanText(match[1]) : "";
}

const DROPPED_ELEMENTS = [
  "script",
  "style",
  "noscript",
  "svg",
  "nav",
  "header",
  "footer",
  "aside",
  "form",
  "iframe",
  "template",
  "button",
];

const BLOCK_CLOSERS =
  /<\/(p|div|h[1-6]|li|ul|ol|section|article|tr|table|blockquote|pre|dd|dt|dl|figure|figcaption)\s*>/gi;

function mainContent(html: string): string {
  for (const tag of ["article", "main", "body"]) {
    const match = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)<\\/${tag}>`, "i"));
    if (match) return match[1];
  }
  return html;
}

/** Turns a page into readable lines, keeping list items as `- ` bullets. */
export function htmlToLines(html: string): string[] {
  let content = html.replace(/<!--[\s\S]*?-->/g, " ");
  for (const tag of DROPPED_ELEMENTS) {
    content = content.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), "\n");
  }
  content = mainContent(content)
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<h[1-6]\b[^>]*>/gi, "\n")
    .replace(BLOCK_CLOSERS, "\n");

  return decodeEntities(stripTags(content))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "" && line !== "-");
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Resolves `value` against `base`, keeping it only if it ends up http(s). */
export function resolveHttpUrl(value: string, base: string): string | null {
  try {
    const url = base ? new URL(value.trim(), base) : new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
