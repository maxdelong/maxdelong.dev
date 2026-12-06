"use server";

import { readRecipeWithAi } from "@/lib/recipe-keeper/ai";
import { fetchPage } from "@/lib/recipe-keeper/fetchPage";
import { draftFromAi, draftFromFacts, factsFromHtml, pageDetails, pageText, type PageFacts } from "@/lib/recipe-keeper/importPage";
import { isHttpUrl, resolveHttpUrl } from "@/lib/recipe-keeper/text";
import type { DraftResult, ImportResult } from "@/lib/recipe-keeper/types";

/** Structured data first. Without it, AI reads the page text, and the page-text guess is the last resort. */
async function draftWithAi(facts: PageFacts): Promise<DraftResult | null> {
  const local = draftFromFacts(facts);
  if (local && !local.guessed) return local;

  const details = pageDetails(facts);
  const ai = await readRecipeWithAi({ text: pageText(facts), title: details.title, site: details.sourceName ?? "" });
  return ai ? draftFromAi(ai, details) : local;
}

export async function importRecipe(url: string): Promise<ImportResult> {
  if (typeof url !== "string" || url.length > 2_000) return { ok: false, reason: "invalid-url" };

  const page = await fetchPage(url);
  if (!page.ok) return page;

  try {
    const result = await draftWithAi(factsFromHtml(page.html, page.finalUrl));
    return result ? { ok: true, ...result } : { ok: false, reason: "no-recipe" };
  } catch {
    return { ok: false, reason: "no-recipe" };
  }
}

export interface TextInput {
  text: string;
  description?: string;
  title?: string;
  url?: string;
  image?: string;
}

function field(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/**
 * Has AI read pasted text, or the text the bookmark button sent. Returns null when AI isn't
 * available or found no recipe, so the browser can fall back to its own guess.
 */
export async function readRecipeText(input: TextInput): Promise<DraftResult | null> {
  if (!input || typeof input.text !== "string" || input.text.length > 200_000) return null;

  const pageUrl = isHttpUrl(field(input.url, 2_000)) ? field(input.url, 2_000) : "";
  const image = field(input.image, 2_000);
  const facts: PageFacts = {
    pageUrl,
    jsonLd: [],
    title: field(input.title, 500),
    siteName: "",
    image: image ? resolveHttpUrl(image, pageUrl) : null,
    description: field(input.description, 5_000),
    canonical: null,
    lines: input.text.split(/\r?\n/),
  };

  try {
    const details = pageDetails(facts);
    const ai = await readRecipeWithAi({ text: pageText(facts), title: details.title, site: details.sourceName ?? "" });
    return ai ? draftFromAi(ai, details) : null;
  } catch {
    return null;
  }
}
