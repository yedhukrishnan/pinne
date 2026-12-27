import type { NextApiRequest, NextApiResponse } from "next";
import { query } from "@/lib/db/client";
import { listIssues } from "@/lib/db/news";
import { deviceRoute } from "@/lib/device-route";
import { issueName, issueTitle } from "@/lib/news/epub";
import { ACQUISITION_TYPE, acquisitionFeed } from "@/lib/opds/feed";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, async (origin) => {
    const issues = await listIssues(query);
    return {
      type: ACQUISITION_TYPE,
      body: acquisitionFeed(
        {
          id: "urn:pinne:news",
          title: "News",
          updated: issues[0]?.createdAt ?? new Date(0),
          selfUrl: `${origin}/opds/news`,
          rootUrl: `${origin}/opds`,
        },
        issues.map((issue) => ({
          id: `urn:pinne:news:${issueName(issue)}`,
          title: issueTitle(issue),
          author: "Mathrubhumi",
          summary: `${issue.articles} articles`,
          updated: issue.createdAt,
          epubUrl: `${origin}/opds/news/${issueName(issue)}.epub`,
        })),
      ),
    };
  });
}
