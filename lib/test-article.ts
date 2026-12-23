import type { EpubArticle } from "@/lib/epub/build";

/** The hardcoded article for the Milestone 0 device test. */
export const testArticle: EpubArticle = {
  id: "0b0c5a52-6d5e-4c1b-9a53-3f0d3c1f7a10",
  title: "Pinne test article",
  author: "Pinne",
  siteName: "Device test",
  language: "en",
  url: "https://example.com/",
  savedAt: new Date("2026-12-23T00:00:00Z"),
  updatedAt: new Date("2026-12-23T00:00:00Z"),
  bodyXhtml: `<p>If you can read this on your e-reader, the connection works.</p>
<h2>Formatting</h2>
<p>This line has <strong>bold</strong>, <em>italic</em> and <code>code</code> text.</p>
<ul><li>First item</li><li>Second item</li></ul>
<blockquote><p>A short quotation.</p></blockquote>
<h2>Malayalam</h2>
<p>The next line should say "pinne" in Malayalam script. Boxes or blanks mean the device has no font for it.</p>
<p lang="ml" xml:lang="ml">പിന്നെ</p>`,
};
