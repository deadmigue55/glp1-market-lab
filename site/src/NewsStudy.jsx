import { useMemo, useState } from "react";
import { drift, points, share, tone } from "./analysis.js";
import { Choice } from "./Strategy.jsx";
import { fmtPct } from "./util.js";

export default function NewsStudy({ strategy, events }) {
  const [ticker, setTicker] = useState("Both");
  const [h, setH] = useState("21");
  const [benchmark, setBenchmark] = useState("SPY");
  const [clean, setClean] = useState(false);
  const [selected, setSelected] = useState("Guidance raised");
  const groups = useMemo(
    () => drift(strategy.events, events, ticker, +h, benchmark, clean),
    [strategy, events, ticker, h, benchmark, clean],
  );
  const extent = Math.max(0.05, ...groups.flatMap((g) => (g.interval ?? [g.mean || 0]).map(Math.abs))) * 1.08;
  const left = (x) => share((x / extent + 1) / 2, 3);
  const current = groups.find((g) => g.label === selected);
  return (
    <article className="card drift">
      <div className="between controls">
        <Choice name="Issuer" options={["Both", "LLY", "NVO"]} value={ticker} onChange={setTicker} />
        <div>
          Hold days <Choice name="Holding sessions" options={["5", "21", "63"]} value={h} onChange={setH} />
        </div>
        <div>
          Against{" "}
          <Choice name="Market benchmark" options={["SPY", "XLV"]} value={benchmark} onChange={setBenchmark} />
        </div>
        <label>
          <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} /> Exclude confounded
          news
        </label>
      </div>
      <div className="driftRow small">
        <span>Event group</span>
        <span>Cases</span>
        <span>Beat {benchmark}</span>
        <div className="between">
          <span>{points(-extent)}</span>0<span>{points(extent)}</span>
        </div>
        <span>Mean gap</span>
      </div>
      {groups.map((g) => (
        <button
          key={g.label}
          className="driftRow"
          aria-pressed={selected === g.label}
          onClick={() => setSelected(g.label)}
        >
          <b>{g.label}</b>
          <span>{g.n}</span>
          <span>{g.n ? share(g.wins, 0) : "—"}</span>
          <div className={"interval " + tone(g.mean)} aria-hidden="true">
            {g.interval && <span style={{ left: left(g.interval[0]), right: left(-g.interval[1]) }} />}
            {!!g.n && <b style={{ left: left(g.mean) }} />}
          </div>
          <span className={"num " + tone(g.mean)}>{g.n ? points(g.mean) : "—"}</span>
        </button>
      ))}
      <p className="small">
        Dots show mean return minus {benchmark}. Lines show 95% bootstrap intervals where at least eight windows
        remain. Select a row to inspect the individual events.
      </p>
      <div className="evidence">
        <div aria-live="polite">
          <h3>
            {selected} · {h} sessions
          </h3>
          {current.n ? (
            <>
              {current.n} windows averaged <b>{points(current.mean)}</b> against {benchmark}.{" "}
              {current.interval ? (
                <>
                  The interval spans {points(current.interval[0])} to {points(current.interval[1])}.{" "}
                  {current.interval[0] <= 0 && current.interval[1] >= 0
                    ? "The direction is uncertain."
                    : "Test this pattern on fresh events before drawing conclusions."}
                </>
              ) : (
                "Too few observations for an interval."
              )}
            </>
          ) : (
            "No eligible windows for these filters."
          )}
        </div>
        <div>
          <h3>What counts as a trade?</h3>
          Entry at the close one session after the last plausible announcement day. Exit {h} sessions later. We
          charge 10 bp each way against a passive benchmark. The initial reaction is excluded.
        </div>
      </div>
      <details>
        <summary>Inspect {current.n} windows and exclusions</summary>
        <p className="small">
          We keep the earliest non-overlapping windows separately per row, even across stocks. A tie goes to the
          first event ID alphabetically. Rows can share events. Confounded means nearby related news. Positive and
          negative refer to factor-adjusted event reactions. The guidance rows require a coded revision. The
          historical ledger is retrospective and tests are exploratory, without multiple-testing adjustment. Last
          eligible exit {strategy.freeze}.
        </p>
        <div className="scroll" tabIndex="0" role="region" aria-label="Delayed entry event returns">
          <table>
            <thead>
              <tr>
                <th>Entry</th>
                <th>Exit</th>
                <th>Stock</th>
                <th>Event</th>
                <th>Confounded</th>
                <th>Net</th>
                <th>{benchmark}</th>
                <th>Gap</th>
              </tr>
            </thead>
            <tbody>
              {current.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.start}</td>
                  <td>{r.end}</td>
                  <td>{r.ticker}</td>
                  <td>{r.event.title}</td>
                  <td>{r.event.confounded ? "Yes" : "No"}</td>
                  <td>{fmtPct(r.net)}</td>
                  <td>{fmtPct(r[benchmark])}</td>
                  <td>{points(r.excess)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </article>
  );
}
