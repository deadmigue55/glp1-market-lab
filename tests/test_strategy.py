"""Offline checks for timing, money conservation and the shipped dashboard."""

import json
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import numpy as np
import polars as pl
import pytest

from glp1 import strategy as st


def test_signal_requires_positive_absolute_and_relative_trend():
    series = np.ones((205, 4))
    series[:, 0] = np.linspace(1, 2, len(series))
    series[:, 1] = np.linspace(1, 1.1, len(series))
    series[:, 2] = np.linspace(1, 1.2, len(series))
    np.testing.assert_allclose(st.signal(series, 0.25, 0.65), [0.65, 0])
    np.testing.assert_array_equal(st.signal(series[::-1], 0.25, 0.65), [0, 0])
    series[-1, 0] = 1.45  # positive 126-session change but below the moving average
    np.testing.assert_array_equal(st.signal(series, 0.25, 0.65), [0, 0])


def test_risk_budget_includes_correlation():
    p = np.ones((205, 4))
    p[:, 0] = np.exp(np.cumsum(np.where(np.arange(len(p)) % 2, 0.055, -0.046)))
    p[:, 1] = p[:, 0]
    w = st.signal(p, 0.25, 0.65)
    assert 0 < w[0] == w[1] < 0.5
    r = (p[-63:, :2] / p[-64:-1, :2] - 1) @ w
    assert np.std(r, ddof=1) * np.sqrt(252) == pytest.approx(0.25)


def test_fill_day_jump_cannot_change_the_signal_or_be_earned():
    px = np.ones((250, 4))
    px[:200, 0] = np.linspace(0.5, 1, 200)
    base = st.replay(px, 200, st.PROFILES["Growth"])
    px[200:, 0] *= 0.1
    other = st.replay(px, 200, st.PROFILES["Growth"])
    assert base[-1][0] == other[-1][0]
    assert base[-1][0][1][0] == pytest.approx(0.65)
    np.testing.assert_array_equal(base[0][:22], other[0][:22])
    assert other[-1][1][1][0] == 0
    assert other[0][22] < base[0][22]


def test_costs_and_weight_drift_are_self_financing():
    px = np.ones((24, 4))
    px[2:, 0] = 2
    nav, exp, turn, orders = st.replay(px, 1, fixed=[0.5, 0.5, 0, 0])
    assert nav[1] == pytest.approx(1 / (1 + st.COST))
    assert nav[2] == pytest.approx(1.5 * nav[1])
    assert orders[1][0] == 22
    assert turn[21] == pytest.approx(1 / 3)
    assert nav[-1] == pytest.approx(nav[2] * (1 - st.COST / 3))
    assert exp.max() == pytest.approx(1)


def test_paired_resampling_preserves_identical_series_and_cash():
    nav = np.cumprod(1 + np.random.default_rng(12).normal(0, 0.02, 100))
    assert st.paired_interval(nav, nav) == [0, 0]
    s = st.stats(np.ones(22), np.zeros(21), np.zeros(21))
    assert s["sharpe"] is None and s["tail"] == s["dd"] == 0


def test_incomplete_sessions_cannot_create_a_spurious_signal():
    df = pl.DataFrame(
        {"date": [date(2021, 1, 4), date(2021, 1, 5)], "close": [1, 2], "adj_close": [1, 2]}
    )
    frames = dict.fromkeys(st.TICKERS, df)
    st.align(frames)
    for bad in (df.head(1), pl.concat([df, df]), df.with_columns(adj_close=pl.lit(0.0))):
        with pytest.raises(ValueError):
            st.align({**frames, "SPY": bad})


def test_delayed_entry_uses_latest_plausible_reaction_and_freeze(monkeypatch):
    dates = [date(2021, 2, 1) + timedelta(days=i) for i in range(50)]
    px = np.ones((len(dates), 4))
    px[4:, 0] = 2  # large reaction, excluded from delayed-entry trade
    px[10:, 0] = 2.2
    px[10:, 2] = 1.03
    cars = pl.DataFrame(
        [
            {
                "primary": True,
                "role": "own",
                "security": "LLY",
                "event_id": eid,
                "first_day0": str(dates[3]),
                "last_day0": str(dates[4]),
                "car_m1p1": 0.4,
            }
            for eid in ["a", "b"]
        ]
    )
    monkeypatch.setattr(st, "FREEZE_DATE", dates[10])
    rows = st.follow_through(cars, dates, px)
    assert len(rows) == 2
    assert rows[0]["start"] == str(dates[5]) and rows[0]["h"] == 5
    assert rows[0]["net"] == pytest.approx(1.1 * (1 - st.COST) / (1 + st.COST) - 1)
    assert rows[0]["SPY"] == pytest.approx(0.03)
    assert st.historical_shocks(cars, dates, px) == [
        {"date": str(dates[3]), "ids": ["a", "b"], "moves": [1, 0]}
    ]


def test_paper_lock_only_when_due_never_rewritten_or_backfilled(tmp_path):
    path = tmp_path / "paper.jsonl"
    dates = [date(2021, 1, 1) + timedelta(days=i) for i in range(-200, 45)]
    px = np.ones((len(dates), 4))
    px[:221, 0] = np.linspace(0.5, 1, 221)
    now = datetime(2021, 1, 21, 23, tzinfo=UTC)

    def publish(n, stamp):
        return st.paper_test(path, dates[:n], px[:n], stamp, True)

    assert publish(220, now - timedelta(days=1)) == []
    assert publish(221, now + timedelta(days=1)) == []
    assert publish(221, now - timedelta(hours=3)) == []
    assert not path.exists()
    row = publish(221, now)[0]
    assert row["weights"] == [0.65, 0]
    original = path.read_bytes()
    px[:, 0] = 1  # history revised, must still use the frozen weights
    px[221:, 0] = 2  # fill-day price move
    px[242:, 0] = 2.2
    assert publish(221, now) == [row]
    assert st.paper_test(path, dates[:242], px[:242], now) == [row]
    (result,) = st.paper_test(path, dates, px, now + timedelta(days=25))
    assert result["growth"] == pytest.approx(0.65 * (1.1 * (1 - st.COST) / (1 + st.COST) - 1))
    assert result["spy"] < 0
    assert result["entry"] == str(dates[221]) and result["end"] == str(dates[242])
    assert path.read_bytes() == original


def test_initial_research_note_matches_its_dated_evidence():
    root = Path(__file__).resolve().parents[1]
    report = json.loads((root / "results/strategy_20261214.json").read_text())
    note = (root / "docs/strategy.md").read_text(encoding="utf-8").replace("\u2212", "-")
    for name, row in report["portfolios"].items():
        label = {"LLY": "Lilly alone", "NVO": "Novo alone", "50/50": "50/50 Lilly and Novo"}.get(
            name, name
        )
        assert (
            f"| {label} | {row['cagr']:.2%} | {row['vol']:.2%} | {row['dd']:.2%} | {row['threeYear']:.2%} |"
            in note
        )
    for group in report["raises"]:
        assert f"{group['mean'] * 100:+.2f} points" in note
        assert len(group["ids"]) == group["n"]
    assert f"${-10000 * report['worstShock']['impact']:,.0f}" in note
    assert f"${-10000 * report['worstWindow']:,.0f}" in note


def test_published_returns_tie_to_the_curve_and_weights_are_feasible():
    root = Path(__file__).resolve().parents[1]
    data = json.loads((root / "site/public/data/strategy.json").read_text())
    assert data["date"] == data["dates"][-1]
    assert data["freeze"] == str(st.FREEZE_DATE)
    assert set(data["quotes"]) == set(st.TICKERS)
    for key, run in data["runs"].items():
        assert len(run["nav"]) == len(data["dates"])
        for span, n in data["spans"].items():
            nav = np.array(run["nav"][-n - 1 :])
            s = st.stats(nav, np.zeros(n), np.zeros(n))
            for k in ("dd", "cagr", "total", "vol", "tail"):
                assert run["periods"][span][k] == pytest.approx(s[k], abs=1e-6)
        if key in st.PROFILES:
            for w in [run["target"], *(o["weights"] for o in run["orders"])]:
                assert min(w) >= 0 and sum(w) <= 1 + 1e-10 and max(w) <= run["cap"] + 1e-10
            assert all(o["signal"] < o["trade"] <= data["date"] for o in run["orders"])
