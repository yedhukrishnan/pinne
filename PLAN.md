# Pinne: build plan

**Pinne** (പിന്നെ) is Malayalam for "later" or "and then". Use "Pinne" as the display name everywhere, including the extension and the OPDS catalogue title, and `pinne` for the repository and package.

A private, single-user read-later app. A Chrome extension saves the page I'm viewing, the server turns it into a clean EPUB, and my e-readers download it from an OPDS feed.

## Instructions for agents

- Work through the milestones in order. **Stop at the end of each one**, tell me what to test by hand, and wait for my result.
- Milestone 0 is a compatibility test. Don't build past it until I confirm it works on a real device.
- Ask before adding a service, a major dependency or anything under "Out of scope".
- Use current stable versions, and check the official docs for Next.js, Vercel, Neon and Chrome extensions instead of relying on memory.
- Never commit secrets. Keep `.env.example` up to date.
- If this plan looks wrong, say so before working around it.

## Goal

1. I click the extension on an article.
2. Within a few seconds it says "Saved" or tells me what went wrong.
3. I open the catalogue on my e-reader, download the article and read it.

**The app succeeds if** I use it for two weeks without reminders and at least 9 in 10 saved articles are readable without fixes.

## Devices

| Device | Client | Priority |
|---|---|---|
| Xteink X4 Pro | Built-in OPDS catalogue on stock firmware | Must work |
| Viwoods AiPaper Reader (Android 16) | KOReader | Must work |
| Kobo | KOReader | Should work with the same feed, not tested in v1 |

Known so far: the X4 Pro's catalogue form takes an `https://` URL and an optional account and password. Which login scheme it uses is undocumented. One user reported that Project Gutenberg's feed failed to connect, so the client may be strict. KOReader supports Basic auth, not Digest.

## Scope

**In v1**
- Chrome extension (Manifest V3) with one save action
- Article extraction and EPUB generation
- OPDS 1.2 feed with a separate password per device
- A small library page: list, archive, delete, retry, manage device tokens, export

**Out of scope for v1**
- Paste box, phone sharing, RSS import, newsletters, YouTube transcripts
- Kindle email and native Kobo sync
- A web reader, highlights, tags, search, ranking or recommendations
- Reading progress sync
- Multiple users, sign-up or password reset

## Architecture

```
Chrome extension
   | POST /api/articles  (Bearer token, scope: save)
   v
Next.js on Vercel  ---->  Neon Postgres   (metadata, clean HTML, token hashes)
   |               ---->  Vercel Blob     (captured HTML, images; private)
   |
   | GET /opds...        (Basic auth, scope: read)
   v
X4 Pro / KOReader
```

### Decisions

| Decision | Reason | Alternative rejected |
|---|---|---|
| Next.js and TypeScript on Vercel | Free for personal use, and saving doesn't depend on home power or internet | Rails on a Mac mini |
| Extension sends the page's HTML | Works on logged-in pages and sites that block cloud servers | Server fetches the URL |
| Extraction runs on the server | Extraction can improve and be re-run without re-saving | Extraction in the extension |
| EPUBs are built on request | Saves storage, and formatting fixes reach old articles | Storing every EPUB |
| Single user, permanently | Removes most of the auth code. Others can deploy their own copy | Multi-user accounts |

### Platform limits to design around

- Vercel function request and response bodies are limited to 4.5 MB unless responses are streamed.
- The free Vercel plan includes 1 GB of Blob storage and is for non-commercial use only.
- The function filesystem is not persistent. Don't store data on it.
- Put the Vercel function region and the Neon region close together, for example both in Singapore.

## Repository layout

```
/app          Next.js routes
/lib          extraction, epub, opds, auth, db (no framework code in extraction, epub or opds)
/extension    Chrome extension
/tests        unit tests and saved HTML fixtures
/docs         setup guide and decision log
PLAN.md
```

One repository, with no monorepo tooling.

## Data model

**articles**

| Column | Notes |
|---|---|
| `id` | UUID. Also the EPUB identifier, so it must never change |
| `url`, `normalized_url` | `normalized_url` is unique |
| `title`, `author`, `site_name`, `language`, `published_at` | Nullable, except `title`, which falls back to the URL |
| `content_html` | Sanitized article HTML |
| `word_count` | |
| `raw_blob_key` | Captured HTML, gzipped |
| `status` | `pending`, `ready` or `failed` |
| `error` | Readable reason when `failed` |
| `saved_at`, `updated_at`, `archived_at`, `first_downloaded_at` | |

**device_tokens**

| Column | Notes |
|---|---|
| `id`, `name` | For example "x4pro". The name is the Basic auth username |
| `token_hash` | SHA-256. Enough here because tokens are random, not chosen by a person |
| `scope` | `save` or `read` |
| `created_at`, `last_used_at`, `revoked_at` | |

**URL normalization:** lowercase the host, and remove `utm_*`, `fbclid`, `gclid` and similar tracking parameters. Remove the fragment unless it looks like a route (`#/` or `#!`). Don't use the page's canonical link for matching, because sites often set it wrongly.

**Saving the same URL again** replaces the content, keeps the `id` and clears `archived_at`. If the new extraction fails, keep the old readable content.

## Routes

| Route | Auth | Purpose |
|---|---|---|
| `POST /api/articles` | Bearer, `save` | Save a page |
| `GET /opds` | Basic, `read` | Navigation feed (catalogue root) |
| `GET /opds/unread` | Basic, `read` | Articles that are ready and not archived, newest first |
| `GET /opds/archive` | Basic, `read` | Archived articles |
| `GET /opds/articles/{id}.epub` | Basic, `read` | Download |
| `/` | GitHub login | Library page |
| `/settings` | GitHub login | Device tokens and export |

### Save request

JSON, gzipped by the extension: `url`, `title`, `html`, `capturedAt`.

1. Authenticate, then check both the compressed and decompressed size. Stop decompressing at the limit to block zip bombs.
2. Store the HTML and an article row with status `pending`. **From here the save must never be lost.**
3. Extract and sanitize the article.
4. Set the status to `ready` or `failed`, and return it with the title.

A failed extraction is still a successful save. The extension should say "Saved, but couldn't extract the article".

### OPDS

- OPDS 1.2, which is Atom XML.
- Navigation type: `application/atom+xml;profile=opds-catalog;kind=navigation`
- Acquisition type: `application/atom+xml;profile=opds-catalog;kind=acquisition`
- Download link: `rel="http://opds-spec.org/acquisition"` and `type="application/epub+zip"`
- Use absolute HTTPS URLs, 25 entries per page and `rel="next"` for paging.
- Return 401 with `WWW-Authenticate: Basic realm="Pinne"` when a login is missing or wrong.
- Escape all text, and avoid redirects.
- For EPUBs, send `Content-Length` and a simple ASCII filename, and support `HEAD`.

### EPUB

- EPUB 3, with a `toc.ncx` for older readers.
- The `mimetype` file must come first in the zip and be uncompressed.
- Content must be valid XHTML. Include the title, author, site, saved date and original link at the top.
- Use very little CSS and no embedded fonts, so the device's own settings apply.
- Keep each file under 4 MB, so responses don't need streaming.
- Every generated test file must pass EPUBCheck.

## Extension

- Manifest V3, plain TypeScript, no UI framework.
- Click the toolbar button or press a keyboard shortcut. The badge shows saving, saved, saved with a problem, or failed.
- The options page holds the server URL and token, with a "Test connection" button.
- Permissions: `activeTab`, `scripting`, `storage`, and optional access to the server's address only. Don't request access to all sites.
- Keep the token in `chrome.storage.local`, not `sync`.
- Copy the loaded page, then remove scripts, styles and form fields **before** sending. Pages I'm logged in to may contain private values.
- Resolve relative links and lazy-loaded image addresses such as `data-src`.
- Show a clear message for pages that can't be saved, such as PDFs, `chrome://` pages and the Chrome Web Store.
- On a network failure, keep the capture locally and retry. Show the number waiting.

## Security

- **Block by default.** Every route checks auth in its own handler. Middleware may help, but must not be the only check.
- **Library login:** GitHub sign-in, allowing one numeric GitHub user ID set in an environment variable. Don't match on username, because usernames can change hands.
- **Device tokens:** at least 32 random bytes, shown once, stored as a hash, compared in constant time and revocable. A `save` token can't read, and a `read` token can't save.
- **Blobs** are private and never linked directly.
- **Sanitize** all captured HTML with an allowlist. Never run its scripts.
- **Image downloads (Milestone 4)** make the server request addresses chosen by a web page. Allow only `http` and `https`. Block private, loopback, link-local and metadata addresses. Check the resolved IP address, and check again after each redirect. Set time and size limits.
- **Never log** tokens, auth headers or article content.
- Send `noindex` on every page.

## Milestones

### 0. Prove the devices can connect

Build only `/opds`, `/opds/unread` and one hardcoded EPUB behind Basic auth, with the password in an environment variable. No database. Log the request method, path, user agent, status, and whether an auth header was present, but never its value.

**Done when I confirm:**
- [ ] The X4 Pro connects, lists the article, downloads it and opens it
- [ ] KOReader on the Viwoods does the same
- [ ] A wrong password is refused on both

**If the X4 Pro fails,** use the logs to find where it stopped. Then try one change at a time: the acquisition feed as the root, simpler XML, no paging links, then a secret token in the URL. Record what worked in `/docs`. If nothing works, stop and discuss it with me.

### 1. Save a page from the extension

Database, token auth, `POST /api/articles` and the extension. Create the first tokens with a command-line script.

**Done when:**
- [ ] Saving an article creates a row and a private blob
- [ ] Saving it again updates the same row
- [ ] A save made offline goes through later
- [ ] Bad, revoked and wrong-scope tokens are refused

### 2. Read a real article on the device

Extraction with Mozilla Readability, sanitizing, EPUB generation and the live feed. Text only: replace images with their caption or alt text.

**Done when:**
- [ ] Tests pass on at least 10 saved pages, covering a blog, news, code blocks, tables, lists, footnotes, a very long article, a Malayalam article and a page that isn't an article
- [ ] Every generated EPUB passes EPUBCheck
- [ ] I've read three real articles on the X4 Pro

Malayalam may depend on the device's fonts. Report how it looks before embedding one.

### 3. Library page

GitHub login, article list, archive, delete, retry extraction, token management, and an export of all articles and metadata as a zip. Deleting an article also deletes its blobs. Build the export in the browser or in parts, so it stays within the response limit.

**Done when:**
- [ ] Another GitHub account is refused
- [ ] Failed articles show a reason and can be retried
- [ ] Revoking a token locks out that device at once
- [ ] The export opens and is complete

**Then stop and use it for two weeks.** Write down every annoyance before choosing what comes next.

### 4. Images

Download images after the save response is sent. Resize them for e-ink, convert them to grayscale JPEG and store them privately. A missing image must never make an article fail. If the EPUB exceeds 4 MB, lower the quality, then drop the largest images.

**Done when:**
- [ ] Images show correctly on both devices
- [ ] Tests cover blocked addresses, redirects to blocked addresses and oversized files

## Testing

- **Unit:** URL normalization, extraction, sanitizing, EPUB structure, OPDS XML and token scopes.
- **Integration:** save a page, see it in the feed, then download it.
- **Access:** a test that lists every route and fails if one responds without a login. The sign-in routes are the only exceptions.
- **By hand:** the device checks in each milestone.

## Setup I need to do

The agent should give me exact steps when each is needed:

1. Vercel project (Milestone 0)
2. Neon database and Vercel Blob store (Milestone 1)
3. GitHub OAuth app and my numeric user ID (Milestone 3)

## Open questions

1. Does the X4 Pro send Basic auth straight away, or only after a 401?
2. Does it follow paging links, and how many entries can it handle?
3. How should an article leave the unread feed? v1 uses manual archiving, because a download doesn't mean I've read it.
4. How long should captured HTML be kept? v1 keeps it until the article is deleted. Check storage use after two weeks.
