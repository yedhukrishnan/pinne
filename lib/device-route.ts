import type { NextApiRequest, NextApiResponse } from "next";
import { isAuthorized } from "@/lib/auth/basic";
import { logError, logRequest } from "@/lib/log";

type Reply = {
  status?: number;
  type: string;
  body: string | Uint8Array;
  headers?: Record<string, string>;
};

/** The address the device used, so every link in a feed stays on the same host. */
function requestOrigin(request: NextApiRequest): string {
  const proto = request.headers["x-forwarded-proto"] ?? "http";
  return `${proto}://${request.headers.host}`;
}

export const notFound: Reply = { status: 404, type: "text/plain; charset=utf-8", body: "Not found\n" };

/**
 * Checks the login, runs the handler, answers GET or HEAD, and logs the request.
 *
 * Device routes live in pages/api because Next.js removes Content-Length from
 * App Router responses, and e-readers may need it.
 */
export async function deviceRoute(
  request: NextApiRequest,
  response: NextApiResponse,
  handler: (origin: string) => Reply | Promise<Reply>,
): Promise<void> {
  const authHeader = request.headers.authorization ?? null;
  const allowed = isAuthorized(authHeader, {
    username: process.env.OPDS_USERNAME,
    password: process.env.OPDS_PASSWORD,
  });

  let reply: Reply;
  if (!allowed) {
    reply = {
      status: 401,
      type: "text/plain; charset=utf-8",
      body: "Login required\n",
      headers: { "WWW-Authenticate": 'Basic realm="Pinne"' },
    };
  } else if (request.method !== "GET" && request.method !== "HEAD") {
    reply = {
      status: 405,
      type: "text/plain; charset=utf-8",
      body: "Method not allowed\n",
      headers: { Allow: "GET, HEAD" },
    };
  } else {
    try {
      reply = await handler(requestOrigin(request));
    } catch (error) {
      logError("catalogue", error);
      reply = { status: 500, type: "text/plain; charset=utf-8", body: "Something went wrong\n" };
    }
  }

  const status = reply.status ?? 200;
  const body = typeof reply.body === "string" ? Buffer.from(reply.body) : reply.body;

  logRequest(request, status);

  response.writeHead(status, {
    "Content-Type": reply.type,
    "Content-Length": body.byteLength,
    "Cache-Control": "private, no-store",
    ...reply.headers,
  });
  response.end(request.method === "HEAD" ? undefined : body);
}
