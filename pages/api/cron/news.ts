import type { NextApiRequest, NextApiResponse } from "next";
import { safeEqual } from "@/lib/auth/basic";
import { query } from "@/lib/db/client";
import { logError, logRequest } from "@/lib/log";
import { createDailyIssue } from "@/lib/news/issue";

export const config = { maxDuration: 300 };

/** Vercel calls this once a day, with CRON_SECRET as the bearer token. */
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
    return reply(200, await createDailyIssue(query));
  } catch (error) {
    logError("news", error);
    return reply(500, { error: "The news issue could not be created" });
  }
}
