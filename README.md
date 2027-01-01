# web-geckos

Website for The Geckos. Built with [Astro](https://astro.build), TypeScript and [Tailwind CSS](https://tailwindcss.com).

## Setup

Requires Node (version in `.nvmrc`).

```sh
nvm use
npm install
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server at http://localhost:4321 |
| `npm run build` | Type-check and build the static site to `dist/` |
| `npm run preview` | Serve the built site locally |

## Editing content

- **Shows:** `src/data/shows.ts`. Past shows hide themselves the day after; with none left, the page says "Coming soon".
- **Tagline, bio, email, Instagram, EP details and Spotify link:** `src/data/site.ts`. The Spotify link runs the buttons and player.
- **Photos and logo:** `src/assets/`

## Releases

- **Pull requests** run `CI`, which builds the site and tests the AWS setup.
- **Merging to `main`** runs `Deploy`, which publishes the site. It is skipped until AWS is connected; see [`infra/README.md`](infra/README.md).
- **To undo a release**, revert its pull request on GitHub and merge the revert.
