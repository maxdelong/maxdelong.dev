import { describe, expect, it } from "vitest";
import {
  cleanText,
  decodeEntities,
  htmlToLines,
  readCanonical,
  readMeta,
  readTitle,
  resolveHttpUrl,
} from "@/lib/recipe-keeper/text";

describe("decodeEntities", () => {
  it("decodes numeric, hex and common named entities", () => {
    expect(decodeEntities("&#39;a&#x27; &amp; &frac12; &deg;F &rsquo;")).toBe("'a' & ½ °F ’");
  });

  it("leaves unknown entities alone", () => {
    expect(decodeEntities("&bogus; &#0;")).toBe("&bogus; ");
  });
});

describe("cleanText", () => {
  it("strips tags, decodes, and collapses whitespace", () => {
    expect(cleanText("  <b>Salt</b>&nbsp;&amp;\n pepper ")).toBe("Salt & pepper");
  });

  it("handles double-encoded markup", () => {
    expect(cleanText("&lt;script&gt;alert(1)&lt;/script&gt;Sugar")).toBe("alert(1) Sugar");
  });

  it("ignores non-strings", () => {
    expect(cleanText(42)).toBe("");
    expect(cleanText(null)).toBe("");
  });
});

describe("page readers", () => {
  const html = `<head>
    <title>Pasta | Site</title>
    <meta property="og:title" content="Garlic &amp; Pasta">
    <meta content="https://x.com/a.jpg" property='og:image' />
    <meta name="description" content="Tasty">
    <link rel="canonical" href="https://x.com/pasta">
  </head>`;

  it("reads meta tags in either attribute order", () => {
    expect(readMeta(html, "og:title")).toBe("Garlic & Pasta");
    expect(readMeta(html, "og:image")).toBe("https://x.com/a.jpg");
    expect(readMeta(html, "description")).toBe("Tasty");
    expect(readMeta(html, "og:missing")).toBe("");
  });

  it("reads the canonical link and title", () => {
    expect(readCanonical(html)).toBe("https://x.com/pasta");
    expect(readTitle(html)).toBe("Pasta | Site");
  });
});

describe("htmlToLines", () => {
  it("keeps the article, drops scripts and navigation, and bullets list items", () => {
    const html = `<body><nav><a>Home</a></nav><header>Logo</header>
      <article><h2>Ingredients</h2><ul><li>2 eggs</li><li>1 cup <em>milk</em></li></ul>
      <script>track()</script><p>Mix well.<br>Bake.</p></article>
      <footer>Copyright</footer></body>`;
    expect(htmlToLines(html)).toEqual(["Ingredients", "- 2 eggs", "- 1 cup milk", "Mix well.", "Bake."]);
  });
});

describe("resolveHttpUrl", () => {
  it("resolves relative URLs and rejects other schemes", () => {
    expect(resolveHttpUrl("/a.jpg", "https://x.com/r/")).toBe("https://x.com/a.jpg");
    expect(resolveHttpUrl("data:image/png;base64,AAA", "https://x.com")).toBeNull();
    expect(resolveHttpUrl("", "")).toBeNull();
  });
});
