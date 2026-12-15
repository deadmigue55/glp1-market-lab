import { rng } from "./sim.js";

export const usd = (n, digits = 0) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
export const share = (n, digits = 1) => (n * 100).toFixed(digits) + "%";
export const points = (n) => (n > 0 ? "+" : "") + (n * 100).toFixed(1) + " pp";
export const tone = (v) => (v < 0 ? "down" : v > 0 ? "up" : "");
export const weightList = ([a, b]) => [a, b, Math.max(0, 1 - a - b)];
export const profiles = ["Measured", "Growth", "Aggressive"];

export function series(nav, n, drawdown) {
  const data = nav.slice(-n - 1);
  let peak = data[0];
  return data.map((v) => {
    peak = Math.max(peak, v);
    return v / (drawdown ? peak : data[0]) - 1;
  });
}

// Each cell is a separate experiment. Keep only the earliest non-overlapping
// windows in it, including across issuers. The same event can occur in multiple cells.
export function drift(data, events, ticker, h, benchmark, clean) {
  const index = new Map(events.map((e) => [e.event_id, e]));
  const pool = data
    .filter((r) => r.h === h && (ticker === "Both" || ticker === r.ticker))
    .map((r) => ({ ...r, event: index.get(r.id), excess: r.net - r[benchmark] }))
    .filter((r) => r.event && (!clean || !r.event.confounded))
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
  return [
    ["All news", () => true],
    ["Earnings & outlook", (e) => e.event_type === "earnings_guidance"],
    ["Guidance raised", (e) => e.event_type === "earnings_guidance" && e.surprise > 0],
    ["Guidance cut", (e) => e.event_type === "earnings_guidance" && e.surprise < 0],
    ["Trial results", (e) => e.event_type === "trial_readout"],
    ["Regulatory", (e) => e.event_type === "regulatory"],
    ["Positive reaction", (e) => e.car_m1p1 > 0],
    ["Negative reaction", (e) => e.car_m1p1 < 0],
  ].map(([label, match]) => {
    const rows = [];
    for (const row of pool) {
      if (match(row.event) && (!rows.length || row.start >= rows.at(-1).end)) rows.push(row);
    }
    const n = rows.length;
    if (!n) return { label, n, rows };
    const mean = rows.reduce((s, r) => s + r.excess, 0) / n;
    const wins = rows.filter((r) => r.excess > 0).length / n;
    const random = rng(773);
    let interval = null;
    if (n >= 8) {
      const boot = Array.from({ length: 2000 }, () => {
        let sum = 0;
        for (let i = 0; i < n; ++i) sum += rows[Math.floor(random() * n)].excess;
        return sum / n;
      }).sort((a, b) => a - b);
      interval = [boot[49], boot[1949]];
    }
    return { label, n, mean, wins, interval, rows };
  });
}

export function leaders(runs, span, limit) {
  const eligible = Object.entries(runs)
    .map(([name, r]) => ({ name, ...r.periods[span] }))
    .filter((row) => row.dd >= -limit && row.cagr > 0);
  return eligible.sort((a, b) => b.cagr - a.cagr)[0] ?? { name: "Cash", cagr: 0, dd: 0 };
}

export function stress(shocks, target) {
  return shocks
    .map((s) => ({ ...s, impact: s.moves[0] * target[0] + s.moves[1] * target[1] }))
    .sort((a, b) => a.impact - b.impact);
}

export function auditCsv(data, profile) {
  const r = data.runs[profile];
  const rows = [["signal", "trade", "profile", "LLY", "NVO", "cash", "turnover", "cost_fraction"]];
  for (const o of r.orders)
    rows.push([o.signal, o.trade, profile, ...weightList(o.weights), o.turnover, o.turnover * data.cost]);
  return rows.map((row) => row.join(",")).join("\r\n");
}
