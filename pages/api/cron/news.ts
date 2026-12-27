import type { NextApiRequest, NextApiResponse } from "next";
import { safeEqual } from "@/lib/auth/basic";
import { query } from "@/lib/db/client";
import { logError, logRequest } from "@/lib/log";
import { createIssue } from "@/lib/news/issue";

export const config = { maxDuration: 300 };

/**
 * Vercel calls this once a day, with CRON_SECRET as the bearer token. It can repeat a
 * run, so scheduled runs create one issue a day. Calling it by hand adds a new version.
 */
export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  const reply = (status: number, body: object, headers = {}) => {
    logRequest(request, status);
    response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
    response.end(JSON.stringify(body));
  };

  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.authorization ?? "", `Bearer ${secret}`)) {
    return reply(401, { error: "Not allowed" }, { "WWW-Authenticate": 'Bearer realm="Pinne"' });
  }
  if (request.method !== "GET") return reply(405, { error: "Method not allowed" }, { Allow: "GET" });
  try {
    const oncePerDay = request.headers["x-vercel-cron-schedule"] !== undefined;
    return reply(200, await createIssue(query, { oncePerDay }));
  } catch (error) {
    logError("news", error);
    return reply(500, { error: "The news issue could not be created" });
  }
}
