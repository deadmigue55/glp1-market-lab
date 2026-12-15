# Methodology and evaluation protocol

Fixed on 2026-10-27, before any price, factor or event data has been loaded. Changes are made only
through the amendment log at the end: what changed, why, and what had already been seen.

## 1. Rules of the game

1. The protocol comes first. Models, metrics, splits and decision rules are written here before any
   result exists. If a result looks wrong, it is investigated, never tuned away.
2. A newer method earns its place only by beating the standard method in a fair test under this
   protocol. A loss is published like a win.
3. The test period is touched once. Selection uses the development period only.
4. Every number in the docs and on the page comes from a results JSON file, and a test checks it.
5. The project forecasts the **size and shape of uncertainty and how news moves it**. It does not
   issue buy or sell signals. Every public surface says "not investment advice".

## 2. Time and information

- **Data window:** 2017-01-02 to the freeze date (set in step 1, recorded in the manifest).
- **Event timing.** An event is timestamped to the minute from its primary source (company release,
  EDGAR acceptance time, FDA letter). If the timestamp is before the 16:00 New York close, day 0 is that
  trading day; otherwise it is the next trading day. For Novo's Copenhagen listing the same rule uses the
  Copenhagen close, and the ADR is analysed on the New York calendar.
- **Point-in-time.** A forecast made at origin `o` may use only what was public at `o`. In particular:
  fundamentals are indexed by filing date, not period end; the scheduled-catalyst calendar carries an
  `announced_on` date, and a scheduled event enters a backtest forecast only if `announced_on <= o`;
  prices are total-return adjusted using only corporate actions known at `o`.
- **Survivorship.** Delisted and acquired names stay in the universe with their history.

## 3. Event study

- **Taxonomy** (fixed): trial readout, regulatory decision, pricing or policy, competitor event, supply
  or capacity, safety, earnings or guidance, M&A or licensing. Each event also carries a signed
  *surprise* field filled from the primary source before any return is looked at (for example, weight
  loss versus the prior benchmark trial), or left empty.
- **Windows.** Estimation window `[-250, -30]` trading days; gap of 30 days; event windows `[0,0]`,
  `[-1,+1]`, `[0,+5]`, `[0,+20]`. The primary quantity is the cumulative abnormal return over `[-1,+1]`.
- **Models.** Baseline: market model on SPY (MacKinlay). Main: Fama-French five factors plus momentum.
  Sector-adjusted variants (XLV, XPH) are sensitivity checks.
- **Tests.** The baseline test is the plain cross-sectional t-test. The main tests are
  Boehmer-Musumeci-Poulsen and Kolari-Pynnönen (which corrects for events that share dates), plus a wild
  bootstrap. Results are reported with the baseline test next to the robust ones so the reader can see
  where they disagree.
- **Confounded events** (earnings or another major release in `[-1,+1]`) are excluded from the primary
  table and kept in a sensitivity table.
- **Multiple testing.** Benjamini-Hochberg at 10% across event type × company cells. The number of
  cells tested is reported.
- **Pre-stated hypotheses** (directions are expectations, and any of them may fail):
  H1 a sponsor's trial result better than the prior benchmark raises its price; H2 a negative result for
  one leader raises the other; H3 adverse pricing or policy news lowers the makers; H4 the first
  large GLP-1 readouts re-rated medtech and food names down, and the re-rating persisted past 60 days;
  H5 the market does not drift after the news (post-event CAR `[+2,+20]` is zero).

## 4. Ecosystem

- Synthetic difference-in-differences runs only on shock dates that are already in the verified ledger
  before the method is run. Donor pool: S&P 500 names with no GLP-1 exposure in their filings. The R
  `synthdid` package is the cross-check, and the two must agree on the point estimate.
- TVP-VAR connectedness uses daily returns of the universe baskets, with the R `ConnectednessApproach`
  package as the cross-check.
- The GLP-1 factor is makers minus perceived losers. Betas are estimated on two fixed, non-overlapping windows
  (2023-24, 2025 on) and checked for out-of-sample stability.

## 5. Valuation

- The patient-funnel and reverse-DCF models list every assumption by name with a source or a rationale.
- Reverse-DCF output is a band over a fixed grid, WACC 6% to 10% and terminal growth 0% to 3%, never one
  number.
- Pipeline value uses rNPV with phase-transition rates from a named published edition (step 5 records it).

## 6. Forecast evaluation

- **Targets:** log return of each universe name at horizons of 1, 5, 21, 63, 126 and 252 trading days.
- **Development period:** origins every week from 2021-01-04 to 2025-10-31. Training data start 2018-01-02
  and are expanding.
- **Test period:** origins from 2025-11-03 to the freeze date, never examined before the candidate models
  are final.
- **Models** (the list is closed):
  B0 random walk with trailing 252-day volatility; B1 GJR-GARCH(1,1) with Student-t errors; B2 filtered
  historical simulation; B3 Chronos-Bolt zero-shot; M1 jump-diffusion (GARCH volatility, scheduled jumps
  from the point-in-time calendar, compound-Poisson unscheduled jumps); M2 M1 with adaptive conformal
  calibration. At most six configurations of M1 are tried, all on the development period.
- **Scores:** CRPS from 99 quantile levels (primary), pinball loss at 5/25/50/75/95%, coverage of the
  50/80/90% intervals, log score where a density exists.
- **Primary comparison:** mean CRPS at horizons 21 and 63 for LLY and NVO, development then test.
  Secondary: all names, all horizons, and the subset of origins within 21 trading days before a scheduled
  catalyst.
- **Decision rule:** a method beats the best baseline if its mean CRPS is lower in development and a
  one-sided Diebold-Mariano test with a Newey-West variance and the Harvey correction gives p < 0.10,
  and the sign holds in the test period. Overlapping horizons are handled with a variance bandwidth of
  at least `h - 1`. Otherwise the result is reported as "no demonstrated gain".
- **Option-implied moves** become a benchmark only once at least 60 trading days of archived chains
  exist, and the result says how many there were.

## 7. Updating and the forecast ledger

- Every nightly run freezes its forecasts, hashes the file and commits it. A forecast is scored only
  after its horizon has passed. The scorecard on the page uses the same scores as section 6.
- A probability that comes from a market (Kalshi) is shown next to the model's own base-rate figure.
  When they differ the page says so; it does not hide either.

## 8. Language models and text

- Any language model output used as a feature first passes a look-ahead test: the same text with dates
  and company names masked must give the same label at the original rate, otherwise the model has
  memory of the outcome and its output is not used for a date in its training period.
- Classifier comparison (dictionary, FinBERT, embeddings) is scored on a hand-labelled subset of the
  catalyst ledger with the labels written before the models run.

## 9. Planted-truth checks (in the test suite)

- Simulate returns with known jumps on known dates; the event study must recover them within its
  confidence interval at the stated rate.
- Simulate a miscalibrated forecaster; conformal calibration must restore coverage within 2 points.
- Simulate a panel with a known persistent re-rating; SDID must recover it and the plain basket event
  study must be shown to miss it when the donor pool drifts.

## 10. Amendment log

| # | Date | Change | Why | What had been seen |
|---|---|---|---|---|
| 1 | 2026-10-27 | Section 3: an event whose window `[-1,+1]` reaches past the last date of the Fama-French file (published with a lag of about a month) is analysed with the market-model baseline only and marked as such. | The factor files end 2026-09-30 while prices run to 2026-10-28, so the main model cannot cover the most recent events. | Row counts and last dates of the downloaded files only; no returns or events. |
| 2 | 2026-10-28 | Section 3: every ledger event carries `timing` (`exact` or `upper_bound`) and `stated_date`. An `upper_bound` event has day 0 = the stated date's first trading day only when it was filed on that date before the close; otherwise day 0 is that day or the next, and the window is analysed from `[0,+1]`. | Novo's 6-Ks reach EDGAR after the company's own release: 55-70% on the same day, the rest one or more days later (the 2023-10-13 outlook raise was filed 2023-10-16). Acceptance time is a bound, not the release time. | The filing and release dates of every Novo 6-K, and the ledger rows; no returns. |
| 3 | 2026-10-28 | Section 3: the surprise field is coded by two fixed rules, both from the source document. Weight-loss readouts: headline weight loss (pp) minus the record phase 3 headline at the time. Earnings and outlook: change in the midpoint of the company's own full-year guidance (% for Lilly's revenue range, pp for Novo's sales-growth range at CER). Other events carry no surprise. | The protocol said "filled from the primary source" without saying how; a rule written before any return is looked at keeps the hierarchical model's covariate free of hindsight. | The release texts only; no returns. |
| 4 | 2026-10-28 | Section 3: amendment 3 gains two stated exceptions (SELECT is coded against LEADER; head-to-head trials against their comparator) and `confounded` is derived by rule (another event within one calendar day whose issuer is the issuer or a read-through ticker) instead of by hand. `announced_on` for periodic reports is the event date minus a notice shorter than the observed one. Timestamps for events whose only evidence is press coverage of a price move are stored date-only. | Found by the independent review of steps 1-2: the previous-report convention gave Lilly dates months early, hand flags were inconsistent, and four times had been inferred from price reactions. | The review report and the ledger text; no returns were computed. |
| 5 | 2026-10-28 | Section 2: the freeze date is 2026-10-27, the last full session. `FREEZE_DATE` in `config.py` cuts later bars when the warehouse is built. Prices were re-fetched on 2026-10-28 before the freeze; the factor files end 2026-09-30 (amendment 1). | Section 2 required a freeze date and none had been set; the 2026-10-28 session was still open at fetch time, so its bar is partial. | Row counts and last dates only; no returns or events. |
| 6 | 2026-10-28 | Section 3: (a) the size-of-move statistic, mean abs(SCAR) tested against E abs(N(0,1)) = sqrt(2/pi), is added to every cell; (b) H1 is estimated as OLS of CAR[-1,+1] on the surprise with HC3 errors, separately for weight-loss readouts (both sponsors pooled), Lilly guidance and Novo guidance, clean and all events; (c) the jump-size model is CAR ~ Normal(a_g, sd_i^2 + tau_g^2) with a_g and log tau_g partially pooled over event type x company (NVO is read from the US listing only, so no event counts twice); (d) H3 is declared untestable if fewer than 5 pricing/policy events have a usable own-security window. | (a) the signed mean tests are blind to news that moves the price in both directions; (b)-(c) section 3 named the models without their form; (d) the ledger holds 4 such events. | The first run of the signed cell means, KP and bootstrap p-values and the ranking of events by CAR; (a) was added after seeing that signed means were null while single-event moves were large. Treated as exploratory, not as a pre-stated test. |
| 7 | 2026-10-28 | Section 3, after the independent review of step 3: (a) a missing day voids only the event windows that contain it (before, one missing day in the `[-1,+20]` span dropped the whole event, mostly Copenhagen days that are US holidays; pairs rose from 262 to 332); the market-model fallback applies only when the factor model has no `[-1,+1]` CAR; (b) the jump model has one observation per issuer and day 0, covers Lilly and Novo only, and is fitted on all events, on clean events and with a Student-t likelihood; (c) surprise regressions also report a permutation p-value; (d) Benjamini-Hochberg is also applied to the 30 size-of-move tests; (e) the docs report the clean sample next to the all-events sample for every headline claim, and H2 and H5 are described as untested or unreplicated rather than rejected. | The review found the window bug, claims quoted from one sample only, double-counted same-day events and a meaningless four-event group. | The results of the first full run (all of them); (a)-(e) were chosen after seeing them, so they correct errors and do not search for significance. |
| 8 | 2026-10-28 | Section 4: shocks for SDID are SELECT (2023-08-08) and SURMOUNT-1 (2022-04-28); treated groups are all 11 losers, the medtech/health subset and the food subset; horizons 4, 13, 26 and 52 weeks; donors are S&P 500 members outside SIC 100-999, 2000-2199, 2830-2836, 3841-3851, 5140-5149, 5400-5499, 5810-5819, 5912, 6324 and 8000-8099, with complete weekly prices; placebo s.e. use 50 draws. Connectedness periods are to 2023-08, 2023-08 to 2024-12 and 2025 on, baskets as in `connectedness.BASKETS`, residualised on SPY. Factor betas use windows 2023-24 and 2025 on. | Section 4 named the methods without the shocks, donor screen, horizons or periods. | Nothing from the SDID runs; the factor and connectedness runs had been executed once while the code was being debugged (their first outputs were seen). The SDID shock list was chosen after the event study, from ledger events only. |
| 9 | 2026-10-28 | Section 5: the reverse-DCF grid is WACC 6/7.5/9%, after-tax cash margin 25/34/42% and exclusivity ending after 7/10/14 years, with a six-year ramp and a 20% annual decline after exclusivity, instead of WACC 6-10% and terminal growth 0-3% (a branded franchise has a finite life, so a terminal growth rate is the wrong shape). The rest of the business is valued at the quartiles of five peers (MRK, BMY, ABBV, PFE, JNJ) EV/sales. Only Lilly is valued; Novo is deferred (no US-GAAP tags, no share count in XBRL, a 2026Q1 one-off in sales). The patient-funnel Monte Carlo and rNPV are not built in this release; they are not inputs to the forecast engine and are listed as a limitation. | The protocol grid assumed a going-concern terminal value; XBRL coverage decided the peer set; the funnel and rNPV need assumptions that cannot be sourced from free public data to the standard of the rest of the study. | The first run of the Lilly valuation (milestone table and latest band) was seen before this amendment was written; the grid itself was chosen before the run. |
| 10 | 2026-10-28 | Section 8: step 6 is cut to what free data and local compute support. Attention is Wikipedia daily page views (six drug pages, expanding standardisation, no later data); the test is a HAR model of the 5-day-ahead mean absolute return of LLY and NVO with and without lagged attention (level, 5-day change, both), expanding-window out-of-sample from 2023-01-01, scored by squared error and a Diebold-Mariano test with a Newey-West variance. GDELT (rate-limited from this machine), FinBERT, the embedding classifier and the date-masked language-model look-ahead test are NOT run: no language-model output is used anywhere in this release, so the look-ahead test has nothing to guard. | GDELT returned 429s and a spoofed retry was refused; FinBERT/embedding classifiers need a large model download and a hand-labelled set that the 116-event ledger is too small to hold out. | The first run (no gain) used an index that spiked at each page's launch; review found it and the index was rerun from each page's first day, which gave a small level gain (about 1%, Lilly p = 0.002). The design was not changed after seeing results; the fix was to a bug. |
| 11 | 2026-10-28 | Section 6: (a) every GARCH variant has a zero mean (a constant-mean fit extrapolates the stock's own past drift, +35% a year in a smoke test, into every forecast); (b) B2 resamples the fitted standardised residuals in the project's own GJR recursion because the `arch` bootstrap needs a history five times the horizon; (c) the models are scored for LLY and NVO only; (d) B3 (Chronos-Bolt) is not run: it needs a deep-learning stack and a model download that were not set up, and is listed as a gap; (e) option-implied moves are not a benchmark because no chain archive exists yet (section 6 requires 60 days); (f) M1 has one configuration, fixed before any score was computed, with scheduled-jump size and unscheduled-jump rate and size estimated only from ledger events whose window closed before the origin, a 91-day-projected quarterly report calendar (off-cycle guidance changes are unscheduled jumps), news-day returns clipped at 2.5 trailing standard deviations when fitting GARCH, and 2000 simulated paths; (g) the development and test periods were scored in the same run, with no change to any model after the scores were seen, except the review fixes below. | The protocol listed the models but not these details; (b) and (a) are implementation facts found before scoring. | Nothing of the scores before this amendment; the smoke-test quantiles of one origin (not scored) showed the drift problem. Independent review after the first scores found three implementation faults, fixed and the backtest rerun in full: B2's resampled residuals were not centred (a built-in drift), development origins whose outcome fell in the test period were not embargoed, and off-cycle guidance changes were treated as scheduled reports. The design of the models was not changed; the first scores (0 of 24 passing) were seen before the fixes. |
| 12 | 2026-10-28 | Section 7: the live forecast is M2 only; it is appended nightly to a hash-chained public ledger and scored when horizons complete (`docs/nightly.md`). The conformal state starts from the backtest's final calibrators and then learns from live outcomes only. The next earnings date is taken from the forward calendar when known. Option-chain snapshots are not archived (Yahoo's option endpoint needs a session crumb). | Section 7 asked for option snapshots and a frozen forecast ledger; only the second is feasible with free keyless data. | Nothing: no live outcome exists yet. |
| 13 | 2026-10-29 | Section 7, after an independent review of steps 8 and 9: (a) the live M1 counts scheduled reports in trading days from the forward calendar (the frozen backtest rule, calendar days, is unchanged); (b) on the page, earnings outcomes are centred on the average report and their spreads scaled so the mix has the model's own earnings-jump variance, so the default fan is close to the ledger forecast apart from the explicit FDA jump; (c) ledger entries written after their outcome was public are excluded from scoring and calibration; (d) the live conformal step uses one fifth of the backtest's adaptation rate because origins are daily, not weekly; (e) the page's simulator check tolerance is 0.25 of the 80% half-width, since the stored Python quantiles use 2000 paths. | The review found the first deploy gate would fail by chance on about 40% of nights, that picked earnings outcomes were not consistent with the default mix, and that the first ledger lines were written after their outcome was known. | Nothing: no live outcome had been scored. The first ledger lines predate the late-entry rule and are now excluded by it. |
| 14 | 2026-12-14 | [Exploratory portfolio extension](strategy.md) with three fixed risk profiles, passive comparisons, non-overlapping delayed entries, joint news stress and separate forward Growth trials. The simulator labels projected earnings and uses the remaining regulatory window. No change to the frozen study. | Separate a volatility finding from a potential investment return and measure drawdown and costs. | The original results and accumulated price history were available. Historical comparisons were explored before documenting this amendment. No prospective portfolio return had been observed. |
