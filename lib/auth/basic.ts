import { createHash, timingSafeEqual } from "node:crypto";

export type Credentials = { username: string; password: string };

export function parseBasicAuth(header: string | null): Credentials | null {
  const match = /^Basic +([A-Za-z0-9+/=_-]+) *$/i.exec(header ?? "");
  if (!match) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const colon = decoded.indexOf(":");
  if (colon === -1) return null;
  return { username: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
}

/** Hashing first gives equal lengths, which timingSafeEqual requires. */
export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Refuses everything when the expected login is not configured. */
export function isAuthorized(header: string | null, expected: Partial<Credentials>): boolean {
  if (!expected.username || !expected.password) return false;
  const given = parseBasicAuth(header);
  if (!given) return false;
  const usernameOk = safeEqual(given.username, expected.username);
  const passwordOk = safeEqual(given.password, expected.password);
  return usernameOk && passwordOk;
}
