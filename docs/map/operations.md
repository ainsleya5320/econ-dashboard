# Scripts and automation

Back to the [master map](../../CLAUDE.md).

## Projects
- [package.json](../../package.json): npm scripts (dev, build, preview) and dependencies (React, Recharts, Plotly, Anthropic SDK, xlsx)
- [scripts/refresh-damodaran.mjs](../../scripts/refresh-damodaran.mjs): rebuilds src/lib/damodaran.json and src/lib/damodaranIndustries.json from Damodaran's yearly spreadsheets
- [scripts/refresh-seeds.mjs](../../scripts/refresh-seeds.mjs): rebuilds data/seeds/ (BLS metro catalog, IMF DataMapper, the Market Map's annual Census and Realtor.com data, the Historical tab's long-run history, Stocks → Sin & Folly) and data/options/cboe-put-call.json (Options → Market put/call history)
- [scripts/ritter-ipos.py](../../scripts/ritter-ipos.py): rebuilds data/folly/ritter-ipos.json from Jay Ritter's IPO statistics PDF (Table 9; needs pypdf)
- [scripts/special-digest.mjs](../../scripts/special-digest.mjs): builds and scores the special-situations feed, emails new ideas through Resend
- [scripts/artifact/](../../scripts/artifact): builds a frozen, phone-readable copy of the whole dashboard for a private claude.ai artifact. record-proxy.mjs + crawl.mjs record what each view requests; build.mjs asks the running server for every answer, packs them into data files, builds the client with no keys, inlines shim.js (answers the page's /api requests from the packed files, turns `?view=` links into in-place moves, labels the page a snapshot) and scans the result for every .env value; serve-test.mjs + sweep.mjs load the result the way an artifact is served and report what each view lacked. Watchlist, research-database tracker pages, News Desk, chat and the personal-use feeds (closed-end funds, exchange GPU futures, FINRA tape and volume, the AI credit basket) are left out unless ARTIFACT_INCLUDE names them. Output and recordings stay in C:/tmp/econ-artifact, never in the repo
- [tests/](../../tests): node:test unit tests for local market, metro, options, property and stock-research code, the special-situations reorg stages (reorgStages.test.js) and the Gurus tab's feed (guruTracker.test.js)

## State
- [state/](../../state): digest memory, what has been sent (gitignored; kept in the Actions cache)
- [special-digest-preview.html](../../special-digest-preview.html): `--dry-run` output (gitignored)
- [.env.example](../../.env.example): the key names to copy into `.env`

## Skills
- `npm install`: required before anything else
- `npm run dev`: the app and its API on port 5180
- `node --test tests/*.test.js`: run the unit tests (after npm install; they import xlsx)
- `node scripts/refresh-damodaran.mjs`: once a year, in January
- `node scripts/refresh-seeds.mjs [bls|imf|market-map|long-run|sin|folly|putcall]`: after the releases its header lists, then commit data/seeds/ (putcall: data/options/)
- `python -I scripts/ritter-ipos.py`: each January, when Ritter updates his IPO statistics
- `node scripts/special-digest.mjs --dry-run`: build and score the digest without sending
- Artifact snapshot, with the dashboard running on 5180: `node scripts/artifact/record-proxy.mjs` (leave running), `node scripts/artifact/crawl.mjs`, stop the proxy, then `node scripts/artifact/build.mjs`; upload the files listed in C:/tmp/econ-artifact/publish-1.json, then publish-2.json as a second version of the same artifact. A recording is only needed again when views or their requests change. With `ARTIFACT_INCLUDE=personal,licensed` the build also holds the watchlist, Gurus (every manager page), closed-end funds (every fund page) and the other personal-use feeds, and gives the page a stand-in FMP key: run `node scripts/artifact/serve-test.mjs` and `node scripts/artifact/sweep.mjs --explore` (it opens each watchlist name's stock page and presses each control once), then build again; repeat until the sweep reports no FMP requests left. The lists it keeps (C:/tmp/econ-artifact/rec/fmp.txt, api-extra.txt) name the watchlist and stay out of the repo. Map outlines the page fetches from a CDN are held in data/ext, because an artifact may not fetch them

## Memory
- [README.md](../../README.md): quick start and data sources
- The header comment of scripts/special-digest.mjs lists its environment variables

## Routines
- [.github/workflows/special-digest.yml](../../.github/workflows/special-digest.yml): weekdays 14:30 UTC, runs the digest (secrets FMP_KEY, RESEND_API_KEY, DIGEST_TO_EMAIL); upstream repo only; never commits

## Not here
- The scoring the digest uses: [server data modules](server.md) (server/specialScore.js)
- The SFC rebuild command: [SFC model](sfc.md)
- The archive the digest caches: [data snapshots](data.md)
