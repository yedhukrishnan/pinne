import type { NextApiRequest, NextApiResponse } from "next";
import { deviceRoute, notFound } from "@/lib/device-route";
import { buildEpub } from "@/lib/epub/build";
import { EPUB_TYPE } from "@/lib/opds/feed";
import { testArticle } from "@/lib/test-article";

export default function handler(request: NextApiRequest, response: NextApiResponse) {
  return deviceRoute(request, response, () => {
    if (request.query.file !== `${testArticle.id}.epub`) return notFound;
    return {
      type: EPUB_TYPE,
      body: buildEpub(testArticle),
      headers: { "Content-Disposition": 'attachment; filename="pinne-test.epub"' },
    };
  });
}
