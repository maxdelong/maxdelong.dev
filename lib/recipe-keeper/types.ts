export interface RecipeDraft {
  title: string;
  imageUrl: string | null;
  servings: string | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  totalMinutes: number | null;
  ingredients: string[];
  steps: string[];
  sourceUrl: string | null;
  sourceName: string | null;
  note: string;
}

export interface Recipe extends RecipeDraft {
  id: string;
  savedAt: string;
  updatedAt: string;
  /** Folders the recipe is in (a recipe can be in several). Ids from `Labels.folders`. */
  folderIds: string[];
  /** Ids from `Labels.tags`. */
  tagIds: string[];
}

/** A folder (where recipes are kept) or a tag (what a recipe is). */
export interface Label {
  id: string;
  name: string;
  /** When it was added or last renamed, so the newest name wins on import. */
  updatedAt: string;
}

export type LabelKind = "folders" | "tags";

/** The visitor's folders and tags, listed in the order they're shown. */
export interface Labels {
  folders: Label[];
  tags: Label[];
  /** Ids of folders and tags deleted in this browser, so importing a backup doesn't bring them back. */
  deleted: string[];
}

/** A record that a recipe was deleted in this browser, so importing an old backup doesn't bring it back. */
export interface Deleted {
  id: string;
  sourceUrl: string | null;
  deletedAt: string;
}

export interface SavedRecipes {
  version: 1;
  recipes: Recipe[];
}

export interface DraftResult {
  recipe: RecipeDraft;
  /** True when the recipe was guessed from page text rather than structured data. */
  guessed: boolean;
  /** True when an AI model read the recipe out of the page text. */
  byAi?: boolean;
}

export type ImportFailureReason =
  | "invalid-url"
  | "unreachable"
  | "blocked"
  | "not-html"
  | "too-large"
  | "no-recipe";

export type ImportResult =
  | ({ ok: true } & DraftResult)
  | { ok: false; reason: ImportFailureReason };

export interface BookmarkPayload {
  v: 1;
  url: string;
  jsonLd: string[];
  title: string;
  image: string;
  description: string;
  text: string;
}
