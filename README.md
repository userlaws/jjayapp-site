# jjayapp-site

Marketing/info site for **JJAY Campus Companion** — [jjayapp.com](https://jjayapp.com). Static
[Astro](https://astro.build) site, deployed on Vercel. No client JS, no analytics, no frameworks.

## Run locally

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # static output in dist/
npm run preview    # serve dist/ locally
```

## Adding a changelog entry

After shipping, run one command from this repo:

```bash
npm run new:ota                      # after an `eas update`
npm run new:release -- "Title here"  # after an App Store build
```

The script pre-fills everything it can discover: the app version from
`../JJay-app/app.config.js`, the app repo's current commit sha, and — for OTA entries — the
latest published update group id and message from EAS (`eas update:list`, read-only; needs the
eas-cli login you already have). You only write the release notes. Then:

```bash
git add -A && git commit -m "Changelog: <title>" && git push
```

Vercel rebuilds on every push — the entry is live in about a minute. If the app repo lives
somewhere else, set `APP_REPO=/path/to/app`; the EAS branch defaults to `production`
(override with `EAS_BRANCH`).

### By hand

Releases live in `src/content/changelog/`, one markdown file per release. Copy an existing file,
rename it (`YYYY-MM-DD-short-slug.md` — the filename becomes the entry's URL anchor on
`/changelog`), and edit the frontmatter:

| Field         | Required | Meaning                                                              |
| ------------- | -------- | -------------------------------------------------------------------- |
| `version`     | yes      | App version string, e.g. `"1.0.6"`                                   |
| `date`        | yes      | `YYYY-MM-DD`, or `YYYY-MM` if the exact day is unknown               |
| `type`        | yes      | `"binary"` (App Store build) or `"ota"` (EAS over-the-air update)    |
| `updateGroup` | no       | EAS update group id (OTA releases only)                              |
| `commit`      | no       | Short git sha the release was built from                             |
| `title`       | yes      | Headline shown on the changelog page                                 |

The body is the release notes. Write them in user-facing language — commit shas, update group
ids, and internal names belong in frontmatter only, never in the body. Entries are sorted
newest-first by `date`.

## Numbers

The homepage "By the numbers" band and `/numbers` read `/api/stats`, which calls the
`public_stats()` function in Supabase (aggregate counts only) and caches the answer for an hour.
It needs `SUPABASE_ANON_KEY` in Vercel, the same key the share pages use; without it, or before
the JJay-app migration that adds `public_stats()` is applied, the pages show the snapshot in
`src/data/stats.json`.

Store numbers aren't available to the site, so `src/data/stats.json` → `store` and `monthly` are
copied by hand:

- **App Store**: App Store Connect → JJAY → Analytics → Metrics, range Apr 1 → today, Months.
  First-Time Downloads, Impressions, Product Page Views.
- **Sign-ups per month**: `select to_char(date_trunc('month', created_at), 'YYYY-MM'), count(*) from auth.users group by 1 order by 1;`
  (read-only, via `npx --yes supabase@3 db query --remote --read-only`).
- Bump `store.asOf` and `asOf`, rebuild, deploy.

## Screenshots

The home page uses two kinds of app imagery:

- `public/screenshots/today.png` — a real capture of the Today tab from the iOS Simulator
  (portrait PNG, 644×1400, downscaled with `sips -Z 1400`), shown inside the hero phone frame.
  Replace the file and rebuild; if it's missing the hero falls back to a neutral skeleton.
  The other captures in that folder (`classes.png`, `campus.png`, `professors.png`) are kept
  for reuse but aren't currently shown.
- `src/assets/showcase/{today,classes,events,campus}.png` — the App Store-style
  promotional posters (852×1846) shown in the "Straight from the app" shelf. They go
  through Astro's `<Image>` component, which emits sized WebP variants at build time,
  so drop in a replacement PNG with the same name and rebuild.
  `profile.png` is kept in that folder but is not shown: its screen is generic app
  chrome (sign-in, appearance, notifications) with none of the John Jay-specific
  wording that makes the other four worth indexing. Flip `poster` to `true` on the
  profile entry in `src/components/home/features.ts` and add the import back to
  `FeatureShowcase.astro` to restore it.

## `assetlinks.json` (Android App Links)

`public/.well-known/assetlinks.json` lets the Android app open `https://jjayapp.com/auth/*` links.
It lists the SHA-256 fingerprints of every Play **app signing** key, in this order: the current
classical key, the current post-quantum key, and the previous key (first used Dec 8, 2026).

They come from Play Console → App signing → **Copy all certificate fingerprints**. Don't use the
"Digital Asset Links JSON" snippet on that page: on Dec 12, 2026 it listed only the previous key.
If the signing key changes again, add the new fingerprint and keep the old ones.

The iOS counterpart, `public/.well-known/apple-app-site-association`, is real and live (team
`59W2RJLQCM`, bundle `com.jjay.campus`, paths `/auth/*`). `vercel.json` forces its
`Content-Type: application/json` since the file has no extension.

## DNS (read before touching anything)

The domain's DNS **stays at Squarespace**. Point it at Vercel by editing individual records only:

| Record | Host  | Value                  |
| ------ | ----- | ---------------------- |
| `A`    | `@`   | `76.76.21.21`          |
| `CNAME`| `www` | `cname.vercel-dns.com` |

**Never change the nameservers, and never delete any `MX` or `TXT` record.** The apex `MX` and
the `send` subdomain records are Resend mail delivery/receiving — removing them breaks the app's
email (verification codes, password resets).
