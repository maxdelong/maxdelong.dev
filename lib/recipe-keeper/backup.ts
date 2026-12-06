import { idFromText, toUuid } from "./ids";
import { cleanLabels, mapRecipeLabels, mergeLabels, uniqueIds } from "./labels";
import { findDuplicate, normalizeSourceUrl } from "./library";
import { isRecipe } from "./storage";
import type { Deleted, Label, Labels, Recipe } from "./types";

// A backup is one JSON file holding every recipe exactly as saved. The same shape is meant
// to be the upload payload when recipes move to a database: ids are UUIDs (the primary key),
// timestamps are ISO 8601 in UTC, and merging follows the rules in contracts/backup-file.md.

export const BACKUP_FORMAT = "recipe-keeper";
/** Bump only for changes older readers can't handle. New optional fields don't need a bump. */
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
/** How far ahead of this device's clock a timestamp may be before it's treated as a wrong clock. */
const CLOCK_SLACK_MS = 5 * 60 * 1000;
/** Heading added above note text kept from another copy of a recipe. */
export const KEPT_NOTE_HEADING = "## From another copy";

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  recipes: Recipe[];
  /** Added after the first release, so files without them are still version 1. */
  folders: Label[];
  tags: Label[];
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Identifies a recipe by its content, for matching copies that have different ids. Notes don't count. */
function fingerprint(recipe: Pick<Recipe, "title" | "ingredients" | "steps">): string {
  return [squash(recipe.title), ...recipe.ingredients.map(squash), "|", ...recipe.steps.map(squash)].join("\n");
}

const CONTENT_FIELDS = [
  "title",
  "imageUrl",
  "servings",
  "prepMinutes",
  "cookMinutes",
  "totalMinutes",
  "ingredients",
  "steps",
  "sourceUrl",
  "sourceName",
  "note",
  "folderIds",
  "tagIds",
] as const satisfies readonly (keyof Recipe)[];

/** True when two copies say the same thing, whatever their ids and dates. */
function sameRecipe(a: Recipe, b: Recipe): boolean {
  return CONTENT_FIELDS.every((field) => JSON.stringify(a[field]) === JSON.stringify(b[field]));
}

function iso(value: string, now: Date): string | null {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  // A device with its clock set ahead would otherwise win every merge forever.
  return new Date(Math.min(time, now.getTime() + CLOCK_SLACK_MS)).toISOString();
}

/**
 * A clean copy of a recipe from a file: known fields only, a UUID id and real timestamps.
 * An id that can't be a UUID gets one made from the recipe's content, so importing the
 * same file again finds the same recipe. Null when it isn't a recipe this version can read.
 */
export function cleanRecipe(value: unknown, now = new Date()): Recipe | null {
  if (!isRecipe(value) || !value.title.trim()) return null;
  const updatedAt = iso(value.updatedAt, now);
  const savedAt = iso(value.savedAt, now);
  if (!updatedAt || !savedAt) return null;
  const recipe: Recipe = {
    id: "",
    savedAt: savedAt < updatedAt ? savedAt : updatedAt,
    updatedAt,
    title: value.title.trim(),
    imageUrl: value.imageUrl,
    servings: value.servings,
    prepMinutes: value.prepMinutes,
    cookMinutes: value.cookMinutes,
    totalMinutes: value.totalMinutes,
    ingredients: value.ingredients,
    steps: value.steps,
    sourceUrl: value.sourceUrl,
    sourceName: value.sourceName,
    note: value.note,
    folderIds: cleanIds(value.folderIds),
    tagIds: cleanIds(value.tagIds),
  };
  recipe.id = toUuid(value.id) ?? idFromText(`${fingerprint(recipe)}\n${recipe.savedAt}`);
  return recipe;
}

function cleanIds(ids: string[] | undefined): string[] {
  return uniqueIds((ids ?? []).map((id) => toUuid(id) ?? id));
}

export function buildBackup(
  recipes: Recipe[],
  now: Date,
  labels: Pick<Labels, "folders" | "tags"> = { folders: [], tags: [] }
): string {
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    recipes,
    folders: labels.folders,
    tags: labels.tags,
  };
  return JSON.stringify(file, null, 2);
}

/** Includes the time, so several exports on one day sort in order and don't collide. */
export function backupFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `recipe-keeper-${date}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export type BackupProblem = "too-large" | "not-json" | "not-backup" | "newer-version" | "empty";

export type ReadBackupResult =
  | { ok: true; recipes: Recipe[]; folders: Label[]; tags: Label[]; skipped: number }
  | { ok: false; problem: BackupProblem };

/** Reads a backup file. Also accepts the browser's own storage format, for recovering data. */
export function readBackup(text: string, now = new Date()): ReadBackupResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, problem: "too-large" };
  let data: unknown;
  try {
    // Some editors and cloud drives add a byte-order mark, which JSON.parse rejects.
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return { ok: false, problem: "not-json" };
  }
  if (typeof data !== "object" || data === null) return { ok: false, problem: "not-backup" };
  const { format, version, recipes, folders, tags } = data as Record<string, unknown>;
  if ((format !== undefined && format !== BACKUP_FORMAT) || typeof version !== "number" || !Array.isArray(recipes)) {
    return { ok: false, problem: "not-backup" };
  }
  if (version > BACKUP_VERSION) return { ok: false, problem: "newer-version" };
  if (version < 1) return { ok: false, problem: "not-backup" };

  const valid = recipes.map((recipe) => cleanRecipe(recipe, now)).filter((recipe): recipe is Recipe => recipe !== null);
  if (valid.length === 0) return { ok: false, problem: "empty" };
  return {
    ok: true,
    recipes: valid,
    folders: cleanLabels(folders, "folders", now),
    tags: cleanLabels(tags, "tags", now),
    skipped: recipes.length - valid.length,
  };
}

/**
 * The newer copy's note, plus any text from the saved copy's note it doesn't already
 * have, so a newer copy from another device never wipes notes written here.
 */
export function mergeNotes(newer: string, saved: string): string {
  const a = squash(newer);
  const b = squash(saved);
  if (!b || a.includes(b)) return newer;
  if (!a || b.includes(a)) return saved;
  return `${newer.trimEnd()}\n\n${KEPT_NOTE_HEADING}\n${saved.trim()}`;
}

export interface MergeResult {
  recipes: Recipe[];
  added: number;
  updated: number;
  unchanged: number;
  /** Recipes where note text from the saved copy was kept beside a newer copy's note. */
  notesKept: number;
  /** Recipes left out because they were deleted here after the backup's copy was last edited. */
  leftOut: Recipe[];
}

function findMatch(recipes: Recipe[], recipe: Recipe): Recipe | null {
  return (
    recipes.find((saved) => saved.id === recipe.id) ??
    findDuplicate(recipes, recipe.sourceUrl) ??
    recipes.find((saved) => fingerprint(saved) === fingerprint(recipe)) ??
    null
  );
}

function wasDeleted(deleted: Deleted[], recipe: Recipe): boolean {
  const source = recipe.sourceUrl ? normalizeSourceUrl(recipe.sourceUrl) : null;
  return deleted.some(
    (entry) =>
      (entry.id === recipe.id ||
        (source !== null && entry.sourceUrl !== null && normalizeSourceUrl(entry.sourceUrl) === source)) &&
      Date.parse(recipe.updatedAt) <= Date.parse(entry.deletedAt)
  );
}

/**
 * Adds backup recipes to the saved ones. It never deletes, and importing the same file
 * twice changes nothing the second time.
 *
 * A backup recipe matches a saved one by id, then by source link, then by content.
 * - No match: it's added, unless it was deleted here after that copy was last edited.
 * - The saved copy is as new or newer: it stays exactly as it is.
 * - The backup's copy is newer: it replaces the saved copy, keeping the saved id (so links
 *   still work), the earlier first-saved date, any saved note text it lacks, and the saved
 *   copy's folders and tags alongside its own.
 */
export function mergeRecipes(current: Recipe[], incoming: Recipe[], deleted: Deleted[] = []): MergeResult {
  const recipes = [...current];
  const result: Omit<MergeResult, "recipes"> = { added: 0, updated: 0, unchanged: 0, notesKept: 0, leftOut: [] };

  for (const recipe of incoming) {
    const match = findMatch(recipes, recipe);
    if (!match) {
      if (wasDeleted(deleted, recipe)) {
        result.leftOut.push(recipe);
      } else {
        recipes.push(recipe);
        result.added += 1;
      }
      continue;
    }

    if (Date.parse(recipe.updatedAt) <= Date.parse(match.updatedAt)) {
      result.unchanged += 1;
      continue;
    }
    const note = mergeNotes(recipe.note, match.note);
    const merged: Recipe = {
      ...recipe,
      id: match.id,
      savedAt: recipe.savedAt < match.savedAt ? recipe.savedAt : match.savedAt,
      note,
      // Like notes, folders and tags given here aren't taken away by a copy from elsewhere.
      folderIds: uniqueIds([...match.folderIds, ...recipe.folderIds]),
      tagIds: uniqueIds([...match.tagIds, ...recipe.tagIds]),
    };
    if (sameRecipe(merged, match)) {
      result.unchanged += 1;
      continue;
    }
    recipes[recipes.indexOf(match)] = merged;
    result.updated += 1;
    if (note !== recipe.note) result.notesKept += 1;
  }
  return { recipes, ...result };
}

export interface BackupImport extends MergeResult {
  labels: Labels;
  /** Folders and tags from the file that weren't here before. */
  labelsAdded: number;
  /** Folders and tags here that the file had a newer name for. */
  labelsRenamed: number;
}

/**
 * Imports a read backup: its folders and tags are added to the saved ones first (matching by
 * id, then name), its recipes are pointed at the ids used here, and then the recipes are
 * merged with `mergeRecipes`.
 */
export function importBackup(
  current: { recipes: Recipe[]; labels: Labels },
  backup: { recipes: Recipe[]; folders?: Label[]; tags?: Label[] },
  deleted: Deleted[] = []
): BackupImport {
  const { labels, ids, added, renamed } = mergeLabels(current.labels, {
    folders: backup.folders ?? [],
    tags: backup.tags ?? [],
  });
  const incoming = backup.recipes.map((recipe) => mapRecipeLabels(recipe, ids, labels));
  return { ...mergeRecipes(current.recipes, incoming, deleted), labels, labelsAdded: added, labelsRenamed: renamed };
}
