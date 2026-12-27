import { globSync } from "node:fs";
import { type AddressInfo } from "node:net";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { unzipSync } from "fflate";
import type { NextApiHandler } from "next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import epubRoute from "@/pages/api/opds/articles/[file]";
import rootRoute from "@/pages/api/opds/index";
import unreadRoute from "@/pages/api/opds/unread";
import { testArticle } from "@/lib/test-article";

const authorization = `Basic ${Buffer.from("reader:secret").toString("base64")}`;
const file = `${testArticle.id}.epub`;

let server: Server | undefined;
let log: ReturnType<typeof vi.spyOn>;

/** Serves one route over real HTTP, so headers are tested as a device sees them. */
async function call(
  route: NextApiHandler,
  { method = "GET", query = {}, login = true } = {},
): Promise<Response> {
  const current = createServer((request, response) => {
    void route(Object.assign(request, { query }) as never, response as never);
  });
  server = current;
  await new Promise<void>((resolve) => current.listen(0, "127.0.0.1", resolve));
  const { port } = current.address() as AddressInfo;
  return fetch(`http://127.0.0.1:${port}/opds`, {
    method,
    headers: { connection: "close", ...(login ? { authorization } : {}) },
  });
}

beforeEach(() => {
  vi.stubEnv("OPDS_USERNAME", "reader");
  vi.stubEnv("OPDS_PASSWORD", "secret");
  log = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  server?.close();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("access", () => {
  const files = globSync("pages/**/*.{ts,tsx}");

  it("finds every route", () => {
    expect(files.length).toBeGreaterThanOrEqual(7);
    // App Router routes need their own check here once there are any.
    expect(globSync("app/**/{route,page}.{ts,tsx}")).toEqual([]);
  });

  it.each(files)("%s refuses requests without a login", async (routeFile) => {
    const { default: route } = await import(path.resolve(routeFile));
    for (const method of ["GET", "HEAD", "POST", "DELETE"]) {
      const response = await call(route, { method, query: { file }, login: false });
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toMatch(/^(Basic|Bearer) realm="Pinne"$/);
      server?.close();
    }
  });
});

describe("catalogue", () => {
  it("links the root to the unread feed", async () => {
    expect(await (await call(rootRoute)).text()).toMatch(/href="http:\/\/127\.0\.0\.1:\d+\/opds\/unread"/);
  });

  it("links the unread feed to the EPUB", async () => {
    const xml = await (await call(unreadRoute)).text();
    expect(xml).toContain('rel="http://opds-spec.org/acquisition"');
    expect(xml).toContain(`/opds/articles/${file}"`);
  });

  it("serves the EPUB with its size", async () => {
    const response = await call(epubRoute, { query: { file } });
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(response.headers.get("content-type")).toBe("application/epub+zip");
    expect(response.headers.get("content-length")).toBe(String(bytes.length));
    expect(Object.keys(unzipSync(bytes))).toContain("OEBPS/article-1.xhtml");
  });

  it("answers HEAD with the size and no body", async () => {
    const response = await call(epubRoute, { method: "HEAD", query: { file } });
    expect(Number(response.headers.get("content-length"))).toBeGreaterThan(500);
    expect(await response.text()).toBe("");
  });

  it("returns 404 for an unknown article and 405 for other methods", async () => {
    expect((await call(epubRoute, { query: { file: "missing.epub" } })).status).toBe(404);
    server?.close();
    expect((await call(rootRoute, { method: "POST" })).status).toBe(405);
  });

  it("logs the request without the login", async () => {
    await call(rootRoute);
    const line = String(log.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({ method: "GET", path: "/opds", auth: "basic", status: 200 });
    expect(line).not.toContain(authorization.slice(6));
    expect(line).not.toContain("secret");
  });
});
