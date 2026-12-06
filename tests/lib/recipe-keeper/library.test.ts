import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  findDuplicate,
  isValidDraft,
  normalizeSourceUrl,
  searchRecipes,
  sortNewestFirst,
  toRecipe,
} from "@/lib/recipe-keeper/library";
import type { Recipe } from "@/lib/recipe-keeper/types";

function recipe(overrides: Partial<Recipe>): Recipe {
  return { ...emptyDraft(), id: "1", savedAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", folderIds: [], tagIds: [], ...overrides };
}

describe("normalizeSourceUrl", () => {
  it("treats tracking, www, protocol, trailing slash and fragments as the same page", () => {
    expect(normalizeSourceUrl("https://www.Example.com/pasta/?utm_source=x&fbclid=1#recipe")).toBe(
      normalizeSourceUrl("http://example.com/pasta")
    );
  });

  it("keeps meaningful query parameters", () => {
    expect(normalizeSourceUrl("https://x.com/r?id=2")).not.toBe(normalizeSourceUrl("https://x.com/r?id=3"));
  });
});

describe("findDuplicate", () => {
  const saved = [recipe({ id: "a", sourceUrl: "https://example.com/pasta" }), recipe({ id: "b", sourceUrl: null })];

  it("finds a saved copy of the same page", () => {
    expect(findDuplicate(saved, "https://www.example.com/pasta/?utm_medium=social")?.id).toBe("a");
  });

  it("ignores missing URLs and hand-entered recipes", () => {
    expect(findDuplicate(saved, null)).toBeNull();
    expect(findDuplicate(saved, "https://example.com/soup")).toBeNull();
  });
});

describe("searchRecipes", () => {
  const saved = [
    recipe({ id: "1", title: "Garlic Pasta", ingredients: ["spaghetti", "garlic"] }),
    recipe({ id: "2", title: "Tomato Soup", ingredients: ["tomatoes", "basil"] }),
  ];

  it("matches every word against the title or ingredients, ignoring case", () => {
    expect(searchRecipes(saved, "PASTA").map((r) => r.id)).toEqual(["1"]);
    expect(searchRecipes(saved, "soup basil").map((r) => r.id)).toEqual(["2"]);
    expect(searchRecipes(saved, "pasta basil")).toEqual([]);
  });

  it("returns everything for an empty query", () => {
    expect(searchRecipes(saved, "  ")).toHaveLength(2);
  });
});

describe("sortNewestFirst and toRecipe", () => {
  it("sorts by save date, newest first", () => {
    const list = [recipe({ id: "old", savedAt: "2026-01-01" }), recipe({ id: "new", savedAt: "2026-02-01" })];
    expect(sortNewestFirst(list).map((r) => r.id)).toEqual(["new", "old"]);
  });

  it("keeps the id and saved date when editing, and trims lines", () => {
    const existing = recipe({ id: "keep", savedAt: "2026-01-01" });
    const edited = toRecipe({ ...existing, title: " New ", ingredients: [" a ", ""] }, "2026-03-01", "fresh", existing);
    expect(edited).toMatchObject({ id: "keep", savedAt: "2026-01-01", updatedAt: "2026-03-01", title: "New", ingredients: ["a"] });
  });
});

describe("isValidDraft", () => {
  it("needs a title and at least one ingredient or step", () => {
    expect(isValidDraft({ ...emptyDraft(), title: "x", steps: ["a"] })).toBe(true);
    expect(isValidDraft({ ...emptyDraft(), title: " ", steps: ["a"] })).toBe(false);
    expect(isValidDraft({ ...emptyDraft(), title: "x" })).toBe(false);
  });
});
