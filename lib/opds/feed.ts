import { escapeXml } from "@/lib/xml";

export const NAVIGATION_TYPE = "application/atom+xml;profile=opds-catalog;kind=navigation";
export const ACQUISITION_TYPE = "application/atom+xml;profile=opds-catalog;kind=acquisition";
export const EPUB_TYPE = "application/epub+zip";

type FeedInfo = { id: string; title: string; updated: Date; selfUrl: string; rootUrl: string };

export type NavigationEntry = {
  id: string;
  title: string;
  summary: string;
  updated: Date;
  url: string;
};

export type ArticleEntry = {
  id: string;
  title: string;
  author?: string;
  summary?: string;
  updated: Date;
  epubUrl: string;
};

function feed(info: FeedInfo, selfType: string, entries: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${escapeXml(info.id)}</id>
  <title>${escapeXml(info.title)}</title>
  <updated>${info.updated.toISOString()}</updated>
  <author><name>Pinne</name></author>
  <link rel="self" href="${escapeXml(info.selfUrl)}" type="${selfType}"/>
  <link rel="start" href="${escapeXml(info.rootUrl)}" type="${NAVIGATION_TYPE}"/>
${entries.join("\n")}
</feed>
`;
}

export function navigationFeed(info: FeedInfo, entries: NavigationEntry[]): string {
  return feed(
    info,
    NAVIGATION_TYPE,
    entries.map(
      (entry) => `  <entry>
    <id>${escapeXml(entry.id)}</id>
    <title>${escapeXml(entry.title)}</title>
    <updated>${entry.updated.toISOString()}</updated>
    <content type="text">${escapeXml(entry.summary)}</content>
    <link rel="subsection" href="${escapeXml(entry.url)}" type="${ACQUISITION_TYPE}"/>
  </entry>`,
    ),
  );
}

export function acquisitionFeed(info: FeedInfo, entries: ArticleEntry[]): string {
  return feed(
    info,
    ACQUISITION_TYPE,
    entries.map((entry) => {
      const author = entry.author
        ? `\n    <author><name>${escapeXml(entry.author)}</name></author>`
        : "";
      const summary = entry.summary
        ? `\n    <summary type="text">${escapeXml(entry.summary)}</summary>`
        : "";
      return `  <entry>
    <id>${escapeXml(entry.id)}</id>
    <title>${escapeXml(entry.title)}</title>
    <updated>${entry.updated.toISOString()}</updated>${author}${summary}
    <link rel="http://opds-spec.org/acquisition" href="${escapeXml(entry.epubUrl)}" type="${EPUB_TYPE}"/>
  </entry>`;
    }),
  );
}
