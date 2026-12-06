const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 1 / 2,
  "¼": 1 / 4,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
};

const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join("");
const NUMBER = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[${FRACTION_CHARS}]|\\d+\\/\\d+|\\d+(?:\\.\\d+)?|\\.\\d+|[${FRACTION_CHARS}])`;
const LEADING_AMOUNT = new RegExp(`^(\\s*)(${NUMBER})(?:(\\s*(?:-|–|to)\\s*)(${NUMBER}))?`);

const KITCHEN_FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];

export function parseAmount(token: string): number | null {
  const text = token.trim();
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[3]) === 0 ? null : Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = text.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[2]) === 0 ? null : Number(fraction[1]) / Number(fraction[2]);
  const unicode = text.match(new RegExp(`^(\\d*)\\s*([${FRACTION_CHARS}])$`));
  if (unicode) return Number(unicode[1] || 0) + UNICODE_FRACTIONS[unicode[2]];
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** 1.5 → "1 ½", 0.333 → "⅓", 2.2 → "2.2". */
export function formatAmount(value: number): string {
  const whole = Math.floor(value);
  const rest = value - whole;
  if (rest < 0.04) return String(whole);
  if (rest > 0.96) return String(whole + 1);
  const fraction = KITCHEN_FRACTIONS.find(([amount]) => Math.abs(rest - amount) <= 0.04);
  if (fraction) return whole === 0 ? fraction[1] : `${whole} ${fraction[1]}`;
  return String(Math.round(value * 100) / 100);
}

/** The first whole number in a servings line, e.g. "Serves 4-6" → 4. */
export function baseServings(servings: string | null): number | null {
  const match = servings?.match(/\d+/);
  const value = match ? Number(match[0]) : 0;
  return value > 0 ? value : null;
}

/** Multiplies the leading amount of an ingredient line, leaving unreadable lines alone. */
export function scaleIngredient(line: string, factor: number): string {
  if (factor === 1) return line;
  const match = line.match(LEADING_AMOUNT);
  if (!match) return line;
  const [whole, space, first, separator, second] = match;
  const start = parseAmount(first);
  if (start === null) return line;
  let scaled = formatAmount(start * factor);
  if (separator !== undefined && second !== undefined) {
    const end = parseAmount(second);
    if (end === null) return line;
    scaled += separator + formatAmount(end * factor);
  }
  const rest = line.slice(whole.length);
  // Keep "2cups" readable once the amount turns into a fraction.
  const gap = /^[a-z]/i.test(rest) && /[^\d]$/.test(scaled) ? " " : "";
  return `${space}${scaled}${gap}${rest}`;
}
