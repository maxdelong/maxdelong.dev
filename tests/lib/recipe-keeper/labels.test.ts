import { describe, expect, it } from "vitest";
import {
  addLabel,
  DEFAULT_LABEL_TIME,
  cleanLabelName,
  cleanLabels,
  countLabels,
  DEFAULT_TAGS,
  defaultLabelId,
  defaultLabels,
  filterRecipes,
  mapRecipeLabels,
  mergeLabels,
  removeLabel,
  renameLabel,
  suggestTags,
  toggleId,
} from "@/lib/recipe-keeper/labels";
import { emptyDraft, searchRecipes } from "@/lib/recipe-keeper/library";
import { parseLabels, parseSavedRecipes, serializeLabels } from "@/lib/recipe-keeper/storage";
import type { Labels, Recipe } from "@/lib/recipe-keeper/types";

const DINNER = defaultLabelId("folders", "Dinner");
const CHICKEN = defaultLabelId("tags", "Chicken");
const MEXICAN = defaultLabelId("tags", "Mexican");

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    ...emptyDraft(),
    id: "11111111-1111-4111-8111-111111111111",
    savedAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    folderIds: [],
    tagIds: [],
    title: "Tacos",
    ...overrides,
  };
}

describe("default labels", () => {
  it("starts with a few folders and the basic tags", () => {
    const labels = defaultLabels();
    expect(labels.folders.map((label) => label.name)).toContain("Dinner");
    expect(labels.tags.map((label) => label.name)).toEqual(
      expect.arrayContaining(["Chinese", "American", "Mexican", "Salmon", "Chicken"])
    );
    expect(labels.tags).toHaveLength(DEFAULT_TAGS.length);
  });

  it("gives them the same UUIDs in every browser", () => {
    expect(defaultLabels()).toEqual(defaultLabels());
    expect(CHICKEN).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    // A folder and a tag with the same name are different labels.
    expect(defaultLabelId("folders", "Chicken")).not.toBe(CHICKEN);
  });
});

describe("storage", () => {
  it("uses the defaults until something is saved, then the saved list even if empty", () => {
    expect(parseLabels(null)).toEqual(defaultLabels());
    const empty: Labels = { folders: [], tags: [], deleted: [] };
    expect(parseLabels(serializeLabels(empty))).toEqual(empty);
  });

  it("falls back to the defaults for unreadable data", () => {
    expect(parseLabels("not json")).toEqual(defaultLabels());
  });

  it("reads recipes saved before folders and tags existed", () => {
    const old = { ...recipe(), folderIds: undefined, tagIds: undefined };
    const raw = JSON.stringify({ version: 1, recipes: [old] });
    expect(parseSavedRecipes(raw)).toEqual({ recipes: [recipe()], intact: true });
  });
});

describe("names", () => {
  it("trims, squashes spaces and caps the length", () => {
    expect(cleanLabelName("  Quick   dinners ")).toBe("Quick dinners");
    expect(cleanLabelName("x".repeat(60))).toHaveLength(40);
  });

  it("returns the existing label for a name already used, ignoring case", () => {
    const labels = defaultLabels();
    const result = addLabel(labels, "tags", " chicken ");
    expect(result.labels).toBe(labels);
    expect(result.label?.id).toBe(CHICKEN);
  });

  it("adds a new label at the end", () => {
    const result = addLabel(defaultLabels(), "folders", "Lunch", "22222222-2222-4222-8222-222222222222");
    expect(result.labels.folders.at(-1)).toMatchObject({ id: "22222222-2222-4222-8222-222222222222", name: "Lunch" });
  });

  it("ignores empty names", () => {
    expect(addLabel(defaultLabels(), "tags", "   ").label).toBeNull();
  });

  it("refuses to rename to a name another label has", () => {
    expect(renameLabel(defaultLabels(), "tags", CHICKEN, "mexican")).toBeNull();
    expect(renameLabel(defaultLabels(), "tags", CHICKEN, "")).toBeNull();
    // Changing only the case of its own name is fine.
    expect(renameLabel(defaultLabels(), "tags", CHICKEN, "CHICKEN")?.tags.find((tag) => tag.id === CHICKEN)?.name).toBe(
      "CHICKEN"
    );
  });

  it("remembers deleted labels", () => {
    const labels = removeLabel(defaultLabels(), "tags", CHICKEN);
    expect(labels.tags.some((tag) => tag.id === CHICKEN)).toBe(false);
    expect(labels.deleted).toEqual([CHICKEN]);
  });
});

describe("cleanLabels", () => {
  it("drops broken entries and repeated names, and makes ids UUIDs", () => {
    const list = cleanLabels(
      [{ id: "x", name: "Chicken", updatedAt: DEFAULT_LABEL_TIME }, { id: CHICKEN, name: "chicken", updatedAt: DEFAULT_LABEL_TIME }, { name: "No id" }, "nope", { id: MEXICAN, name: " ", updatedAt: DEFAULT_LABEL_TIME }],
      "tags"
    );
    // The first entry's id couldn't be a UUID, so it gets the default id for that name.
    expect(list).toEqual([{ id: CHICKEN, name: "Chicken", updatedAt: DEFAULT_LABEL_TIME }]);
  });
});

describe("mergeLabels", () => {
  it("matches by id, then by name, and adds the rest", () => {
    const current = defaultLabels();
    const otherDinner = "33333333-3333-4333-8333-333333333333";
    const lunch = "44444444-4444-4444-8444-444444444444";
    const { labels, ids, added } = mergeLabels(current, {
      folders: [
        { id: otherDinner, name: "dinner", updatedAt: DEFAULT_LABEL_TIME },
        { id: lunch, name: "Lunch", updatedAt: DEFAULT_LABEL_TIME },
      ],
      tags: [{ id: CHICKEN, name: "Poultry", updatedAt: DEFAULT_LABEL_TIME }],
    });
    expect(ids.get(otherDinner)).toBe(DINNER);
    expect(ids.get(lunch)).toBe(lunch);
    expect(ids.get(CHICKEN)).toBe(CHICKEN);
    expect(added).toBe(1);
    // A saved name isn't changed by an import.
    expect(labels.tags.find((tag) => tag.id === CHICKEN)?.name).toBe("Chicken");
  });

  it("doesn't bring back a label deleted here", () => {
    const current = removeLabel(defaultLabels(), "tags", CHICKEN);
    const { labels, ids, added } = mergeLabels(current, { folders: [], tags: [{ id: CHICKEN, name: "Chicken", updatedAt: DEFAULT_LABEL_TIME }] });
    expect(added).toBe(0);
    expect(labels.tags.some((tag) => tag.id === CHICKEN)).toBe(false);
    const mapped = mapRecipeLabels(recipe({ tagIds: [CHICKEN, MEXICAN] }), ids, labels);
    expect(mapped.tagIds).toEqual([MEXICAN]);
  });

  it("is a no-op the second time", () => {
    const incoming = { folders: [{ id: "55555555-5555-4555-8555-555555555555", name: "Soups", updatedAt: DEFAULT_LABEL_TIME }], tags: [] };
    const once = mergeLabels(defaultLabels(), incoming);
    const twice = mergeLabels(once.labels, incoming);
    expect(twice.added).toBe(0);
    expect(twice.labels).toBe(once.labels);
  });
});

describe("renames in backups", () => {
  const renamed = (name: string, updatedAt: string) => ({ folders: [], tags: [{ id: CHICKEN, name, updatedAt }] });

  it("takes a newer name for the same label", () => {
    const result = mergeLabels(defaultLabels(), renamed("Poultry", "2026-12-05T10:00:00.000Z"));
    expect(result.renamed).toBe(1);
    expect(result.labels.tags.find((tag) => tag.id === CHICKEN)).toEqual({
      id: CHICKEN,
      name: "Poultry",
      updatedAt: "2026-12-05T10:00:00.000Z",
    });
    // Importing it again changes nothing.
    expect(mergeLabels(result.labels, renamed("Poultry", "2026-12-05T10:00:00.000Z")).renamed).toBe(0);
  });

  it("keeps a name changed here more recently", () => {
    const here = renameLabel(defaultLabels(), "tags", CHICKEN, "Hen", "2026-12-05T12:00:00.000Z")!;
    const result = mergeLabels(here, renamed("Poultry", "2026-12-05T10:00:00.000Z"));
    expect(result.renamed).toBe(0);
    expect(result.labels.tags.find((tag) => tag.id === CHICKEN)?.name).toBe("Hen");
  });

  it("doesn't rename onto a name another label has", () => {
    const result = mergeLabels(defaultLabels(), renamed("Mexican", "2026-12-05T10:00:00.000Z"));
    expect(result.renamed).toBe(0);
    expect(result.labels.tags.filter((tag) => tag.name === "Mexican")).toHaveLength(1);
  });

  it("reads labels saved without a time as the oldest possible", () => {
    expect(cleanLabels([{ id: CHICKEN, name: "Chicken" }], "tags")).toEqual([
      { id: CHICKEN, name: "Chicken", updatedAt: DEFAULT_LABEL_TIME },
    ]);
  });
});

describe("suggestTags", () => {
  const tags = defaultLabels().tags;
  const names = (recipeFields: Partial<Recipe>) => suggestTags(recipe(recipeFields), tags).map((tag) => tag.name);

  it("suggests tags named in the title or ingredients, plurals included", () => {
    expect(names({ title: "Honey Garlic Salmon", ingredients: ["2 chicken breasts", "1 cup salads greens"] })).toEqual([
      "Chicken",
      "Salmon",
      "Salad",
    ]);
  });

  it("matches whole words only and skips tags the recipe has", () => {
    expect(names({ title: "Porkchop sandwich", ingredients: ["beefsteak tomato"] })).toEqual([]);
    expect(names({ title: "Chicken soup", tagIds: [CHICKEN] })).toEqual(["Soup"]);
  });
});

describe("filtering", () => {
  const tacos = recipe({ folderIds: [DINNER], tagIds: [MEXICAN, CHICKEN] });
  const salad = recipe({ id: "b", title: "Salad", tagIds: [CHICKEN] });

  it("filters by folder and by every chosen tag", () => {
    expect(filterRecipes([tacos, salad], { folderId: DINNER, tagIds: [] })).toEqual([tacos]);
    expect(filterRecipes([tacos, salad], { folderId: null, tagIds: [CHICKEN] })).toEqual([tacos, salad]);
    expect(filterRecipes([tacos, salad], { folderId: null, tagIds: [CHICKEN, MEXICAN] })).toEqual([tacos]);
  });

  it("counts recipes per label", () => {
    expect(countLabels([tacos, salad], "tags").get(CHICKEN)).toBe(2);
    expect(countLabels([tacos, salad], "folders").get(DINNER)).toBe(1);
  });

  it("finds recipes by tag name in search", () => {
    expect(searchRecipes([tacos, salad], "mexican", defaultLabels().tags)).toEqual([tacos]);
  });

  it("toggles ids", () => {
    expect(toggleId([CHICKEN], MEXICAN)).toEqual([CHICKEN, MEXICAN]);
    expect(toggleId([CHICKEN, MEXICAN], CHICKEN)).toEqual([MEXICAN]);
  });
});
