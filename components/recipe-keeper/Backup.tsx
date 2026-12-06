"use client";

import { type ChangeEvent, useRef, useState } from "react";
import {
  backupFileName,
  type BackupProblem,
  buildBackup,
  MAX_BACKUP_BYTES,
  type MergeResult,
  readBackup,
} from "@/lib/recipe-keeper/backup";
import { loadLabels, loadRecipes } from "@/lib/recipe-keeper/storage";
import type { Label, Recipe } from "@/lib/recipe-keeper/types";
import { NOTICE, SECONDARY } from "./ui";
import type { ImportOutcome } from "./useRecipes";

export const LAST_EXPORT_KEY = "recipe-keeper:last-export";

const PROBLEMS: Record<BackupProblem, string> = {
  "too-large": "That file is too big to be a Recipe Keeper backup.",
  "not-json": "That file isn't a Recipe Keeper backup. Choose the .json file you exported.",
  "not-backup": "That file isn't a Recipe Keeper backup. Choose the .json file you exported.",
  "newer-version": "That backup was made by a newer version of Recipe Keeper. Reload the page and try again.",
  empty: "That backup has no recipes in it.",
};

function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}

function describeImport(
  result: MergeResult & { labelsAdded?: number; labelsRenamed?: number },
  skipped: number
): string {
  const parts = [
    result.added && `${plural(result.added, "new recipe")} added`,
    result.updated && `${result.updated} updated to a newer copy`,
    result.unchanged && `${result.unchanged} already up to date`,
    result.leftOut.length && `${plural(result.leftOut.length, "recipe")} you deleted here left out`,
    skipped && `${skipped} couldn't be read`,
    result.labelsAdded && `${plural(result.labelsAdded, "folder or tag", "folders and tags")} added`,
    result.labelsRenamed && `${plural(result.labelsRenamed, "folder or tag", "folders and tags")} renamed to a newer name`,
  ].filter(Boolean);
  const notes = result.notesKept
    ? ` Your notes on ${plural(result.notesKept, "recipe")} were kept under "From another copy".`
    : "";
  return `${parts.join(", ")}.${notes}`;
}

function readLastExport(): string | null {
  try {
    return window.localStorage.getItem(LAST_EXPORT_KEY);
  } catch {
    return null;
  }
}

interface Message {
  text: string;
  error: boolean;
  canUndo?: boolean;
  leftOut?: Recipe[];
}

/** Export every recipe to a file, and import one back. Importing merges and never deletes. */
export function Backup({
  recipes,
  onImport,
  onUndo,
}: Readonly<{
  recipes: Recipe[];
  onImport: (
    backup: { recipes: Recipe[]; folders?: Label[]; tags?: Label[] },
    options?: { includeDeleted?: boolean }
  ) => ImportOutcome;
  onUndo: () => "undone" | "changed" | "failed";
}>) {
  const input = useRef<HTMLInputElement>(null);
  const [lastExport, setLastExport] = useState(readLastExport);
  const [message, setMessage] = useState<Message | null>(null);

  function exportAll() {
    const now = new Date();
    // Read storage rather than this tab's copy, in case another tab saved since.
    const saved = loadRecipes();
    const text = buildBackup(saved, now, loadLabels());
    // Check the file reads back in full before handing it over.
    const check = readBackup(text, now);
    if (!check.ok || check.recipes.length !== saved.length) {
      setMessage({ text: "Something went wrong preparing the file, so nothing was downloaded. Please try again.", error: true });
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName(now);
    document.body.append(link);
    link.click();
    link.remove();
    // Safari can start the download after a delay, so the link stays valid for a while.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    try {
      window.localStorage.setItem(LAST_EXPORT_KEY, now.toISOString());
    } catch {
      // Not remembering the date doesn't stop the export.
    }
    setLastExport(now.toISOString());
    setMessage({
      text: `Exported ${plural(saved.length, "recipe")}. Keep the file somewhere safe, like a cloud drive.`,
      error: false,
    });
  }

  function showResult(result: ImportOutcome, skipped: number) {
    setMessage(
      result
        ? {
            text: describeImport(result, skipped),
            error: false,
            canUndo: result.canUndo,
            leftOut: result.leftOut,
          }
        : { text: "This browser wouldn't save the recipes. It may be out of space. Nothing was changed.", error: true }
    );
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setMessage({ text: PROBLEMS["too-large"], error: true });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setMessage({ text: "That file couldn't be opened. Try saving it to this device first.", error: true });
      return;
    }
    const backup = readBackup(text);
    if (!backup.ok) {
      setMessage({ text: PROBLEMS[backup.problem], error: true });
      return;
    }
    showResult(onImport(backup), backup.skipped);
  }

  function undo() {
    const outcome = onUndo();
    setMessage(
      outcome === "undone"
        ? { text: "Import undone. Your recipes are back to how they were.", error: false }
        : outcome === "changed"
          ? { text: "Recipes were changed after the import, so it can't be undone safely.", error: true }
          : { text: "The import couldn't be undone.", error: true }
    );
  }

  return (
    <section aria-labelledby="backup-title" className="flex flex-col gap-2 rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="backup-title" className="text-sm font-semibold text-ink">
            Back up your recipes
          </h2>
          <p className="text-[13px] text-muted">
            {recipes.length === 0
              ? "Have a backup file? Import it to get your recipes back."
              : lastExport
                ? `Last exported ${new Date(lastExport).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}. Importing adds what's missing and never deletes.`
                : "Recipes live only in this browser. Export them to a file to keep them safe or move them."}
          </p>
        </div>
        <div className="flex gap-2">
          {recipes.length > 0 && (
            <button type="button" onClick={exportAll} className={SECONDARY}>
              Export all
            </button>
          )}
          <button type="button" onClick={() => input.current?.click()} className={SECONDARY}>
            Import
          </button>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            onChange={importFile}
            className="hidden"
            aria-label="Backup file"
            data-testid="backup-file"
          />
        </div>
      </div>
      {message && (
        <div role={message.error ? "alert" : "status"} className={NOTICE}>
          <p>{message.text}</p>
          {(message.canUndo || (message.leftOut?.length ?? 0) > 0) && (
            <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-accent">
              {message.canUndo && (
                <button type="button" onClick={undo} className="hover:underline">
                  Undo import
                </button>
              )}
              {message.leftOut && message.leftOut.length > 0 && (
                <button
                  type="button"
                  onClick={() => showResult(onImport({ recipes: message.leftOut ?? [] }, { includeDeleted: true }), 0)}
                  className="hover:underline"
                >
                  Add the deleted {message.leftOut.length === 1 ? "one" : "ones"} back
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
