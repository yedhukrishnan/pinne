import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MAX_COMPRESSED_BYTES, MAX_DECOMPRESSED_BYTES } from "@/lib/save-request";

const mocks = vi.hoisted(() => ({
  useToken: vi.fn(),
  findNewerSave: vi.fn(),
  saveCapture: vi.fn(),
  storeCapture: vi.fn(),
  deleteCapture: vi.fn(),
}));
vi.mock("@/lib/auth/tokens", async (original) => ({
  ...(await original<object>()),
  useToken: mocks.useToken,
}));
vi.mock("@/lib/db/articles", () => mocks);
vi.mock("@/lib/blob", () => mocks);

import handler from "@/pages/api/articles";

const token = "t".repeat(43);
const article = { id: "1", title: "Title", status: "pending" };
const page = {
  url: "https://example.com/post?utm_source=x",
  title: " A\n title ",
  html: "<p>Private text</p>",
  capturedAt: "2026-12-24T00:00:00.000Z",
};

let server: Server;
let output: string[];

async function send(
  body: unknown = page,
  { method = "POST", authorization = `Bearer ${token}` } = {},
): Promise<Response> {
  const { port } = server.address() as AddressInfo;
  const raw = Buffer.isBuffer(body) ? body : gzipSync(JSON.stringify(body));
  return fetch(`http://127.0.0.1:${port}/api/articles`, {
    method,
    headers: { authorization, connection: "close" },
    body: method === "GET" ? undefined : new Uint8Array(raw),
  });
}

beforeEach(async () => {
  vi.resetAllMocks();
  mocks.useToken.mockResolvedValue(true);
  mocks.findNewerSave.mockResolvedValue(null);
  mocks.saveCapture.mockResolvedValue({ article, replacedBlobKey: null });
  output = [];
  const record = (line: unknown) => void output.push(String(line));
  vi.spyOn(console, "log").mockImplementation(record);
  vi.spyOn(console, "error").mockImplementation(record);
  server = createServer((request, response) => {
    void handler(request as never, response as never);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});
afterEach(() => void server.close());

it("stores the HTML first, then the article", async () => {
  const response = await send();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(article);

  const [key, gzipped] = mocks.storeCapture.mock.calls[0];
  expect(gunzipSync(gzipped).toString()).toBe(page.html);
  expect(mocks.saveCapture.mock.calls[0][1]).toMatchObject({
    url: page.url,
    normalizedUrl: "https://example.com/post",
    title: "A title",
    rawBlobKey: key,
  });
  expect(mocks.storeCapture.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.saveCapture.mock.invocationCallOrder[0],
  );
});

it("refuses a missing, malformed or rejected token before storing anything", async () => {
  expect((await send(page, { authorization: "" })).status).toBe(401);
  expect((await send(page, { authorization: "Bearer short" })).status).toBe(401);
  expect(mocks.useToken).not.toHaveBeenCalled();
  mocks.useToken.mockResolvedValue(false);
  expect((await send()).status).toBe(401);
  expect(mocks.useToken.mock.calls[0][2]).toBe("save");
  expect(mocks.storeCapture).not.toHaveBeenCalled();
});

it("answers the connection test", async () => {
  expect((await send(null, { method: "GET" })).status).toBe(204);
  expect((await send(page, { method: "DELETE" })).status).toBe(405);
});

it("does not store an old or repeated capture", async () => {
  mocks.findNewerSave.mockResolvedValue(article);
  expect((await send()).status).toBe(200);
  expect(mocks.storeCapture).not.toHaveBeenCalled();
});

it("removes the replaced blob, and still succeeds if that fails", async () => {
  mocks.saveCapture.mockResolvedValue({ article, replacedBlobKey: "captures/old" });
  mocks.deleteCapture.mockRejectedValue(new Error("no"));
  expect((await send()).status).toBe(200);
  expect(mocks.deleteCapture).toHaveBeenCalledWith("captures/old");
});

it("cleans up and reports a database failure", async () => {
  mocks.saveCapture.mockRejectedValue(new Error("Private text"));
  expect((await send()).status).toBe(500);
  expect(mocks.deleteCapture).toHaveBeenCalledWith(mocks.storeCapture.mock.calls[0][0]);
});

it("limits a capture time in the future to now", async () => {
  await send({ ...page, capturedAt: "2999-01-01T00:00:00Z" });
  expect(mocks.saveCapture.mock.calls[0][1].capturedAt.getTime()).toBeLessThanOrEqual(Date.now());
});

it.each([
  ["text that is not gzip", Buffer.from("hello"), 400],
  ["invalid JSON", gzipSync("{"), 400],
  ["null", null, 400],
  ["a file address", { ...page, url: "file:///etc/passwd" }, 400],
  ["an empty page", { ...page, html: " " }, 400],
  ["no capture time", { ...page, capturedAt: undefined }, 400],
  ["a zip bomb", gzipSync(Buffer.alloc(MAX_DECOMPRESSED_BYTES + 1)), 413],
  ["a large body", Buffer.alloc(MAX_COMPRESSED_BYTES + 1), 413],
])("refuses %s", async (_name, body, status) => {
  expect((await send(body)).status).toBe(status);
  expect(mocks.storeCapture).not.toHaveBeenCalled();
});

it("never logs the token or the page", async () => {
  await send();
  mocks.saveCapture.mockRejectedValue(new Error("Private text"));
  await send();
  const text = output.join("\n");
  expect(text).toContain('"status":500');
  for (const secret of [token, "Private text", "example.com"]) expect(text).not.toContain(secret);
});
