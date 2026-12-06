"use client";

import { useEffect, useState } from "react";
import { NoteText } from "./Notes";
import { PRIMARY, SECONDARY } from "./ui";

function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;

    async function request() {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (active) lock = next;
        else await next.release();
      } catch {
        // Not allowed right now (e.g. low battery); cooking still works.
      }
    }
    function onVisibility() {
      if (document.visibilityState === "visible") void request();
    }

    void request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      void lock?.release().catch(() => {});
    };
  }, []);
}

export function CookMode({
  title,
  note,
  onNoteChange,
  ingredients,
  steps,
  stepIngredients,
  onClose,
}: Readonly<{
  title: string;
  note: string;
  /** Saves the note when a checklist item in it is ticked. */
  onNoteChange?: (note: string) => void;
  ingredients: string[];
  steps: string[];
  /** For each step, the amounts it uses, ready to display. */
  stepIngredients: string[][];
  onClose: () => void;
}>) {
  const [index, setIndex] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const last = steps.length - 1;
  useWakeLock();

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") setIndex((current) => Math.min(last, current + 1));
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cooking ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <button type="button" onClick={onClose} className={`${SECONDARY} shrink-0`} aria-label="Exit cook mode">
          ✕ <span className="hidden sm:inline">Exit</span>
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-muted">{title}</p>
        <button
          type="button"
          onClick={() => setShowIngredients(!showIngredients)}
          aria-expanded={showIngredients}
          className={`${SECONDARY} shrink-0 whitespace-nowrap`}
        >
          {note ? "Ingredients & notes" : "Ingredients"}
        </button>
      </div>

      <div className="mx-4 mt-4 h-1.5 overflow-hidden rounded-full bg-hover">
        <div
          className="h-full rounded-full bg-accent transition-all"
          style={{ width: `${((index + 1) / steps.length) * 100}%` }}
        />
      </div>

      <div className="relative flex min-h-0 flex-1">
        <div className="flex flex-1 flex-col justify-center overflow-y-auto px-6 py-8">
          <div className="mx-auto w-full max-w-2xl">
            <p className="text-sm font-semibold tracking-wide text-accent uppercase">
              Step {index + 1} of {steps.length}
            </p>
            {stepIngredients[index]?.length > 0 && (
              <ul aria-label="You'll need" className="mt-4 flex flex-wrap gap-2">
                {stepIngredients[index].map((ingredient) => (
                  <li key={ingredient} className="rounded-xl bg-accent-soft px-3 py-1.5 text-base text-ink">
                    {ingredient}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-2xl leading-relaxed font-medium sm:text-3xl sm:leading-relaxed" aria-live="polite">
              {steps[index]}
            </p>
          </div>
        </div>

        {showIngredients && (
          <aside
            aria-label="Ingredients"
            className="absolute inset-y-0 right-0 w-full max-w-sm overflow-y-auto border-l border-line bg-panel p-5 shadow-xl"
          >
            <h2 className="text-sm font-semibold text-ink">Ingredients</h2>
            <ul className="mt-2 flex flex-col text-[15px]">
              {ingredients.map((line, i) => (
                <li key={i} className="border-b border-line py-2">
                  {/:$/.test(line) ? (
                    <span className="text-xs font-semibold tracking-wide text-muted uppercase">{line.replace(/:$/, "")}</span>
                  ) : (
                    line
                  )}
                </li>
              ))}
            </ul>
            {note && (
              <>
                <h2 className="mt-5 text-sm font-semibold text-ink">Notes</h2>
                <NoteText note={note} onChange={onNoteChange} className="mt-2 text-[15px]" />
              </>
            )}
          </aside>
        )}
      </div>

      <div className="flex gap-3 border-t border-line px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => setIndex(index - 1)}
          disabled={index === 0}
          className={`${SECONDARY} flex-1 py-3`}
        >
          ← Back
        </button>
        {index < last ? (
          <button type="button" onClick={() => setIndex(index + 1)} className={`${PRIMARY} flex-[2] py-3`}>
            Next step →
          </button>
        ) : (
          <button type="button" onClick={onClose} className={`${PRIMARY} flex-[2] py-3`}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}
