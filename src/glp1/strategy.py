"""Exploratory allocation replay and delayed-entry catalyst study. No forecast ledger writes."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import polars as pl

from glp1.config import FREEZE_DATE, Paths
from glp1.ingest import yahoo

TICKERS = ("LLY", "NVO", "SPY", "XLV")
PROFILES = {"Measured": (0.15, 0.50), "Growth": (0.25, 0.65), "Aggressive": (0.35, 0.80)}
COST = 0.001
STEP = 21
YEAR = 252
START = date(2021, 1, 1)


def align(frames):
    """Never forward fill a missing close or mix different origin dates."""
    series = []
    for tk in TICKERS:
        df = frames[tk].filter(pl.col("date") >= date(2018, 1, 1)).sort("date")
        if df.is_empty() or not df["date"].is_unique().all():
            raise ValueError(f"Missing or duplicate dates for {tk}")
        if series and not df["date"].equals(series[0]["date"]):
            raise ValueError(f"Session mismatch for {tk}")
        series.append(df)
    px = np.column_stack([df["adj_close"].to_numpy() for df in series])
    close = np.array([df["close"][-1] for df in series], dtype=float)
    if any(not np.isfinite(a).all() or a.min() <= 0 for a in (px, close)):
        raise ValueError("Invalid market data")
    return series[0]["date"].to_list(), px, close


def signal(px, budget, cap):
    """Use only the supplied prefix. Eligible names share risk by inverse volatility."""
    if len(px) < 200:
        raise ValueError("Need 200 closes")
    mom = px[-1] / px[-127] - 1
    above = px[-1] / px[-200:].mean(axis=0) - 1
    eligible = (above[:2] > 0) & (mom[:2] > max(mom[2], 0))
    r = px[-63:, :2] / px[-64:-1, :2] - 1
    cov = np.cov(r.T) * YEAR
    vol = np.sqrt(np.diag(cov))
    raw = eligible / np.maximum(vol, 1e-8)
    weights = raw / (raw.sum() or 1)
    weights = np.minimum(weights, cap)
    weights *= min(1, budget / max(float(np.sqrt(weights @ cov @ weights)), 1e-8))
    return weights


def replay(px, start, profile=None, fixed=None, cost=COST):
    """Decide at t-1, transact at close t after earning t's return on the OLD holdings."""
    n = len(px) - start
    w = np.zeros(px.shape[1])
    nav = np.ones(n + 1)
    turnover = np.zeros(n)
    exposure = np.zeros(n)
    orders = []
    for j in range(n):
        t = j + start
        grown = w * (px[t] / px[t - 1])
        gross = 1 - w.sum() + grown.sum()
        w = grown / gross
        if j % STEP == 0:
            if fixed is None:
                target = np.r_[signal(px[:t], *profile), 0.0, 0.0]
            else:
                target = np.asarray(fixed)
            # Solve for post-cost NAV so full allocation never borrows transaction fees.
            net = 1.0
            for _ in range(6):
                turnover[j] = np.abs(net * target - w).sum()
                net = 1 - cost * turnover[j]
            gross *= net
            w = target
            orders.append((t, w.tolist(), float(turnover[j])))
        nav[j + 1] = nav[j] * gross
        exposure[j] = w.sum()
    return nav, exposure, turnover, orders


def stats(nav, exposure, turnover):
    ret = np.diff(nav) / nav[:-1]
    vol = ret.std(ddof=1) * np.sqrt(YEAR)
    worst = np.sort(ret)[: int(np.ceil(len(ret) * 0.05))]
    return {
        "total": nav[-1] / nav[0] - 1,
        "cagr": (nav[-1] / nav[0]) ** (YEAR / len(ret)) - 1,
        "vol": vol,
        "sharpe": ret.mean() * YEAR / vol if vol > 1e-10 else None,
        "dd": (nav / np.maximum.accumulate(nav) - 1).min(),
        "tail": worst.mean(),
        "exposure": exposure.mean(),
        "turnover": turnover.mean() * YEAR,
    }


def paired_interval(a, b):
    """Circular moving-block bootstrap of the CAGR difference, preserving paired days."""
    logs = np.diff(np.log(np.stack([a, b])), axis=1)
    n = logs.shape[1]
    rng = np.random.default_rng(773)
    blocks = rng.integers(0, n, (2000, -(-n // STEP)))
    ix = (blocks[:, :, None] + np.arange(STEP)).reshape(len(blocks), -1)[:, :n] % n
    growth = [np.expm1(row[ix].mean(axis=1) * YEAR) for row in logs]
    return np.quantile(growth[0] - growth[1], [0.025, 0.975]).tolist()


def follow_through(cars, dates, px):
    """Compare after-reaction buy-and-hold returns with two passive alternatives."""
    rows = cars.filter(
        pl.col("primary")
        & (pl.col("role") == "own")
        & pl.col("security").is_in(TICKERS[:2])
        & pl.col("car_m1p1").is_finite()
    )
    indices = {str(d): i for i, d in enumerate(dates)}
    out = []
    for e in rows.sort(["last_day0", "event_id"]).iter_rows(named=True):
        if str(e["last_day0"]) not in indices:
            continue
        i = indices[str(e["last_day0"])] + 1
        col = TICKERS.index(e["security"])
        for h in (5, 21, 63):
            if i + h >= len(px) or dates[i + h] > FREEZE_DATE:
                continue
            ret = px[i + h] / px[i] - 1
            out.append(
                {
                    "id": e["event_id"],
                    "ticker": e["security"],
                    "h": h,
                    "start": str(dates[i]),
                    "end": str(dates[i + h]),
                    "net": (1 + ret[col]) * (1 - COST) / (1 + COST) - 1,
                    "SPY": ret[2],
                    "XLV": ret[3],
                }
            )
    return out


def historical_shocks(cars, dates, px):
    """One simultaneous price shock per unique maker reaction window."""
    indices = {str(day): i for i, day in enumerate(dates)}
    shocks = {}
    for row in (
        cars.filter(
            pl.col("primary")
            & (pl.col("role") == "own")
            & pl.col("security").is_in(TICKERS[:2])
            & pl.col("car_m1p1").is_finite()
        )
        .sort(["first_day0", "event_id"])
        .iter_rows(named=True)
    ):
        first = indices.get(str(row["first_day0"]))
        last = indices.get(str(row["last_day0"]))
        if first is None or last is None or first < 2 or last + 1 >= len(px):
            continue
        if dates[last + 1] > FREEZE_DATE:
            continue
        # Includes the day before the first plausible day zero, through last day + 1.
        shock = shocks.setdefault(
            (first, last),
            {
                "date": str(dates[first]),
                "ids": [],
                "moves": (px[last + 1, :2] / px[first - 2, :2] - 1).tolist(),
            },
        )
        shock["ids"].append(row["event_id"])
    return list(shocks.values())


def snapshot(dates, px, close, cars):
    first = next(i for i, d in enumerate(dates) if d >= START)
    if first < 200 or len(px) - first < YEAR * 3:
        raise ValueError("Insufficient history for replay")
    runs = {k: replay(px, first, p) for k, p in PROFILES.items()}
    for name, w in {
        "50/50": [0.5, 0.5, 0, 0],
        "SPY": [0, 0, 1, 0],
        "XLV": [0, 0, 0, 1],
        "LLY": [1, 0, 0, 0],
        "NVO": [0, 1, 0, 0],
    }.items():
        runs[name] = replay(px, first, fixed=w)
    spans = {"All": len(px) - first, "3Y": 3 * YEAR, "1Y": YEAR}
    quotes = {}
    r = px[1:] / px[:-1] - 1
    for k, tk in enumerate(TICKERS):
        p = px[:, k]
        quotes[tk] = {
            "price": round(close[k], 2),
            "spark": (p[-63:] / p[-63] - 1).round(5).tolist(),
            "change": {h: p[-1] / p[-1 - h] - 1 for h in (1, 21, 63, 126, 252)},
            "trend": p[-1] / p[-200:].mean() - 1,
            "vol": r[-63:, k].std(ddof=1) * np.sqrt(YEAR),
            "beta": np.cov(r[-YEAR:, k], r[-YEAR:, 2])[0, 1] / r[-YEAR:, 2].var(ddof=1),
            "offHigh": p[-1] / p[-YEAR:].max() - 1,
        }
    summaries = {}
    for key, (nav, exposure, turnover, orders) in runs.items():
        periods = {}
        for span, n in spans.items():
            periods[span] = stats(nav[-n - 1 :], exposure[-n:], turnover[-n:])
        summary = {"nav": nav.round(7).tolist(), "periods": periods}
        if key in PROFILES:
            profile = PROFILES[key]
            expensive = replay(px, first, profile, cost=0.005)[0]
            for span, n in spans.items():
                periods[span]["interval"] = {
                    b: paired_interval(nav[-n - 1 :], runs[b][0][-n - 1 :])
                    for b in ("SPY", "50/50")
                }
                periods[span]["highCost"] = (expensive[-1] / expensive[-n - 1]) ** (YEAR / n) - 1
            w = signal(px, *profile)
            historical = (px[21:, :2] / px[:-21, :2] - 1) @ w
            summary.update(
                budget=profile[0],
                cap=profile[1],
                target=w.tolist(),
                tail21=np.sort(historical)[: int(np.ceil(len(historical) * 0.05))].mean(),
                worst21=historical.min(),
                worstStart=str(dates[historical.argmin()]),
                orders=[
                    {
                        "signal": str(dates[t - 1]),
                        "trade": str(dates[t]),
                        "weights": wt[:2],
                        "turnover": turn,
                    }
                    for t, wt, turn in orders
                ],
                until=STEP - (len(px) - 1 - orders[-1][0]),
            )
        summaries[key] = summary
    return {
        "date": str(dates[-1]),
        "dates": list(map(str, dates[first - 1 :])),
        "spans": spans,
        "quotes": quotes,
        "runs": summaries,
        "cost": COST,
        "correlation": np.corrcoef(r[-63:, :2].T)[0, 1],
        "events": follow_through(cars, dates, px),
        "shocks": historical_shocks(cars, dates, px),
        "freeze": str(FREEZE_DATE),
    }


def paper_test(path, dates, px, now, record=False):
    """Freeze Growth before a scheduled reset. Never recreate a missed signal.

    These are separate cash-to-cash experiments, so a missing signal need not be
    simulated to measure a later one. Use actual recorded weights even if the
    research code or provider history changes later.
    """
    eastern = ZoneInfo("America/New_York")
    index = {str(d): i for i, d in enumerate(dates)}
    first = next(i for i, d in enumerate(dates) if d >= START)
    rows = []
    if path.exists():
        rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
    if len({r["origin"] for r in rows}) != len(rows):
        raise ValueError("Duplicate paper origin")
    latest = dates[-1]
    cutoff = datetime.combine(latest + timedelta(days=1), time(9, 30), eastern)
    ready = datetime.combine(latest, time(16, 30), eastern)
    due = (len(dates) - first) % STEP == 0
    if (
        record
        and due
        and ready <= now < cutoff
        and not any(r["origin"] == str(latest) for r in rows)
    ):
        item = {
            "origin": str(latest),
            "made_at": now.isoformat(timespec="seconds"),
            "weights": signal(px, *PROFILES["Growth"]).tolist(),
            "cost": COST,
            "sessions": STEP,
        }
        path.parent.mkdir(exist_ok=True, parents=True)
        with path.open("a", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(item, allow_nan=False) + "\n")
        rows.append(item)
    results = []
    for row in rows:
        if row["origin"] not in index:
            raise ValueError("Paper origin missing from history")
        i = index[row["origin"]]
        entry = i + 1
        end = entry + row["sessions"]
        stamp = datetime.fromisoformat(row["made_at"])
        if not (
            datetime.combine(dates[i], time(16, 30), eastern)
            <= stamp
            < datetime.combine(dates[i] + timedelta(days=1), time(9, 30), eastern)
        ):
            raise ValueError("Paper timestamp outside the recording window")
        if end >= len(px):
            results.append(row)
            continue
        ratios = px[end, :3] / px[entry, :3]
        factor = (1 - row["cost"]) / (1 + row["cost"])
        moves = ratios * factor - 1
        results.append(
            {
                **row,
                "entry": str(dates[entry]),
                "end": str(dates[end]),
                "growth": float(moves[:2] @ row["weights"]),
                "split": moves[:2].mean(),
                "spy": moves[2],
            }
        )
    return results


def run(paths: Paths, cached=False, record=False):
    from glp1.nightly import data_dir, drop_open_session, fresh_prices

    now = datetime.now(UTC)
    live_cache = Paths(paths.root, paths.processed / "strategy")
    cache = live_cache if all(yahoo.raw_path(live_cache, tk).exists() for tk in TICKERS) else paths
    frames = {}
    for tk in TICKERS:
        if cached:
            got = yahoo.load_cached(cache, tk)
            if got is None:
                raise ValueError(f"No cached prices for {tk}")
            frames[tk] = drop_open_session(got[0], now)
        else:
            frames[tk] = fresh_prices(live_cache.ensure(), tk, now)
    dates, px, close = align(frames)
    data = snapshot(dates, px, close, pl.read_csv(paths.root / "results" / "event_cars.csv"))
    data["paper"] = paper_test(
        paths.root / "forecasts" / "paper.jsonl", dates, px, datetime.now(UTC), record=record
    )
    out = data_dir(paths) / "strategy.json"
    tmp = out.with_suffix(".tmp")
    payload = json.dumps(data, allow_nan=False, separators=(",", ":"))
    tmp.write_text(payload + "\n", encoding="utf-8", newline="\n")
    tmp.replace(out)
    return data["date"]
