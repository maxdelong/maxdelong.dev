import { parseIsoDuration } from "./duration";
import { isValidDraft } from "./library";
import { cleanText, decodeEntities, parseAttributes, resolveHttpUrl, stripTags } from "./text";
import type { RecipeDraft } from "./types";

type JsonObject = Record<string, unknown>;

const MAX_DEPTH = 8;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The raw contents of every `<script type="application/ld+json">` block. */
export function readJsonLdBlocks(html: string): string[] {
  const blocks: string[] = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const type = parseAttributes(match[1]).type?.trim().toLowerCase();
    if (type === "application/ld+json") blocks.push(match[2]);
  }
  return blocks;
}

function parseJsonLd(block: string): unknown {
  const cleaned = block
    .replace(/^\s*(?:<!--|\/\/\s*<!\[CDATA\[)/, "")
    .replace(/(?:-->|\/\/\s*\]\]>)\s*$/, "")
    .trim()
    .replace(/;\s*$/, "")
    // Literal newlines and tabs inside strings are invalid JSON but common on recipe sites.
    .replace(/[\u0000-\u001f]+/g, " ");
  try {
    return JSON.parse(cleaned);
  } catch {
    return undefined;
  }
}

function isRecipeType(type: unknown): boolean {
  const types = Array.isArray(type) ? type : [type];
  return types.some(
    (item) =>
      typeof item === "string" &&
      item.replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, "").toLowerCase() === "recipe"
  );
}

function findRecipeNode(value: unknown, depth = 0): JsonObject | null {
  if (depth > MAX_DEPTH) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRecipeNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(value)) return null;
  if (isRecipeType(value["@type"])) return value;
  for (const child of Object.values(value)) {
    if (typeof child === "object" && child !== null) {
      const found = findRecipeNode(child, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function findRecipeInBlocks(blocks: string[]): JsonObject | null {
  for (const block of blocks) {
    const found = findRecipeNode(parseJsonLd(block));
    if (found) return found;
  }
  return null;
}

export function findRecipeJsonLd(html: string): JsonObject | null {
  return findRecipeInBlocks(readJsonLdBlocks(html));
}

function pickImage(value: unknown, pageUrl: string, depth = 0): string | null {
  if (depth > 3) return null;
  if (typeof value === "string") return resolveHttpUrl(decodeEntities(value), pageUrl);
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = pickImage(item, pageUrl, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (isObject(value)) return pickImage(value.url ?? value.contentUrl, pageUrl, depth + 1);
  return null;
}

function pickYield(value: unknown): string | null {
  if (typeof value === "number" && value > 0) return `${value} servings`;
  if (typeof value === "string") {
    const text = cleanText(value);
    if (!text) return null;
    return /^\d+$/.test(text) ? `${text} servings` : text;
  }
  if (Array.isArray(value)) {
    const texts = value.map(pickYield).filter((text): text is string => text !== null);
    return texts.sort((a, b) => b.length - a.length)[0] ?? null;
  }
  return null;
}

/** Splits text that may contain HTML breaks or paragraphs into cleaned lines. */
function splitLines(text: string): string[] {
  return decodeEntities(text)
    .replace(/<br\s*\/?>|<\/(?:p|li|div)\s*>/gi, "\n")
    .split(/\n+/)
    .map(cleanText)
    .filter(Boolean);
}

const STEP_PREFIX = /^(?:step\s*\d+\s*[:.)-]?|\d{1,2}\s*[.)])\s*/i;

function splitSteps(text: string): string[] {
  let lines = splitLines(text);
  if (lines.length === 1 && /^\s*1\s*[.)]\s/.test(lines[0])) {
    lines = lines[0].split(/\s+(?=\d{1,2}[.)]\s)/);
  }
  return lines.map((line) => line.replace(STEP_PREFIX, "").trim()).filter(Boolean);
}

function instructionLines(value: unknown, depth = 0): string[] {
  if (depth > MAX_DEPTH) return [];
  if (typeof value === "string") return splitSteps(value);
  if (Array.isArray(value)) return value.flatMap((item) => instructionLines(item, depth + 1));
  if (!isObject(value)) return [];
  if (value.itemListElement !== undefined) return instructionLines(value.itemListElement, depth + 1);
  const text = typeof value.text === "string" ? value.text : value.name;
  return typeof text === "string" ? splitSteps(text) : [];
}

function ingredientLines(value: unknown): string[] {
  if (typeof value === "string") return splitLines(value);
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === "string") return [cleanText(item)];
      if (isObject(item)) return [cleanText(item.text ?? item.name)];
      return [];
    });
  }
  return [];
}

function withoutRepeats(lines: string[]): string[] {
  return lines.filter((line, index) => line !== "" && line !== lines[index - 1]);
}

function nameOf(value: unknown): string {
  if (Array.isArray(value)) return nameOf(value[0]);
  return isObject(value) ? cleanText(value.name) : "";
}

export function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

function pickSourceName(node: JsonObject, pageUrl: string): string | null {
  const publisher = nameOf(node.publisher);
  if (publisher) return publisher;
  const author = Array.isArray(node.author) ? node.author[0] : node.author;
  if (isObject(author) && isOrganization(author)) {
    const name = cleanText(author.name);
    if (name) return name;
  }
  return hostnameOf(pageUrl);
}

function isOrganization(author: JsonObject): boolean {
  const types = Array.isArray(author["@type"]) ? author["@type"] : [author["@type"]];
  return types.includes("Organization");
}

/** Maps a schema.org Recipe node onto the standard layout, or null if it's unusable. */
export function normalizeRecipe(node: JsonObject, pageUrl: string): RecipeDraft | null {
  const prepMinutes = parseIsoDuration(node.prepTime);
  const cookMinutes = parseIsoDuration(node.cookTime);
  const totalMinutes =
    parseIsoDuration(node.totalTime) ??
    (prepMinutes !== null && cookMinutes !== null ? prepMinutes + cookMinutes : null);

  const draft: RecipeDraft = {
    title: cleanText(node.name) || cleanText(node.headline),
    imageUrl: pickImage(node.image, pageUrl),
    servings: pickYield(node.recipeYield),
    prepMinutes,
    cookMinutes,
    totalMinutes,
    ingredients: withoutRepeats(ingredientLines(node.recipeIngredient ?? node.ingredients)),
    steps: withoutRepeats(instructionLines(node.recipeInstructions)),
    sourceUrl: typeof node.url === "string" ? resolveHttpUrl(stripTags(node.url).trim(), pageUrl) : null,
    sourceName: pickSourceName(node, pageUrl),
    note: "",
  };
  return isValidDraft(draft) ? draft : null;
}
