import { buildBook, chapterFile, CONTENTS_FILE } from "../epub/build.ts";
import { escapeXml } from "../xml.ts";
import type { IssueKey } from "../db/news.ts";
import type { NewsArticle, NewsSection } from "./collect.ts";
import { COVER_PNG } from "./cover.ts";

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

// Sizes are relative, so the reader's own font settings still apply.
const CSS = `
.masthead { text-align: center; border-bottom: 3px solid #000; margin: 0 0 0.3em; padding: 0 0 0.2em; }
.masthead .name { font-size: 2.2em; font-weight: bold; line-height: 1.3; margin: 0; }
.masthead .paper { font-size: 1em; margin: 0; }
.dateline { font-size: 0.8em; text-align: center; border-bottom: 1px solid #000; margin: 0 0 1em; padding: 0 0 0.3em; }
.front a { text-decoration: none; }
.front .lead { font-size: 1.5em; font-weight: bold; line-height: 1.3; margin: 0 0 0.3em; text-align: left; }
.front .story { font-size: 1.05em; font-weight: bold; line-height: 1.35; margin: 0; text-align: left; }
.front .kicker { border-top: 1px solid #000; margin-top: 0.8em; padding-top: 0.4em; margin-bottom: 0.1em; }
.front .first { border-top: 0; margin-top: 0; padding-top: 0; }
.front .all { text-align: center; font-weight: bold; border: 1px solid #000; margin: 1.2em 0 0; padding: 0.4em; }
.related { border-top: 1px solid #000; margin: 1.2em 0 0; padding: 0.6em 0 0; }
.related ul { margin: 0; padding: 0 0 0 1.1em; }
.related li { margin: 0 0 0.4em; line-height: 1.35; }
nav .section { display: block; font-size: 1.1em; border-bottom: 2px solid #000; margin: 1.2em 0 0; padding: 0 0 0.2em; }
nav ol ol li { border-bottom: 1px solid #aaa; padding: 0.5em 0; line-height: 1.35; }
`;

const indianTime = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("ml-IN", { ...options, timeZone: "Asia/Kolkata" });
const longDate = indianTime({ dateStyle: "full" });
const shortDate = indianTime({ day: "numeric", month: "long" });
const clock = indianTime({ hour: "numeric", minute: "2-digit" });

/** The start of the article as escaped text, cut between words. */
function excerpt(bodyXhtml: string, length = 220): string {
  const text = bodyXhtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length <= length ? text : `${text.slice(0, length).replace(/\s+\S*$/, "")} …`;
}

const RELATED_SHOWN = 6;

/** The other headlines about the story, with links to the website. */
function relatedList({ related = [] }: NewsArticle): string {
  if (!related.length) return "";
  const items = related
    .slice(0, RELATED_SHOWN)
    .map(({ title, url }) => `<li><a href="${escapeXml(url)}">${escapeXml(title)}</a></li>`);
  return `\n<div class="related"><p class="kicker">ബന്ധപ്പെട്ട വാർത്തകൾ</p>\n<ul>${items.join("\n")}</ul></div>`;
}

/** The masthead, the lead story, and the top stories from every section. */
function frontPage(issue: IssueKey, sections: NewsSection[]): string {
  let number = 0;
  const stories = sections.map(({ name, articles }) => ({
    name,
    articles: articles.map((article) => ({ ...article, file: chapterFile(++number) })),
  }));
  const link = ({ title, file }: NewsArticle & { file: string }) => `<a href="${file}">${escapeXml(title)}</a>`;
  const day = longDate.format(new Date(`${issue.date}T12:00:00Z`));
  const edition = issue.version > 1 ? ` · പതിപ്പ് ${issue.version}` : "";

  // The story with the most related articles leads, or else the first one.
  const lead = stories
    .flatMap(({ articles }) => articles)
    .reduce<(NewsArticle & { file: string }) | undefined>(
      (best, article) => (best && (best.related?.length ?? 0) >= (article.related?.length ?? 0) ? best : article),
      undefined,
    );
  const top = stories.flatMap(({ name, articles }) => {
    const story = articles.find((article) => article !== lead);
    return story ? [`<p class="kicker">${escapeXml(name)}</p>\n<p class="story">${link(story)}</p>`] : [];
  });
  return `<div class="front">
<div class="masthead"><p class="name">പിന്നെ</p><p class="paper">മാതൃഭൂമി വാർത്തകൾ</p></div>
<p class="dateline">${day} · ${number} വാർത്തകൾ${edition}</p>
${lead ? `<p class="kicker first">പ്രധാന വാർത്ത</p>\n<p class="lead">${link(lead)}</p>\n<p>${excerpt(lead.bodyXhtml)}</p>` : ""}
${top.join("\n")}
<p class="all"><a href="${CONTENTS_FILE}">എല്ലാ വാർത്തകളും</a></p>
</div>`;
}

export function buildIssueEpub(issue: IssueKey, sections: NewsSection[], createdAt: Date): Uint8Array {
  const filled = sections.filter(({ articles }) => articles.length);
  return buildBook({
    identifier: `urn:pinne:news:${issueName(issue)}`,
    title: issueTitle(issue),
    author: "Mathrubhumi",
    publisher: "Mathrubhumi",
    language: "ml",
    source: "https://www.mathrubhumi.com/",
    updatedAt: createdAt,
    cover: COVER_PNG,
    frontXhtml: frontPage(issue, filled),
    showContents: true,
    contentsTitle: "ഉള്ളടക്കം",
    endLinks: { next: "അടുത്തത്", contents: "ഉള്ളടക്കം" },
    css: CSS,
    sections: filled.map((section) => ({
      name: section.name,
      chapters: section.articles.map((article, index) => {
        const published = new Date(article.publishedAt);
        return {
          kicker: `${article.topic ?? section.name} · ${index + 1}/${section.articles.length}`,
          title: article.title,
          details: [article.author, `${shortDate.format(published)}, ${clock.format(published)}`].filter(
            (line) => line !== null,
          ),
          url: article.url,
          urlLabel: "വെബ്സൈറ്റിൽ വായിക്കുക",
          bodyXhtml: article.bodyXhtml + relatedList(article),
        };
      }),
    })),
  });
}
