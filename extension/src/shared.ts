export type Capture = { url: string; title: string; html: string; capturedAt: string };

export type SaveResult = {
  state: "saved" | "problem" | "waiting" | "failed" | "setup";
  message: string;
  /** Captures kept in this browser until the server accepts them. */
  waiting: number;
};

export type SaveMessage = { type: "save"; tabId: number; url: string };

export type Settings = { server: string; token: string };

export async function getSettings(): Promise<Settings | null> {
  const { server, token } = await chrome.storage.local.get(["server", "token"]);
  return typeof server === "string" && typeof token === "string" ? { server, token } : null;
}

export const originPattern = (server: string) => `${new URL(server).protocol}//${new URL(server).hostname}/*`;

export function callServer(settings: Settings, init: RequestInit): Promise<Response> {
  return fetch(`${settings.server}/api/articles`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${settings.token}` },
    credentials: "omit",
    cache: "no-store",
    redirect: "error", // never send the token or a page anywhere else
    signal: AbortSignal.timeout(25_000), // Chrome stops the worker after 30 seconds
  });
}
