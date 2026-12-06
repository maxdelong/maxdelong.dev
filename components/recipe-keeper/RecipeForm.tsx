"use client";

import { type FormEvent, useState } from "react";
import { isValidDraft } from "@/lib/recipe-keeper/library";
import { isHttpUrl } from "@/lib/recipe-keeper/text";
import type { RecipeDraft } from "@/lib/recipe-keeper/types";
import { NoteEditor } from "./Notes";
import { INPUT, LABEL, PRIMARY, SECONDARY } from "./ui";

function toLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toMinutes(text: string): number | null {
  const value = Math.round(Number(text));
  return Number.isFinite(value) && value > 0 ? value : null;
}

function optional(text: string): string | null {
  return text.trim() || null;
}

export function RecipeForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: Readonly<{
  initial: RecipeDraft;
  submitLabel: string;
  onSubmit: (draft: RecipeDraft) => void;
  onCancel: () => void;
}>) {
  const [fields, setFields] = useState({
    title: initial.title,
    imageUrl: initial.imageUrl ?? "",
    servings: initial.servings ?? "",
    prepMinutes: initial.prepMinutes?.toString() ?? "",
    cookMinutes: initial.cookMinutes?.toString() ?? "",
    totalMinutes: initial.totalMinutes?.toString() ?? "",
    ingredients: initial.ingredients.join("\n"),
    steps: initial.steps.join("\n"),
    sourceUrl: initial.sourceUrl ?? "",
    note: initial.note,
  });
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof fields) => (event: { target: { value: string } }) =>
    setFields({ ...fields, [key]: event.target.value });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const imageUrl = optional(fields.imageUrl);
    const sourceUrl = optional(fields.sourceUrl);
    if ((imageUrl && !isHttpUrl(imageUrl)) || (sourceUrl && !isHttpUrl(sourceUrl))) {
      setError("Links need to start with http:// or https://.");
      return;
    }
    const draft: RecipeDraft = {
      title: fields.title.trim(),
      imageUrl,
      servings: optional(fields.servings),
      prepMinutes: toMinutes(fields.prepMinutes),
      cookMinutes: toMinutes(fields.cookMinutes),
      totalMinutes: toMinutes(fields.totalMinutes),
      ingredients: toLines(fields.ingredients),
      steps: toLines(fields.steps),
      sourceUrl,
      sourceName: sourceUrl === initial.sourceUrl ? initial.sourceName : sourceUrl ? new URL(sourceUrl).hostname.replace(/^www\./, "") : null,
      note: fields.note.trim(),
    };
    if (!isValidDraft(draft)) {
      setError("Add a title and at least one ingredient or step.");
      return;
    }
    setError(null);
    onSubmit(draft);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className={LABEL}>
        Title
        <input required value={fields.title} onChange={set("title")} className={`${INPUT} text-base font-semibold`} />
      </label>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={LABEL}>
          Servings
          <input value={fields.servings} onChange={set("servings")} placeholder="4 servings" className={INPUT} />
        </label>
        <label className={LABEL}>
          Prep (min)
          <input type="number" min={0} inputMode="numeric" value={fields.prepMinutes} onChange={set("prepMinutes")} className={INPUT} />
        </label>
        <label className={LABEL}>
          Cook (min)
          <input type="number" min={0} inputMode="numeric" value={fields.cookMinutes} onChange={set("cookMinutes")} className={INPUT} />
        </label>
        <label className={LABEL}>
          Total (min)
          <input type="number" min={0} inputMode="numeric" value={fields.totalMinutes} onChange={set("totalMinutes")} className={INPUT} />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <label className={LABEL}>
          Ingredients — one per line. End a line with “:” to make it a heading.
          <textarea rows={10} value={fields.ingredients} onChange={set("ingredients")} className={`${INPUT} leading-relaxed`} />
        </label>
        <label className={LABEL}>
          Steps — one per line
          <textarea rows={10} value={fields.steps} onChange={set("steps")} className={`${INPUT} leading-relaxed`} />
        </label>
      </div>

      <div className={LABEL}>
        <span>Notes</span>
        <NoteEditor value={fields.note} onChange={(note) => setFields({ ...fields, note })} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>
          Photo link
          <input inputMode="url" value={fields.imageUrl} onChange={set("imageUrl")} placeholder="https://…" className={INPUT} />
        </label>
        <label className={LABEL}>
          Original recipe link
          <input inputMode="url" value={fields.sourceUrl} onChange={set("sourceUrl")} placeholder="https://…" className={INPUT} />
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-1 flex gap-2 bg-canvas/90 px-1 py-3 backdrop-blur">
        <button type="submit" className={`${PRIMARY} flex-1 sm:flex-none`}>
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  );
}
