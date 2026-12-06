/** Parses what a visitor pasted into a fetchable public http(s) URL, or null. */
export function parseImportUrl(input: string): URL | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;
  const host = bareHost(url.hostname);
  if (!host || isBlockedHostname(host)) return null;
  if (isIpLiteral(host) && !isPublicAddress(host)) return null;
  return url;
}

export function bareHost(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
}

export function isBlockedHostname(hostname: string): boolean {
  const host = bareHost(hostname);
  if (isIpLiteral(host)) return false;
  return (
    !host.includes(".") ||
    host === "localhost" ||
    /\.(?:localhost|local|internal|intranet|lan|home\.arpa|corp)$/.test(host)
  );
}

export function isIpLiteral(host: string): boolean {
  return parseIPv4(host) !== null || host.includes(":");
}

function parseIPv4(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  return octets.every((octet) => octet >= 0 && octet <= 255) ? octets : null;
}

function isPublicIPv4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false; // this-network, private, loopback, multicast, reserved
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local, including cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol + documentation
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

/** Expands an IPv6 address to eight 16-bit groups. */
function parseIPv6(address: string): number[] | null {
  let text = address.split("%")[0].toLowerCase();
  const embedded = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (embedded) {
    const v4 = parseIPv4(embedded[2]);
    if (!v4) return null;
    text = `${embedded[1]}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => parseInt(group, 16));
}

function isPublicIPv6(groups: number[]): boolean {
  const [first] = groups;
  const allZeroUntil = (index: number) => groups.slice(0, index).every((group) => group === 0);
  if (allZeroUntil(8)) return false; // ::
  if (allZeroUntil(7) && groups[7] === 1) return false; // ::1
  const embeddedV4 = [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff];
  if (allZeroUntil(5) && groups[5] === 0xffff) return isPublicIPv4(embeddedV4); // ::ffff:a.b.c.d
  if (allZeroUntil(6)) return false; // deprecated IPv4-compatible
  if (first === 0x64 && groups[1] === 0xff9b) return isPublicIPv4(embeddedV4); // NAT64
  if ((first & 0xfe00) === 0xfc00) return false; // unique local
  if ((first & 0xffc0) === 0xfe80) return false; // link-local
  if ((first & 0xff00) === 0xff00) return false; // multicast
  if (first === 0x2001 && groups[1] === 0x0db8) return false; // documentation
  return true;
}

/** True only for addresses on the public internet. */
export function isPublicAddress(address: string): boolean {
  const host = bareHost(address);
  const v4 = parseIPv4(host);
  if (v4) return isPublicIPv4(v4);
  const v6 = parseIPv6(host);
  return v6 !== null && isPublicIPv6(v6);
}
