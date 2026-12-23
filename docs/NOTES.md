# Running notes

Conversations, decisions and findings, newest session last. This file is public: see the rules in `AGENTS.md`.

## Current status

**Milestone 0:** the X4 Pro and KOReader on the Viwoods both connect, download and open the article. One check is left: a wrong password in KOReader on the Viwoods. Next is Milestone 1, starting with the Neon and Vercel Blob setup.

## Open items

- Does an article with missing images count as readable in the 9 in 10 target? If not, images (Milestone 4) should come before the two-week trial. Decide before Milestone 3 ends.
- Images on logged-in pages: the server has no cookies, so some downloads will fail. Is caption or alt text enough? Decide before Milestone 4.
- Malayalam on the X4 Pro: test an embedded font in Milestone 2, or read Malayalam only on the Viwoods? See "Device findings".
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
