"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toUuid } from "@/lib/recipe-keeper/ids";
import { RecipeLabels } from "./Labels";
import { RecipeForm } from "./RecipeForm";
import { RecipeView } from "./RecipeView";
import { DANGER, GHOST, ICON_BUTTON, NOTICE, SECONDARY } from "./ui";
import { useRecipes } from "./useRecipes";

function RecipeMenu({ onEdit, onDelete }: Readonly<{ onEdit: () => void; onDelete: () => void }>) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "block w-full px-4 py-2 text-left text-sm hover:bg-hover";
  return (
    <div ref={menu} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Recipe options"
        className={`${ICON_BUTTON} border border-line`}
      >
        ⋯
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-xl border border-line bg-panel py-1 shadow-lg">
          <button type="button" role="menuitem" className={`${item} text-ink`} onClick={() => { setOpen(false); onEdit(); }}>
            Edit
          </button>
          <button type="button" role="menuitem" className={`${item} text-red-600 dark:text-red-400`} onClick={() => { setOpen(false); onDelete(); }}>
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function RecipeDetail({ id }: Readonly<{ id: string }>) {
  const router = useRouter();
  const { recipes, labels, save, remove, setRecipeLabels, createLabel, storageError } = useRecipes();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Older links may use an id from before ids were all UUIDs.
  const recipe = recipes.find((other) => other.id === id || other.id === toUuid(id));

  const back = (
    <Link href="/recipe-keeper" className={`${GHOST} -ml-3 w-fit`}>
      ← All recipes
    </Link>
  );

  if (!recipe) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <div className="rounded-3xl border border-dashed border-line bg-panel px-6 py-10 text-center">
          <p className="font-semibold text-ink">This recipe isn&apos;t saved in this browser.</p>
          <p className="mt-1 text-sm text-muted">
            Recipes live in the browser they were saved in. It may have been deleted, or saved somewhere else.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {back}

      {storageError && (
        <p role="alert" className={NOTICE}>
          {storageError}
        </p>
      )}

      {confirmingDelete && (
        <div role="alertdialog" aria-label="Delete recipe" className={`${NOTICE} flex flex-wrap items-center justify-between gap-3`}>
          <span>
            Delete <span className="font-semibold">{recipe.title}</span>? This can&apos;t be undone.
          </span>
          <span className="flex gap-2">
            <button type="button" onClick={() => setConfirmingDelete(false)} className={SECONDARY}>
              Keep it
            </button>
            <button
              type="button"
              onClick={() => {
                if (remove(recipe.id)) router.push("/recipe-keeper");
              }}
              className={DANGER}
            >
              Delete
            </button>
          </span>
        </div>
      )}

      {editing ? (
        <RecipeForm
          initial={recipe}
          submitLabel="Save changes"
          onSubmit={(draft) => {
            if (save(draft, recipe)) setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <RecipeView
          // Reset ticks and scaling when the recipe itself changes, but not when only the note does.
          key={JSON.stringify([recipe.servings, recipe.ingredients, recipe.steps])}
          recipe={recipe}
          onNoteChange={(note) => save({ ...recipe, note }, recipe)}
          labels={
            <RecipeLabels
              recipe={recipe}
              labels={labels}
              onChange={(kind, ids) => setRecipeLabels(recipe, kind, ids)}
              onCreate={createLabel}
            />
          }
          actions={<RecipeMenu onEdit={() => setEditing(true)} onDelete={() => setConfirmingDelete(true)} />}
        />
      )}
    </div>
  );
}
