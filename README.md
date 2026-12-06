# Fastify Website

A redesigned home for [Fastify](https://fastify.dev/) — a fast and low overhead
web framework for Node.js. Built with **Astro**, **Tailwind CSS v4**, **MDX**
content collections, and **Pagefind** for static full-text search.

The design language is a dark-first "telemetry" aesthetic built around the one
thing Fastify is known for: **speed**. The signature element is a live
requests-per-second velocity gauge in the hero.

## Stack

- [Astro](https://astro.build) — static site generator
- [Tailwind CSS v4](https://tailwindcss.com) via `@tailwindcss/vite`
- MDX + Astro Content Collections for docs
- [Pagefind](https://pagefind.app) — static, client-side search index
- Variable fonts: Space Grotesk (display), Inter (body), JetBrains Mono (code)

## Commands

| Command                         | Action                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm install`                   | Install dependencies                                                                                                     |
| `npm run dev`                   | Start the dev server at `localhost:4321`                                                                                 |
| `npm run build:website`         | Build to `build/`, optimize production images, and generate the Pagefind search index                                    |
| `npm run preview`               | Preview the production build locally                                                                                     |
| `npm run lint`                  | Lint with [Biome](https://biomejs.dev)                                                                                   |
| `npm run format`                | Format with Biome (`format` to verify)                                                                                   |
| `npm run check`                 | Type-check via [`astro check`](https://docs.astro.build/en/reference/cli-reference/#astro-check) (run by CI on every PR) |
| `npm test`                      | Run unit tests with the Node.js test runner                                                                              |
| `npm run test:update-snapshots` | Run unit tests and rewrite their snapshots (`test/*.snapshot`)                                                           |

> Search only works against a production build (`npm run build:website`), because the
> Pagefind index is generated from the built HTML. In `dev` the search modal
> shows a graceful fallback message.
>
> Production builds optimize imported SVG components with Astro and all supported
> bundled and public image assets with Vite. Source image files are not modified.
>
> Icons come from [Lucide](https://lucide.dev) (`@lucide/astro`). The GitHub
> star count is fetched client-side on page load so it always matches GitHub.
> Internal links respect Astro's `base` via the `withBase` helper in
> [src/lib/href.ts](src/lib/href.ts).

## Project structure

```
src/
  components/     UI: Nav, Footer, Search, VelocityMeter, CodeTabs, BenchBars…
  content/
    docs/         Documentation pages (md/mdx) — grouped by `section`
  data/site.ts    Central data: nav, features, sponsors, team, benchmarks, plugins
  layouts/        BaseLayout (chrome, theme, fonts)
  pages/          Routes: /, /ecosystem, /benchmarks, /organizations, /docs
  styles/         global.css — design tokens + prose styling
```

## Feature parity with the current site

This redesign preserves every user-facing capability of the current
Docusaurus site:

- Marketing homepage (hero, why, core features, quick start, benchmarks,
  ecosystem, team, CTA) with copy-to-clipboard code samples.
- **Ecosystem** page with client-side search + category filtering.
- **Benchmarks** page with animated comparison bars.
- **Organizations & team** page (production users, sponsors, maintainers).
- **Docs** with a sectioned sidebar, prev/next navigation, breadcrumbs, and
  full-text search.
- Dark/light theme toggle (no flash of unstyled theme), responsive nav with a
  mobile menu, keyboard-accessible focus states, reduced-motion support.

### Documentation pipeline

The documentation is **not** stored in this repository — it lives in the
[`fastify/fastify`](https://github.com/fastify/fastify) repo and is fetched at
build time by [`scripts/fetch-docs.mjs`](scripts/fetch-docs.mjs), which runs
as part of `npm run build:website`.

The script:

1. Lists all release tags with `git ls-remote` (no auth, no rate limit).
2. Selects releases exactly like the official `fastify/website` build:
   - the **current (highest) major** → the latest patch of **every minor**
     (e.g. all `5.x`);
   - **each older major** down to `DOCS_MIN_MAJOR` (default `3`) → only its
     **latest** release (e.g. the last `4.x` and the last `3.x`).
3. Downloads each release tarball and extracts only its `docs/` folder.
4. Transforms every Markdown file — strips the repeated centered title,
   rewrites relative `.md` links and resource paths to site URLs, and injects
   `title` / `section` / `order` / `version` frontmatter.
5. Emits versioned content into `src/content/docs/<version>/…`, copies image
   resources into `public/docs/<version>/…`, duplicates the newest release as
   `latest`, and writes `src/data/versions.json`.

The result is browsable, versioned docs (`latest`, `v5.10.x` … `v5.0.x`,
`v4.29.x`, `v3.29.x`) with a version switcher, exactly like the current website.
Fetched content is git-ignored so the source of truth stays in `fastify/fastify`.

**Version-scoped search:** the Pagefind index tags every doc page with its
version. When you search from a docs page, results are filtered to the selected
version only (searching from a `v5.10.x` page returns `v5.10.x` results, never
`v5.9.x` or `v4.x`); elsewhere search defaults to `latest`.

## Carbon Ads

The site shows [Carbon Ads](https://www.carbonads.net/) from the OpenJS
Foundation program using Carbon's JSON API — there is no third-party script.
`src/lib/carbon-ads.ts` fetches, validates, and renders creatives in the
browser, and `src/components/CarbonAd.astro` emits the (initially hidden)
slots. The design follows the [nodejs.org integration](https://github.com/nodejs/nodejs.org/pull/9250).

| Format  | Zone key   | Where                                                                        |
| ------- | ---------- | ---------------------------------------------------------------------------- |
| Top Bar | `CWBI45QW` | Compact card above the docs title, and below `PageHeader` when it gets `ads` |
| Sidebar | `CWBI45QI` | Below "On this page" in docs, only at the `xl` breakpoint and with a TOC     |

A page shows **at most one ad**: on docs, the Sidebar when the page loads at
`xl` with a TOC, otherwise the Top Bar. Resizing never loads a second one.
The homepage, 404 page, docs redirect, Markdown exports, and generated
machine-readable files have no ads. Ads are never fetched at build time, and
each page view makes at most one ad request. If there is no fill or the
request fails, the slot collapses and takes no space.

**Counting is off by default.** Every build sends `ignore=yes` (so Carbon
counts no impressions, views, or clicks) unless it is built with:

```sh
PUBLIC_CARBON_ADS_PRODUCTION=true npm run build:website
```

The variable is inlined into browser JavaScript, so it must be set on the
**build** step. Setting it on the deploy job has no effect. The production
workflow (`deploy-website.yml`) sets it to `true`, and PR previews
(`preview.yml`) pin it to `false`.

The integration stores nothing in the browser: ad requests are sent without
cookies (`credentials: "omit"`), and Carbon's responses set none.

## Deployment

A GitHub Actions workflow ([`.github/workflows/deploy-website.yml`](.github/workflows/deploy-website.yml))
builds and publishes the site to **GitHub Pages** on every push to `main` (and
on manual dispatch). It installs dependencies with npm, fetches the docs, runs
`astro build` + Pagefind, and deploys the `build/` output.

To enable it: in the repository settings, set **Settings → Pages → Build and
deployment → Source** to **GitHub Actions**.

> The site is configured for a **root** deployment (as used by `fastify.dev` via
> a custom domain). If you deploy to a project subpath
> (`https://<user>.github.io/<repo>/`), set Astro's
> [`base`](https://docs.astro.build/en/reference/configuration-reference/#base)
> and add a matching custom domain / `CNAME` accordingly.
