import { useEffect, useRef, useState } from "react";
import { fmtDate, fmtPct, niceTicks } from "./util.js";
import { auditCsv, leaders, points, profiles, series, share, stress, tone, usd, weightList } from "./analysis.js";

const names = { LLY: "Eli Lilly", NVO: "Novo Nordisk", SPY: "S&P 500", XLV: "Health care" };
const colors = ["var(--accent)", "var(--purple)", "var(--gold)"];
const label = (iso) => fmtDate(new Date(iso));

export function Choice({ name, options, value, onChange }) {
  return (
    <div role="group" aria-label={name} className="choice">
      {options.map((k) => (
        <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>
          {k}
        </button>
      ))}
    </div>
  );
}

function Quotes({ quotes }) {
  return (
    <div className="quotes">
      {Object.entries(quotes).map(([k, q]) => {
        const low = Math.min(...q.spark);
        const spread = Math.max(...q.spark) - low || 1;
        const path = q.spark
          .map((v, i) => (i ? "L" : "M") + i * 1.6 + "," + (34 - (31 * (v - low)) / spread))
          .join("");
        return (
          <div className="quote" key={k}>
            <div>
              <b>{k}</b> <span>{names[k]}</span>
              <div className="num">
                {usd(q.price, 2)} <small className={tone(q.change[1])}>{fmtPct(q.change[1], 2)}</small>
              </div>
            </div>
            <svg
              viewBox="0 0 100 38"
              className={tone(q.change[63])}
              role="img"
              aria-label={k + " over 63 sessions " + fmtPct(q.change[63])}
            >
              <path d={path} stroke="currentColor" strokeWidth="1.8" fill="none" />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

function History({ data, profile, span, setSpan }) {
  const [mode, setMode] = useState("Return");
  const [hover, setHover] = useState(null);
  const ref = useRef(null);
  const [width, setWidth] = useState(650);
  useEffect(() => {
    const obs = new ResizeObserver(([entry]) => setWidth(Math.max(entry.contentRect.width, 235)));
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  const draw = mode === "Drawdown";
  const n = data.spans[span];
  const dates = data.dates.slice(-n - 1);
  const lines = [profile, "50/50", "SPY"].map((k) => series(data.runs[k].nav, n, draw));
  const min = Math.min(...lines.flat());
  const max = Math.max(...lines.flat());
  const pad = (max - min || 1) * 0.05;
  const h = width < 480 ? 205 : 253;
  const x = (i) => 4 + ((width - 60) * i) / n;
  const y = (v) => 8 + ((h - 40) * (max + pad - v)) / (max - min + 2 * pad);
  const row = hover === null ? n : Math.min(hover, n);
  const path = (line) => line.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1)).join("");
  const ticks = niceTicks(min - pad, max + pad, 5);
  const count = width < 460 ? 3 : 6;
  const s = data.runs[profile].periods[span];
  return (
    <article className="card history">
      <div className="between">
        <h2>Portfolio performance</h2>
        <Choice name="Lookback" value={span} onChange={setSpan} options={["1Y", "3Y", "All"]} />
      </div>
      <div className="between">
        <div className="legend">
          {[profile, "50/50", "SPY"].map((k, j) => (
            <span key={k}>
              <i style={{ background: colors[j] }} />
              {k} <b className="num">{fmtPct(lines[j][row])}</b>
            </span>
          ))}
        </div>
        <span className="small num">{label(dates[row])}</span>
      </div>
      <div ref={ref} className="chart">
        <svg
          viewBox={`0 0 ${width} ${h}`}
          role="img"
          aria-label={`${mode} for ${profile}, equal weight and SPY from ${dates[0]} through ${dates[n]}. Tabular comparison follows.`}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((((e.clientX - rect.left) * width) / rect.width - 4) * n) / (width - 60));
            setHover(Math.max(0, Math.min(n, i)));
          }}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--accent)" stopOpacity=".15" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={x(0)} x2={x(n)} y1={y(v)} y2={y(v)} className="axis" strokeDasharray={v ? "3 4" : ""} />
              <text textAnchor="end" x={width - 1} y={y(v) + 4}>
                {share(v, 0)}
              </text>
            </g>
          ))}
          {Array.from({ length: count + 1 }, (_, i) => {
            const t = Math.round((n * i) / count);
            return (
              <text key={i} x={x(t)} y={h - 5} textAnchor={i ? "middle" : "start"}>
                {new Date(dates[t]).toLocaleDateString("en-US", {
                  month: "short",
                  year: "2-digit",
                  timeZone: "UTC",
                })}
              </text>
            );
          })}
          <path d={path(lines[0]) + "L" + x(n) + "," + y(0) + "L4," + y(0) + "Z"} fill="url(#wash)" />
          {[2, 1, 0].map((j) => (
            <path
              key={j}
              stroke={colors[j]}
              strokeWidth={j ? 1.45 : 2.15}
              fill="none"
              d={path(lines[j])}
              strokeLinejoin="round"
            />
          ))}
          {hover !== null && (
            <line x1={x(row)} x2={x(row)} y1="6" y2={h - 27} stroke="var(--muted)" strokeDasharray="3 4" />
          )}
          {lines.map((line, j) => (
            <circle key={j} cx={x(row)} cy={y(line[row])} r="4" fill={colors[j]} stroke="var(--card)" />
          ))}
        </svg>
      </div>
      <div className="between">
        <Choice name="Chart metric" value={mode} onChange={setMode} options={["Return", "Drawdown"]} />
        <span className="small">Hypothetical · 10 bp per trade side</span>
      </div>
      <div className="metrics">
        {[
          ["Annual return", fmtPct(s.cagr)],
          ["Max drawdown", fmtPct(s.dd)],
          ["Volatility", share(s.vol)],
          ["Sharpe", s.sharpe?.toFixed(2) ?? "—"],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <b className="num">{v}</b>
          </div>
        ))}
      </div>
    </article>
  );
}

function Allocation({ data, profile, capital, setCapital }) {
  const run = data.runs[profile];
  const [shock, setShock] = useState(15);
  const w = weightList(run.target);
  const exposed = 1 - w[2];
  const last = run.orders.at(-1);
  return (
    <article className="card allocation">
      <div className="between">
        <h2>Model allocation</h2>
        <span className="tag">Preview</span>
      </div>
      <p className="small">If the rule reset at the next close</p>
      <label className="between">
        Research capital
        <span className="money">
          $
          <input
            type="number"
            inputMode="decimal"
            aria-label="Research capital in USD"
            min="1"
            max="1000000000"
            step="any"
            value={capital}
            onChange={(e) =>
              setCapital(e.target.value === "" ? "" : Math.min(1e9, Math.max(0, Number(e.target.value))))
            }
            onBlur={() => {
              if (!(capital >= 1)) setCapital(10000);
            }}
          />
        </span>
      </label>
      <div className="mix">
        <div
          className="ring"
          style={{
            background: `conic-gradient(var(--accent) 0 ${share(w[0], 4)},var(--purple) 0 ${share(exposed, 4)},var(--cash) 0)`,
          }}
        >
          <div>
            <b className="num">{share(exposed, 0)}</b>
            <span>invested</span>
          </div>
        </div>
        <div>
          {["LLY", "NVO", "Cash"].map((k, i) => (
            <div key={k} className="weight">
              <span>
                <i style={{ background: i === 2 ? "var(--cash)" : colors[i] }} />
                {k}
              </span>
              <span className="num">{share(w[i])}</span>
              <b className="num">{usd(w[i] * capital)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="stress">
        <label htmlFor="shock" className="between">
          Both stocks fall {shock}%<b className="num down">{usd((-exposed * shock * capital) / 100)}</b>
        </label>
        <input
          type="range"
          className="range"
          id="shock"
          min="5"
          max="50"
          step="5"
          value={shock}
          onChange={(e) => setShock(+e.target.value)}
        />
        <div className="between">
          Worst 5% of months, mean<b className="num">{usd(capital * run.tail21)}</b>
        </div>
        <div className="between">
          Worst 21 sessions<b className="num">{usd(capital * run.worst21)}</b>
        </div>
        <p className="small">
          Current mix in rolling 21-session windows since 2018, before costs. Losses can be larger.
        </p>
      </div>
      <p className="small">
        Last reset {last.trade} · {share(last.weights[0])} LLY / {share(last.weights[1])} NVO. Next reset in{" "}
        {run.until} sessions.
      </p>
    </article>
  );
}

function Comparison({ data, profile, span }) {
  const [limit, setLimit] = useState(25);
  const active = data.runs[profile];
  const s = active.periods[span];
  const split = data.runs["50/50"].periods[span];
  const delta = s.cagr - split.cagr;
  const dd = s.dd - split.dd;
  return (
    <article className="card comparison">
      <div className="between">
        <h2>Was the risk worth taking?</h2>
        <a
          download={`weight-of-news-${profile}-${data.date}.csv`}
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(auditCsv(data, profile))}
        >
          Export all resets ↓
        </a>
      </div>
      <p>
        From {data.dates.at(-data.spans[span] - 1)}, {profile} earned{" "}
        <b>
          {points(Math.abs(delta)).replace("+", "")} {delta >= 0 ? "more" : "less"}
        </b>{" "}
        per year than a 50/50 split. Its worst decline was{" "}
        <b>
          {points(Math.abs(dd)).replace("+", "")} {dd >= 0 ? "smaller" : "larger"}
        </b>
        .
      </p>
      <div className="screen">
        <div>
          <label htmlFor="ddLimit" className="between">
            Drawdown limit <b className="num">{limit}%</b>
          </label>
          <input
            className="range"
            id="ddLimit"
            type="range"
            min="0"
            max="80"
            step="1"
            value={limit}
            onChange={(e) => setLimit(+e.target.value)}
          />
        </div>
        {Object.keys(data.spans).map((period) => {
          const best = leaders(data.runs, period, limit / 100);
          return (
            <div key={period} className={period === span ? "chosen" : ""}>
              <span className="small">{period === "All" ? "Since 2021" : period + " trailing"}</span>
              <div>
                <b>{best.name}</b> <span className="num">{fmtPct(best.cagr)}</span>
              </div>
              <span className="small">{fmtPct(best.dd)} drawdown</span>
            </div>
          );
        })}
      </div>
      <p className="small">
        Highest historical annual return within the chosen drawdown limit, including zero-yield cash. Winners are
        known only in hindsight. Future declines may exceed the limit.
      </p>
      <div className="scroll" tabIndex="0" role="region" aria-label="Performance comparison">
        <table>
          <thead>
            <tr>
              {[
                "Portfolio",
                "Total",
                "Annual",
                "Volatility",
                "Max drawdown",
                "Worst 5%¹",
                "Sharpe",
                "Invested",
                "Turnover",
              ].map((v, j) => (
                <th className={j ? "r" : ""} key={v}>
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...profiles, "50/50", "LLY", "NVO", "SPY", "XLV"].map((k) => {
              const m = data.runs[k].periods[span];
              return (
                <tr key={k} className={k === profile ? "highlight" : ""}>
                  <th scope="row">{k}</th>
                  {[
                    fmtPct(m.total),
                    fmtPct(m.cagr),
                    share(m.vol),
                    fmtPct(m.dd),
                    fmtPct(m.tail),
                    m.sharpe?.toFixed(2) ?? "—",
                    share(m.exposure, 0),
                    m.turnover.toFixed(2) + "×",
                  ].map((v, i) => (
                    <td className="num r" key={i}>
                      {v}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small">
        ¹ Mean daily return on the worst 5% of days. Sharpe assumes zero cash yield. Turnover sums buys and sells
        per year. At 50 bp per side, {profile} annual return was {fmtPct(s.highCost)}.
      </p>
      <div className="evidence">
        {Object.entries(s.interval).map(([k, [lo, hi]]) => (
          <div key={k}>
            <h3>
              Annual return gap vs {k}{" "}
              <span className="num">{points(s.cagr - data.runs[k].periods[span].cagr)}</span>
            </h3>
            <span className="small">
              95% bootstrap interval {points(lo)} to {points(hi)}.{" "}
              {lo <= 0 && hi >= 0 ? "Either approach could lead." : "Zero falls outside this sample interval."}
            </span>
          </div>
        ))}
      </div>
      <details>
        <summary>How the rule and comparisons work</summary>
        <p>
          Every 21 sessions the model checks which makers are above their 200-day average with positive 126-day
          returns ahead of SPY. Eligible stocks share capital in inverse proportion to 63-day volatility. Each is
          capped at {share(active.cap, 0)} for {profile}. We scale down together if estimated annual portfolio
          volatility exceeds {share(active.budget, 0)}. Actual risk can exceed this level.
        </p>
        <p>
          Signals use the prior close. Trades take place at the following close. The 50/50 split resets on the same
          dates. All portfolios pay 0.10% on each dollar traded, including entry. Cash earns zero. No leverage,
          taxes or terminal sale. Shorter views slice the same daily history.
        </p>
        <p>
          We resample paired 21-session blocks 2,000 times to estimate uncertainty. This is a retrospective
          comparison on two handpicked companies, with no untouched test period. It cannot establish a future
          profit advantage.
        </p>
      </details>
    </article>
  );
}

export function PaperRecord({ data }) {
  const trials = data.paper ?? [];
  const complete = trials.filter((r) => r.end);
  return (
    <article className="card paper">
      <div className="between">
        <h3>Growth forward test</h3>
        <span className="tag">
          {complete.length} scored · {trials.length - complete.length} pending
        </span>
      </div>
      <p>
        Before each scheduled reset, the nightly job can lock Growth weights. Each paper trial starts from cash at
        the following close, holds for 21 sessions and exits to cash. All three portfolios pay 10 bp on each side.
        This differs from the continuous replay above.
      </p>
      {complete.length > 0 && (
        <p>
          Growth finished ahead of the 50/50 split in{" "}
          <b>
            {complete.filter((r) => r.growth > r.split).length} of {complete.length}
          </b>{" "}
          completed trials and ahead of SPY in{" "}
          <b>
            {complete.filter((r) => r.growth > r.spy).length} of {complete.length}
          </b>
          .
        </p>
      )}
      {trials.length ? (
        <div className="scroll" tabIndex="0" role="region" aria-label="Paper trial outcomes">
          <table>
            <thead>
              <tr>
                {["Signal", "LLY", "NVO", "Entry", "Exit", "Growth", "50/50", "SPY"].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...trials].reverse().map((r) => (
                <tr key={r.origin}>
                  <td>{r.origin}</td>
                  <td>{share(r.weights[0])}</td>
                  <td>{share(r.weights[1])}</td>
                  <td>{r.entry ?? "Pending"}</td>
                  <td>{r.end ?? "Pending"}</td>
                  {["growth", "split", "spy"].map((k) => (
                    <td key={k}>{r.end ? fmtPct(r[k]) : "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="small">
          No decisions locked as of {data.date}. Missed signals are skipped. No historical trials are backfilled.
        </p>
      )}
    </article>
  );
}

export function EventStress({ data, capital, profile, events }) {
  const [side, setSide] = useState("Losses");
  const run = data.runs[profile];
  const rows = stress(data.shocks, run.target);
  const worst = rows[0];
  const titles = new Map(events.map((e) => [e.event_id, e.title]));
  const losses = side === "Losses";
  const selected = (losses ? rows : [...rows].reverse())
    .filter((s) => (losses ? s.impact < 0 : s.impact > 0))
    .slice(0, 5);
  const scale = Math.max(0.001, ...rows.map((s) => Math.abs(s.impact)));
  return (
    <article className="card shocks">
      <div className="between">
        <h2>Replay news shocks on the {profile} mix</h2>
        <Choice name="Rank event impacts" value={side} onChange={setSide} options={["Losses", "Gains"]} />
      </div>
      <p>
        With {usd(Number(capital))} at preview weights,{" "}
        {worst?.impact < 0 ? (
          <>
            the worst window around {worst.date} would have cost{" "}
            <b className="down">
              {usd(-worst.impact * capital)} ({fmtPct(worst.impact)})
            </b>
            .
          </>
        ) : (
          "no historical window produced a loss."
        )}
      </p>
      {selected.length > 0 ? (
        <div className="scroll" tabIndex="0" role="region" aria-label="Portfolio news shocks">
          <table>
            <thead>
              <tr>
                <th>Event date</th>
                <th>Announcement</th>
                <th className="r">LLY</th>
                <th className="r">NVO</th>
                <th className="r">Portfolio</th>
                <th className="r">Impact</th>
              </tr>
            </thead>
            <tbody>
              {selected.map((s) => (
                <tr key={s.ids.join()}>
                  <td className="num">{s.date}</td>
                  <td>{s.ids.map((id) => titles.get(id) ?? id).join(" · ")}</td>
                  {s.moves.map((v, i) => (
                    <td key={i} className="num r">
                      {fmtPct(v)}
                    </td>
                  ))}
                  <td className={"r num " + tone(s.impact)}>
                    <div
                      style={{
                        background: `linear-gradient(to left, color-mix(in srgb, currentColor 14%, transparent) ${share(Math.abs(s.impact) / scale)}, transparent 0)`,
                      }}
                    >
                      {fmtPct(s.impact)}
                    </div>
                  </td>
                  <td className="r num">{usd(s.impact * capital)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <span>No matching shocks.</span>
      )}
      <p className="small">
        Both stocks move together as they did from the session before the earliest plausible reaction through one
        session after the latest. Total returns before costs. Windows can overlap and include unrelated news. These
        are stress examples with fixed starting weights.
      </p>
    </article>
  );
}

export default function Strategy({ data, capital, setCapital, profile, setProfile }) {
  const [span, setSpan] = useState("All");
  const r = data.runs[profile];
  const eligible = ["LLY", "NVO"].filter((_, i) => r.target[i] > 0);
  const stale = Date.now() - Date.parse(data.date + "T21:00:00Z") > 4 * 86400000;
  return (
    <section id="strategy" aria-labelledby="title">
      <div className="between intro">
        <div>
          <div className="eyebrow">US equities &nbsp; / &nbsp; {label(data.date)} close</div>
          <h1 id="title">GLP-1 strategy lab</h1>
        </div>
        <div>
          <Choice name="Risk profile" options={profiles} value={profile} onChange={setProfile} />
          <div className="small">
            {share(r.budget, 0)} volatility target · {share(r.cap, 0)} single-stock cap
          </div>
        </div>
      </div>
      {stale && (
        <p className="warning" role="status">
          Prices are more than four days old. Treat this as an archived snapshot.
        </p>
      )}
      <Quotes quotes={data.quotes} />
      <div className="between context">
        <span>USD closes · Daily total returns · 63-session trend lines</span>
        <span>Research only · Not investment advice</span>
      </div>
      <div className="dashboard">
        <History data={data} profile={profile} span={span} setSpan={setSpan} />
        <Allocation data={data} profile={profile} capital={capital} setCapital={setCapital} />
      </div>
      <article className="card signals">
        <div className="between">
          <h2>
            {eligible.length
              ? eligible.join(" and ") + (eligible.length > 1 ? " pass" : " passes")
              : "Neither stock passes"}{" "}
            the trend screen
          </h2>
          <span className="small">
            63-day LLY / NVO correlation &nbsp; <b className="num">{data.correlation.toFixed(2)}</b>
          </span>
        </div>
        <p>
          To qualify, a stock must beat both zero and SPY ({fmtPct(data.quotes.SPY.change[126])}) over 126 sessions
          and close above its 200-day average. News scenarios are tested separately.
        </p>
        <div className="scroll" tabIndex="0" role="region" aria-label="Stock trends">
          <table>
            <thead>
              <tr>
                {[
                  "Ticker",
                  "21 days",
                  "63 days",
                  "126 days",
                  "252 days",
                  "vs 200d avg",
                  "vs 252d high",
                  "Volatility²",
                  "Beta²",
                ].map((s, i) => (
                  <th key={s} className={i ? "r" : ""}>
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.quotes).map(([k, q]) => (
                <tr key={k}>
                  <th>{k}</th>
                  {[q.change[21], q.change[63], q.change[126], q.change[252], q.trend, q.offHigh].map((v, i) => (
                    <td key={i} className={"num r " + tone(v)}>
                      {fmtPct(v)}
                    </td>
                  ))}
                  <td className="num r">{share(q.vol)}</td>
                  <td className="num r">{q.beta.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="small">
          ² Annualized 63-session volatility and 252-session beta against SPY. All trends use adjusted closes.
        </span>
      </article>
      <Comparison data={data} span={span} profile={profile} />
    </section>
  );
}
