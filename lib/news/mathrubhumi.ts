import type { SiteRules } from "../extraction/article.ts";

export const SITE = "https://www.mathrubhumi.com";

/** The number of articles is a maximum for each section, 30 in total. */
export const SECTIONS = [
  { name: "കേരളം", feed: `${SITE}/rss/news/kerala`, limit: 14 },
  { name: "ഇന്ത്യ", feed: `${SITE}/rss/news/india`, limit: 8 },
  { name: "ലോകം", feed: `${SITE}/rss/news/world`, limit: 8 },
];

export const RULES: SiteRules = {
  body: "#article-body",
  remove: ".mpp-ad, .to-advertise, .inline-media-placeholder",
};
