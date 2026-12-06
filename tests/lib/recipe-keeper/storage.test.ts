import { beforeEach, describe, expect, it } from "vitest";
import { emptyDraft } from "@/lib/recipe-keeper/library";
import {
  BACKUP_KEY,
  loadRecipes,
  parseSavedRecipes,
  saveRecipes,
  serializeRecipes,
  STORAGE_KEY,
} from "@/lib/recipe-keeper/storage";
import type { Recipe } from "@/lib/recipe-keeper/types";

const good: Recipe = {
  ...emptyDraft(),
  title: "Soup",
  steps: ["Heat."],
  prepMinutes: 5,
  id: "1",
  savedAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  folderIds: [],
  tagIds: [],
};

describe("parseSavedRecipes", () => {
  it("round-trips saved recipes", () => {
    expect(parseSavedRecipes(serializeRecipes([good]))).toEqual({ recipes: [good], intact: true });
  });

  it("starts empty when nothing is saved", () => {
    expect(parseSavedRecipes(null)).toEqual({ recipes: [], intact: true });
  });

  it("flags corrupt data or an unknown version", () => {
    expect(parseSavedRecipes("{oops")).toEqual({ recipes: [], intact: false });
    expect(parseSavedRecipes(JSON.stringify({ version: 2, recipes: [good] })).intact).toBe(false);
  });

  it("skips entries that aren't recipes", () => {
    const raw = JSON.stringify({ version: 1, recipes: [good, { id: "x" }, { ...good, id: "2", prepMinutes: -1 }] });
    expect(parseSavedRecipes(raw)).toEqual({ recipes: [good], intact: false });
  });
});

describe("loadRecipes and saveRecipes", () => {
  beforeEach(() => window.localStorage.clear());

  it("saves and loads from localStorage", () => {
    expect(saveRecipes([good])).toBe(true);
    expect(loadRecipes()).toEqual([good]);
  });

  it("backs up unreadable data before it can be overwritten", () => {
    window.localStorage.setItem(STORAGE_KEY, "{oops");
    expect(loadRecipes()).toEqual([]);
    expect(window.localStorage.getItem(BACKUP_KEY)).toBe("{oops");
  });
});
