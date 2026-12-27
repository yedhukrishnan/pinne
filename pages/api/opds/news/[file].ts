import type { NextApiRequest, NextApiResponse } from "next";
import { query } from "@/lib/db/client";
import { getIssue } from "@/lib/db/news";
import { deviceRoute, notFound } from "@/lib/device-route";
import { buildIssueEpub, issueName, parseIssueName } from "@/lib/news/epub";
import { EPUB_TYPE } from "@/lib/opds/feed";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, async () => {
    const key = parseIssueName(/^(.+)\.epub$/.exec(String(request.query.file))?.[1] ?? "");
    if (!key) return notFound;
    const issue = await getIssue(query, key);
    if (!issue) return notFound;
    return {
      type: EPUB_TYPE,
      body: buildIssueEpub(key, issue.sections, issue.createdAt),
      headers: { "Content-Disposition": `attachment; filename="mathrubhumi-${issueName(key)}.epub"` },
    };
  });
}
