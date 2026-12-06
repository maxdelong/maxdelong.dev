import { toUuid } from "./ids";
import { cleanLabels, defaultLabels, uniqueIds } from "./labels";
import type { Deleted, Labels, Recipe, SavedRecipes } from "./types";

export const STORAGE_KEY = "recipe-keeper:recipes";

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isMinutes(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value > 0);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** A recipe as stored. Recipes saved before folders and tags existed don't have those fields. */
export type StoredRecipe = Omit<Recipe, "folderIds" | "tagIds"> & Partial<Pick<Recipe, "folderIds" | "tagIds">>;

function isOptionalStringArray(value: unknown): value is string[] | undefined {
  return value === undefined || isStringArray(value);
}

export function isRecipe(value: unknown): value is StoredRecipe {
  if (typeof value !== "object" || value === null) return false;
  const recipe = value as Record<string, unknown>;
  return (
    typeof recipe.id === "string" &&
    typeof recipe.savedAt === "string" &&
    typeof recipe.updatedAt === "string" &&
    typeof recipe.title === "string" &&
    typeof recipe.note === "string" &&
    isStringOrNull(recipe.imageUrl) &&
    isStringOrNull(recipe.servings) &&
    isStringOrNull(recipe.sourceUrl) &&
    isStringOrNull(recipe.sourceName) &&
    isMinutes(recipe.prepMinutes) &&
    isMinutes(recipe.cookMinutes) &&
    isMinutes(recipe.totalMinutes) &&
    isStringArray(recipe.ingredients) &&
    isStringArray(recipe.steps) &&
    isOptionalStringArray(recipe.folderIds) &&
    isOptionalStringArray(recipe.tagIds)
  );
}

/** Fills in fields that older saved recipes lack, and makes the id a UUID where it can. */
function fromStored(recipe: StoredRecipe): Recipe {
  return {
    ...recipe,
    id: toUuid(recipe.id) ?? recipe.id,
    folderIds: uniqueIds(recipe.folderIds ?? []),
    tagIds: uniqueIds(recipe.tagIds ?? []),
  };
}

export const BACKUP_KEY = "recipe-keeper:recipes:unreadable";

/**
 * Reads stored data, skipping anything that doesn't look like a recipe.
 * `intact` is false when something had to be skipped, so the raw data can be backed up.
 */
export function parseSavedRecipes(raw: string | null): { recipes: Recipe[]; intact: boolean } {
  if (!raw) return { recipes: [], intact: true };
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return { recipes: [], intact: false };
    const { version, recipes } = data as Record<string, unknown>;
    if (version !== 1 || !Array.isArray(recipes)) return { recipes: [], intact: false };
    const valid = recipes.filter(isRecipe).map(fromStored);
    return { recipes: valid, intact: valid.length === recipes.length };
  } catch {
    return { recipes: [], intact: false };
  }
}

export function serializeRecipes(recipes: Recipe[]): string {
  const data: SavedRecipes = { version: 1, recipes };
  return JSON.stringify(data);
}

export function loadRecipes(): Recipe[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const { recipes, intact } = parseSavedRecipes(raw);
    // The next save rewrites the key, so keep the unreadable original for recovery.
    if (!intact && raw && window.localStorage.getItem(BACKUP_KEY) === null) {
      window.localStorage.setItem(BACKUP_KEY, raw);
    }
    return recipes;
  } catch {
    return [];
  }
}

/** Returns false when the browser refuses to save (out of space or storage disabled). */
export function saveRecipes(recipes: Recipe[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeRecipes(recipes));
    return true;
  } catch {
    return false;
  }
}

export const DELETED_KEY = "recipe-keeper:deleted";
const MAX_DELETED = 1_000;

function isDeleted(value: unknown): value is Deleted {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === "string" && typeof entry.deletedAt === "string" && isStringOrNull(entry.sourceUrl);
}

/** Recipes deleted in this browser, newest last. */
export function loadDeleted(): Deleted[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(DELETED_KEY) ?? "null");
    const list = (data as { deleted?: unknown } | null)?.deleted;
    return Array.isArray(list) ? list.filter(isDeleted) : [];
  } catch {
    return [];
  }
}

export function saveDeleted(deleted: Deleted[]): boolean {
  try {
    window.localStorage.setItem(DELETED_KEY, JSON.stringify({ version: 1, deleted: deleted.slice(-MAX_DELETED) }));
    return true;
  } catch {
    return false;
  }
}

/** What storage held before the last import, so it can be undone. */
export const UNDO_IMPORT_KEY = "recipe-keeper:before-import";

export interface ImportSnapshot {
  /** The stored value before the import (null when nothing was saved). */
  before: string | null;
  /** The stored value right after the import; undo only works while storage still matches it. */
  after: string;
  /** The same for folders and tags, when the import changed them. */
  labels?: { before: string | null; after: string };
}

export function readRawRecipes(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveImportSnapshot(snapshot: ImportSnapshot): boolean {
  try {
    window.localStorage.setItem(UNDO_IMPORT_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function loadImportSnapshot(): ImportSnapshot | null {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(UNDO_IMPORT_KEY) ?? "null");
    if (typeof data !== "object" || data === null) return null;
    const { before, after, labels } = data as Record<string, unknown>;
    if (!isStringOrNull(before) || typeof after !== "string") return null;
    const label = labels as Record<string, unknown> | undefined;
    return label && isStringOrNull(label.before) && typeof label.after === "string"
      ? { before, after, labels: { before: label.before, after: label.after } }
      : { before, after };
  } catch {
    return null;
  }
}

export function clearImportSnapshot() {
  try {
    window.localStorage.removeItem(UNDO_IMPORT_KEY);
  } catch {
    // Nothing to clear.
  }
}

export const LABELS_KEY = "recipe-keeper:labels";
const MAX_DELETED_LABELS = 1_000;

/**
 * Reads stored folders and tags. A browser that has never saved any starts with the
 * default ones; once saved, the visitor's own list is used even if they removed them all.
 */
export function parseLabels(raw: string | null): Labels {
  if (raw === null) return defaultLabels();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return defaultLabels();
    const { folders, tags, deleted } = data as Record<string, unknown>;
    return {
      folders: cleanLabels(folders, "folders"),
      tags: cleanLabels(tags, "tags"),
      deleted: isStringArray(deleted) ? deleted : [],
    };
  } catch {
    return defaultLabels();
  }
}

export function serializeLabels(labels: Labels): string {
  return JSON.stringify({
    version: 1,
    folders: labels.folders,
    tags: labels.tags,
    deleted: labels.deleted.slice(-MAX_DELETED_LABELS),
  });
}

export function readRawLabels(): string | null {
  try {
    return window.localStorage.getItem(LABELS_KEY);
  } catch {
    return null;
  }
}

export function loadLabels(): Labels {
  return parseLabels(readRawLabels());
}

/** Returns false when the browser refuses to save. */
export function saveLabels(labels: Labels): boolean {
  try {
    window.localStorage.setItem(LABELS_KEY, serializeLabels(labels));
    return true;
  } catch {
    return false;
  }
}

/** Puts back a raw stored value, or removes the key when it was null. */
export function restoreRawLabels(raw: string | null): boolean {
  try {
    if (raw === null) window.localStorage.removeItem(LABELS_KEY);
    else window.localStorage.setItem(LABELS_KEY, raw);
    return true;
  } catch {
    return false;
  }
}
