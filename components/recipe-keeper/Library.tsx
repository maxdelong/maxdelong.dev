"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readRecipeText } from "@/app/recipe-keeper/actions";
import { draftFromBookmark, HASH_PREFIX, parseBookmarkPayload } from "@/lib/recipe-keeper/bookmarklet";
import { countLabels, filterRecipes, labelsFor } from "@/lib/recipe-keeper/labels";
import { findDuplicate, searchRecipes } from "@/lib/recipe-keeper/library";
import type { BookmarkPayload, DraftResult, Recipe, RecipeDraft } from "@/lib/recipe-keeper/types";
import { AddRecipeSheet } from "./AddRecipeSheet";
import { Backup } from "./Backup";
import { LibraryFilters, ManageLabels } from "./Labels";
import { RecipeCard } from "./RecipeCard";
import { RecipeForm } from "./RecipeForm";
import { RecipeView } from "./RecipeView";
import { GHOST, INPUT, NOTICE, PRIMARY, SECONDARY } from "./ui";
import { useRecipes } from "./useRecipes";

interface Review {
  draft: RecipeDraft;
  guessed: boolean;
  byAi: boolean;
  editing: boolean;
}

type Notice = { kind: "duplicate"; recipe: Recipe } | { kind: "message"; text: string };

const NOTHING_FOUND: Notice = {
  kind: "message",
  text: "We couldn't find a recipe on that page. Copy the recipe text and use Paste text instead.",
};

function toReview(result: DraftResult, editing = false): Review {
  return { draft: result.recipe, guessed: result.guessed, byAi: result.byAi ?? false, editing };
}

interface BookmarkImport {
  review: Review | null;
  notice: Notice | null;
  /** Set when the page had no recipe data, so its text goes to AI before falling back to `review`. */
  askAi: BookmarkPayload | null;
}

/**
 * A recipe sent by the bookmark button arrives in the URL hash. Its text only reaches the
 * server when the page has no recipe data and AI is asked to read it.
 */
function readBookmarkImport(recipes: Recipe[]): BookmarkImport {
  if (!window.location.hash.startsWith(HASH_PREFIX)) return { review: null, notice: null, askAi: null };
  const payload = parseBookmarkPayload(window.location.hash);
  if (!payload) return { review: null, notice: NOTHING_FOUND, askAi: null };

  const result = draftFromBookmark(payload);
  const saved = findDuplicate(recipes, result?.recipe.sourceUrl ?? payload.url);
  if (saved) return { review: null, notice: { kind: "duplicate", recipe: saved }, askAi: null };
  return {
    review: result ? toReview(result) : null,
    notice: null,
    askAi: !result || result.guessed ? payload : null,
  };
}

/** The open folder is remembered for the visit, so coming back from a recipe returns to it. */
const FOLDER_KEY = "recipe-keeper:open-folder";

function readOpenFolder(): string | null {
  try {
    return window.sessionStorage.getItem(FOLDER_KEY);
  } catch {
    return null;
  }
}

function rememberOpenFolder(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(FOLDER_KEY, id);
    else window.sessionStorage.removeItem(FOLDER_KEY);
  } catch {
    // Forgetting the folder only means the library opens on all recipes.
  }
}

export function Library() {
  const router = useRouter();
  const {
    recipes,
    labels,
    save,
    importRecipes,
    undoImport,
    createLabel,
    renameLabel,
    deleteLabel,
    storageError,
  } = useRecipes();
  // A tag on a recipe page links here with ?tag=, to show every recipe with that tag.
  const [linkedTag] = useState(() => new URLSearchParams(window.location.search).get("tag"));
  const [openFolder, setOpenFolder] = useState(() => (linkedTag ? null : readOpenFolder()));
  const [tagFilter, setTagFilter] = useState<string[]>(linkedTag ? [linkedTag] : []);
  const [managing, setManaging] = useState(false);
  // A remembered folder may have been deleted since.
  const folder = labels.folders.find((other) => other.id === openFolder) ?? null;
  const [initial] = useState(() => readBookmarkImport(recipes));
  const [review, setReview] = useState<Review | null>(initial.askAi ? null : initial.review);
  const [notice, setNotice] = useState<Notice | null>(initial.notice);
  const [readingPage, setReadingPage] = useState(initial.askAi !== null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState("");
  const askedAi = useRef(false);

  useEffect(() => {
    if (linkedTag) {
      rememberOpenFolder(null);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [linkedTag]);

  useEffect(() => {
    if (window.location.hash.startsWith(HASH_PREFIX)) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const payload = initial.askAi;
    // The ref stops a second request when React runs effects twice in development.
    if (!payload || askedAi.current) return;
    askedAi.current = true;
    readRecipeText({
      text: payload.text,
      description: payload.description,
      title: payload.title,
      url: payload.url,
      image: payload.image,
    })
      .catch(() => null)
      .then((result) => {
        setReadingPage(false);
        if (result) setReview(toReview(result));
        else if (initial.review) setReview(initial.review);
        else setNotice(NOTHING_FOUND);
      });
  }, [initial]);

  function startReview(result: DraftResult, options?: { edit?: boolean }) {
    setSheetOpen(false);
    setNotice(null);
    setReview(toReview(result, options?.edit));
    window.scrollTo({ top: 0 });
  }

  function chooseFolder(id: string | null) {
    setOpenFolder(id);
    rememberOpenFolder(id);
  }

  function saveDraft(draft: RecipeDraft) {
    // A recipe added while a folder is open goes in that folder.
    const saved = save(draft, undefined, { folderIds: folder ? [folder.id] : [], tagIds: [] });
    if (saved) router.push(`/recipe-keeper/${saved.id}`);
  }

  if (review) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setReview(null)} className={GHOST}>
            ← Discard
          </button>
          <span className="text-xs font-semibold tracking-wide text-muted uppercase">
            {review.editing ? "Edit before saving" : "Review"}
          </span>
        </div>

        {review.guessed && !review.editing && (
          <div role="status" className={`${NOTICE} border-amber-400/50 bg-amber-50 dark:bg-amber-950/30`}>
            <span className="font-medium">
              {review.byAi ? "AI read this one from the page text." : "We guessed this one from the page text."}
            </span>{" "}
            Check the ingredients and steps, and tap Edit to fix anything before saving.
          </div>
        )}
        {storageError && (
          <p role="alert" className={NOTICE}>
            {storageError}
          </p>
        )}

        {review.editing ? (
          <RecipeForm
            initial={review.draft}
            submitLabel="Save recipe"
            onSubmit={saveDraft}
            onCancel={() =>
              review.draft.title || review.draft.ingredients.length > 0
                ? setReview({ ...review, editing: false })
                : setReview(null)
            }
          />
        ) : (
          <>
            <RecipeView
              recipe={review.draft}
              onNoteChange={(note) => setReview({ ...review, draft: { ...review.draft, note } })}
            />
            <div className="sticky bottom-0 -mx-1 flex items-center gap-2 bg-canvas/90 px-1 py-3 backdrop-blur">
              <button type="button" onClick={() => saveDraft(review.draft)} className={`${PRIMARY} flex-1 py-2.5 sm:flex-none`}>
                {folder ? `Save to ${folder.name}` : "Save recipe"}
              </button>
              <button type="button" onClick={() => setReview({ ...review, editing: true })} className={SECONDARY}>
                Edit
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  const inFolder = filterRecipes(recipes, { folderId: folder?.id ?? null, tagIds: [] });
  const tagIds = tagFilter.filter((id) => labels.tags.some((tag) => tag.id === id));
  const shown = searchRecipes(filterRecipes(inFolder, { folderId: null, tagIds }), query, labels.tags);
  const folderCounts = countLabels(recipes, "folders");
  const tagCounts = countLabels(recipes, "tags");
  const filtered = folder !== null || tagIds.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {recipes.length > 0 && (
          <input
            type="search"
            aria-label="Search recipes"
            placeholder="Search recipes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${INPUT} rounded-full`}
          />
        )}
        <button type="button" onClick={() => setSheetOpen(true)} className={`${PRIMARY} shrink-0`}>
          <span aria-hidden className="text-base leading-none">＋</span> Add recipe
        </button>
      </div>

      {readingPage && (
        <div role="status" className={NOTICE}>
          Reading the recipe from that page…
        </div>
      )}
      {notice?.kind === "duplicate" && (
        <div role="status" className={NOTICE}>
          <span className="font-medium">Already saved:</span> {notice.recipe.title}.{" "}
          <Link href={`/recipe-keeper/${notice.recipe.id}`} className="font-semibold text-accent hover:underline">
            Open it →
          </Link>
        </div>
      )}
      {notice?.kind === "message" && (
        <div role="alert" className={NOTICE}>
          {notice.text}
        </div>
      )}
      {storageError && (
        <p role="alert" className={NOTICE}>
          {storageError}
        </p>
      )}

      {recipes.length > 0 && (
        <LibraryFilters
          labels={labels}
          folderId={folder?.id ?? null}
          tagIds={tagIds}
          folderCounts={folderCounts}
          tagCounts={countLabels(inFolder, "tags")}
          total={recipes.length}
          onFolder={chooseFolder}
          onTags={setTagFilter}
        />
      )}

      {recipes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-panel px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-ink">Your recipe box is empty</h2>
          <p className="max-w-sm text-sm text-muted">
            Paste a link from any recipe site and get just the recipe: no ads, no life story.
          </p>
          <button type="button" onClick={() => setSheetOpen(true)} className={PRIMARY}>
            Add your first recipe
          </button>
        </div>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">
          {query
            ? `No recipes${filtered ? " here" : ""} match “${query}”.`
            : tagIds.length > 0
              ? "No recipes have all of those tags."
              : `Nothing in ${folder?.name ?? "this folder"} yet. Open a recipe and add it to the folder, or add a new recipe while this folder is open.`}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((recipe) => (
            <li key={recipe.id}>
              <RecipeCard recipe={recipe} tags={labelsFor(labels.tags, recipe.tagIds).map((tag) => tag.name)} />
            </li>
          ))}
        </ul>
      )}

      {recipes.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-xs text-muted">
            {recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}, saved in this browser only.
          </p>
          {/* The panel has its own Done button, so this one hides while it's open. */}
          {!managing && (
            <button type="button" onClick={() => setManaging(true)} className={`${GHOST} -mr-3 text-xs`}>
              Edit folders & tags
            </button>
          )}
        </div>
      )}
      {managing && (
        <ManageLabels
          labels={labels}
          folderCounts={folderCounts}
          tagCounts={tagCounts}
          onCreate={createLabel}
          onRename={renameLabel}
          onDelete={deleteLabel}
          onClose={() => setManaging(false)}
        />
      )}

      <Backup recipes={recipes} onImport={importRecipes} onUndo={undoImport} />

      <AddRecipeSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onDraft={startReview}
        findSaved={(url) => findDuplicate(recipes, url)}
      />
    </div>
  );
}
