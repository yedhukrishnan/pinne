// Creates, lists and revokes device tokens. Needs DATABASE_URL in .env.local.
import { createToken, revokeToken } from "../lib/auth/tokens.ts";
import { query } from "../lib/db/client.ts";

const [command, name, scope] = process.argv.slice(2);

if (command === "create" && /^[a-z0-9-]{1,40}$/.test(name ?? "") && (scope === "save" || scope === "read")) {
  try {
    const token = await createToken(query, name, scope);
    console.log(`Token for "${name}" (${scope}). It is shown only once:\n\n${token}\n`);
  } catch (error) {
    if ((error as { code?: string }).code !== "23505") throw error;
    console.error(`"${name}" already has an active token. Revoke it first.`);
    process.exitCode = 1;
  }
} else if (command === "revoke" && name) {
  const revoked = await revokeToken(query, name);
  console.log(revoked ? `Revoked "${name}".` : `No active token is called "${name}".`);
  if (!revoked) process.exitCode = 1;
} else if (command === "list") {
  console.table(
    await query(
      "SELECT name, scope, created_at, last_used_at, revoked_at FROM device_tokens ORDER BY created_at",
    ),
  );
} else {
  console.error(`Usage:
  npm run tokens -- create <name> <save|read>   (name: lowercase letters, digits and hyphens)
  npm run tokens -- revoke <name>
  npm run tokens -- list`);
  process.exitCode = 1;
}
