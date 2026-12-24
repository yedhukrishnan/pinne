import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import type { NextApiRequest, NextApiResponse } from "next";
import { parseBearer, useToken } from "@/lib/auth/tokens";
import { deleteCapture, storeCapture } from "@/lib/blob";
import { findNewerSave, saveCapture, type SavedArticle } from "@/lib/db/articles";
import { query } from "@/lib/db/client";
import { logError, logRequest } from "@/lib/log";
import { parseSaveRequest, readBody, RequestError, type SaveRequest } from "@/lib/save-request";
import { normalizeUrl } from "@/lib/url";

// The body is gzipped and size-limited, so this route reads it itself.
export const config = { api: { bodyParser: false } };

async function save(page: SaveRequest): Promise<SavedArticle> {
  const normalizedUrl = normalizeUrl(page.url);
  const newer = await findNewerSave(query, normalizedUrl, page.capturedAt);
  if (newer) return newer; // an old capture or a repeated request

  const rawBlobKey = `captures/${randomUUID()}.html.gz`;
  await storeCapture(rawBlobKey, gzipSync(page.html));

  let saved: Awaited<ReturnType<typeof saveCapture>>;
  try {
    saved = await saveCapture(query, {
      id: randomUUID(),
      url: page.url,
      normalizedUrl,
      title: page.title,
      rawBlobKey,
      capturedAt: page.capturedAt,
    });
  } catch (error) {
    await removeBlob(rawBlobKey);
    throw error;
  }

  if (!saved) {
    // A newer capture arrived while this one was being stored.
    await removeBlob(rawBlobKey);
    const current = await findNewerSave(query, normalizedUrl, page.capturedAt);
    if (!current) throw new Error("The article disappeared while saving");
    return current;
  }
  if (saved.replacedBlobKey) await removeBlob(saved.replacedBlobKey);
  return saved.article;
}

/** A leftover blob wastes a little space, but must never make a save fail. */
async function removeBlob(key: string): Promise<void> {
  try {
    await deleteCapture(key);
  } catch (error) {
    logError("delete blob", error);
  }
}

/** POST saves a page. GET only checks the token, for the extension's connection test. */
export default async function handler(request: NextApiRequest, response: NextApiResponse) {
  const reply = (status: number, body?: object) => {
    logRequest(request, status);
    const json = body ? Buffer.from(JSON.stringify(body)) : undefined;
    response.writeHead(status, {
      "Cache-Control": "private, no-store",
      ...(json && { "Content-Type": "application/json", "Content-Length": json.byteLength }),
    });
    response.end(json);
  };

  try {
    const token = parseBearer(request.headers.authorization);
    if (!token || !(await useToken(query, token, "save"))) {
      response.setHeader("WWW-Authenticate", 'Bearer realm="Pinne"');
      return reply(401, { error: "The token is wrong, revoked or not allowed to save" });
    }
    if (request.method === "GET") return reply(204);
    if (request.method !== "POST") {
      response.setHeader("Allow", "GET, POST");
      return reply(405, { error: "Method not allowed" });
    }
    return reply(200, await save(parseSaveRequest(await readBody(request))));
  } catch (error) {
    if (error instanceof RequestError) return reply(error.status, { error: error.message });
    logError("save", error);
    return reply(500, { error: "The server could not save the page" });
  }
}
