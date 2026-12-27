import type { NextApiRequest, NextApiResponse } from "next";
import { deviceRoute } from "@/lib/device-route";
import { NAVIGATION_TYPE, navigationFeed } from "@/lib/opds/feed";
import { testArticle } from "@/lib/test-article";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, (origin) => {
    const rootUrl = `${origin}/opds`;
    const updated = testArticle.updatedAt;
    return {
      type: NAVIGATION_TYPE,
      body: navigationFeed(
        { id: "urn:pinne:root", title: "Pinne", updated, selfUrl: rootUrl, rootUrl },
        [
          {
            id: "urn:pinne:unread",
            title: "Unread",
            summary: "Saved articles, newest first",
            updated,
            url: `${origin}/opds/unread`,
          },
          {
            id: "urn:pinne:news",
            title: "News",
            summary: "A new issue every morning",
            updated,
            url: `${origin}/opds/news`,
          },
        ],
      ),
    };
  });
}
