import type { NextApiRequest, NextApiResponse } from "next";
import { deviceRoute } from "@/lib/device-route";
import { ACQUISITION_TYPE, acquisitionFeed } from "@/lib/opds/feed";
import { testArticle } from "@/lib/test-article";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, (origin) => ({
    type: ACQUISITION_TYPE,
    body: acquisitionFeed(
      {
        id: "urn:pinne:unread",
        title: "Unread",
        updated: testArticle.updatedAt,
        selfUrl: `${origin}/opds/unread`,
        rootUrl: `${origin}/opds`,
      },
      [
        {
          id: `urn:uuid:${testArticle.id}`,
          title: testArticle.title,
          author: testArticle.author,
          summary: testArticle.siteName,
          updated: testArticle.updatedAt,
          epubUrl: `${origin}/opds/articles/${testArticle.id}.epub`,
        },
      ],
    ),
  }));
}
