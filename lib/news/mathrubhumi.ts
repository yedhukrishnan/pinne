import type { SiteRules } from "../extraction/article.ts";

export const SITE = "https://www.mathrubhumi.com";

/** The number of articles is a maximum for each section. */
export const SECTIONS = [
  { name: "കേരളം", feed: `${SITE}/rss/news/kerala`, limit: 12 },
  { name: "ഇന്ത്യ", feed: `${SITE}/rss/news/india`, limit: 8 },
  { name: "ലോകം", feed: `${SITE}/rss/news/world`, limit: 8 },
];

/** Slower topics, which share one section. The limit is for each topic. */
export const MAGAZINE = {
  name: "മാഗസിൻ",
  limit: 2,
  topics: [
    { name: "സാഹിത്യം", feed: `${SITE}/rss/literature` },
    { name: "പുസ്തകങ്ങൾ", feed: `${SITE}/rss/books` },
    { name: "ടെക്നോളജി", feed: `${SITE}/rss/technology` },
    { name: "വിദ്യാഭ്യാസം", feed: `${SITE}/rss/education` },
    { name: "ആരോഗ്യം", feed: `${SITE}/rss/health` },
    { name: "ധനകാര്യം", feed: `${SITE}/rss/money` },
    { name: "യാത്ര", feed: `${SITE}/rss/travel` },
  ],
};

/** Podcast pages, and the publisher's own book offers. */
export const isUnwanted = (url: string) => /\/podcast\/|book.*-(offers?|discount|sale)-/.test(url);

export const RULES: SiteRules = {
  body: "#article-body",
  remove: ".mpp-ad, .to-advertise, .inline-media-placeholder",
};
