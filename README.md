# Pinne

Pinne (പിന്നെ) is Malayalam for "later" or "and then". It's a private, single-user read-later app: a Chrome extension saves a page, the server turns it into a clean EPUB, and e-readers download it from an OPDS feed.

It's at an early stage. See [PLAN.md](PLAN.md) for the plan and [docs/NOTES.md](docs/NOTES.md) for progress and decisions.

## Run locally

Copy `.env.example` to `.env.local`, fill it in, then:

```sh
npm install
npm run dev
```

The catalogue is at `http://localhost:3000/opds`.

## Device tokens

Put `DATABASE_URL` in `.env.local`, then:

```sh
npm run tokens -- create laptop save
npm run tokens -- list
npm run tokens -- revoke laptop
```

A token is shown only once. Production builds on Vercel create and update the database tables.

## Chrome extension

1. Run `npm run build:extension`.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `extension/dist`.
3. In the extension's options, enter the server address and a `save` token.

Click the toolbar button or press Ctrl+Shift+S (Cmd+Shift+S on a Mac) to save a page.
