const ISO_DURATION =
  /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

/** "PT1H15M" → 75. Returns null for anything unparseable or zero. */
export function parseIsoDuration(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(ISO_DURATION);
  if (!match || value.trim().toUpperCase() === "P" || /T$/i.test(value.trim())) return null;
  const [, days, hours, minutes, seconds] = match.map((part) => (part ? Number(part) : 0));
  const total = Math.ceil(days * 1440 + hours * 60 + minutes + seconds / 60);
  return total > 0 ? total : null;
}

/** 75 → "1 hr 15 min". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
