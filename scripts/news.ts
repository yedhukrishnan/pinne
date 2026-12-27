// Creates today's news issue now, instead of waiting for the schedule. Needs DATABASE_URL in .env.local.
import { query } from "../lib/db/client.ts";
import { createDailyIssue } from "../lib/news/issue.ts";

const { date, articles, created } = await createDailyIssue(query);
console.log(`${created ? "Created" : "Already there:"} the issue for ${date}, with ${articles} articles.`);
