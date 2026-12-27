# Instructions for coding agents

Pinne is a private, single-user read-later app. `PLAN.md` is the specification.

## Every session

1. Read `PLAN.md` and `docs/NOTES.md` before doing anything else.
2. Keep `docs/NOTES.md` up to date **as you go**, not only at the end. Record what was discussed, decided, tried and learned, with the reason, plus anything still open. Update "Current status" whenever it changes.
3. Where the notes and `PLAN.md` disagree, the newer decision in the notes wins. Point out the conflict.
4. Work on one milestone at a time. Stop at the end, say what to test by hand, and wait for the result.

## This repository is public

- Never commit secrets, tokens, passwords, usernames for logins, email addresses, the deployed server's address, account or project IDs, or private article content. This includes the notes, tests, fixtures, logs and commit messages.
- Real values belong in `.env.local` or Vercel's environment variables. `.env.example` lists names only.
- In the notes, summarize conversations. Leave out personal details, and write "the server URL" instead of the real one.
- Check `git diff --cached` for the above before every commit.

## Commit messages

Follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>[optional scope][!]: <description>

<body>

[optional footer(s)]
```

- **Type** is required. Use `feat` for a new feature and `fix` for a bug fix. Otherwise use `build`, `chore`, `ci`, `docs`, `perf`, `refactor`, `revert`, `style` or `test`.
- **Scope** is optional: a noun in parentheses naming the part of the code, such as `feat(opds):`. Use `opds`, `epub`, `auth`, `extraction`, `db`, `extension`, `library` or `news` where one fits.
- **Description** follows the colon and one space. Keep it a short summary of the change.
- **Body** is optional in the spec but **required here**. Start it one blank line after the description. In plain language, say what changed and why, with any detail a later reader would need. Use short paragraphs or bullets, wrapped at 72 characters.
- **Footers** are optional and start one blank line after the body, as `Token: value` or `Token #value`. Use `-` instead of spaces in the token, as in `Reviewed-by: Z`.
- **Breaking changes**, with any type, need `!` right before the colon, a `BREAKING CHANGE: <description>` footer in uppercase, or both. If there is only `!`, the description must explain the break.
- **Reverts** use `revert:` with a `Refs:` footer listing the reverted commits.
- If a commit fits more than one type, split it where possible.

House style: lowercase types, and descriptions that start with a lowercase verb in the imperative and have no final full stop.

## Commands

- `npm test`: unit and route tests
- `npm run epubcheck`: validates generated EPUBs (needs Java)
- `npm run news`: creates a news issue, or a new version of today's, in the database set in `.env.local`
- `npm run build:extension`: bundles the extension into `extension/dist`
- `npm run typecheck` and `npm run build`
