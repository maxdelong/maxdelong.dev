const AMOUNT = /^[\d\s½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚./–-]+(?:to\s+[\d½¼¾⅓⅔⅛.]+\s*)?/;
const UNIT =
  /^(?:cups?|c\.|tbsps?|tablespoons?|tsps?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|kilograms?|ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|pinch(?:es)?|dash(?:es)?|cloves?|cans?|tins?|jars?|packages?|pkgs?|sticks?|bunch(?:es)?|handfuls?|heads?|large|medium|small|whole|x)\b\.?\s*/i;
const OF = /^of\s+/i;

// When the last word is a cut or form, the word before it names the ingredient ("chicken thighs").
const GENERIC = new Set([
  "thigh", "breast", "fillet", "drumstick", "wing", "leg", "clove", "leaf", "leave", "sprig",
  "chip", "slice", "piece", "floret", "stalk", "cube", "chunk", "strip", "half", "halve", "wedge",
]);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:oes|ches|shes|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function wordPattern(word: string): RegExp {
  const base = stem(word);
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const plural = base.endsWith("y") ? `${escaped.slice(0, -1)}(?:y|ies)` : `${escaped}(?:s|es)?`;
  return new RegExp(`\\b${plural}\\b`, "i");
}

/** The words a step would use to mention this ingredient: "4 chicken thighs, skin on" → [thigh, chicken]. */
export function ingredientKeys(line: string): string[] {
  let name = line
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .split(/,|;|\bor\b|\bfor\b|\bto taste\b|\bplus\b/)[0]
    .trim()
    .replace(AMOUNT, "")
    .trim();
  for (let i = 0; i < 4 && UNIT.test(name); i++) name = name.replace(UNIT, "");
  name = name.replace(OF, "");

  const words = name.match(/[a-zà-ÿ]+(?:-[a-zà-ÿ]+)*/g) ?? [];
  const head = words[words.length - 1];
  if (!head || head.length < 3) return [];
  const keys = [head];
  const before = words[words.length - 2];
  if (GENERIC.has(stem(head)) && before && before.length >= 3) keys.push(before);
  return keys;
}

/** For each step, the indexes of ingredients it mentions. Lines in `skip` (sub-headings) are ignored. */
export function ingredientsForSteps(
  steps: string[],
  ingredients: string[],
  skip: (line: string) => boolean = () => false
): number[][] {
  const patterns = ingredients.map((line) => (skip(line) ? [] : ingredientKeys(line).map(wordPattern)));
  return steps.map((step) =>
    patterns.flatMap((keys, index) => (keys.some((pattern) => pattern.test(step)) ? [index] : []))
  );
}
