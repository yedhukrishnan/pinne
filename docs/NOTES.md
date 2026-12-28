# Running notes

Conversations, decisions and findings, newest session last. This file is public: see the rules in `AGENTS.md`.

## Current status

**Milestone 0:** both must-have devices connect, download and open the article. One check has not been confirmed: a wrong password in KOReader on the Viwoods.

**Milestone 1:** deployed. Waiting for the owner to create tokens, load the extension and run the checks against the real server.

**Daily news issue:** built ahead of the rest of Milestone 2. The owner confirmed that the new design looks better, and that `CRON_SECRET` is not set, which is why no issue was made on the morning of 2026-12-28. Waiting for the owner to set it in Vercel and redeploy, and to try the more varied selection.

**Milestone 2:** extraction and EPUB generation exist and are used by the news issue. Still to do: use them for saved articles, serve those in the live feed, replace the shared catalogue login with `read` tokens, and add the planned test pages.

## Open items

- Does an article with missing images count as readable in the 9 in 10 target? If not, images (Milestone 4) should come before the two-week trial. Decide before Milestone 3 ends.
- Images on logged-in pages: the server has no cookies, so some downloads will fail. Is caption or alt text enough? Decide before Milestone 4.
- Malayalam on the X4 Pro: test an embedded font in Milestone 2, or read Malayalam only on the Viwoods? See "Device findings".
- Milestone 2 replaces the shared catalogue login with `read` tokens. They are 43 characters, which is a lot to type on the X4 Pro. Decide how to enter them, or whether shorter ones are acceptable.
- Add PGlite as a test-only package? The SQL has only been checked by hand against a local Postgres 17, so the repository has no automated tests for it.
- The open questions in `PLAN.md`. The first one is answered under "Device findings".

## 2026-12-23: plan review and Milestone 0

### Decided by the owner

- Use a `vercel.app` address for now, not a custom domain.
- The repository is public, so it must contain no sensitive data, including server or login details.
- Keep these notes, and have `AGENTS.md` make every session use them.
- Write commit messages in the Conventional Commits 1.0.0 format, always with a readable body giving more detail. The rules are in `AGENTS.md`.
- Devices available for testing: X4 Pro, Viwoods with KOReader, and a Kindle with KOReader (not in the original plan).

### Proposed, no objection so far

- If re-saving an article fails to extract, keep its status `ready` and record the error separately. Setting `failed` would drop readable content from the feed.
- Ignore a queued capture whose `capturedAt` is older than the version already saved.
- The extension needs the `alarms` permission for retries, and should queue captures in IndexedDB because `chrome.storage.local` has a small quota.
- A secret token in the URL is the last resort for the X4 Pro, because request logs would contain it. It would have to be read-only and revocable.
- Host in Singapore (`sin1`), with Neon there too.

### Technical decisions

- **Device routes are in `pages/api`, with rewrites from `/opds`.** Next.js 16 removes `Content-Length` from App Router route handler responses (`FORBIDDEN_HEADERS` in `next/dist/server/send-response.js`). The plan requires that header. The library page can still use the App Router.
- **Route tests use real HTTP**, because calling handlers directly hid the missing header.
- `skipTrailingSlashRedirect` is on, so `/opds/` works without a redirect.
- Feed links use the host the device requested, so no server URL is configured or committed.
- Request logs include the kind of login (`none`, `basic`, `digest`), never its value.
- `fflate` writes the EPUB zip. It is small and keeps the file order.
- The test article includes a Malayalam word as an early check of device fonts.

### Learned

- Vercel's free plan keeps runtime logs for one hour, so read them right after testing a device.
- Preview deployments may need a Vercel login. Devices must use the production address.
- The deployed catalogue works in a browser with the right login, refuses a wrong password, and keeps `Content-Length` on Vercel.

### Device findings (from the request logs)

- **X4 Pro** (`ESP32 HTTP Client/1.0`): sends Basic auth straight away when a login is saved, without waiting for a 401. It uses only `GET`, never `HEAD`. A request with a wrong login got a 401. It follows the navigation feed to the unread feed and the download, so no fallback was needed.
- **KOReader on the Viwoods** (2026.07.1): also sends Basic auth straight away. It sends `HEAD` before `GET` for feeds, so `HEAD` support matters.
- **Malayalam:** displays properly on the Viwoods. The X4 Pro has no support for Indic scripts. An embedded font might not be enough, because Malayalam also needs the device to shape and join letters.
- Paging and long lists are still untested on both.

## 2026-12-24: Milestone 1

### Decided by the owner

- Blob store in Mumbai instead of Singapore. The functions stay in Singapore, and a save makes only one or two Blob calls.
- Approved packages: `@vercel/blob`, `@neondatabase/serverless` and `esbuild`. `@types/chrome` (types only) was added along with them.

### Technical decisions

- **Migrations** are plain SQL files in `/migrations`. They run in each production build, before the new version goes live, so nobody needs the database address locally to deploy.
- **Save order:** blob first, then the article row. If the row fails, the blob is deleted and the extension tries again.
- **`captured_at`** was added to the data model. A capture that is not newer than the stored one is ignored, which also makes repeated requests harmless. Times in the future are treated as now.
- **Saving again** moves the article to the top (`saved_at` changes) and deletes the replaced blob. A readable article stays `ready`.
- **Every save stays `pending`** until Milestone 2 adds extraction.
- **`GET /api/articles`** was added. It returns 204 for a valid save token and nothing else, for the extension's connection test.
- **Bearer tokens** are found by their hash instead of compared one by one, so response times reveal nothing useful.
- **The catalogue still uses the login from the environment variables** until Milestone 2, so the devices keep working.
- **The extension saves when its popup opens**, so messages also show on pages where it cannot run, such as `chrome://` pages.
- **Captures are stored in IndexedDB before sending**, and removed only after a final answer from the server. Retries run every 5 minutes, at browser start and after a successful save.
- **Removed before sending:** scripts, styles, form fields, iframes, comments, `data-*` attributes and all metadata except descriptive tags such as the author. JSON-LD is also removed because it is a script. Reconsider that if Milestone 2 often misses authors or dates.

### Learned

- Vercel blocks a Blob store for 30 days if the free limits are exceeded (1 GB, and 2,000 advanced operations such as uploads).
- An extension can only skip CORS after the owner grants access to the server's address in the options page.

## 2026-12-27: idea for a daily news EPUB

The owner would like one EPUB a day with the news from mathrubhumi.com, available on the devices. RSS import is out of scope for v1 in `PLAN.md`, so building it needs a scope change.

- The Malayalam and English sites both publish official RSS feeds, with more by section. They contain titles, links and categories, but no article text.
- In one article checked from each site, the text was in the page's HTML, so the Milestone 2 extraction should be able to read it.
- `robots.txt` allows general access to articles. The terms of use limit content to personal, non-commercial use, so keep it behind the login and never commit any of it.
- The X4 Pro can't show Malayalam, so the Malayalam edition would only work on the Viwoods.
- Vercel's free plan runs a scheduled job at most once a day, at some point within the chosen hour (UTC), for up to 300 seconds.
- Suggested: build it after Milestone 2, store text only, and delete old issues automatically.

### Decided by the owner

- Malayalam edition only, 20 to 30 articles, once a day. (Later raised to about 40, see 2026-12-28.)
- Build this now, together with the EPUB generation it needs, before the rest of Milestone 2. This changes the v1 scope in `PLAN.md`, which still lists RSS import as out of scope.

### Technical decisions

- **Sections and limits:** see 2026-12-28 for the current ones, which are in `lib/news/mathrubhumi.ts`. The owner removed Sports and Cinema. The site's main feed was not used because it is mostly features, shopping and videos.
- **Schedule:** 00:00 UTC, so between 5:30 and 6:30 am in India. Vercel does not retry a failed run, so the next issue covers everything since the last one, up to two days. `npm run news` creates an issue by hand.
- **Versions:** the owner asked that running it again keeps the old issue. Each manual run adds a new version of the day's issue, covering at least a day. Scheduled runs create only one issue per Indian date, because Vercel can repeat a run. They are recognized by the `x-vercel-cron-schedule` header.
- The latest 7 days are kept in Postgres, with all their versions. No Blob storage is used.
- **Design:** the owner wanted a nicer layout with a front page. An issue has a cover for the device library, a front page, a contents page with sections, and links to the next article. The lead story is chosen as described under 2026-12-28. The styles are simple and set no fonts, so device settings still apply. EPUBs are built on request, so older issues get design changes when downloaded again.
- **Pages with under 200 characters are skipped**, because they are usually videos, galleries or previews.
- **Fetching is limited** to the news site's own address, without redirects, 4 pages at a time.
- **XHTML is rebuilt from an allowlist** instead of cleaning the original markup, so nothing unexpected gets through and the result is always valid. Links within a page, such as footnotes, lose their link for now. Fix that when saved articles use it.
- **`jsdom` instead of `linkedom`:** `linkedom` had unfixed high-severity warnings about crafted pages, and Pinne parses any page that is saved.
- **`jsdom` is bundled** through `transpilePackages`. Otherwise the job crashed while loading on Vercel, though it worked locally. `jsdom` 27 and later `require()` ESM modules, and the same crash appears locally with `NODE_OPTIONS=--no-experimental-require-module npm start`. Use that to check new packages before deploying. Version 26 avoids the problem but has a known vulnerability.
- Vercel calls its cron jobs a legacy feature that will move to Schedules, which is in beta. No removal date was found.
- News text must not be used as a test fixture, because this repository is public.

## 2026-12-28: more variety in the news issue

The owner found the articles too similar. In that day's issue, 7 of 11 Kerala articles were about one story, because the newest articles were taken as they came. That issue also had only 13 articles, because it covered under 13 hours.

### Decided by the owner

- Add literature, books, technology, education, health, money and travel.
- Include more articles.

### Technical decisions

- **One article per story**, with the other headlines listed at its end as links to the website. The owner was asked whether to have one or two articles for big stories and did not say, so one was chosen.
- **Finding stories** (`lib/news/stories.ts`): articles are compared by the English words in their addresses and the first letters of the Malayalam words in their titles, ignoring a list of common words. An article must be close to the whole story, because comparing with any one member chained unrelated war news together. This is free but not perfect. An AI model was considered and left out, because it needs a paid service.
- **Order:** the stories with the most articles come first, and the biggest one leads the front page.
- **Magazine section:** up to 2 articles from each of the 7 topics, from the last week, because some topics publish only a few times a week. Podcasts and the publisher's book offers are skipped. Related headlines are not shown here, because the matches are too loose.
- **Limits:** Kerala 12, India 8, World 8 and Magazine 14, so 42 at most. Expect fewer: each feed lists only its latest 20 or so articles, and big stories now count once.
- **No repeats between days:** articles used or listed on an earlier day are left out. So every issue can cover at least 24 hours, and unused news up to 48 hours old fills empty places.
