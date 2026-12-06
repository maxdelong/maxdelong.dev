import { emptyDraft } from "./library";
import type { RecipeDraft } from "./types";

type SectionKind = "ingredients" | "steps" | "end";

interface Section {
  kind: SectionKind | "intro";
  lines: string[];
}

export interface ParsedText {
  recipe: RecipeDraft;
  /** True when the text had recognizable Ingredients / Instructions headings. */
  hadSections: boolean;
}

const INGREDIENT_HEADING = /^(?:ingredients?(?: list)?|you(?:'|’)?ll need|what you(?:(?:'|’)ll)? need|shopping list)$/i;
const STEP_HEADING =
  /^(?:instructions?|directions?|method|steps?|preparation|how to make(?: it)?|how to cook(?: it)?)$/i;
const END_HEADING =
  /^(?:notes?|recipe notes?|tips?|nutrition(?: facts| information| info)?|storage|equipment|video|reviews?|comments?|related(?: recipes)?|you may also like|more recipes|did you make this.*|leave a .*|rate this.*)$/i;

const BULLET = /^\s*(?:[-–—•*·▢□☐◦‣⁃▪]|\[\s?\])\s*/;
const NUMBERED_STEP = /^\s*(?:step\s*\d+\s*[:.)-]?|\d{1,2}\s*[.)](?!\d))\s*/i;
const QUANTITY_LED = /^(?:\d|[½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]|a\s+(?:pinch|dash|handful)\b)/i;
const HASHTAGS_ONLY = /^(?:#[\p{L}\p{N}_]+\s*)+$/u;
const SERVINGS = /\b(serves|servings?|yields?|makes)\b\s*:?\s*(\d+(?:\s*(?:-|–|to)\s*\d+)?)(\s+[a-z]+)?/i;

function headingKind(line: string): SectionKind | null {
  const text = line
    .replace(BULLET, "")
    .replace(/^[#*_\s]+|[#*_:\s]+$/g, "")
    .trim();
  if (text.length > 40) return null;
  if (INGREDIENT_HEADING.test(text)) return "ingredients";
  if (STEP_HEADING.test(text)) return "steps";
  if (END_HEADING.test(text)) return "end";
  return null;
}

function stripMarker(line: string): string {
  return line.replace(BULLET, "").replace(NUMBERED_STEP, "").trim();
}

function servingsFrom(line: string): string | null {
  const match = line.match(SERVINGS);
  if (!match) return null;
  const [, word, amount, unit] = match;
  if (/^(serves|servings?)$/i.test(word)) return `${amount} servings`;
  return unit ? `${amount}${unit}` : `${amount} servings`;
}

function isIngredientLike(line: string): boolean {
  return line.length <= 150 && (BULLET.test(line) || QUANTITY_LED.test(line));
}

function splitSections(lines: string[]): Section[] {
  const sections: Section[] = [{ kind: "intro", lines: [] }];
  for (const line of lines) {
    const kind = headingKind(line);
    if (kind) sections.push({ kind, lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }
  return sections;
}

/** Picks the ingredients block that looks most like a list, and the steps that follow it. */
function pickSections(sections: Section[]): { ingredients: string[]; steps: string[] } {
  const scored = sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.kind === "ingredients" && section.lines.length > 0);
  const best = scored.sort(
    (a, b) =>
      b.section.lines.filter(isIngredientLike).length - a.section.lines.filter(isIngredientLike).length ||
      a.index - b.index
  )[0];

  const stepSections = sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.kind === "steps" && section.lines.length > 0);
  const after = best ? stepSections.find(({ index }) => index > best.index) : undefined;
  const steps = after ?? stepSections.sort((a, b) => b.section.lines.length - a.section.lines.length)[0];

  return {
    ingredients: best ? best.section.lines.map(stripMarker).filter(Boolean) : [],
    steps: steps ? steps.section.lines.map(stripMarker).filter(Boolean) : [],
  };
}

function guessWithoutSections(lines: string[]): { ingredients: string[]; steps: string[] } {
  const ingredients: string[] = [];
  const steps: string[] = [];
  for (const line of lines) {
    if (NUMBERED_STEP.test(line) && !QUANTITY_LED.test(line.replace(NUMBERED_STEP, ""))) {
      steps.push(stripMarker(line));
    } else if (isIngredientLike(line)) {
      ingredients.push(stripMarker(line));
    } else if (line.length > 60) {
      steps.push(line);
    }
  }
  return { ingredients: ingredients.filter(Boolean), steps: steps.filter(Boolean) };
}

function titleFrom(lines: string[]): string {
  return (
    lines.find(
      (line) =>
        line.length <= 80 && !SERVINGS.test(line) && !isIngredientLike(line) && !NUMBERED_STEP.test(line)
    ) ?? ""
  )
    .replace(/^[#*_\s]+|[#*_\s]+$/g, "")
    .trim();
}

export function parseRecipeLines(rawLines: string[], fallbackTitle = ""): ParsedText {
  const lines = rawLines
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "" && !HASHTAGS_ONLY.test(line));

  const servings = lines.map(servingsFrom).find((value) => value !== null) ?? null;
  const sections = splitSections(lines);
  const hadSections = sections.some((section) => section.kind === "ingredients" || section.kind === "steps");
  const title = titleFrom(hadSections ? sections[0].lines : lines.slice(0, 1));
  const { ingredients, steps } = hadSections
    ? pickSections(sections)
    : guessWithoutSections(title ? lines.slice(1) : lines);

  const recipe: RecipeDraft = {
    ...emptyDraft(),
    title: title || fallbackTitle || "Untitled recipe",
    servings,
    ingredients,
    steps,
  };
  return { recipe, hadSections };
}

/** Splits pasted recipe text into a title, ingredients and steps. Never throws. */
export function parseRecipeText(text: string, fallbackTitle = ""): ParsedText {
  return parseRecipeLines(text.split(/\r?\n/), fallbackTitle);
}
