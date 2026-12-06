import { describe, expect, it } from "vitest";
import {
  clearFormatting,
  continueList,
  insertLink,
  parseInline,
  parseNote,
  type Span,
  toggleChecklistItem,
  toggleLines,
  toggleWrap,
} from "@/lib/recipe-keeper/notes";

const span = (text: string, style: Partial<Span> = {}): Span => ({
  text,
  bold: false,
  italic: false,
  strike: false,
  highlight: false,
  href: null,
  ...style,
});

describe("parseInline", () => {
  it("reads bold, italic, strikethrough and highlight", () => {
    expect(parseInline("Use **less** salt, _not_ ~~none~~ ==ever==")).toEqual([
      span("Use "),
      span("less", { bold: true }),
      span(" salt, "),
      span("not", { italic: true }),
      span(" "),
      span("none", { strike: true }),
      span(" "),
      span("ever", { highlight: true }),
    ]);
    expect(parseInline("**_both_**")).toEqual([span("both", { bold: true, italic: true })]);
    expect(parseInline("*also italic*")).toEqual([span("also italic", { italic: true })]);
  });

  it("reads links and bare http(s) links, without trailing punctuation", () => {
    expect(parseInline("See [the video](https://ex.com/v) or https://ex.com/a_b.")).toEqual([
      span("See "),
      span("the video", { href: "https://ex.com/v" }),
      span(" or "),
      span("https://ex.com/a_b", { href: "https://ex.com/a_b" }),
      span("."),
    ]);
  });

  it("never makes a link from other schemes", () => {
    expect(parseInline("[x](javascript:alert(1))").every((part) => part.href === null)).toBe(true);
  });

  it("leaves lone markers and words with underscores alone", () => {
    expect(parseInline("2 * 3 = 6")).toEqual([span("2 * 3 = 6")]);
    expect(parseInline("snake_case_name")).toEqual([span("snake_case_name")]);
    expect(parseInline("**unclosed")).toEqual([span("**unclosed")]);
  });
});

describe("parseNote", () => {
  it("splits headings, paragraphs and lists", () => {
    const blocks = parseNote(
      "## Make ahead\nworks well\nfor days\n\n- Swap butter\n- [x] Buy cream\n- [ ] Buy garlic\n3. Third\n4. Fourth"
    );
    expect(blocks.map((block) => block.kind)).toEqual(["heading", "paragraph", "bullets", "checklist", "numbered"]);
    expect(blocks[0]).toMatchObject({ spans: [span("Make ahead")] });
    expect(blocks[1]).toMatchObject({ lines: [[span("works well")], [span("for days")]] });
    expect(blocks[3]).toMatchObject({
      items: [
        { checked: true, spans: [span("Buy cream")], line: 5 },
        { checked: false, spans: [span("Buy garlic")], line: 6 },
      ],
    });
    expect(blocks[4]).toMatchObject({ start: 3 });
  });

  it("doesn't treat amounts as numbered items", () => {
    expect(parseNote("2 cups is plenty")[0].kind).toBe("paragraph");
  });
});

describe("toggleChecklistItem", () => {
  it("ticks and unticks one line", () => {
    const note = "- [ ] cream\n- [x] garlic";
    expect(toggleChecklistItem(note, 0)).toBe("- [x] cream\n- [x] garlic");
    expect(toggleChecklistItem(note, 1)).toBe("- [ ] cream\n- [ ] garlic");
    expect(toggleChecklistItem("plain", 0)).toBe("plain");
  });
});

describe("toggleWrap", () => {
  it("wraps the selection and keeps it selected", () => {
    expect(toggleWrap("use less salt", 4, 8, "**")).toEqual({ text: "use **less** salt", start: 6, end: 10 });
    expect(toggleWrap("use less salt", 4, 8, "~~").text).toBe("use ~~less~~ salt");
  });

  it("unwraps when the selection is already wrapped", () => {
    expect(toggleWrap("use **less** salt", 6, 10, "**")).toEqual({ text: "use less salt", start: 4, end: 8 });
    expect(toggleWrap("use **less** salt", 4, 12, "**")).toEqual({ text: "use less salt", start: 4, end: 8 });
  });

  it("puts the cursor between the markers when nothing is selected", () => {
    expect(toggleWrap("ab", 1, 1, "_")).toEqual({ text: "a__b", start: 2, end: 2 });
  });
});

describe("toggleLines", () => {
  it("turns the selected lines into a list and back", () => {
    const text = "intro\nbutter\neggs\nend";
    const listed = toggleLines(text, 6, 17, "bullets");
    expect(listed.text).toBe("intro\n- butter\n- eggs\nend");
    expect(toggleLines(listed.text, listed.start, listed.end, "bullets").text).toBe(text);
  });

  it("switches between list kinds, numbering and skipping blank lines", () => {
    expect(toggleLines("- a\n\n- b", 0, 9, "numbered").text).toBe("1. a\n\n2. b");
    expect(toggleLines("- a\n- b", 0, 7, "checklist").text).toBe("- [ ] a\n- [ ] b");
    expect(toggleLines("- [ ] a", 0, 0, "bullets").text).toBe("- a");
    expect(toggleLines("Tips", 0, 0, "heading").text).toBe("## Tips");
    expect(toggleLines("## Tips", 0, 0, "heading").text).toBe("Tips");
  });

  it("adds a marker to an empty line and leaves the cursor after it", () => {
    expect(toggleLines("", 0, 0, "bullets")).toEqual({ text: "- ", start: 2, end: 2 });
  });
});

describe("clearFormatting", () => {
  it("removes styles and line markers from the selected lines", () => {
    const text = "## **Big** tip\n- [x] ~~old~~ ==new== [video](https://ex.com)\nkeep **this**";
    expect(clearFormatting(text, 0, 20).text).toBe("Big tip\nold new video\nkeep **this**");
  });
});

describe("insertLink", () => {
  it("links the selected words and selects the URL to type", () => {
    expect(insertLink("watch this", 6, 10)).toEqual({ text: "watch [this](https://)", start: 13, end: 21 });
  });

  it("links a selected URL and selects the label", () => {
    expect(insertLink("https://ex.com", 0, 14)).toEqual({ text: "[link](https://ex.com)", start: 1, end: 5 });
  });

  it("inserts a placeholder when nothing is selected", () => {
    expect(insertLink("", 0, 0)).toEqual({ text: "[link text](https://)", start: 1, end: 10 });
  });
});

describe("continueList", () => {
  it("starts the next item", () => {
    expect(continueList("- butter", 8)).toEqual({ text: "- butter\n- ", start: 11, end: 11 });
    expect(continueList("1. butter", 9)).toEqual({ text: "1. butter\n2. ", start: 13, end: 13 });
    expect(continueList("- [x] butter", 12)?.text).toBe("- [x] butter\n- [ ] ");
  });

  it("ends the list on an empty item", () => {
    expect(continueList("- butter\n- ", 11)).toEqual({ text: "- butter\n", start: 9, end: 9 });
  });

  it("does nothing outside a list", () => {
    expect(continueList("plain", 5)).toBeNull();
  });
});
