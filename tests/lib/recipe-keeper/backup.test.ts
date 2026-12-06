import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  backupFileName,
  buildBackup,
  cleanRecipe,
  importBackup,
  KEPT_NOTE_HEADING,
  mergeNotes,
  mergeRecipes,
  readBackup,
} from "@/lib/recipe-keeper/backup";
import { idFromText, newId, toUuid } from "@/lib/recipe-keeper/ids";
import { DEFAULT_LABEL_TIME, defaultLabelId, defaultLabels, removeLabel } from "@/lib/recipe-keeper/labels";
import { emptyDraft } from "@/lib/recipe-keeper/library";
import { parseSavedRecipes, serializeRecipes } from "@/lib/recipe-keeper/storage";
import type { Recipe } from "@/lib/recipe-keeper/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NOW = new Date("2026-12-05T12:00:00.000Z");
const DAY_1 = "2026-12-01T10:00:00.000Z";
const DAY_2 = "2026-12-02T10:00:00.000Z";
const DAY_3 = "2026-12-03T10:00:00.000Z";

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    ...emptyDraft(),
    id: "11111111-1111-4111-8111-111111111111",
    savedAt: DAY_1,
    updatedAt: DAY_1,
    folderIds: [],
    tagIds: [],
    title: "Soup",
    ingredients: ["water"],
    steps: ["Boil."],
    sourceUrl: "https://example.com/soup",
    sourceName: "example.com",
    ...overrides,
  };
}

/** Exports `recipes` and reads the file back, as a visitor would. */
function roundTrip(recipes: Recipe[]): Recipe[] {
  const result = readBackup(buildBackup(recipes, NOW), NOW);
  if (!result.ok) throw new Error(result.problem);
  return result.recipes;
}

describe("ids", () => {
  it("makes version 4 UUIDs", () => {
    expect(newId()).toMatch(UUID);
    expect(idFromText("soup")).toMatch(UUID);
  });

  it("makes the same id from the same text, and different ids from different text", () => {
    expect(idFromText("soup")).toBe(idFromText("soup"));
    expect(idFromText("soup")).not.toBe(idFromText("soup "));
  });

  it("converts old dashless ids the same way every time", () => {
    const old = "0123456789abcdef0123456789abcdef";
    expect(toUuid(old)).toMatch(UUID);
    expect(toUuid(old)).toBe(toUuid(old));
    expect(toUuid("11111111-1111-4111-8111-111111111111")).toBe("11111111-1111-4111-8111-111111111111");
    expect(toUuid("not an id")).toBeNull();
  });

  it("upgrades old ids when saved recipes load", () => {
    const raw = serializeRecipes([recipe({ id: "0123456789abcdef0123456789abcdef" })]);
    expect(parseSavedRecipes(raw).recipes[0].id).toMatch(UUID);
  });
});

describe("buildBackup and readBackup", () => {
  it("round-trips every recipe exactly", () => {
    const recipes = [recipe(), recipe({ id: "22222222-2222-4222-8222-222222222222", title: "Bread", note: "**Rye** is best" })];
    const text = buildBackup(recipes, NOW);
    expect(JSON.parse(text)).toMatchObject({ format: BACKUP_FORMAT, version: 1, exportedAt: NOW.toISOString() });
    expect(readBackup(text, NOW)).toEqual({ ok: true, recipes, folders: [], tags: [], skipped: 0 });
  });

  it("names the file by local date and time, so exports on one day don't collide", () => {
    expect(backupFileName(new Date(2026, 11, 5, 9, 7))).toBe("recipe-keeper-2026-12-05-0907.json");
  });

  it("accepts the browser's own storage format, and files with a byte-order mark", () => {
    expect(readBackup(serializeRecipes([recipe()]), NOW)).toMatchObject({ ok: true, recipes: [recipe()] });
    expect(readBackup(`﻿${buildBackup([recipe()], NOW)}`, NOW)).toMatchObject({ ok: true });
  });

  it("skips entries it can't read and drops unknown fields", () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      recipes: [{ ...recipe(), extra: "x" }, { title: "broken" }, recipe({ updatedAt: "yesterday" }), recipe({ title: " " })],
    });
    expect(readBackup(text, NOW)).toEqual({ ok: true, recipes: [recipe()], folders: [], tags: [], skipped: 3 });
  });

  it("explains files it can't use", () => {
    expect(readBackup("not json")).toEqual({ ok: false, problem: "not-json" });
    expect(readBackup('{"hello":1}')).toEqual({ ok: false, problem: "not-backup" });
    expect(readBackup('{"format":"other","version":1,"recipes":[]}')).toEqual({ ok: false, problem: "not-backup" });
    expect(readBackup(`{"format":"${BACKUP_FORMAT}","version":2,"recipes":[]}`)).toEqual({ ok: false, problem: "newer-version" });
    expect(readBackup(`{"format":"${BACKUP_FORMAT}","version":1,"recipes":[]}`)).toEqual({ ok: false, problem: "empty" });
  });
});

describe("cleanRecipe", () => {
  it("normalizes timestamps to UTC and keeps first-saved no later than last-edited", () => {
    expect(cleanRecipe(recipe({ savedAt: "2026-12-01T05:00:00-05:00" }), NOW)?.savedAt).toBe(DAY_1);
    expect(cleanRecipe(recipe({ savedAt: DAY_3, updatedAt: DAY_2 }), NOW)).toMatchObject({ savedAt: DAY_2, updatedAt: DAY_2 });
  });

  it("pulls back timestamps from a device whose clock is far ahead", () => {
    const cleaned = cleanRecipe(recipe({ updatedAt: "2031-01-01T00:00:00.000Z" }), NOW);
    expect(Date.parse(cleaned!.updatedAt)).toBeLessThanOrEqual(NOW.getTime() + 5 * 60 * 1000);
  });

  it("gives an unusable id a UUID made from the recipe, the same on every read", () => {
    const first = cleanRecipe(recipe({ id: "r1" }), NOW);
    expect(first?.id).toMatch(UUID);
    expect(cleanRecipe(recipe({ id: "r1" }), NOW)?.id).toBe(first?.id);
  });
});

describe("mergeNotes", () => {
  it("keeps both notes when each has something the other doesn't", () => {
    expect(mergeNotes("Less salt", "Double the garlic")).toBe(`Less salt\n\n${KEPT_NOTE_HEADING}\nDouble the garlic`);
  });

  it("doesn't repeat text that's already there", () => {
    expect(mergeNotes("Less salt. Double the garlic", "double the  garlic")).toBe("Less salt. Double the garlic");
    expect(mergeNotes("Less salt", "Less salt, and bake longer")).toBe("Less salt, and bake longer");
    expect(mergeNotes("", "Mine")).toBe("Mine");
    expect(mergeNotes("Theirs", "")).toBe("Theirs");
  });
});

describe("mergeRecipes", () => {
  const saved = recipe();

  it("adds new recipes and never deletes", () => {
    const other = recipe({ id: "33333333-3333-4333-8333-333333333333", title: "Pie", ingredients: ["apples"], sourceUrl: null });
    const result = mergeRecipes([saved], [other]);
    expect(result).toMatchObject({ added: 1, updated: 0, unchanged: 0 });
    expect(result.recipes).toEqual([saved, other]);
    expect(mergeRecipes([saved, other], []).recipes).toHaveLength(2);
  });

  describe("importing again", () => {
    it("changes nothing when the same file is imported again and again", () => {
      const library = [saved, recipe({ id: "33333333-3333-4333-8333-333333333333", title: "Pie", sourceUrl: null, note: "Mine" })];
      const file = roundTrip(library);
      let current = library;
      for (let i = 0; i < 3; i++) {
        const result = mergeRecipes(current, file);
        expect(result).toMatchObject({ added: 0, updated: 0, unchanged: 2, notesKept: 0 });
        expect(result.recipes).toEqual(library);
        current = result.recipes;
      }
    });

    it("adds a file's recipes once, then nothing on later imports", () => {
      const file = roundTrip([saved]);
      const first = mergeRecipes([], file);
      expect(first.added).toBe(1);
      expect(mergeRecipes(first.recipes, file)).toMatchObject({ added: 0, unchanged: 1 });
    });

    it("doesn't duplicate recipes whose id couldn't be read", () => {
      const file = JSON.stringify({ format: BACKUP_FORMAT, version: 1, recipes: [recipe({ id: "r1", sourceUrl: null })] });
      const read = () => (readBackup(file, NOW) as { recipes: Recipe[] }).recipes;
      const first = mergeRecipes([], read());
      expect(mergeRecipes(first.recipes, read())).toMatchObject({ added: 0, unchanged: 1 });
    });

    it("adds a recipe listed twice in one file only once", () => {
      expect(mergeRecipes([], [saved, saved]).recipes).toHaveLength(1);
    });
  });

  describe("notes", () => {
    it("never lets an older backup overwrite newer edits or notes", () => {
      const edited = recipe({ updatedAt: DAY_3, note: "Added after the backup", steps: ["Boil gently."] });
      const oldBackup = roundTrip([saved]);
      expect(mergeRecipes([edited], oldBackup)).toMatchObject({ recipes: [edited], unchanged: 1, updated: 0 });
    });

    it("keeps notes written here when a newer copy from another device has different notes", () => {
      const here = recipe({ updatedAt: DAY_2, note: "Double the garlic" });
      const there = recipe({ updatedAt: DAY_3, note: "Less salt", servings: "6" });
      const result = mergeRecipes([here], [there]);
      expect(result).toMatchObject({ updated: 1, notesKept: 1 });
      expect(result.recipes[0]).toMatchObject({
        servings: "6",
        note: `Less salt\n\n${KEPT_NOTE_HEADING}\nDouble the garlic`,
        updatedAt: DAY_3,
      });
      // Importing that copy again doesn't add the note a second time.
      expect(mergeRecipes(result.recipes, [there])).toMatchObject({ recipes: result.recipes, unchanged: 1, notesKept: 0 });
    });

    it("takes a newer copy's note as it is when it already includes the note here", () => {
      const here = recipe({ note: "Less salt" });
      const there = recipe({ updatedAt: DAY_3, note: "Less salt. Bake 5 minutes longer." });
      expect(mergeRecipes([here], [there])).toMatchObject({ recipes: [there], updated: 1, notesKept: 0 });
    });
  });

  describe("matching copies saved separately", () => {
    it("matches the same page saved under another id, keeping the saved id", () => {
      const elsewhere = recipe({
        id: "44444444-4444-4444-8444-444444444444",
        savedAt: "2026-11-01T10:00:00.000Z",
        updatedAt: DAY_3,
        sourceUrl: "https://www.example.com/soup/?utm_source=x",
        note: "From my phone",
      });
      const result = mergeRecipes([saved], [elsewhere]);
      expect(result).toMatchObject({ updated: 1, added: 0 });
      expect(result.recipes).toEqual([{ ...elsewhere, id: saved.id, savedAt: "2026-11-01T10:00:00.000Z" }]);
    });

    it("matches typed-in recipes by their content, ignoring notes, spacing and case", () => {
      const typedHere = recipe({ sourceUrl: null, note: "Mine" });
      const typedThere = recipe({
        id: "55555555-5555-4555-8555-555555555555",
        sourceUrl: null,
        title: "  soup ",
        ingredients: ["Water"],
        note: "",
      });
      expect(mergeRecipes([typedHere], [typedThere])).toMatchObject({ recipes: [typedHere], added: 0, unchanged: 1 });
    });

    it("treats a newer copy with the same content as up to date", () => {
      const sameButNewer = recipe({ id: "66666666-6666-4666-8666-666666666666", updatedAt: DAY_3 });
      expect(mergeRecipes([saved], [sameButNewer])).toMatchObject({ recipes: [saved], unchanged: 1, updated: 0 });
    });
  });

  describe("deleted recipes", () => {
    const deleted = [{ id: saved.id, sourceUrl: saved.sourceUrl, deletedAt: DAY_2 }];

    it("leaves out recipes deleted here since the backup was made", () => {
      const result = mergeRecipes([], [saved], deleted);
      expect(result).toMatchObject({ recipes: [], added: 0, leftOut: [saved] });
    });

    it("matches a deletion by source link too", () => {
      const sameRecipeOtherId = recipe({ id: "77777777-7777-4777-8777-777777777777" });
      expect(mergeRecipes([], [sameRecipeOtherId], deleted).leftOut).toHaveLength(1);
    });

    it("adds a copy that was edited elsewhere after it was deleted here", () => {
      const editedLater = recipe({ updatedAt: DAY_3 });
      expect(mergeRecipes([], [editedLater], deleted)).toMatchObject({ added: 1, leftOut: [] });
    });
  });
});

describe("folders and tags in backups", () => {
  const DINNER = defaultLabelId("folders", "Dinner");
  const CHICKEN = defaultLabelId("tags", "Chicken");
  const LUNCH = "66666666-6666-4666-8666-666666666666";

  it("round-trips folders, tags and each recipe's labels", () => {
    const labels = defaultLabels();
    const tagged = recipe({ folderIds: [DINNER], tagIds: [CHICKEN] });
    const result = readBackup(buildBackup([tagged], NOW, labels), NOW);
    expect(result).toMatchObject({ ok: true, recipes: [tagged], folders: labels.folders, tags: labels.tags });
  });

  it("reads files made before folders and tags existed", () => {
    const old = JSON.parse(buildBackup([recipe()], NOW));
    delete old.folders;
    delete old.tags;
    for (const entry of old.recipes) {
      delete entry.folderIds;
      delete entry.tagIds;
    }
    expect(readBackup(JSON.stringify(old), NOW)).toMatchObject({ ok: true, recipes: [recipe()], folders: [], tags: [] });
  });

  it("points recipes at folders here that have the same name, and adds new ones", () => {
    const otherDinner = "77777777-7777-4777-8777-777777777777";
    const result = importBackup(
      { recipes: [], labels: defaultLabels() },
      {
        recipes: [recipe({ folderIds: [otherDinner, LUNCH] })],
        folders: [
          { id: otherDinner, name: "Dinner", updatedAt: DEFAULT_LABEL_TIME },
          { id: LUNCH, name: "Lunch", updatedAt: DEFAULT_LABEL_TIME },
        ],
        tags: [],
      }
    );
    expect(result.recipes[0].folderIds).toEqual([DINNER, LUNCH]);
    expect(result.labels.folders.at(-1)).toEqual({ id: LUNCH, name: "Lunch", updatedAt: DEFAULT_LABEL_TIME });
    expect(result.labelsAdded).toBe(1);
  });

  it("changes nothing when the same file is imported twice", () => {
    const file = readBackup(
      buildBackup([recipe({ folderIds: [LUNCH] })], NOW, { folders: [{ id: LUNCH, name: "Lunch", updatedAt: DEFAULT_LABEL_TIME }], tags: [] }),
      NOW
    );
    if (!file.ok) throw new Error(file.problem);
    const once = importBackup({ recipes: [], labels: defaultLabels() }, file);
    const twice = importBackup({ recipes: once.recipes, labels: once.labels }, file);
    expect(twice).toMatchObject({ added: 0, updated: 0, unchanged: 1, labelsAdded: 0 });
    expect(twice.recipes).toEqual(once.recipes);
  });

  it("keeps folders and tags added here when a newer copy comes in", () => {
    const saved = recipe({ folderIds: [DINNER] });
    const newer = recipe({ updatedAt: DAY_2, title: "Better soup", tagIds: [CHICKEN] });
    const result = mergeRecipes([saved], [newer]);
    expect(result.recipes[0]).toMatchObject({ title: "Better soup", folderIds: [DINNER], tagIds: [CHICKEN] });
  });

  it("counts a newer copy that only adds a tag as an update", () => {
    const result = mergeRecipes([recipe()], [recipe({ updatedAt: DAY_2, tagIds: [CHICKEN] })]);
    expect(result).toMatchObject({ updated: 1, unchanged: 0 });
  });

  it("doesn't bring back a tag deleted here, or leave recipes pointing at it", () => {
    const labels = removeLabel(defaultLabels(), "tags", CHICKEN);
    const result = importBackup(
      { recipes: [], labels },
      { recipes: [recipe({ tagIds: [CHICKEN] })], folders: [], tags: [{ id: CHICKEN, name: "Chicken", updatedAt: DEFAULT_LABEL_TIME }] }
    );
    expect(result.labels.tags.some((tag) => tag.id === CHICKEN)).toBe(false);
    expect(result.recipes[0].tagIds).toEqual([]);
  });
});
