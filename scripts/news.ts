// Creates a news issue now, as a new version if today already has one. Needs DATABASE_URL in .env.local.
import { query } from "../lib/db/client.ts";
import { createIssue } from "../lib/news/issue.ts";

const { date, version, articles, created } = await createIssue(query);
if (created) {
  console.log(`Created version ${version} of the issue for ${date}, with ${articles} articles.`);
} else {
  console.error("Another run created this version at the same time. Run it again for a new one.");
  process.exitCode = 1;
}
