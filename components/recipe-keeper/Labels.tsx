"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { labelsFor, MAX_LABEL_NAME, suggestTags, toggleId } from "@/lib/recipe-keeper/labels";
import type { Label, LabelKind, Labels, Recipe } from "@/lib/recipe-keeper/types";
import { CHIP_ROW, GHOST, INPUT, SECONDARY } from "./ui";

const NAMES: Record<LabelKind, { one: string; title: string; placeholder: string }> = {
  folders: { one: "folder", title: "Folders", placeholder: "New folder" },
  tags: { one: "tag", title: "Tags", placeholder: "New tag" },
};

function FolderIcon({ className = "h-3.5 w-3.5" }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden className={className}>
      <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.8 2h6.6a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z" strokeLinejoin="round" />
    </svg>
  );
}

function pill(on: boolean): string {
  return `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
    on ? "border-accent bg-accent text-on-accent" : "border-line bg-panel text-ink hover:bg-hover"
  }`;
}

/** A small form for naming a new folder or tag. */
function AddLabel({
  kind,
  onAdd,
}: Readonly<{ kind: LabelKind; onAdd: (name: string) => boolean }>) {
  const [name, setName] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() && onAdd(name)) setName("");
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={MAX_LABEL_NAME}
        placeholder={NAMES[kind].placeholder}
        aria-label={NAMES[kind].placeholder}
        className={`${INPUT} py-1.5`}
      />
      <button type="submit" disabled={!name.trim()} className={`${SECONDARY} shrink-0 py-1.5`}>
        Add
      </button>
    </form>
  );
}

function Panel({ title, hint, children }: Readonly<{ title: string; hint: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

/** Folders as a checklist, since saving a recipe to a folder is about where it's kept. */
function FolderList({
  folders,
  selected,
  onChange,
  onCreate,
}: Readonly<{
  folders: Label[];
  selected: string[];
  onChange: (ids: string[]) => void;
  onCreate: (name: string) => Label | null;
}>) {
  return (
    <>
      {folders.length > 0 && (
        <ul className="flex flex-col">
          {folders.map((folder) => (
            <li key={folder.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-2.5 text-sm text-ink hover:bg-hover sm:py-1.5">
                <input
                  type="checkbox"
                  checked={selected.includes(folder.id)}
                  onChange={() => onChange(toggleId(selected, folder.id))}
                  className="h-4 w-4 accent-accent"
                />
                <FolderIcon className="h-4 w-4 text-muted" />
                {folder.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      <AddLabel
        kind="folders"
        onAdd={(name) => {
          const folder = onCreate(name);
          if (!folder) return false;
          if (!selected.includes(folder.id)) onChange([...selected, folder.id]);
          return true;
        }}
      />
    </>
  );
}

/**
 * The recipe page's folders and tags, which work differently on purpose:
 * - Folders are where a recipe is kept. "Save to folder" opens a checklist of folders.
 * - Tags say what the recipe is. They show as chips that open the library filtered to that
 *   tag, and tags whose name appears in the recipe are suggested first.
 */
export function RecipeLabels({
  recipe,
  labels,
  onChange,
  onCreate,
}: Readonly<{
  recipe: Recipe;
  labels: Labels;
  onChange: (kind: LabelKind, ids: string[]) => void;
  onCreate: (kind: LabelKind, name: string) => Label | null;
}>) {
  const [open, setOpen] = useState<LabelKind | null>(null);
  const folders = labelsFor(labels.folders, recipe.folderIds);
  const tags = labelsFor(labels.tags, recipe.tagIds);
  const suggested = suggestTags(recipe, labels.tags);
  const others = labels.tags.filter((tag) => !suggested.includes(tag));
  const toggle = (kind: LabelKind) => setOpen(open === kind ? null : kind);

  const tagChip = (tag: Label) => {
    const on = recipe.tagIds.includes(tag.id);
    return (
      <button
        key={tag.id}
        type="button"
        aria-pressed={on}
        onClick={() => onChange("tags", toggleId(recipe.tagIds, tag.id))}
        className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors sm:px-2.5 sm:py-1 sm:text-xs ${
          on ? "bg-accent text-on-accent" : "bg-accent-soft text-ink hover:opacity-80"
        }`}
      >
        {on ? "✓ " : "+ "}
        {tag.name}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => toggle("folders")}
          aria-expanded={open === "folders"}
          className={`${SECONDARY} px-3 py-1 text-xs`}
        >
          <FolderIcon />
          {folders.length > 0 ? folders.map((folder) => folder.name).join(", ") : "Save to folder"}
        </button>
        {tags.map((tag) => (
          <Link
            key={tag.id}
            href={`/recipe-keeper?tag=${tag.id}`}
            title={`More ${tag.name} recipes`}
            className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-ink hover:underline"
          >
            {tag.name}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => toggle("tags")}
          aria-expanded={open === "tags"}
          className="rounded-full border border-dashed border-line px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          {tags.length > 0 ? "Edit tags" : "+ Add tags"}
        </button>
      </div>

      {open === "folders" && (
        <Panel title="Save to folder" hint="Folders are where you keep recipes. A recipe can be in more than one.">
          <FolderList
            folders={labels.folders}
            selected={recipe.folderIds}
            onChange={(ids) => onChange("folders", ids)}
            onCreate={(name) => onCreate("folders", name)}
          />
          <button type="button" onClick={() => setOpen(null)} className={`${SECONDARY} w-fit`}>
            Done
          </button>
        </Panel>
      )}

      {open === "tags" && (
        <Panel title="Tags" hint="Tags say what a recipe is, so you can filter by them in the library.">
          {suggested.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">Suggested</h4>
              <div className="flex flex-wrap gap-1.5">{suggested.map(tagChip)}</div>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            {suggested.length > 0 && (
              <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">All tags</h4>
            )}
            <div className="flex flex-wrap gap-1.5">{others.map(tagChip)}</div>
          </div>
          <AddLabel
            kind="tags"
            onAdd={(name) => {
              const tag = onCreate("tags", name);
              if (!tag) return false;
              if (!recipe.tagIds.includes(tag.id)) onChange("tags", [...recipe.tagIds, tag.id]);
              return true;
            }}
          />
          <button type="button" onClick={() => setOpen(null)} className={`${SECONDARY} w-fit`}>
            Done
          </button>
        </Panel>
      )}
    </div>
  );
}

/**
 * The folder row and tag filters above the recipe grid. Only tags that some recipe in the
 * chosen folder has are offered, so the row stays short.
 */
export function LibraryFilters({
  labels,
  folderId,
  tagIds,
  folderCounts,
  tagCounts,
  total,
  onFolder,
  onTags,
}: Readonly<{
  labels: Labels;
  folderId: string | null;
  tagIds: string[];
  folderCounts: Map<string, number>;
  tagCounts: Map<string, number>;
  total: number;
  onFolder: (id: string | null) => void;
  onTags: (ids: string[]) => void;
}>) {
  const usedTags = labels.tags.filter((tag) => tagCounts.has(tag.id) || tagIds.includes(tag.id));
  const count = (value: number | undefined) => <span className="opacity-70">{value ?? 0}</span>;
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Folders" className={CHIP_ROW}>
        <button type="button" aria-pressed={folderId === null} onClick={() => onFolder(null)} className={pill(folderId === null)}>
          All recipes {count(total)}
        </button>
        {labels.folders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            aria-pressed={folderId === folder.id}
            onClick={() => onFolder(folder.id)}
            className={pill(folderId === folder.id)}
          >
            <FolderIcon />
            {folder.name} {count(folderCounts.get(folder.id))}
          </button>
        ))}
      </div>
      {usedTags.length > 0 && (
        <div role="group" aria-label="Filter by tag" className={CHIP_ROW}>
          <span className="shrink-0 pr-0.5 text-xs font-medium text-muted">Tags</span>
          {usedTags.map((tag) => {
            const on = tagIds.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                aria-pressed={on}
                onClick={() => onTags(toggleId(tagIds, tag.id))}
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                  on ? "bg-accent text-on-accent" : "bg-accent-soft text-ink hover:opacity-80"
                }`}
              >
                {tag.name}
              </button>
            );
          })}
          {tagIds.length > 0 && (
            <button type="button" onClick={() => onTags([])} className={`${GHOST} shrink-0 px-2 py-0.5 text-xs`}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function LabelRow({
  kind,
  label,
  uses,
  onRename,
  onDelete,
}: Readonly<{
  kind: LabelKind;
  label: Label;
  uses: number;
  onRename: (name: string) => boolean;
  onDelete: () => void;
}>) {
  const [name, setName] = useState(label.name);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(false);

  function commit() {
    if (name === label.name) return;
    if (onRename(name)) {
      setProblem(false);
    } else {
      setProblem(true);
      setName(label.name);
    }
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setName(label.name);
          }}
          maxLength={MAX_LABEL_NAME}
          aria-label={`Rename ${NAMES[kind].one} ${label.name}`}
          className={`${INPUT} py-1.5`}
        />
        <span className="w-6 shrink-0 text-right text-xs text-muted" title={`${uses} recipes`}>
          {uses}
        </span>
        {confirming ? (
          <button
            type="button"
            onClick={onDelete}
            className="shrink-0 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
          >
            Delete from {uses} {uses === 1 ? "recipe" : "recipes"}?
          </button>
        ) : (
          <button
            type="button"
            onClick={() => (uses > 0 ? setConfirming(true) : onDelete())}
            aria-label={`Delete ${NAMES[kind].one} ${label.name}`}
            className={`${GHOST} shrink-0 px-2 py-1.5 text-xs`}
          >
            Delete
          </button>
        )}
      </div>
      {problem && <p className="text-xs text-muted">Another {NAMES[kind].one} already has that name.</p>}
    </li>
  );
}

/** Add, rename and delete folders and tags. Deleting one never deletes recipes. */
export function ManageLabels({
  labels,
  folderCounts,
  tagCounts,
  onCreate,
  onRename,
  onDelete,
  onClose,
}: Readonly<{
  labels: Labels;
  folderCounts: Map<string, number>;
  tagCounts: Map<string, number>;
  onCreate: (kind: LabelKind, name: string) => Label | null;
  onRename: (kind: LabelKind, id: string, name: string) => boolean;
  onDelete: (kind: LabelKind, id: string) => void;
  onClose: () => void;
}>) {
  return (
    <section aria-labelledby="manage-labels" className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="manage-labels" className="text-sm font-semibold text-ink">
            Folders and tags
          </h2>
          <p className="text-[13px] text-muted">
            Folders are where you keep recipes, like Dinner. Tags say what a recipe is, like Mexican or
            Chicken. Deleting either takes it off recipes but never deletes a recipe.
          </p>
        </div>
        <button type="button" onClick={onClose} className={`${GHOST} shrink-0`}>
          Done
        </button>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        {(["folders", "tags"] as const).map((kind) => (
          <div key={kind} className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{NAMES[kind].title}</h3>
            {labels[kind].length === 0 ? (
              <p className="text-sm text-muted">No {NAMES[kind].title.toLowerCase()} yet.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {labels[kind].map((label) => (
                  <LabelRow
                    // A new name from elsewhere (another tab, an import) resets the box.
                    key={`${label.id}:${label.name}`}
                    kind={kind}
                    label={label}
                    uses={(kind === "folders" ? folderCounts : tagCounts).get(label.id) ?? 0}
                    onRename={(name) => onRename(kind, label.id, name)}
                    onDelete={() => onDelete(kind, label.id)}
                  />
                ))}
              </ul>
            )}
            <AddLabel kind={kind} onAdd={(name) => onCreate(kind, name) !== null} />
          </div>
        ))}
      </div>
    </section>
  );
}
