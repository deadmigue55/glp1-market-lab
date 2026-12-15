import { useEffect, useState } from "react";
import Forecast from "./Forecast.jsx";
import { Events, Scorecard, Valuation } from "./Panels.jsx";

import Strategy, { EventStress, PaperRecord } from "./Strategy.jsx";
import NewsStudy from "./NewsStudy.jsx";

const REPO = "https://github.com/deadmigue55/glp1-market-lab";
const FILES = ["forecast", "events", "valuation", "backtest", "scorecard"];

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? "");
  const dark = theme ? theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* private mode */
    }
    setTheme(next);
  };
  return [dark, toggle];
}

export default function App() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [strategy, setStrategy] = useState(null);
  const [capital, setCapital] = useState(10000);
  const [profile, setProfile] = useState("Growth");
  const [ticker, setTicker] = useState("LLY");
  const [dark, toggle] = useTheme();

  useEffect(() => {
    fetch("./data/strategy.json")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setStrategy)
      .catch(() => setStrategy(false));
    Promise.all(
      FILES.map((f) =>
        fetch(`./data/${f}.json`).then((r) => {
          if (!r.ok) throw new Error(f);
          return r.json();
        }),
      ),
    )
      .then((v) => setData(Object.fromEntries(FILES.map((f, i) => [f, v[i]]))))
      .catch((e) => setErr(e.message));
  }, []);

  const stock = data?.forecast.stocks.find((s) => s.ticker === ticker);
  return (
    <>
      <div className="wrap">
        <header className="top">
          <a className="brand" href="#strategy">
            <svg viewBox="0 0 34 34" aria-hidden="true">
              <rect width="34" height="34" rx="9" fill="var(--accent)" />
              <path
                d="M7 10l5 15 5-12 5 8 5-14"
                fill="none"
                stroke="var(--bg)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </svg>
            Weight of News
          </a>
          <nav aria-label="Sections">
            <a href="#strategy">Strategy</a>
            <a href="#news">News</a>
            <a href="#forecast">Scenarios</a>
            <a href="#value">Valuation</a>
            <a href="#record">Record</a>
          </nav>
          <div className="actions">
            <a href={REPO}>GitHub ↗</a>
            <button className="theme" aria-label={dark ? "Light theme" : "Dark theme"} onClick={toggle}>
              <svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" fill="none">
                {dark ? (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
                  </>
                ) : (
                  <path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z" />
                )}
              </svg>
            </button>
          </div>
        </header>
        <main>
          {strategy === null && <p role="status">Loading strategy…</p>}
          {strategy === false && (
            <div>
              <h1>GLP-1 strategy lab</h1>
              <p role="alert">Strategy data unavailable. Run glp1 strategy to rebuild it.</p>
            </div>
          )}
          {strategy && (
            <Strategy
              data={strategy}
              profile={profile}
              setProfile={setProfile}
              capital={capital}
              setCapital={setCapital}
            />
          )}
          {err && <p role="alert">The data failed to load ({err}). Try again later.</p>}
          {!data && !err && <p role="status">Loading…</p>}
          {data && (
            <>
              <section id="news" aria-labelledby="h-news">
                <div className="eyebrow">Catalyst study</div>
                <h2 id="h-news">Does the move continue after the news?</h2>
                <p className="lead">
                  Test what happened after the first reaction. Compare a delayed entry in Lilly or Novo with the
                  broad market or the health care sector.
                </p>
                {strategy && <NewsStudy strategy={strategy} events={data.events} />}
                {strategy && (
                  <EventStress data={strategy} capital={capital} profile={profile} events={data.events} />
                )}
                <details className="archive">
                  <summary>Explore the initial reactions to {data.events.length} announcements</summary>
                  <Events events={data.events} />
                </details>
              </section>

              <section id="forecast" aria-labelledby="h-forecast">
                <div className="eyebrow">Scenario simulator · Forecast origin {stock.origin}</div>
                <h2 id="h-forecast">How could the next announcement change prices?</h2>
                {strategy && strategy.date !== stock.origin && (
                  <p className="warning">
                    This scenario uses the {stock.origin} forecast with the {strategy.date} allocation preview.
                    The simulation starts at the forecast close.
                  </p>
                )}
                <p className="lead">
                  The shaded fan is where the share price is likely to be: the darkest band holds half of simulated
                  outcomes, the next four in five and the lightest nine in ten. It comes from a volatility model
                  plus jumps for dated events, widened where past forecasts of this kind were too confident.
                </p>
                <div className="tabs" role="group" aria-label="Company">
                  {data.forecast.stocks.map((s) => (
                    <button key={s.ticker} aria-pressed={ticker === s.ticker} onClick={() => setTicker(s.ticker)}>
                      {s.ticker === "LLY" ? "Eli Lilly" : "Novo Nordisk"}
                    </button>
                  ))}
                </div>
                <Forecast
                  key={ticker}
                  stock={stock}
                  capital={Number(capital)}
                  weight={strategy ? strategy.runs[profile].target[ticker === "LLY" ? 0 : 1] : null}
                />
                <details className="archive">
                  <summary>Calendar sources and estimated dates</summary>
                  <p>
                    Only the first earnings report and any priced FDA decision have scenario controls. Window
                    midpoints use remaining weekdays and can differ from actual event dates.
                  </p>
                  {stock.catalysts.map((c) => (
                    <p key={c.id}>
                      {c.source ? (
                        <>
                          <a href={c.source}>{c.title}</a> · {c.window_start}
                          {c.window_end !== c.window_start && " to " + c.window_end}
                        </>
                      ) : (
                        c.title + " · projected from a quarterly schedule"
                      )}
                    </p>
                  ))}
                </details>
              </section>

              <section id="value" aria-labelledby="h-value">
                <h2 id="h-value">What the share price already assumes</h2>
                <p className="lead">
                  Working backwards from Lilly's market value: how big would its weight-loss business have to
                  become for the price on {data.valuation.latest.date} to be fair?
                </p>
                <Valuation val={data.valuation} />
              </section>

              <section id="record" aria-labelledby="h-record">
                <h2 id="h-record">Track record</h2>
                <p className="lead">
                  Forecasts are only worth something if they are checked. Past ranges are tested against what
                  happened, and every new forecast is locked into a public ledger and scored once its outcome is
                  known.
                </p>
                {strategy && <PaperRecord data={strategy} />}
                <Scorecard back={data.backtest} card={data.scorecard} />
              </section>
            </>
          )}
        </main>
        <footer>
          <p>
            Not investment advice. Statistics about the past and model output; nothing here is a recommendation to
            buy or sell. Free public data only (Yahoo Finance prices, SEC filings, Kalshi, Wikipedia). Methods,
            limits and the full study are in the <a href={REPO}>repository</a>.
          </p>
        </footer>
      </div>
    </>
  );
}
