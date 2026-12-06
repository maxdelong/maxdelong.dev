// Recipe ids are version 4 UUIDs, so they can be a database's primary key as they are.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatUuid(hex: string[]): string {
  hex[12] = "4"; // version 4
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16); // RFC 4122 variant
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** randomUUID needs a secure context, which a phone testing over the local network isn't. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return formatUuid(Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").split(""));
}

/**
 * A UUID made from text: the same text always gives the same id. Used for recipes in a
 * file whose id can't be read, so importing that file again doesn't add them again.
 * (cyrb128, a fast 128-bit string hash; not for security.)
 */
export function idFromText(text: string): string {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  const hex = [h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, "0")).join("");
  return formatUuid(hex.split(""));
}

/**
 * Makes an id a UUID. Early saves on a phone over the local network used 32 hex
 * characters without dashes; those convert the same way every time, so a recipe
 * keeps the same id in every copy. Null for anything else.
 */
export function toUuid(id: string): string | null {
  if (UUID.test(id)) return id.toLowerCase();
  if (!/^[0-9a-f]{32}$/i.test(id)) return null;
  return formatUuid(id.toLowerCase().split(""));
}
