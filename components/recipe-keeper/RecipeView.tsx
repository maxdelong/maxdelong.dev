"use client";

import { type ReactNode, useState } from "react";
import { formatMinutes } from "@/lib/recipe-keeper/duration";
import { baseServings, scaleIngredient } from "@/lib/recipe-keeper/scale";
import { ingredientsForSteps } from "@/lib/recipe-keeper/stepIngredients";
import type { RecipeDraft } from "@/lib/recipe-keeper/types";
import { CookMode } from "./CookMode";
import { Notes } from "./Notes";
import { RecipePhoto } from "./RecipePhoto";
import { CHIP, PRIMARY } from "./ui";

const MULTIPLIERS: [number, string][] = [
  [0.5, "½×"],
  [1, "1×"],
  [2, "2×"],
  [3, "3×"],
];

type Tab = "ingredients" | "steps";

function isSubheading(line: string): boolean {
  return line.length <= 60 && /:$/.test(line);
}

/** "4 chicken thighs, bone-in (Note 1)" → "4 chicken thighs", for the amounts shown beside steps. */
function shortIngredient(line: string): string {
  return line.split(/[,(;]/)[0].trim() || line;
}

function toggle(set: Set<number>, index: number): Set<number> {
  const next = new Set(set);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  return next;
}

function Scaler({
  base,
  factor,
  onChange,
}: Readonly<{ base: number | null; factor: number; onChange: (factor: number) => void }>) {
  if (base === null) {
    return (
      <div role="group" aria-label="Scale recipe" className="flex rounded-full bg-hover p-0.5">
        {MULTIPLIERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={factor === value}
            onClick={() => onChange(value)}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              factor === value ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }

  const servings = Math.round(base * factor);
  const step = (delta: number) => onChange(Math.min(99, Math.max(1, servings + delta)) / base);
  return (
    <div className="flex items-center gap-1 rounded-full bg-hover p-0.5" aria-label="Servings">
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={servings <= 1}
        aria-label="Fewer servings"
        className="h-7 w-7 rounded-full text-base font-semibold text-ink hover:bg-panel disabled:opacity-40"
      >
        −
      </button>
      <span className="min-w-16 text-center text-xs font-semibold text-ink" aria-live="polite">
        {servings} {servings === 1 ? "serving" : "servings"}
      </span>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={servings >= 99}
        aria-label="More servings"
        className="h-7 w-7 rounded-full text-base font-semibold text-ink hover:bg-panel disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

export function RecipeView({
  recipe,
  actions,
  labels,
  onNoteChange,
}: Readonly<{
  recipe: RecipeDraft;
  actions?: ReactNode;
  /** Folders and tags, shown under the times. */
  labels?: ReactNode;
  onNoteChange?: (note: string) => void;
}>) {
  const base = baseServings(recipe.servings);
  const [factor, setFactor] = useState(1);
  const [tab, setTab] = useState<Tab>("ingredients");
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [cooking, setCooking] = useState(false);

  const ingredients = recipe.ingredients.map((line) => (isSubheading(line) ? line : scaleIngredient(line, factor)));
  const stepIngredients = ingredientsForSteps(recipe.steps, recipe.ingredients, isSubheading).map((indexes) =>
    indexes.map((i) => shortIngredient(ingredients[i]))
  );
  const times = [
    ["Total", recipe.totalMinutes],
    ["Prep", recipe.prepMinutes],
    ["Cook", recipe.cookMinutes],
  ].filter((entry): entry is [string, number] => entry[1] !== null);

  const tabButton = (value: Tab, label: string, count: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      onClick={() => setTab(value)}
      className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
        tab === value ? "bg-panel text-ink shadow-sm" : "text-muted"
      }`}
    >
      {label} <span className="font-normal text-muted">{count}</span>
    </button>
  );

  return (
    <article className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
      {recipe.imageUrl && (
        <RecipePhoto
          src={recipe.imageUrl}
          alt=""
          className="aspect-[16/10] max-h-52 w-full rounded-2xl sm:aspect-square sm:max-h-none sm:w-44 sm:shrink-0 lg:w-52"
          placeholderClassName="hidden"
        />
      )}

      <header className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">{recipe.title}</h1>
          {actions}
        </div>

        {(recipe.sourceName || recipe.sourceUrl) &&
          (recipe.sourceUrl ? (
            <a
              href={recipe.sourceUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="w-fit text-sm font-medium text-accent hover:underline"
            >
              {recipe.sourceName ?? "Original recipe"} ↗
            </a>
          ) : (
            <span className="text-sm text-muted">{recipe.sourceName}</span>
          ))}

        {(times.length > 0 || recipe.servings) && (
          <ul className="flex flex-wrap gap-1.5">
            {times.map(([label, minutes]) => (
              <li key={label} className={CHIP}>
                <span className="text-muted">{label}</span> {formatMinutes(minutes)}
              </li>
            ))}
            {recipe.servings && (
              <li className={CHIP}>
                {recipe.servings}
              </li>
            )}
          </ul>
        )}

        {labels}

        {recipe.steps.length > 0 && (
          <button type="button" onClick={() => setCooking(true)} className={`${PRIMARY} mt-1 w-full py-3 sm:w-fit sm:px-6`}>
            Start cooking
          </button>
        )}
      </header>
      </div>

      {/* Notes come before the ingredients, so tips and changes are seen before cooking starts. */}
      <Notes note={recipe.note} onSave={onNoteChange} />

      <div role="tablist" aria-label="Recipe sections" className="flex rounded-full bg-hover p-1 lg:hidden">
        {tabButton("ingredients", "Ingredients", recipe.ingredients.filter((line) => !isSubheading(line)).length)}
        {tabButton("steps", "Steps", recipe.steps.length)}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className={tab === "steps" ? "hidden lg:block" : ""} aria-label="Ingredients">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="hidden text-lg font-semibold text-ink lg:block">Ingredients</h2>
            {recipe.ingredients.length > 0 && <Scaler base={base} factor={factor} onChange={setFactor} />}
          </div>
          {recipe.ingredients.length === 0 ? (
            <p className="text-sm text-muted">No ingredients listed.</p>
          ) : (
            <ul className="flex flex-col">
              {ingredients.map((line, index) =>
                isSubheading(line) ? (
                  <li key={index} className="pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                    {line.replace(/:$/, "")}
                  </li>
                ) : (
                  <li key={index}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checkedIngredients.has(index)}
                      onClick={() => setCheckedIngredients(toggle(checkedIngredients, index))}
                      className="flex w-full items-start gap-3 border-b border-line py-2.5 text-left text-[15px] leading-snug"
                    >
                      <span
                        aria-hidden
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                          checkedIngredients.has(index)
                            ? "border-accent bg-accent text-on-accent"
                            : "border-line text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                      <span className={checkedIngredients.has(index) ? "text-muted line-through" : "text-ink"}>
                        {line}
                      </span>
                    </button>
                  </li>
                )
              )}
            </ul>
          )}
        </section>

        <section className={tab === "ingredients" ? "hidden lg:block" : ""} aria-label="Steps">
          <h2 className="mb-3 hidden text-lg font-semibold text-ink lg:block">Steps</h2>
          {recipe.steps.length === 0 ? (
            <p className="text-sm text-muted">No steps listed.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {recipe.steps.map((step, index) => (
                <li key={index}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={doneSteps.has(index)}
                    onClick={() => setDoneSteps(toggle(doneSteps, index))}
                    className={`flex w-full gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-hover ${
                      doneSteps.has(index) ? "opacity-50" : ""
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        doneSteps.has(index) ? "bg-accent text-on-accent" : "bg-accent-soft text-accent"
                      }`}
                    >
                      {doneSteps.has(index) ? "✓" : index + 1}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-4">
                      {stepIngredients[index].length > 0 && (
                        <span className="flex flex-wrap gap-1 sm:w-40 sm:shrink-0 sm:flex-col sm:flex-nowrap">
                          {stepIngredients[index].map((ingredient) => (
                            <span
                              key={ingredient}
                              className="w-fit rounded-lg bg-accent-soft px-2 py-1 text-xs leading-snug text-ink"
                            >
                              {ingredient}
                            </span>
                          ))}
                        </span>
                      )}
                      <span className="text-[15px] leading-relaxed text-ink">{step}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {cooking && (
        <CookMode
          title={recipe.title}
          note={recipe.note}
          onNoteChange={onNoteChange}
          ingredients={ingredients}
          steps={recipe.steps}
          stepIngredients={stepIngredients}
          onClose={() => setCooking(false)}
        />
      )}
    </article>
  );
}
