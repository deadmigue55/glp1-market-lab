import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditCsv, drift, leaders, series, stress, weightList } from "../src/analysis.js";

const read = (key) => JSON.parse(readFileSync(new URL("../public/data/" + key + ".json", import.meta.url)));
const data = read("strategy");
const events = read("events");
assert.deepEqual(series([1, 2, 1, 4], 3, true), [0, 0, -0.5, 0]);
assert.deepEqual(series([1, 2, 1, 4], 2, false), [0, -0.5, 1]);
assert.deepEqual(weightList([0.25, 0.5]), [0.25, 0.5, 0.25]);
const groups = drift(data.events, events, "Both", 21, "SPY", false);
for (const g of groups) {
  assert.ok(g.rows.every((r, i) => i === 0 || r.start >= g.rows[i - 1].end));
  assert.ok(g.rows.every((r) => r.start < r.end && r.end <= data.freeze));
  assert.equal(Boolean(g.interval), g.n >= 8);
}
const clean = drift(data.events, events, "NVO", 5, "XLV", true)[0];
assert.ok(clean.n > 0 && clean.rows.every((r) => !r.event.confounded && r.ticker === "NVO" && r.h === 5));
assert.equal(clean.rows[0].excess, clean.rows[0].net - clean.rows[0].XLV);
assert.equal(leaders(data.runs, "All", 0).name, "Cash");
const orders = auditCsv(data, "Growth").split("\r\n");
assert.equal(orders.length, data.runs.Growth.orders.length + 1);
assert.ok(stress(data.shocks, [0, 0]).every((r) => r.impact === 0));
assert.ok(data.shocks.every((r) => r.ids.every((id) => events.some((e) => e.event_id === id))));
for (const [k, run] of Object.entries(data.runs)) {
  for (const [span, n] of Object.entries(data.spans)) {
    const curve = series(run.nav, n, true);
    assert.ok(Math.abs(Math.min(...curve) - run.periods[span].dd) < 1e-6, k + span);
  }
}
console.log("Strategy, drawdown, shock, delayed-entry and export checks passed");
