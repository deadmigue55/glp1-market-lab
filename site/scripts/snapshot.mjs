// Export evidence for a dated note to stdout without touching previous snapshots.
import { readFileSync } from "node:fs";
import { drift, leaders, stress } from "../src/analysis.js";

const read = key => JSON.parse(readFileSync(new URL("../public/data/" + key + ".json", import.meta.url)));
const d = read("strategy");
const events = read("events");
const allocation = d.runs.Growth.target;
const raises = [false, true].map(clean => {
  const group = drift(d.events, events, "Both", 21, "SPY", clean).find(g => g.label === "Guidance raised");
  const { rows, ...summary } = group;
  return { clean, ...summary, ids: rows.map(r => r.id) };
});
const portfolios = Object.fromEntries(Object.entries(d.runs).map(([name,r]) => [
  name, { ...r.periods.All, threeYear: r.periods["3Y"].cagr },
]));
const winners = Object.fromEntries(Object.keys(d.spans).map(span => [span,leaders(d.runs,span,0.25).name]));
console.log(JSON.stringify({
  date:d.date, portfolios, winners, raises, allocation,
  worstWindow:d.runs.Growth.worst21, worstShock:stress(d.shocks,allocation)[0],
}, null, 2));
