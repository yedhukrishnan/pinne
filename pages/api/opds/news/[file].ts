import type { NextApiRequest, NextApiResponse } from "next";
import { query } from "@/lib/db/client";
import { getIssue } from "@/lib/db/news";
import { deviceRoute, notFound } from "@/lib/device-route";
import { buildIssueEpub } from "@/lib/news/epub";
import { EPUB_TYPE } from "@/lib/opds/feed";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, async () => {
    const date = /^(\d{4}-\d{2}-\d{2})\.epub$/.exec(String(request.query.file))?.[1];
    if (!date || Number.isNaN(Date.parse(date))) return notFound;
    const issue = await getIssue(query, date);
    if (!issue) return notFound;
    return {
      type: EPUB_TYPE,
      body: buildIssueEpub(date, issue.sections, issue.createdAt),
      headers: { "Content-Disposition": `attachment; filename="mathrubhumi-${date}.epub"` },
    };
  });
}
