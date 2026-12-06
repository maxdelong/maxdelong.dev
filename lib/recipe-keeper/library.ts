import type { Label, Recipe, RecipeDraft } from "./types";

export function emptyDraft(): RecipeDraft {
  return {
    title: "",
    imageUrl: null,
    servings: null,
    prepMinutes: null,
    cookMinutes: null,
    totalMinutes: null,
    ingredients: [],
    steps: [],
    sourceUrl: null,
    sourceName: null,
    note: "",
  };
}

export function isValidDraft(draft: RecipeDraft): boolean {
  return draft.title.trim() !== "" && (draft.ingredients.length > 0 || draft.steps.length > 0);
}

const TRACKING_PARAM = /^(utm_.*|fbclid|gclid|mc_cid|mc_eid|igshid|ref)$/i;

/** A comparison key for "is this the same recipe page?" — not a URL to visit. */
export function normalizeSourceUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    const params = [...url.searchParams.entries()]
      .filter(([key]) => !TRACKING_PARAM.test(key))
      .sort(([a], [b]) => a.localeCompare(b));
    const search = new URLSearchParams(params).toString();
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    return `${host}${path}${search ? `?${search}` : ""}`;
  } catch {
    return value.trim().toLowerCase();
  }
}

export function findDuplicate(recipes: Recipe[], url: string | null): Recipe | null {
  if (!url) return null;
  const key = normalizeSourceUrl(url);
  return recipes.find((recipe) => recipe.sourceUrl && normalizeSourceUrl(recipe.sourceUrl) === key) ?? null;
}

/** Matches every word against the title, ingredients and tag names. */
export function searchRecipes(recipes: Recipe[], query: string, tags: Label[] = []): Recipe[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return recipes;
  const tagNames = new Map(tags.map((tag) => [tag.id, tag.name]));
  return recipes.filter((recipe) => {
    const names = recipe.tagIds.map((id) => tagNames.get(id) ?? "");
    const haystack = [recipe.title, ...recipe.ingredients, ...names].join("\n").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

export function sortNewestFirst(recipes: Recipe[]): Recipe[] {
  return [...recipes].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/**
 * Saves a draft as a new recipe, or as an edit of `existing`. An edit keeps the recipe's
 * folders and tags; a new recipe starts in the given ones.
 */
export function toRecipe(
  draft: RecipeDraft,
  now: string,
  id: string,
  existing?: Recipe,
  labels: Pick<Recipe, "folderIds" | "tagIds"> = { folderIds: [], tagIds: [] }
): Recipe {
  return {
    ...draft,
    title: draft.title.trim(),
    ingredients: draft.ingredients.map((line) => line.trim()).filter(Boolean),
    steps: draft.steps.map((line) => line.trim()).filter(Boolean),
    note: draft.note.trim(),
    id: existing?.id ?? id,
    savedAt: existing?.savedAt ?? now,
    updatedAt: now,
    folderIds: existing?.folderIds ?? labels.folderIds,
    tagIds: existing?.tagIds ?? labels.tagIds,
  };
}
