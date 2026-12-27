import { Readability } from "@mozilla/readability";
import { JSDOM, VirtualConsole } from "jsdom";
import { toXhtml } from "./xhtml.ts";

export type ExtractedArticle = {
  title: string | null;
  author: string | null;
  bodyXhtml: string;
  /** Visible characters, used to spot pages without a real article. */
  length: number;
};

export type SiteRules = { body: string; remove?: string };

/**
 * Finds the article in a page. Rules for a known site are tried first, then Mozilla
 * Readability. Page scripts never run, and nothing is downloaded.
 */
export function extractArticle(html: string, url: string, rules?: SiteRules): ExtractedArticle | null {
  const { window } = new JSDOM(html, { url, virtualConsole: new VirtualConsole() });
  try {
    const { document } = window;
    const meta = (name: string) =>
      document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute("content")?.trim() || null;
    let title = meta("og:title") ?? (document.title.trim() || null);
    let author = meta("author");

    let body = rules ? document.querySelector(rules.body) : null;
    if (body && rules?.remove) body.querySelectorAll(rules.remove).forEach((element) => element.remove());
    if (!body?.textContent?.trim()) {
      const found = new Readability(document).parse();
      if (!found?.content) return null;
      title ??= found.title || null;
      author ??= found.byline || null;
      body = document.createElement("div");
      body.innerHTML = found.content;
    }

    const length = (body.textContent ?? "").replace(/\s+/g, " ").trim().length;
    const bodyXhtml = toXhtml(body);
    return bodyXhtml ? { title, author, bodyXhtml, length } : null;
  } finally {
    window.close();
  }
}
