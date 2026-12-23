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
