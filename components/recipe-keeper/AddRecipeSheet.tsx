"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { importRecipe, readRecipeText } from "@/app/recipe-keeper/actions";
import { buildBookmarklet } from "@/lib/recipe-keeper/bookmarklet";
import { emptyDraft } from "@/lib/recipe-keeper/library";
import { parseRecipeText } from "@/lib/recipe-keeper/parseText";
import type { DraftResult, ImportFailureReason, Recipe } from "@/lib/recipe-keeper/types";
import { GHOST, ICON_BUTTON, INPUT, NOTICE, PRIMARY, SECONDARY } from "./ui";

type Tab = "link" | "text" | "manual";

const FAILURES: Record<ImportFailureReason, string> = {
  "invalid-url": "That doesn't look like a public web link. Check it and try again.",
  unreachable: "We couldn't open that page. The site may be down, or the link may be wrong.",
  blocked: "That site doesn't let other servers read its pages.",
  "not-html": "That link goes to a file, not a web page.",
  "too-large": "That page is too big to read.",
  "no-recipe": "We couldn't find a recipe on that page.",
};

function BookmarkButton() {
  const link = useRef<HTMLAnchorElement>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [code, setCode] = useState("");

  // React refuses `javascript:` hrefs, so the bookmarklet is set directly on the element.
  useEffect(() => {
    const href = buildBookmarklet(window.location.origin);
    link.current?.setAttribute("href", href);
    setCode(href);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setHint("Copied. Make a new bookmark and paste this as its address.");
    } catch {
      setHint("Couldn't copy here. Drag the button to your bookmarks bar instead.");
    }
  }

  return (
    // Phones have no bookmarks bar to drag this to, so it only shows on wider screens.
    <section className="hidden rounded-2xl bg-hover p-4 sm:block">
      <h3 className="text-sm font-semibold text-ink">Save from any site</h3>
      <p className="mt-1 text-[13px] leading-snug text-muted">
        Works even on sites that block the link import. Drag this button to your bookmarks bar, then
        click it on any recipe page.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a
          ref={link}
          draggable
          onClick={(event) => {
            event.preventDefault();
            setHint("Drag it to your bookmarks bar instead of clicking it here.");
          }}
          className={`${PRIMARY} cursor-grab active:cursor-grabbing`}
        >
          Save to Recipe Keeper
        </a>
        <button type="button" onClick={copy} className={GHOST} disabled={!code}>
          Copy instead
        </button>
      </div>
      {hint && <p className="mt-2 text-[13px] text-ink">{hint}</p>}
    </section>
  );
}

export function AddRecipeSheet({
  open,
  onClose,
  onDraft,
  findSaved,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  onDraft: (result: DraftResult, options?: { edit?: boolean }) => void;
  findSaved: (url: string | null) => Recipe | null;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("link");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<Recipe | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  function reset() {
    setFailure(null);
    setDuplicate(null);
  }

  async function importLink(event: FormEvent) {
    event.preventDefault();
    reset();
    const saved = findSaved(url.trim());
    if (saved) {
      setDuplicate(saved);
      return;
    }
    setPending(true);
    try {
      const result = await importRecipe(url);
      if (!result.ok) {
        setFailure(FAILURES[result.reason]);
        return;
      }
      const existing = findSaved(result.recipe.sourceUrl);
      if (existing) {
        setDuplicate(existing);
        return;
      }
      setUrl("");
      onDraft({ recipe: result.recipe, guessed: result.guessed });
    } catch {
      setFailure("Something went wrong reaching the site. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function pasteFromClipboard() {
    try {
      setUrl((await navigator.clipboard.readText()).trim());
    } catch {
      // Clipboard access was refused; the visitor can still paste by hand.
    }
  }

  async function splitText(event: FormEvent) {
    event.preventDefault();
    reset();
    setPending(true);
    try {
      // AI reads it when it can; otherwise the browser splits it by its headings.
      const result = (await readRecipeText({ text }).catch(() => null)) ?? {
        recipe: parseRecipeText(text).recipe,
        guessed: true,
      };
      setText("");
      onDraft(result);
    } finally {
      setPending(false);
    }
  }

  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      onClick={() => {
        setTab(value);
        reset();
      }}
      className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
        tab === value ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </button>
  );

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      aria-labelledby="add-recipe-title"
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-full overflow-y-auto rounded-t-3xl bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50 sm:my-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="flex flex-col gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 id="add-recipe-title" className="text-lg font-bold text-ink">
            Add a recipe
          </h2>
          <button type="button" onClick={onClose} className={ICON_BUTTON} aria-label="Close">
            ✕
          </button>
        </div>

        <div role="tablist" aria-label="How to add" className="flex rounded-full bg-hover p-1">
          {tabButton("link", "Link")}
          {tabButton("text", "Paste text")}
          {tabButton("manual", "Type it in")}
        </div>

        {tab === "link" && (
          <form onSubmit={importLink} className="flex flex-col gap-3">
            <div className="flex gap-2">
              <input
                autoFocus
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                aria-label="Recipe link"
                placeholder="Paste a recipe link"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                className={INPUT}
              />
              {"clipboard" in navigator && "readText" in navigator.clipboard && (
                <button type="button" onClick={pasteFromClipboard} className={SECONDARY}>
                  Paste
                </button>
              )}
            </div>
            <button type="submit" disabled={pending || !url.trim()} className={`${PRIMARY} py-2.5`}>
              {pending ? "Reading the recipe…" : "Import recipe"}
            </button>
          </form>
        )}

        {tab === "text" && (
          <form onSubmit={splitText} className="flex flex-col gap-3">
            <textarea
              autoFocus
              rows={8}
              aria-label="Recipe text"
              placeholder={"Paste a recipe, a caption or a note.\n\nIngredients\n2 cups flour\n…\n\nInstructions\n1. Mix…"}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className={`${INPUT} leading-relaxed`}
            />
            <button type="submit" disabled={pending || !text.trim()} className={`${PRIMARY} py-2.5`}>
              {pending ? "Reading the recipe…" : "Split it up"}
            </button>
          </form>
        )}

        {tab === "manual" && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">Start with a blank recipe and fill in what you know.</p>
            <button
              type="button"
              onClick={() => onDraft({ recipe: emptyDraft(), guessed: false }, { edit: true })}
              className={`${PRIMARY} py-2.5`}
            >
              Start a blank recipe
            </button>
          </div>
        )}

        {failure && (
          <div role="alert" className={NOTICE}>
            <p className="font-medium">{failure}</p>
            <p className="mt-1 text-[13px] text-muted">
              Try the Save to Recipe Keeper button below while you&apos;re on the page, or{" "}
              <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setTab("text")}>
                paste the recipe text
              </button>
              .
            </p>
          </div>
        )}

        {duplicate && (
          <div role="status" className={NOTICE}>
            <p>
              <span className="font-medium">Already saved:</span> {duplicate.title}
            </p>
            <Link href={`/recipe-keeper/${duplicate.id}`} className="mt-1 inline-block text-sm font-semibold text-accent hover:underline">
              Open it →
            </Link>
          </div>
        )}

        <BookmarkButton />
        <p className="text-center text-xs text-muted">
          Recipes are saved in this browser only. When a page or paste has no recipe data, its text is sent
          to Claude, an AI model, to pick out the recipe.
        </p>
      </div>
    </dialog>
  );
}
