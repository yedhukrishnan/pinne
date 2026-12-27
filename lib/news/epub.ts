import { buildBook } from "../epub/build.ts";
import type { IssueKey } from "../db/news.ts";
import type { NewsSection } from "./collect.ts";

/** Latin letters, so devices without Malayalam fonts can still show the title. */
export function issueTitle({ date, version }: IssueKey): string {
  const day = new Date(`${date}T00:00:00Z`);
  const name = day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `Mathrubhumi, ${name}${version > 1 ? ` (version ${version})` : ""}`;
}

/** Used in the address and the identifier. The first version is just the date. */
export const issueName = ({ date, version }: IssueKey) => (version > 1 ? `${date}-${version}` : date);

export function parseIssueName(name: string): IssueKey | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:-([1-9]\d{0,3}))?$/.exec(name);
  if (!match || Number.isNaN(Date.parse(match[1]))) return null;
  return { date: match[1], version: Number(match[2] ?? 1) };
}

export function buildIssueEpub(issue: IssueKey, sections: NewsSection[], createdAt: Date): Uint8Array {
  const time = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return buildBook({
    identifier: `urn:pinne:news:${issueName(issue)}`,
    title: issueTitle(issue),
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
