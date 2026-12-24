import { gunzipSync } from "node:zlib";

/** Vercel refuses request bodies over 4.5 MB. */
export const MAX_COMPRESSED_BYTES = 4_000_000;
export const MAX_DECOMPRESSED_BYTES = 30_000_000;

export type SaveRequest = { url: string; title: string; html: string; capturedAt: Date };

export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const tooLarge = () => new RequestError(413, "This page is too large to save");

export async function readBody(stream: AsyncIterable<Buffer>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_COMPRESSED_BYTES) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function decompress(body: Buffer): Buffer {
  try {
    // Stops at the limit, so a zip bomb cannot fill the memory.
    return gunzipSync(body, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw tooLarge();
    throw new RequestError(400, "The request is not valid gzip");
  }
}

export function parseSaveRequest(body: Buffer): SaveRequest {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(decompress(body).toString("utf8")) ?? {};
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, "The request is not valid JSON");
  }

  const { url, title, html, capturedAt } = data;
  if (typeof url !== "string" || url.length > 8000 || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
    throw new RequestError(400, "The page has no valid web address");
  }
  if (typeof html !== "string" || !html.trim()) {
    throw new RequestError(400, "The page is empty");
  }
  const captured = new Date(typeof capturedAt === "string" ? capturedAt : NaN);
  if (Number.isNaN(captured.getTime())) {
    throw new RequestError(400, "The capture time is missing or invalid");
  }
  // Postgres text cannot hold NUL or broken Unicode.
  const cleanTitle = (typeof title === "string" ? title : "")
    .replaceAll("\0", "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500)
    .toWellFormed();
  return {
    url: new URL(url).href,
    title: cleanTitle || url,
    html,
    // A computer clock set in the future must not block later saves.
    capturedAt: new Date(Math.min(captured.getTime(), Date.now())),
  };
}
