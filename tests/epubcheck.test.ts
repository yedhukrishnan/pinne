import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { JSDOM } from "jsdom";
import { expect, it } from "vitest";
import { buildEpub } from "@/lib/epub/build";
import { toXhtml } from "@/lib/extraction/xhtml";
import { buildIssueEpub } from "@/lib/news/epub";
import { testArticle } from "@/lib/test-article";

const jar = process.env.EPUBCHECK_JAR;

// Markup that is often invalid when copied into an EPUB without cleaning.
const messy = `<div>loose <b>bold<div>block</div></b><p>para<ul><li>a<li><table><tr><td><p>x</p></td></tr></table></ul>
  <a href="https://e.com/a b?x=1&y=2">link <a href="#note">nested</a></a><blockquote>quote</blockquote>
  <figure><img src="x" alt="&lt;alt&gt;"><figcaption>caption</figcaption></figure><dl><dt>t<dd>d</dl>
  <h1><span>head</span></h1><custom-tag data-x="1">custom</custom-tag><pre>a &lt; b</pre><hr>&nbsp;&copy;</div>`;
const bodyXhtml = toXhtml(new JSDOM(messy).window.document.body);
const chapter = { title: "<Title> & more", author: "A", url: "https://e.com/?a=1&b=2", publishedAt: "2026-12-28T00:00:00Z", bodyXhtml };

// Run with: npm run epubcheck
it.skipIf(!jar).concurrent.each([
  ["a single article", () => buildEpub({ ...testArticle, bodyXhtml: testArticle.bodyXhtml + bodyXhtml })],
  [
    "a news issue",
    () =>
      buildIssueEpub(
        { date: "2026-12-28", version: 2 },
        [
          { name: "കേരളം", articles: [{ ...chapter, topic: "ആരോഗ്യം", related: [{ title: "<Other> & more", url: "https://e.com/?a=1&b=2" }] }, chapter] },
          { name: "ലോകം", articles: [chapter] },
        ],
        new Date(),
      ),
  ],
])("%s passes EPUBCheck with no errors or warnings", { timeout: 60_000 }, async (_name, build) => {
  const folder = mkdtempSync(path.join(tmpdir(), "pinne-"));
  try {
    const file = path.join(folder, "test.epub");
    writeFileSync(file, build());
    const result = await promisify(execFile)("java", ["-jar", jar!, "--failonwarnings", file]).then(
      () => "",
      (error: { stdout: string; stderr: string }) => `${error.stdout}${error.stderr}`,
    );
    expect(result).toBe("");
  } finally {
    rmSync(folder, { recursive: true });
  }
});
