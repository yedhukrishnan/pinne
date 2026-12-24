// Applies new files from /migrations. Runs in every production build on Vercel.
import { readdirSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const { VERCEL_ENV } = process.env;
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (VERCEL_ENV && VERCEL_ENV !== "production") {
  console.log("Not a production build, so no migrations were run.");
} else if (!url) {
  console.error("DATABASE_URL is not set. Connect the Neon database to this project.");
  process.exitCode = 1;
} else {
  const sql = neon(url);
  await sql.query(
    "CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const applied = new Set((await sql.query("SELECT name FROM migrations")).map((row) => row.name));
  const folder = new URL("../migrations/", import.meta.url);
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".sql")).sort()) {
    if (applied.has(name)) continue;
    // Neon runs one statement per query. End each statement with ";" and a line break.
    const statements = readFileSync(new URL(name, folder), "utf8")
      .split(/;\s*(?:\n|$)/)
      .filter((statement) => statement.trim());
    await sql.transaction([
      ...statements.map((statement) => sql.query(statement)),
      sql.query("INSERT INTO migrations (name) VALUES ($1)", [name]),
    ]);
    console.log(`Applied ${name}`);
  }
  console.log("Database is up to date.");
}
