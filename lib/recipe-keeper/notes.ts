// Recipe notes are plain text with a few Markdown-style markers, so saved notes stay
// readable as text and never need HTML:
//   ## Heading            **bold**   _italic_ (or *italic*)   ~~strikethrough~~
//   - bullet              ==highlight==   [link text](https://…), and bare https:// links
//   1. numbered item
//   - [ ] checklist item  (- [x] when ticked)

export interface Span {
  text: string;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  highlight: boolean;
  /** Only ever an http(s) URL. */
  href: string | null;
}

type Style = Omit<Span, "text" | "href">;

export interface CheckItem {
  checked: boolean;
  spans: Span[];
  /** Line number in the note, for ticking the item. */
  line: number;
}

export type NoteBlock =
  | { kind: "heading"; spans: Span[] }
  | { kind: "paragraph"; lines: Span[][] }
  | { kind: "bullets"; items: Span[][] }
  | { kind: "numbered"; start: number; items: Span[][] }
  | { kind: "checklist"; items: CheckItem[] };

export type LineKind = "heading" | "bullets" | "numbered" | "checklist";

const CHECK = /^\s*[-*•]\s+\[([ xX])\]\s+/;
const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*(\d{1,3})[.)]\s+/;
const HEADING = /^\s*#{1,3}\s+/;

const INLINE = new RegExp(
  [
    /\*\*(?=\S)(.+?)(?<=\S)\*\*/.source, // 1 bold
    /(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])/.source, // 2 italic
    /(?<![\w])_(?=\S)(.+?)(?<=\S)_(?![\w])/.source, // 3 italic
    /~~(?=\S)(.+?)(?<=\S)~~/.source, // 4 strikethrough
    /==(?=\S)(.+?)(?<=\S)==/.source, // 5 highlight
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/.source, // 6, 7 link
    /\bhttps?:\/\/[^\s<>()]*[^\s<>().,;:!?'"]/.source, // bare link
  ].join("|"),
  "g"
);

const PLAIN: Style = { bold: false, italic: false, strike: false, highlight: false };

export function parseInline(text: string, style: Style = PLAIN): Span[] {
  const spans: Span[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) spans.push({ ...style, text: text.slice(last, match.index), href: null });
    const [whole, bold, star, underscore, strike, highlight, label, url] = match;
    if (bold !== undefined) spans.push(...parseInline(bold, { ...style, bold: true }));
    else if (star !== undefined || underscore !== undefined) spans.push(...parseInline(star ?? underscore, { ...style, italic: true }));
    else if (strike !== undefined) spans.push(...parseInline(strike, { ...style, strike: true }));
    else if (highlight !== undefined) spans.push(...parseInline(highlight, { ...style, highlight: true }));
    else if (label !== undefined) spans.push({ ...style, text: label, href: url });
    else spans.push({ ...style, text: whole, href: whole });
    last = match.index + whole.length;
  }
  if (last < text.length) spans.push({ ...style, text: text.slice(last), href: null });
  return spans;
}

/** Splits a note into headings, paragraphs and lists. A blank line ends the current block. */
export function parseNote(note: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  let open = false;
  note.split(/\r?\n/).forEach((raw, lineNumber) => {
    const line = raw.trimEnd();
    if (!line.trim()) {
      open = false;
      return;
    }
    const last = open ? blocks[blocks.length - 1] : undefined;
    const check = CHECK.exec(line);
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const heading = HEADING.exec(line);

    if (heading) {
      blocks.push({ kind: "heading", spans: parseInline(line.slice(heading[0].length)) });
      open = false;
      return;
    }
    if (check) {
      const item = { checked: check[1] !== " ", spans: parseInline(line.slice(check[0].length)), line: lineNumber };
      if (last?.kind === "checklist") last.items.push(item);
      else blocks.push({ kind: "checklist", items: [item] });
    } else if (bullet) {
      const item = parseInline(line.slice(bullet[0].length));
      if (last?.kind === "bullets") last.items.push(item);
      else blocks.push({ kind: "bullets", items: [item] });
    } else if (number) {
      const item = parseInline(line.slice(number[0].length));
      if (last?.kind === "numbered") last.items.push(item);
      else blocks.push({ kind: "numbered", start: Number(number[1]), items: [item] });
    } else if (last?.kind === "paragraph") {
      last.lines.push(parseInline(line.trim()));
    } else {
      blocks.push({ kind: "paragraph", lines: [parseInline(line.trim())] });
    }
    open = true;
  });
  return blocks;
}

/** Ticks or unticks the checklist item on `lineNumber`. */
export function toggleChecklistItem(note: string, lineNumber: number): string {
  const lines = note.split(/\r?\n/);
  const line = lines[lineNumber];
  if (line === undefined || !CHECK.test(line)) return note;
  lines[lineNumber] = line.replace(/^(\s*[-*•]\s+)\[([ xX])\]/, (_, prefix: string, mark: string) =>
    `${prefix}[${mark === " " ? "x" : " "}]`
  );
  return lines.join("\n");
}

/** The note's text after an edit, with the selection to restore. */
export interface Edit {
  text: string;
  start: number;
  end: number;
}

/** Wraps the selection in `marker` (like "**"), or unwraps it if it's already wrapped. */
export function toggleWrap(text: string, start: number, end: number, marker: string): Edit {
  const size = marker.length;
  if (text.slice(start - size, start) === marker && text.slice(end, end + size) === marker) {
    return {
      text: text.slice(0, start - size) + text.slice(start, end) + text.slice(end + size),
      start: start - size,
      end: end - size,
    };
  }
  const selected = text.slice(start, end);
  if (selected.length > size * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(size, -size);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  return {
    text: text.slice(0, start) + marker + selected + marker + text.slice(end),
    start: start + size,
    end: end + size,
  };
}

function lineRange(text: string, start: number, end: number): [number, number] {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  // A selection ending at the very start of a line doesn't include that line.
  const stop = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const to = text.indexOf("\n", stop);
  return [from, to === -1 ? text.length : to];
}

function stripPrefix(line: string): string {
  for (const pattern of [CHECK, BULLET, NUMBER, HEADING]) {
    if (pattern.test(line)) return line.replace(pattern, "");
  }
  return line;
}

function isKind(line: string, kind: LineKind): boolean {
  if (kind === "checklist") return CHECK.test(line);
  if (kind === "bullets") return BULLET.test(line) && !CHECK.test(line);
  if (kind === "numbered") return NUMBER.test(line);
  return HEADING.test(line);
}

function replaceLines(text: string, start: number, end: number, change: (lines: string[]) => string[]): Edit {
  const [from, to] = lineRange(text, start, end);
  const lines = text.slice(from, to).split("\n");
  const block = change(lines).join("\n");
  const next = text.slice(0, from) + block + text.slice(to);
  return start === end || lines.length === 1
    ? { text: next, start: from + block.length, end: from + block.length }
    : { text: next, start: from, end: from + block.length };
}

/** Makes the selected lines a heading or a list, or turns them back into plain lines. */
export function toggleLines(text: string, start: number, end: number, kind: LineKind): Edit {
  return replaceLines(text, start, end, (lines) => {
    const filled = lines.filter((line) => line.trim());
    const remove = filled.length > 0 && filled.every((line) => isKind(line, kind));
    let count = 0;
    return lines.map((line) => {
      const bare = stripPrefix(line);
      if (remove) return bare;
      if (!line.trim() && lines.length > 1) return line;
      count += 1;
      const prefix = { heading: "## ", bullets: "- ", numbered: `${count}. `, checklist: "- [ ] " }[kind];
      return prefix + bare;
    });
  });
}

/** Removes every style and line marker from the selected lines; links keep their text. */
export function clearFormatting(text: string, start: number, end: number): Edit {
  return replaceLines(text, start, end, (lines) =>
    lines.map((line) =>
      parseInline(stripPrefix(line))
        .map((span) => span.text)
        .join("")
    )
  );
}

/** Turns the selection into a link and selects the part to fill in next. */
export function insertLink(text: string, start: number, end: number): Edit {
  const selected = text.slice(start, end).trim();
  const isUrl = /^https?:\/\/\S+$/.test(selected);
  const label = isUrl ? "link" : selected || "link text";
  const url = isUrl ? selected : "https://";
  const inserted = `[${label}](${url})`;
  const next = text.slice(0, start) + inserted + text.slice(end);
  // Select the URL to type over, or the label when the URL is already there.
  return isUrl || !selected
    ? { text: next, start: start + 1, end: start + 1 + label.length }
    : { text: next, start: start + label.length + 3, end: start + label.length + 3 + url.length };
}

/**
 * What Enter does inside a list: start the next item, or end the list when the
 * current item is empty. Returns null outside a list, so Enter works as usual.
 */
export function continueList(text: string, cursor: number): Edit | null {
  const from = text.lastIndexOf("\n", cursor - 1) + 1;
  const line = text.slice(from, cursor);
  const check = CHECK.exec(line);
  const bullet = BULLET.exec(line);
  const number = NUMBER.exec(line);
  const prefix = check?.[0] ?? bullet?.[0] ?? number?.[0];
  if (!prefix) return null;

  if (!line.slice(prefix.length).trim() && !text.slice(cursor).split("\n")[0].trim()) {
    return { text: text.slice(0, from) + text.slice(cursor), start: from, end: from };
  }
  let next = prefix;
  if (check) next = prefix.replace(/\[[xX]\]/, "[ ]");
  else if (number) next = prefix.replace(/\d+/, String(Number(number[1]) + 1));
  const inserted = `\n${next}`;
  return {
    text: text.slice(0, cursor) + inserted + text.slice(cursor),
    start: cursor + inserted.length,
    end: cursor + inserted.length,
  };
}
