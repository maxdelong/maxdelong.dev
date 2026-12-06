"use client";

import { useEffect, useState } from "react";
import { type BackupImport, importBackup } from "@/lib/recipe-keeper/backup";
import { newId } from "@/lib/recipe-keeper/ids";
import { addLabel, labelField, removeLabel, renameLabel, uniqueIds } from "@/lib/recipe-keeper/labels";
import { sortNewestFirst, toRecipe } from "@/lib/recipe-keeper/library";
import {
  clearImportSnapshot,
  LABELS_KEY,
  loadDeleted,
  loadImportSnapshot,
  loadLabels,
  loadRecipes,
  parseSavedRecipes,
  readRawLabels,
  readRawRecipes,
  restoreRawLabels,
  saveDeleted,
  saveImportSnapshot,
  saveLabels,
  saveRecipes,
  serializeLabels,
  serializeRecipes,
  STORAGE_KEY,
} from "@/lib/recipe-keeper/storage";
import type { Label, LabelKind, Labels, Recipe, RecipeDraft } from "@/lib/recipe-keeper/types";

export type ImportOutcome = (BackupImport & { canUndo: boolean }) | null;

const STORAGE_FAILED =
  "This browser wouldn't save the change. It may be out of space, or set to block site storage.";

export function useRecipes() {
  const [recipes, setRecipes] = useState<Recipe[]>(() => sortNewestFirst(loadRecipes()));
  const [labels, setLabels] = useState<Labels>(loadLabels);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Another tab (like one opened by the bookmark button) may have saved in the meantime.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) setRecipes(sortNewestFirst(loadRecipes()));
      if (event.key === LABELS_KEY) setLabels(loadLabels());
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function commit(next: Recipe[]): boolean {
    if (!saveRecipes(next)) {
      setStorageError(STORAGE_FAILED);
      return false;
    }
    setStorageError(null);
    setRecipes(sortNewestFirst(next));
    return true;
  }

  function commitLabels(next: Labels): boolean {
    if (!saveLabels(next)) {
      setStorageError(STORAGE_FAILED);
      return false;
    }
    setStorageError(null);
    setLabels(next);
    return true;
  }

  /**
   * Saves a new recipe, or an edit of `existing`. A new recipe starts in the given folders
   * and tags. Returns null if the browser refused.
   */
  function save(
    draft: RecipeDraft,
    existing?: Recipe,
    startLabels?: Pick<Recipe, "folderIds" | "tagIds">
  ): Recipe | null {
    const current = loadRecipes();
    const recipe = toRecipe(draft, new Date().toISOString(), newId(), existing, startLabels);
    const next = existing
      ? current.map((other) => (other.id === existing.id ? recipe : other))
      : [recipe, ...current];
    return commit(next) ? recipe : null;
  }

  function remove(id: string): boolean {
    const current = loadRecipes();
    const gone = current.find((recipe) => recipe.id === id);
    if (!commit(current.filter((recipe) => recipe.id !== id))) return false;
    // Remembered so importing an older backup doesn't bring it back.
    if (gone) saveDeleted([...loadDeleted(), { id, sourceUrl: gone.sourceUrl, deletedAt: new Date().toISOString() }]);
    return true;
  }

  /** Puts a recipe in or takes it out of folders, or changes its tags. */
  function setRecipeLabels(recipe: Recipe, kind: LabelKind, ids: string[]): Recipe | null {
    const field = labelField(kind);
    const current = loadRecipes();
    const saved = current.find((other) => other.id === recipe.id) ?? recipe;
    const next: Recipe = { ...saved, [field]: uniqueIds(ids), updatedAt: new Date().toISOString() };
    return commit(current.map((other) => (other.id === recipe.id ? next : other))) ? next : null;
  }

  /** Adds a folder or tag, or returns the one that already has that name. */
  function createLabel(kind: LabelKind, name: string): Label | null {
    const current = loadLabels();
    const result = addLabel(current, kind, name);
    if (!result.label) return null;
    // `labels` is unchanged when a label with that name already exists.
    if (result.labels !== current && !commitLabels(result.labels)) return null;
    return result.label;
  }

  /** False when the name is empty, already used, or the browser refused to save. */
  function renameLabelTo(kind: LabelKind, id: string, name: string): boolean {
    const next = renameLabel(loadLabels(), kind, id, name);
    return next !== null && commitLabels(next);
  }

  /**
   * Deletes a folder or tag and takes it off every recipe. The recipes themselves stay, and
   * their last-edited dates don't change, since nothing about the recipe was edited.
   */
  function deleteLabel(kind: LabelKind, id: string): boolean {
    if (!commitLabels(removeLabel(loadLabels(), kind, id))) return false;
    const field = labelField(kind);
    const current = loadRecipes();
    if (current.some((recipe) => recipe[field].includes(id))) {
      commit(current.map((recipe) => ({ ...recipe, [field]: recipe[field].filter((other) => other !== id) })));
    }
    return true;
  }

  /**
   * Merges a backup into the saved recipes, folders and tags, keeping a copy of what was
   * there before so the import can be undone. With `includeDeleted`, recipes deleted here
   * are added back too. Returns null if the browser refused to save.
   */
  function importRecipes(
    backup: { recipes: Recipe[]; folders?: Label[]; tags?: Label[] },
    { includeDeleted = false } = {}
  ): ImportOutcome {
    const deleted = loadDeleted();
    const currentLabels = loadLabels();
    const result = importBackup(
      { recipes: loadRecipes(), labels: currentLabels },
      backup,
      includeDeleted ? [] : deleted
    );
    const labelsChanged = result.labelsAdded + result.labelsRenamed > 0;
    if (result.added + result.updated === 0 && !labelsChanged) return { ...result, canUndo: false };

    const before = readRawRecipes();
    const labelsBefore = readRawLabels();
    const canUndo = saveImportSnapshot({
      before,
      after: serializeRecipes(result.recipes),
      labels: labelsChanged ? { before: labelsBefore, after: serializeLabels(result.labels) } : undefined,
    });
    if (labelsChanged && !commitLabels(result.labels)) {
      clearImportSnapshot();
      return null;
    }
    if (!commit(result.recipes)) {
      if (labelsChanged && restoreRawLabels(labelsBefore)) setLabels(currentLabels);
      clearImportSnapshot();
      return null;
    }
    if (includeDeleted) {
      const back = new Set(backup.recipes.map((recipe) => recipe.id));
      saveDeleted(deleted.filter((entry) => !back.has(entry.id)));
    }
    return { ...result, canUndo };
  }

  /**
   * Puts back what was saved before the last import. Refuses (returns "changed") when
   * recipes were saved since, so undo never throws away later work.
   */
  function undoImport(): "undone" | "changed" | "failed" {
    const snapshot = loadImportSnapshot();
    if (!snapshot) return "failed";
    if (readRawRecipes() !== snapshot.after) return "changed";
    if (snapshot.labels && readRawLabels() !== snapshot.labels.after) return "changed";
    if (!commit(parseSavedRecipes(snapshot.before).recipes)) return "failed";
    if (snapshot.labels && restoreRawLabels(snapshot.labels.before)) setLabels(loadLabels());
    clearImportSnapshot();
    return "undone";
  }

  return {
    recipes,
    labels,
    save,
    remove,
    setRecipeLabels,
    createLabel,
    renameLabel: renameLabelTo,
    deleteLabel,
    importRecipes,
    undoImport,
    storageError,
  };
}
