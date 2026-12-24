import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Query } from "../db/client.ts";

export type Scope = "save" | "read";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Returns the only copy of the token. The database keeps just its hash. */
export async function createToken(query: Query, name: string, scope: Scope): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await query("INSERT INTO device_tokens (id, name, token_hash, scope) VALUES ($1, $2, $3, $4)", [
    randomUUID(),
    name,
    hashToken(token),
    scope,
  ]);
  return token;
}

/** Returns false if there is no active token with this name. */
export async function revokeToken(query: Query, name: string): Promise<boolean> {
  const rows = await query(
    "UPDATE device_tokens SET revoked_at = now() WHERE name = $1 AND revoked_at IS NULL RETURNING id",
    [name],
  );
  return rows.length > 0;
}

export function parseBearer(header: string | undefined): string | null {
  return /^Bearer +([A-Za-z0-9_-]{43}) *$/i.exec(header ?? "")?.[1] ?? null;
}

/**
 * Finds the token by its hash, so the secret itself is never compared and
 * response times reveal nothing useful about it.
 */
export async function useToken(query: Query, token: string, scope: Scope): Promise<boolean> {
  const rows = await query(
    `UPDATE device_tokens SET last_used_at = now()
     WHERE token_hash = $1 AND scope = $2 AND revoked_at IS NULL
     RETURNING id`,
    [hashToken(token), scope],
  );
  return rows.length > 0;
}
