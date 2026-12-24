import type { IncomingMessage } from "node:http";

/** Reports the kind of login sent. Never log the header itself. */
function authKind(header: string | undefined): string {
  if (!header) return "none";
  const scheme = /^(basic|digest|bearer) /i.exec(header);
  return scheme ? scheme[1].toLowerCase() : "other";
}

export function logRequest(request: IncomingMessage, status: number): void {
  console.log(
    JSON.stringify({
      method: request.method,
      path: request.url?.split("?")[0],
      userAgent: request.headers["user-agent"] ?? null,
      auth: authKind(request.headers.authorization),
      status,
    }),
  );
}

/** Logs only the kind of error, because messages can contain article data. */
export function logError(step: string, error: unknown): void {
  const { name, code } = error as { name?: string; code?: string };
  console.error(JSON.stringify({ step, error: name ?? "unknown", code: code ?? null }));
}
