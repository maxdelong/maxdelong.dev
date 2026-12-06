import { findRecipeInBlocks, hostnameOf, normalizeRecipe, readJsonLdBlocks } from "./extract";
import { parseRecipeLines, parseRecipeText, type ParsedText } from "./parseText";
import { htmlToLines, isHttpUrl, readCanonical, readMeta, readTitle, resolveHttpUrl } from "./text";
import type { AiRecipe } from "./ai";
import type { DraftResult } from "./types";

export interface PageFacts {
  pageUrl: string;
  jsonLd: string[];
  title: string;
  siteName: string;
  image: string | null;
  description: string;
  canonical: string | null;
  /** Main page text as lines, for guessing when there's no structured data. */
  lines: string[];
}

/** "Garlic Pasta | Serious Eats" → "Garlic Pasta". */
export function cleanPageTitle(title: string, siteName: string): string {
  const parts = title.split(/\s+[|–—-]\s+/);
  if (parts.length < 2) return title;
  const last = parts[parts.length - 1].toLowerCase();
  const site = siteName.toLowerCase();
  if ((site && (site.includes(last) || last.includes(site))) || last.includes(".")) {
    return parts.slice(0, -1).join(" - ");
  }
  return title;
}

function usable({ recipe }: ParsedText): boolean {
  return recipe.ingredients.length > 0 && recipe.steps.length > 0;
}

export interface PageDetails {
  title: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
}

/** The parts of a recipe that come from the page itself rather than its recipe text. */
export function pageDetails(facts: PageFacts): PageDetails {
  const pageUrl = isHttpUrl(facts.pageUrl) ? facts.pageUrl : "";
  const sourceName = facts.siteName || hostnameOf(pageUrl);
  return {
    title: cleanPageTitle(facts.title, facts.siteName || (sourceName ?? "")),
    imageUrl: facts.image,
    sourceUrl: facts.canonical ?? (pageUrl || null),
    sourceName,
  };
}

/** The page's text for the AI fallback, with the description first when the body doesn't include it. */
export function pageText(facts: PageFacts): string {
  const body = facts.lines.join("\n").trim();
  const description = facts.description.trim();
  if (!description || body.includes(description.slice(0, 80))) return body;
  return body ? `${description}\n\n${body}` : description;
}

export function draftFromAi(ai: AiRecipe, details: PageDetails): DraftResult {
  return {
    guessed: true,
    byAi: true,
    recipe: {
      title: ai.title || details.title,
      imageUrl: details.imageUrl,
      servings: ai.servings,
      prepMinutes: ai.prepMinutes,
      cookMinutes: ai.cookMinutes,
      totalMinutes: ai.totalMinutes ?? (ai.prepMinutes && ai.cookMinutes ? ai.prepMinutes + ai.cookMinutes : null),
      ingredients: ai.ingredients,
      steps: ai.steps,
      sourceUrl: details.sourceUrl,
      sourceName: details.sourceName,
      note: ai.notes,
    },
  };
}

/** Turns what we know about a page into a reviewable recipe, or null if there's nothing usable. */
export function draftFromFacts(facts: PageFacts): DraftResult | null {
  const pageUrl = isHttpUrl(facts.pageUrl) ? facts.pageUrl : "";
  const sourceName = facts.siteName || hostnameOf(pageUrl);

  const node = findRecipeInBlocks(facts.jsonLd);
  const structured = node ? normalizeRecipe(node, pageUrl) : null;
  if (structured) {
    return {
      guessed: false,
      recipe: {
        ...structured,
        imageUrl: structured.imageUrl ?? facts.image,
        sourceUrl: structured.sourceUrl ?? facts.canonical ?? (pageUrl || null),
        sourceName: structured.sourceName ?? sourceName,
      },
    };
  }

  const details = pageDetails(facts);
  // Whole pages are only trusted when they have Ingredients/Instructions headings;
  // a short description (often a social caption) can be guessed from without them.
  const fromPage = parseRecipeLines(facts.lines, details.title);
  const parsed =
    fromPage.hadSections && usable(fromPage) ? fromPage : parseRecipeText(facts.description, details.title);
  if (!usable(parsed)) return null;

  return {
    guessed: true,
    recipe: {
      ...parsed.recipe,
      title: details.title || parsed.recipe.title,
      imageUrl: details.imageUrl,
      sourceUrl: details.sourceUrl,
      sourceName: details.sourceName,
    },
  };
}

export function factsFromHtml(html: string, finalUrl: string): PageFacts {
  return {
    pageUrl: finalUrl,
    jsonLd: readJsonLdBlocks(html),
    title: readMeta(html, "og:title") || readTitle(html),
    siteName: readMeta(html, "og:site_name"),
    image: resolveHttpUrl(readMeta(html, "og:image"), finalUrl),
    description: readMeta(html, "og:description") || readMeta(html, "description"),
    canonical: resolveHttpUrl(readCanonical(html), finalUrl),
    lines: htmlToLines(html),
  };
}

export function draftFromHtml(html: string, finalUrl: string): DraftResult | null {
  return draftFromFacts(factsFromHtml(html, finalUrl));
}
