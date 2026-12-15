# GLP-1 strategy lab

Not investment advice. The objective is to compare profit and loss under explicit constraints. The capital input describes a hypothetical GLP-1 allocation in US dollars. The screen is deliberately concentrated. It has no information on other assets, taxes, cash needs or tolerance for permanent loss.

## What the evidence supports

The [first snapshot](../results/strategy_20261214.json) uses the December 14, 2026 US close. The original catalyst study and reverse DCF stay frozen at October 27. The page shows its own forecast origin separately. Run `node site/scripts/snapshot.mjs` to print the same summary for the current data.

| Replay starting in January 2021 | Annualized growth | Annual volatility | Largest decline | Trailing three-year growth per year |
|---|---:|---:|---:|---:|
| Measured | 16.73% | 14.70% | −12.54% | 9.95% |
| Growth | 22.78% | 20.87% | −17.31% | 15.82% |
| Aggressive | 25.27% | 23.14% | −19.38% | 17.29% |
| 50/50 Lilly and Novo | 24.12% | 28.94% | −50.51% | 2.90% |
| Lilly alone | 44.10% | 32.60% | −34.48% | 33.22% |
| Novo alone | 4.03% | 37.04% | −74.70% | −23.65% |
| SPY | 12.78% | 16.88% | −24.50% | 16.43% |
| XLV | 9.69% | 15.02% | −17.11% | 12.46% |

**How much did taking more risk pay?** With a 25% historical drawdown ceiling, Aggressive had the highest annual growth of the displayed alternatives over the full period and trailing three years. Lilly alone led over the last 252 sessions. The risk ceiling is a retrospective filter. It offers no protection against a future gap.

**Is there evidence for timing?** Growth gave up 1.34 percentage points of annual growth against a rebalanced equal split while reducing the observed peak-to-trough decline by 33.20 points. The paired 95% interval for the growth gap ran from −21.2 to +16.2 points. Against SPY it ran from −10.3 to +32.6 points. No repeatable advantage is established. A fivefold cost increase brought Growth down to 21.83% annualized. The concentration in a large historical winner matters.

**Is there a trade after good news?** Over 21 sessions following the initial reaction to guidance raises, 11 of 14 non-overlapping observations beat SPY. Mean excess return was +3.71 points, with a 95% interval of approximately −0.51 to +8.30 points. Removing confounded events left seven and a mean of −0.11 points. The result is fragile. The appropriate use here is scenario sizing and further testing. The model does not add an expected profit premium for an announcement.

**How much can one catalyst cost?** The initial Growth preview was 65% LLY, 0% NVO and 35% cash. Lilly passed the trend tests despite a negative 21-session return. At those weights a 15% simultaneous decline costs $975 per $10,000. Replaying the overlapping ATTAIN-1 and earnings news around August 7, 2025 costs about $1,191. The worst rolling 21 sessions since 2018 cost about $1,356. These are different shocks and should never be added. A scenario outside the historical range can do worse.

## Decision process

1. Set the research capital and compare the three profiles. Growth is the initial setting for elevated risk. Measured, Growth and Aggressive use annual volatility budgets of 15%, 25% and 35% and per-stock reset caps of 50%, 65% and 80%, respectively.
2. Check relative performance and drawdown across all three horizons. The screen compares the portfolios plus zero-yield cash under the chosen historical decline limit. The current profile stays selected even if another led. One and three years mean 252 and 756 sessions sliced from a continuous portfolio. The first baseline close is December 31, 2020.
3. Review the joint event shocks, then choose an issuer in Scenarios. A loss budget divided by the absolute negative fifth-percentile return gives the largest single-stock fraction that fits **at that percentile**, capped at 100%. A nonnegative fifth percentile leaves that constraint inactive. This ignores co-holdings and is neither a stop nor a bound on actual losses. Capital and scenario changes stay in the browser.
4. In News, change the holding period, comparator, issuer and confounding filter. Inspect the actual windows before interpreting a win rate. Earnings surprises use the existing coded guidance revisions, which are missing for some reports.
5. Audit the reset CSV and compare locked trials in Record with the retrospective replay. No broker interface is involved.

## Reproduction and definitions

Run `uv run glp1 strategy` to fetch Yahoo Finance adjusted daily histories and write `site/public/data/strategy.json`. A dedicated cache lives in `data/processed/strategy`. The offline command `uv run glp1 strategy --cached` prefers that complete cache and otherwise uses the original Yahoo files. A bar still in progress is excluded under the nightly cutoff. Missing, duplicate or inconsistent sessions across instruments halt the refresh. The page retains the prior successful snapshot and flags ages over four calendar days.

- **Allocation.** Check every 21st US session, first fill on the first session in 2021. Use data through the preceding close only. A stock qualifies above its 200-session average with a 126-session return above both SPY and zero. Normalize inverse 63-session daily volatility among qualifiers, apply the single-stock cap, then scale down proportionally if annualized portfolio volatility from the full 63-session covariance matrix exceeds budget. Unallocated money earns zero. Weights drift between resets. The next-close preview applies the rule to the latest data regardless of schedule. It is distinct from the last reset.
- **Accounting.** Daily adjusted-close ratios include distributions. Displayed spot prices use the unadjusted close. The previous holdings earn the fill day's return. After that return, solve for post-fee assets charging 0.10% per dollar bought or sold against pre-trade drifted holdings. Charge initial entry and no final liquidation on continuous portfolios. The 50/50 comparator resets on the same dates. No financing, taxes, lot restrictions, market impact or intraday fills. Turnover includes both directions. Beta uses 252 daily returns against SPY.
- **Metrics.** Compound annual growth uses 252 sessions per year. Volatility uses daily sample standard deviation and Sharpe uses annualized arithmetic return at zero cash yield. Drawdown is the minimum daily wealth relative to its running high minus one. Daily tail loss uses the worst rounded-up 5% of days. For the allocation card, apply preview weights to every overlapping 21-session pair of maker returns since 2018, before fees. This stress history does not measure strategy performance.
- **Inference.** Draw 2,000 circular paired block samples of 21 sessions, truncate each to the original length and compare annualized compounded growth within each sample. Intervals are empirical 2.5th and 97.5th percentiles. They depend on the block length and the market regimes observed. They cannot correct for hindsight selection of the universe, strategies or horizons.
- **Catalysts.** Use primary own-issuer US windows only. For shock replay, combine identical windows and measure both stocks from the close preceding the first included session through the last plausible day zero plus one. For delayed entry, start at that final close and hold for 5, 21 or 63 more sessions, ending by the original study freeze. Apply the round-trip factor `(1 − cost) / (1 + cost)` to gross stock wealth and subtract the passive comparator's gross wealth. Sort by entry and event ID. Within each displayed cell skip any entry before the preceding retained exit, including across issuers. Other intervening news can still matter. Resample the retained windows 2,000 times with replacement, suppress intervals below eight and treat all cells as exploratory. No multiplicity correction. Price revisions can slightly change even the historical numbers on a refresh.
- **Forward test.** The nightly workflow runs `glp1 strategy --record` after the forecast job. Only Growth is tested prospectively. On a signal date it can append one timestamped entry to `forecasts/paper.jsonl` from 16:30 New York time until 09:30 the next calendar day. This deliberately short window excludes late runs. No missing trade is reconstructed. The file starts on the first qualifying run. Git history records publication. Entry is at the next close, then exit 21 sessions later. Independently invest the recorded fractions of initial cash, applying the same round-trip factor to invested capital only, with the same costs for 50/50 and SPY. This isolates each decision even after a missed run. Paper trials do not modify the hash-chained price forecast ledger.

## Calendar and interpretation

The [Novo calendar](https://www.novonordisk.com/investors/financial-calendar.html) supplies the 2027 financial dates. Where no report is listed, the simulator labels its next 91-day projection as an estimate. An open regulatory window uses the midpoint of the remaining window as a timing assumption. The [CMS program description](https://www.cms.gov/priorities/innovation/innovation-models/balance) supersedes the previous Medicare BALANCE launch assumption. Calendar entries are curated and can become stale. Explicit FDA jumps require an active market quote and remain separate from the scored nightly distribution.

Read the [SEC discussion of hypothetical performance](https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-47) and [FINRA on concentration](https://syndication.finra.org/content/concentrate-concentration-risk-0) before interpreting a two-stock replay. See [methodology](methodology.md), [the original study](study.md) and [model limitations](model-card.md).
