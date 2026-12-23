import { describe, expect, it } from "vitest";
import { buildEpub } from "@/lib/epub/build";
import { acquisitionFeed } from "@/lib/opds/feed";
import { testArticle } from "@/lib/test-article";
import { escapeXml } from "@/lib/xml";

describe("escapeXml", () => {
  it("escapes markup and drops forbidden characters", () => {
    expect(escapeXml(`<a href="x">Tom & 'J'\u0000\u000B`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;J&#39;",
    );
    expect(escapeXml("പിന്നെ 😀")).toBe("പിന്നെ 😀");
  });
});

describe("buildEpub", () => {
  it("puts an uncompressed mimetype first", () => {
    const bytes = Buffer.from(buildEpub(testArticle));
    expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(8)).toBe(0); // stored
    expect(bytes.readUInt16LE(28)).toBe(0); // no extra field
    expect(bytes.subarray(30, 58).toString()).toBe("mimetypeapplication/epub+zip");
  });
});

describe("acquisitionFeed", () => {
  it("escapes titles", () => {
    const now = new Date(0);
    const xml = acquisitionFeed(
      { id: "x", title: "x", updated: now, selfUrl: "https://x/", rootUrl: "https://x/" },
      [{ id: "y", title: "R&D <now>", updated: now, epubUrl: "https://x/?a=1&b=2" }],
    );
    expect(xml).toContain("<title>R&amp;D &lt;now&gt;</title>");
    expect(xml).toContain('href="https://x/?a=1&amp;b=2"');
  });
});
