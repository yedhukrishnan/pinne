import { buildBook } from "../epub/build.ts";
import type { NewsSection } from "./collect.ts";

/** Latin letters, so devices without Malayalam fonts can still show the title. */
export function issueTitle(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  return `Mathrubhumi, ${day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
}

export function buildIssueEpub(date: string, sections: NewsSection[], createdAt: Date): Uint8Array {
  const time = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return buildBook({
    identifier: `urn:pinne:news:${date}`,
    title: issueTitle(date),
    author: "Mathrubhumi",
    publisher: "Mathrubhumi",
    language: "ml",
    source: "https://www.mathrubhumi.com/",
    updatedAt: createdAt,
    showContents: true,
    sections: sections.map((section) => ({
      name: section.name,
      chapters: section.articles.map((article) => ({
        title: article.title,
        details: [article.author, time.format(new Date(article.publishedAt))].filter((line) => line !== null),
        url: article.url,
        bodyXhtml: article.bodyXhtml,
      })),
    })),
  });
}
