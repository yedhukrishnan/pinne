import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { extractArticle } from "@/lib/extraction/article";
import { toXhtml } from "@/lib/extraction/xhtml";

const convert = (html: string) => toXhtml(new JSDOM(`<body>${html}</body>`).window.document.body);

describe("toXhtml", () => {
  it.each([
    ["scripts and handlers", '<p onclick="x()">Hi<script>x()</script><style>p{}</style></p>', "<p>Hi</p>"],
    ["unsafe links", '<p><a href="javascript:x()">a</a> <a href="https://e.com/?a=1&b=2">b</a></p>', '<p>a <a href="https://e.com/?a=1&amp;b=2">b</a></p>'],
    ["loose text and line breaks", "one<br>two<br><br>three", "<p>one<br/>two</p>\n<p>three</p>"],
    ["blocks inside inline tags", "<b><div>one</div>two</b>", "<p>one</p>\n<p>two</p>"],
    ["empty paragraphs", "<p> </p><p>&nbsp;x</p><div></div>", "<p>x</p>"],
    ["images", '<p><img src="a.jpg" alt="A cat"><img src="b.jpg"></p>', "<p><em>[Image: A cat]</em></p>"],
    ["captions", '<figure><img src="a" alt="A cat"><figcaption>The cat</figcaption></figure>', "<p>The cat</p>"],
    ["lists", "<ul><li>a</li>b<li><p>c</p></li><li></li></ul>", "<ul><li>a</li>\n<li><p>b</p></li>\n<li><p>c</p></li></ul>"],
    ["tables", "<table><tr><th>a</th><td>b</td></tr></table>", "<table><tr><th>a</th><td>b</td></tr></table>"],
    ["code", "<pre><code>if (a &lt; b) {\n  c\n}</code></pre>", "<pre>if (a &lt; b) {\n  c\n}</pre>"],
    ["headings", "<h1>A</h1><h3>B</h3>", "<h2>A</h2>\n<h3>B</h3>"],
    ["Malayalam", "<p>പിന്നെ</p>", "<p>പിന്നെ</p>"],
  ])("handles %s", (_name, html, expected) => {
    expect(convert(html)).toBe(expected);
  });
});

describe("extractArticle", () => {
  const text = "A sentence that is long enough to look like a real article. ".repeat(12);
  const page = (body: string) =>
    `<html><head><title>Page</title><meta property="og:title" content="Title"><meta name="author" content="Author"></head><body>${body}</body></html>`;

  it("uses the rules for a known site", () => {
    const html = page(`<p>Menu</p><div id="body"><p>Text</p><div class="ad">Advert</div></div>`);
    expect(extractArticle(html, "https://e.com/", { body: "#body", remove: ".ad" })).toEqual({
      title: "Title",
      author: "Author",
      bodyXhtml: "<p>Text</p>",
      length: 4,
    });
  });

  it("falls back to Readability when the rules no longer match", () => {
    const html = page(`<nav><a href="/">Home</a></nav><article><p>${text}</p><p>${text}</p></article>`);
    const article = extractArticle(html, "https://e.com/", { body: "#body" });
    expect(article?.bodyXhtml).toContain("A sentence that is long enough");
    expect(article?.bodyXhtml).not.toContain("Home");
  });

  it("returns nothing for a page without text", () => {
    expect(extractArticle("<html><body></body></html>", "https://e.com/")).toBeNull();
  });
});
