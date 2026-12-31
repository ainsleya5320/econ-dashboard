# Data snapshots

Back to the [master map](../../CLAUDE.md).

## Projects
- [vite.config.js](../../vite.config.js): writes and reads most root archives (one `*_FILE` constant each)
- [server/](../../server): the feed modules that own the rest (named per file below)

## State
- `magic-formula.json` at the root: the Magic Formula's universe, each company's quarterly fundamentals (FMP) and the dates names entered the top 50; a gitignored cache, rebuilt from FMP in about half an hour if deleted
- `ideas-onepagers.json` and `ideas-usage.json` at the root: Claude's one-pager memos for the Ideas page (one per idea, with sources and cost) and their daily spend; gitignored. Deleting the memos means paying to rewrite them
- `treasury-bonds.json` at the root: about 300 business days of FedInvest end-of-day prices per Treasury CUSIP, plus the auction results; a gitignored cache, back-filled 25 days on first run
- `finra-treasury.json` at the root: FINRA TRACE Treasury daily aggregates since 2023-12-14; gitignored (FINRA data is for personal use: never commit it or bake it into the Netlify fork)
- `corporate-bonds.json` and `corporate-watchlist.json` at the root: finra.org corporate bond snapshots (30 days), most-active lists, watchlist issuers' bonds and spread history, and the issuer watchlist; gitignored, personal use only under finra.org's Fixed Income Data User Agreement: never commit or bake
- [rankings-history.json](../../rankings-history.json): OpenRouter token rankings, daily archive: one row per date, model and variant, each a trailing-7-day total (largest file, ~37 MB; how it is merged and read is in [server/orRankings.js](../../server/orRankings.js))
- [hf-rankings-history.json](../../hf-rankings-history.json): Hugging Face top models by downloads, daily archive
- [vercel-ai.json](../../vercel-ai.json): Vercel AI Gateway token and spend shares by model and lab
- [sdk-downloads.json](../../sdk-downloads.json): PyPI and npm AI SDK downloads, daily snapshots
- [usage-signals-history.json](../../usage-signals-history.json): Stack Overflow, GitHub stars, Cloudflare Radar AI signals, daily
- [usage-signals-so-monthly.json](../../usage-signals-so-monthly.json): Stack Overflow monthly tag counts backfill
- [ai-prices.json](../../ai-prices.json): token and GPU price snapshots (also read by server/gpuEconomics.js)
- [data/ai/gpu-hyperscalers-daily.json](../../data/ai/gpu-hyperscalers-daily.json): daily AWS/Azure per-GPU summary (server/gpuHyperscalers.js)
- [data/ai/gpu-availability-daily.json](../../data/ai/gpu-availability-daily.json): daily Shadeform launchable share and list prices per GPU (server/gpuMarketData.js)
- `gpu-futures.json`, `gpu-hyperscalers.json`, `gpu-market-data.json` at the root are gitignored caches; gpu-futures.json is the only copy of CME settlement history and must never be committed
- [data/ai/nebius-spot-daily.json](../../data/ai/nebius-spot-daily.json): Nebius spot price archive, one row per market per day, with the fixed prices that applied before market pricing (server/nebiusSpot.js rebuilds the last 30 days each refresh)
- [ai-pulse-archive.json](../../ai-pulse-archive.json): Artificial Analysis daily history (server/aiPulse.js)
- [gpu-rentals.json](../../gpu-rentals.json): GPU rental spot prices, daily (server/aiPulse.js)
- [ornn-data.json](../../ornn-data.json): Ornn GPU rental indices and per-lab token price index
- [semi-h100-index.json](../../semi-h100-index.json): SemiAnalysis 1-year contract GPU prices
- [memory-prices.json](../../memory-prices.json): TrendForce spot prices (DRAM chips and modules, graphics DRAM, and from 2026-11-21 NAND flash, TLC wafers and memory cards), one snapshot a day with that day's contract tables under `contracts`; append-only
- [hyperscaler-capex.json](../../hyperscaler-capex.json): quarterly hyperscaler capex from FMP
- [sp500-data.json](../../sp500-data.json): S&P 500 screener profiles and metrics (FMP)
- [sp500-people.json](../../sp500-people.json): per-company headcount, revenue and profit, the people screener (server/peopleScreener.js)
- [ms-fair-value.json](../../ms-fair-value.json): Morningstar market price-to-fair-value history
- [fs-markets.json](../../fs-markets.json): FutureSearch prediction-market positions and S&P valuations
- [debt-market-fmp.json](../../debt-market-fmp.json): annual FMP ratios for the ~30 large-cap debt basket
- [special-archive.json](../../special-archive.json): parsed merger and tender filings, Form 4 insider buys, caps (server/specialSituations.js)
- [bk-official.json](../../bk-official.json): U.S. Courts F-2 quarterly filings by district (server/bankruptcy.js)
- [bk-filings.json](../../bk-filings.json): daily CM/ECF petition counts and named Chapter 11 debtors (server/bankruptcy.js)
- [warn-ca.json](../../warn-ca.json): California WARN layoff notices (server/municipalities.js)
- [warn-tx.json](../../warn-tx.json): Texas WARN layoff notices (server/municipalities.js)
- [warn-wa.json](../../warn-wa.json): Washington WARN layoff notices (server/municipalities.js)
- [kastle.json](../../kastle.json): Kastle 10-city office occupancy, weekly, append-only (server/realEstateFeeds.js)
- [re-composite.json](../../re-composite.json): daily 0-100 real-estate fair-value composite, append-only (server/realEstateFeeds.js)
- [tensions-history.json](../../tensions-history.json): each Tensions check's status and gap, one row per day the board builds (server/tensions/index.js)
- [data/ai/](../../data/ai): hand-kept tables: gpu-econ.json (GPU cost lines), intelligence-mw.json (model map, chip power and assumptions for the intelligence-per-megawatt index), token-estimates.json, token-spot.json (vendor specs), and three that both AI Economy and the Tensions checks read: ai-debt.json (named AI financings and SemiAnalysis's $7T path), revenue-disclosures.json (lab revenue run-rates), pjm-capacity.json (PJM capacity auction prices). Approving a News Desk proposal appends one row to one of these three
- data/ai/anthropic-economic-index.json: Anthropic Economic Index, share of Claude chat usage by job category for the latest published period (CC BY 4.0), hand-kept; one period, never joined into a trend. Read by server/beyondCoding.js
- [src/data/gpuIndexRules.json](../../src/data/gpuIndexRules.json): hand-kept rules of four published GPU rental indexes (what each is built from, its basis, region, frequency), read from the publishers' pages; re-read when a publisher changes its methodology
- [src/data/labFinancials.json](../../src/data/labFinancials.json): frontier labs' filed income statements and cash flows, USD millions, as filed and never estimated (AI Economy → Models & Labs, LabEconomics.jsx) Also holds the filing's contractual obligations (`commitments`: the payment table by year, leases not yet commenced, the aggregate), read by server/computeMultipliers.js. Source is the final prospectus (424B4, 19 Nov 2026)
- [data/ai/ai-layoffs.json](../../data/ai/ai-layoffs.json): announced U.S. job cuts by month and the part employers attributed to AI, from Challenger, Gray & Christmas's monthly reports, each month with its link, plus the assumed loaded cost per job; hand-kept, add a month when a report is published; read by server/aiLabor.js
- [data/ai/ai-2027.json](../../data/ai/ai-2027.json): the AI 2027 scenario's yearly tables (lead-lab revenue and compute cost, world AI spending, cost per H100-equivalent, stock of compute, power), hand-copied from its compute supplement with the read date; read by the ai-2027 Tensions check and the compute balance board's growth race. ai-pulse-archive.json rows now also carry `fixed`: the cheapest model at or above intelligence 20, 30, 40 and 50, so the price of a constant capability builds a history
- `taiwan-revenue.json` and `ai-credit.json` at the root are gitignored caches (the supply chain's monthly revenue; the AI credit basket's daily readings, which come from the finra.org tape and must never be committed). The lists behind them and behind the compute flows live in the Research Database (data/curated/ai-supply-chain.json, ai-credit-basket.json, ai-flows.json), because they name holdings
- [data/news/categories.json](../../data/news/categories.json): the News Desk's tracked categories (id, label, description, keywords), which Claude scores the news against
- [data/fx/](../../data/fx): reference tables: cb-stance.json, imf-esr.json (FX fundamentals), invoicing.json (trade flows)
- [data/options/cboe-put-call.json](../../data/options/cboe-put-call.json): Cboe's daily put/call ratios and volumes (all products, equity, index, ETP, SPX, VIX) since October 2024, one row per trading day; built by scripts/refresh-seeds.mjs putcall, then appended by server/optionsMarket.js as each day is published
- [data/folly/](../../data/folly): ritter-ipos.json, Jay Ritter's yearly IPO counts and loss-making share since 1980 (Sin & Folly), rebuilt from his PDF by scripts/ritter-ipos.py
- [data/seeds/](../../data/seeds): committed inputs rebuilt by scripts/refresh-seeds.mjs: bls-employment-catalog.json and imf-datamapper.json (fallbacks for hosts that refuse Netlify) market-map-annual.json (the Market Map's Census and baseline half) long-run-history.json (the Historical tab's centuries of rates, prices and output) sin-monitor.json (Stocks → Sin & Folly: the 500's accounting scores since 2010, the league table, trouble-filing and buzzword counts since 2001) and folly-markets.json (its market half: CAPE, margin loans, IPOs and the FMP street-vs-GAAP gap); also damodaran-histret.json and share-of-world-imf.json (server/shareOfWorld.js rewrites them when the sources change) and world-economy.json (Savills and UBS anchors, hand-entered with URLs, plus IMF DataMapper and COFER snapshots that server/worldEconomy.js rewrites when the live data change) and dark-output.json (the BLS, Census QSS, New York Fed and NIPA series behind AI Economy → Dark Output: a fallback written once, not refreshed; the live cache is /dark-output.json at the root)
- [data/ai-tracker/](../../data/ai-tracker): thresholds.json (the Build-Out scoring rules, read on every request) and manual-inputs.json (hand-kept events and series with dates and source links); docs/ai-tracker.md explains both
- `data/ai/silicon-data-marks.json` is typed in by hand and gitignored (licence is internal-use only)
- `cef-snapshot.json`, `cef-history.json` and `cef-daily.json` at the root hold CEFConnect (Nuveen/Morningstar) fund data for server/cefDiscounts.js: gitignored and never committed, since this repo is public; cef-daily.json is an archive (daily price and NAV per fund, three years) that only grows from the dashboard's own snapshots

## Skills
- `npm run dev`: the main writer; each archive grows when its /api route is hit and the cache is stale

## Memory
- [.gitignore](../../.gitignore): says which files are tracked archives and which are re-derivable caches

## Routines
- The [special-situations digest](../../.github/workflows/special-digest.yml) restores and saves special-archive.json in the Actions cache; it never commits

## Not here
- The SFC outputs in data/sfc/: [SFC model](sfc.md)
- The code behind each file: [server data modules](server.md)
- Damodaran's annual series and the lab revenue log live in src/: [front end](front-end.md)
