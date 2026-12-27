import type { SiteRules } from "../extraction/article.ts";

export const SITE = "https://www.mathrubhumi.com";

/** The number of articles is a maximum for each section, 30 in total. */
export const SECTIONS = [
  { name: "കേരളം", feed: `${SITE}/rss/news/kerala`, limit: 10 },
  { name: "ഇന്ത്യ", feed: `${SITE}/rss/news/india`, limit: 6 },
  { name: "ലോകം", feed: `${SITE}/rss/news/world`, limit: 5 },
  { name: "കായികം", feed: `${SITE}/rss/sports`, limit: 5 },
  { name: "സിനിമ", feed: `${SITE}/rss/movies-music`, limit: 4 },
];

export const RULES: SiteRules = {
  body: "#article-body",
  remove: ".mpp-ad, .to-advertise, .inline-media-placeholder",
};
