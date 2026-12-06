import { idFromText, newId, toUuid } from "./ids";
import type { Label, LabelKind, Labels, Recipe } from "./types";

// Folders are where the visitor keeps recipes (Dinner, Favorites); tags say what a recipe is
// (Mexican, Chicken). Both are lists of { id, name, updatedAt } so renaming one touches a
// single entry, and recipes refer to them by id. They map straight onto `folders` / `tags`
// tables with `recipe_folders` / `recipe_tags` join tables later.

export const MAX_LABEL_NAME = 40;
/** The `updatedAt` of the starting folders and tags, so any rename counts as newer. */
export const DEFAULT_LABEL_TIME = "2026-01-01T00:00:00.000Z";

export const DEFAULT_FOLDERS = ["Favorites", "Dinner", "Want to try"];
export const DEFAULT_TAGS = [
  "American",
  "Chinese",
  "Mexican",
  "Italian",
  "Indian",
  "Japanese",
  "Thai",
  "Mediterranean",
  "Chicken",
  "Beef",
  "Pork",
  "Salmon",
  "Seafood",
  "Vegetarian",
  "Pasta",
  "Soup",
  "Salad",
  "Breakfast",
  "Dessert",
];

const FIELD = { folders: "folderIds", tags: "tagIds" } as const satisfies Record<LabelKind, keyof Recipe>;

/** The recipe field holding ids of this kind of label. */
export function labelField(kind: LabelKind): "folderIds" | "tagIds" {
  return FIELD[kind];
}

/**
 * Starting labels get ids made from their names, so every browser gives "Chicken" the same
 * id and backups from different devices line up without matching by name.
 */
export function defaultLabelId(kind: LabelKind, name: string): string {
  return idFromText(`${kind}:${name.toLowerCase()}`);
}

export function defaultLabels(): Labels {
  const make = (kind: LabelKind) => (name: string) => ({
    id: defaultLabelId(kind, name),
    name,
    updatedAt: DEFAULT_LABEL_TIME,
  });
  return { folders: DEFAULT_FOLDERS.map(make("folders")), tags: DEFAULT_TAGS.map(make("tags")), deleted: [] };
}

/** Trimmed, single-spaced and at most 40 characters. Empty when nothing is left. */
export function cleanLabelName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL_NAME).trim();
}

function sameName(a: string, b: string): boolean {
  return a.toLocaleLowerCase() === b.toLocaleLowerCase();
}

function findLabelByName(list: Label[], name: string): Label | null {
  const clean = cleanLabelName(name);
  return list.find((label) => sameName(label.name, clean)) ?? null;
}

/**
 * Adds a label, or returns the one that already has that name (ignoring case), so typing
 * "chicken" picks the existing Chicken tag. `label` is null when the name is empty.
 */
export function addLabel(
  labels: Labels,
  kind: LabelKind,
  name: string,
  id = newId(),
  updatedAt = new Date().toISOString()
): { labels: Labels; label: Label | null } {
  const clean = cleanLabelName(name);
  if (!clean) return { labels, label: null };
  const existing = findLabelByName(labels[kind], clean);
  if (existing) return { labels, label: existing };
  const label = { id, name: clean, updatedAt };
  return { labels: { ...labels, [kind]: [...labels[kind], label] }, label };
}

/** Null when the new name is empty or another label of the same kind already has it. */
export function renameLabel(
  labels: Labels,
  kind: LabelKind,
  id: string,
  name: string,
  updatedAt = new Date().toISOString()
): Labels | null {
  const clean = cleanLabelName(name);
  if (!clean) return null;
  const taken = findLabelByName(labels[kind], clean);
  if (taken && taken.id !== id) return null;
  return {
    ...labels,
    [kind]: labels[kind].map((label) => (label.id === id ? { ...label, name: clean, updatedAt } : label)),
  };
}

/** Removes a label and remembers its id, so importing an old backup doesn't bring it back. */
export function removeLabel(labels: Labels, kind: LabelKind, id: string): Labels {
  return {
    ...labels,
    [kind]: labels[kind].filter((label) => label.id !== id),
    deleted: labels.deleted.includes(id) ? labels.deleted : [...labels.deleted, id],
  };
}

/** The recipe without any label ids that aren't in `labels`, as the same object when nothing changes. */
function withKnownLabels(recipe: Recipe, labels: Labels): Recipe {
  const folders = new Set(labels.folders.map((label) => label.id));
  const tags = new Set(labels.tags.map((label) => label.id));
  const folderIds = recipe.folderIds.filter((id) => folders.has(id));
  const tagIds = recipe.tagIds.filter((id) => tags.has(id));
  if (folderIds.length === recipe.folderIds.length && tagIds.length === recipe.tagIds.length) return recipe;
  return { ...recipe, folderIds, tagIds };
}

/** Each id once, in first-seen order. */
export function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

/**
 * Adds a backup's folders and tags to the saved ones and says what each of the backup's ids
 * is called here. A backup label matches a saved one by id, then by name (ignoring case).
 * - Same id, renamed more recently in the backup: the newer name is used, unless another
 *   label here already has it. Like recipes, the newest edit wins.
 * - No match: added, unless it was deleted here, in which case recipes lose it.
 */
export function mergeLabels(
  current: Labels,
  incoming: Pick<Labels, "folders" | "tags">
): { labels: Labels; ids: Map<string, string>; added: number; renamed: number } {
  let labels = current;
  const ids = new Map<string, string>();
  let added = 0;
  let renamed = 0;
  for (const kind of ["folders", "tags"] as const) {
    for (const label of incoming[kind]) {
      const byId = labels[kind].find((other) => other.id === label.id);
      if (byId) {
        ids.set(label.id, byId.id);
        if (Date.parse(label.updatedAt) > Date.parse(byId.updatedAt) && label.name !== byId.name) {
          const next = renameLabel(labels, kind, byId.id, label.name, label.updatedAt);
          if (next) {
            labels = next;
            renamed += 1;
          }
        }
        continue;
      }
      const byName = findLabelByName(labels[kind], label.name);
      if (byName) {
        ids.set(label.id, byName.id);
        continue;
      }
      if (labels.deleted.includes(label.id)) continue;
      const result = addLabel(labels, kind, label.name, label.id, label.updatedAt);
      if (!result.label) continue;
      labels = result.labels;
      ids.set(label.id, result.label.id);
      added += 1;
    }
  }
  return { labels, ids, added, renamed };
}

/** Rewrites a backup recipe's label ids to the ids used here, dropping any that aren't known. */
export function mapRecipeLabels(recipe: Recipe, ids: Map<string, string>, labels: Labels): Recipe {
  const map = (list: string[]) => uniqueIds(list.map((id) => ids.get(id) ?? id));
  return withKnownLabels({ ...recipe, folderIds: map(recipe.folderIds), tagIds: map(recipe.tagIds) }, labels);
}

function isLabel(value: unknown): value is Label {
  if (typeof value !== "object" || value === null) return false;
  const label = value as Record<string, unknown>;
  return typeof label.id === "string" && typeof label.name === "string";
}

function labelTime(value: unknown, now: Date): string {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) return DEFAULT_LABEL_TIME;
  // A device with its clock set ahead would otherwise win every rename.
  return new Date(Math.min(time, now.getTime() + 5 * 60 * 1000)).toISOString();
}

/**
 * Reads a list of labels from storage or a backup: known fields only, UUID ids, clean
 * unique names and UTC times. Ids that can't be UUIDs get one made from the kind and name,
 * and a missing time (from before labels had one) counts as the oldest possible.
 */
export function cleanLabels(value: unknown, kind: LabelKind, now = new Date()): Label[] {
  if (!Array.isArray(value)) return [];
  const result: Label[] = [];
  for (const entry of value.filter(isLabel)) {
    const name = cleanLabelName(entry.name);
    if (!name || findLabelByName(result, name)) continue;
    const id = toUuid(entry.id) ?? defaultLabelId(kind, name);
    if (result.some((label) => label.id === id)) continue;
    result.push({ id, name, updatedAt: labelTime(entry.updatedAt, now) });
  }
  return result;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Tags whose name appears in the recipe's title or ingredients, like Salmon for "baked
 * salmon fillets", that it doesn't have yet. Offered first when tagging.
 */
export function suggestTags(recipe: Pick<Recipe, "title" | "ingredients" | "tagIds">, tags: Label[]): Label[] {
  const text = [recipe.title, ...recipe.ingredients].join("\n");
  return tags.filter(
    (tag) =>
      !recipe.tagIds.includes(tag.id) &&
      new RegExp(`(^|[^\\p{L}])${escapeRegExp(tag.name)}(e?s)?($|[^\\p{L}])`, "iu").test(text)
  );
}

export interface RecipeFilter {
  /** Only recipes in this folder; null for all recipes. */
  folderId: string | null;
  /** Only recipes that have every one of these tags. */
  tagIds: string[];
}

export function filterRecipes(recipes: Recipe[], { folderId, tagIds }: RecipeFilter): Recipe[] {
  return recipes.filter(
    (recipe) =>
      (folderId === null || recipe.folderIds.includes(folderId)) && tagIds.every((id) => recipe.tagIds.includes(id))
  );
}

/** How many recipes carry each label id. */
export function countLabels(recipes: Recipe[], kind: LabelKind): Map<string, number> {
  const counts = new Map<string, number>();
  for (const recipe of recipes) {
    for (const id of recipe[labelField(kind)]) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** The labels with these ids, in the order the labels are listed. */
export function labelsFor(list: Label[], ids: string[]): Label[] {
  return list.filter((label) => ids.includes(label.id));
}
