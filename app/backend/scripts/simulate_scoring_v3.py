# ruff: noqa: E501  (exploration script: long f-strings print markdown tables)
"""Simulation of the proposed v3 scoring, next to the app's v2, without touching the engine.

Exploration script, not part of the app. Results and caveats: app/docs/scoring-v3-simulation.md.
Run from app/backend:
    PYTHONPATH=. .venv/bin/python scripts/simulate_scoring_v3.py > /tmp/report_v3.md

v2 = exactly what the app returns (POST /api/score through FastAPI's TestClient).
v3 = computed here from the same base: v2 filters (E1-E4, ticket tolerance unchanged) + the new role
filter, then the 7 graded criteria of the brief, rule-based tiers, ranking per management company.
"""

from __future__ import annotations

import csv
import math
from collections import defaultdict
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from app.api.score import build_scoring_base, data_sector_codes
from app.data.investors import load_investors
from app.logic.scoring.engine import _source_quality_rank, score_operation
from app.logic.scoring.models import Operation
from app.logic.scoring.real_data import ticket_for_strategy
from app.main import app

DATA = Path("data")
MISSING = 0.4  # share of a criterion's points when the data is unknown (brief §3)
TOL_LO, TOL_HI = 0.75, 1.25  # current ticket tolerance (E2, E3)
LBO = {"primary_lbo", "secondary_lbo"}
CANNOT_LEAD = {
    "LENDER_OR_HYBRID_FINANCIER",
    "VENTURE_INVESTOR",
    "CO_INVESTOR_NOT_LEAD",
    "SPECIALIST_REAL_ASSET_BUYER",
    "ADD_ON_OR_PLATFORM_ONLY",
}
W = {
    "size": 30,
    "sector": 25,
    "thesis": 20,
    "type_role": 10,
    "activity": 5,
    "speciality": 5,
    "geo": 5,
}

client = TestClient(app)
client.__enter__()  # runs the app startup (loads the scoring base)
data = load_investors()
base = build_scoring_base(data)
FUNDS = {f.strategy_id: f for f in base.funds}


def rows(name):
    with open(DATA / name, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


SUMMARY = {r["strategy_id"]: r for r in rows("strategy_sector_summary.csv")}
HOLDINGS = defaultdict(list)
for h in rows("portfolio_extended.csv"):
    HOLDINGS[h["fund_id"]].append(h)


def year(h):
    try:
        return int(h["entry_year"])
    except ValueError:
        return None


# --- criteria -----------------------------------------------------------------------------------


def size_ratio(x, lo, hi):
    """Log distance to the geometric centre: 1 at the centre, 0.5 on a bound, 0 at the tolerance
    limit, linear in between. One bound known: 0.7 on the right side. None: unknown."""
    if lo and hi:
        c = math.sqrt(lo * hi)
        h = math.log(hi / c)
        d = math.log(x / c)
        if abs(d) <= h:
            return 1 - 0.5 * abs(d) / h if h > 0 else 1.0
        limit = h + (math.log(1 / TOL_LO) if d < 0 else math.log(TOL_HI))
        return max(0.0, 0.5 * (1 - (abs(d) - h) / (limit - h)))
    if lo:
        return 0.7 if x >= lo else max(0.0, 0.5 * (1 - math.log(lo / x) / math.log(1 / TOL_LO)))
    if hi:
        return 0.7 if x <= hi else max(0.0, 0.5 * (1 - math.log(x / hi) / math.log(TOL_HI)))
    return None


def num(v):
    try:
        return float(v) if v not in ("", None) else None
    except ValueError:
        return None


def criteria_v3(op, fund, v2):
    sid = fund.strategy_id
    srow = data.strategies[sid]
    fid = str(srow["fund_id"])
    codes = data_sector_codes(op.sector)
    out, missing, notes = {}, [], []
    lbo = op.deal_type in LBO

    # Size (30): ticket vs published range; EV vs target EV if published; mean of the two.
    choice = ticket_for_strategy(data, sid, base.tickets)
    t = size_ratio(
        op.equity_ticket_eur_m,
        choice.min_eur_m if choice else None,
        choice.max_eur_m if choice else None,
    )
    e = size_ratio(
        op.enterprise_value_eur_m,
        num(srow.get("target_ev_min_eur_m")),
        num(srow.get("target_ev_max_eur_m")),
    )
    known = [r for r in (t, e) if r is not None]
    size = sum(known) / len(known) if known else None
    if size is None:
        missing.append("size")
    out["size"] = W["size"] * (MISSING if size is None else size)
    tick = (
        f"{choice.min_eur_m or '?'}-{choice.max_eur_m or '?'}"
        if choice and (choice.min_eur_m or choice.max_eur_m)
        else "n.d."
    )

    # Sector (25): specialist 1-2 sectors 100, 3+ 80, generalist with this preference 70, open 50.
    s = SUMMARY.get(sid, {})
    scope = s.get("sector_scope", "UNKNOWN_SECTOR")
    buckets = [b for b in s.get("normalized_sector_buckets", "").split(";") if b]
    excluded = [b for b in s.get("excluded_sector_buckets", "").split(";") if b]
    hit = bool(codes & set(buckets))
    if codes & set(excluded):
        sec = 0.0
    elif scope == "SECTOR_THEMES":
        sec = (1.0 if len(buckets) <= 2 else 0.8) if hit else 0.0
    elif scope == "GENERALIST_PLUS_PREFERENCES":
        sec = 0.7 if hit else 0.5
    elif scope == "GENERALIST_OPEN":
        sec = 0.5
    else:
        sec = None
        missing.append("sector")
    out["sector"] = W["sector"] * (MISSING if sec is None else sec)
    specialist = sec == 1.0

    # Proven thesis (20), management company level; venture holdings left out for an LBO.
    hs = [h for h in HOLDINGS.get(fid, []) if not (lbo and h["investment_type"] == "Venture")]
    proof = platform = False
    share = None
    if not HOLDINGS.get(fid):
        out["thesis"] = W["thesis"] * MISSING
        missing.append("thesis")
        notes.append("portfolio not collected")
    else:
        ins = [h for h in hs if h["sector"] in codes]
        dated = [year(h) for h in ins if year(h)]
        if any(y >= 2021 for y in dated):
            rec, proof = 10, True
        elif ins:
            rec = 4
        else:
            rec = 0
        conc_w = 6 if op.deal_type == "build_up" else 10
        with_sector = [h for h in hs if h["sector"]]
        share = len(ins) / len(with_sector) if with_sector else None
        conc = conc_w * (
            MISSING if share is None else 1.0 if share >= 0.30 else 0.5 if share >= 0.15 else 0.0
        )
        plat = 0
        if op.deal_type == "build_up" and ins:
            plat, platform = 4, True
        out["thesis"] = rec + conc + plat

    # Fund type & role (10): G5 (25) and G6 (15) of v2, merged in proportion.
    def ratio(cid):
        c = next((c for c in v2.criteria if c.id == cid), None)
        if c is None or c.status == "missing" or c.max_points in (None, 0):
            return None
        return (c.points or 0) / c.max_points

    r5, r6 = ratio("G5"), ratio("G6")
    out["type_role"] = W["type_role"] * (
        (25 * (MISSING if r5 is None else r5) + 15 * (MISSING if r6 is None else r6)) / 40
    )
    lead = r6 == 1.0

    # Recent activity (5): one holding entered since 2023, any sector.
    allh = HOLDINGS.get(fid, [])
    years = [year(h) for h in allh if year(h)]
    active = any(y >= 2023 for y in years)
    out["activity"] = W["activity"] * (MISSING if not years else 1.0 if active else 0.0)

    for key, cid in (("speciality", "G8"), ("geo", "G7")):
        r = ratio(cid)
        out[key] = W[key] * (MISSING if r is None else r)

    score = round(sum(out.values()), 1)
    if size is not None and 0.75 <= size <= 1 and (specialist or proof or platform) and lead:
        tier = 1
    elif size is not None and size >= 0.5 and active:
        tier = 2
    else:
        tier = 3
    return {
        "sid": sid,
        "fid": fid,
        "company": fund.management_company,
        "strategy": fund.strategy_name,
        "score": score,
        "tier": tier,
        "pts": out,
        "size": size,
        "ticket": tick,
        "missing": len(missing),
        "share": share,
        "proof": proof,
        "specialist": specialist,
        "lead": lead,
        "active": active,
        "quality": _source_quality_rank(fund.classification_basis),
        "notes": notes,
    }


def v3_rank(op):
    res = score_operation(op, base.funds)
    passed = []
    for r in res.ranked:
        fund = FUNDS[r.strategy_id]
        if op.stake_sought == "majority" and op.deal_type in LBO and fund.buyer_role in CANNOT_LEAD:
            continue
        passed.append(criteria_v3(op, fund, r))
    passed.sort(key=lambda c: (c["tier"], -c["score"], c["missing"], c["quality"], c["sid"]))
    best = {}
    for c in passed:
        best.setdefault(c["fid"], c)
    ranked = list(best.values())
    for i, c in enumerate(ranked, 1):
        c["rank"] = i
    return ranked, len(res.ranked) - len(passed)


def v2_rank(op):
    body = client.post(
        "/api/score",
        json={
            "deal_type": op.deal_type,
            "sector": op.sector,
            "equity_ticket_eur_m": op.equity_ticket_eur_m,
            "stake_sought": op.stake_sought,
            "enterprise_value_eur_m": op.enterprise_value_eur_m,
            "company_name": op.company_name,
        },
    ).json()
    for c in body["companies"]:
        c["tier"] = 1 if c["score"] >= 80 else 2 if c["score"] >= 60 else 3
    return body["companies"]


def operation(sector, ticket, ev, deal="primary_lbo"):
    return Operation(
        operation_id="sim",
        company_name=f"{sector} {ticket}",
        deal_type=deal,
        equity_ticket_eur_m=ticket,
        enterprise_value_eur_m=ev,
        sector=sector,
        stake_sought="majority",
        analysis_date=date(2026, 12, 1),
    )


def short(name, n=30):
    name = name or "?"
    return name if len(name) <= n else name[: n - 1] + "…"


def compare(op, top=15):
    v2, v3 = v2_rank(op), v3_rank(op)
    v3list, role_out = v3
    print(
        f"\n### {op.sector} · primary LBO majority · ticket €{op.equity_ticket_eur_m:g}m · EV €{op.enterprise_value_eur_m:g}m\n"
    )
    t2 = [sum(1 for c in v2 if c["tier"] == t) for t in (1, 2, 3)]
    t3 = [sum(1 for c in v3list if c["tier"] == t) for t in (1, 2, 3)]
    print(
        f"Firms ranked: v2 {len(v2)} (T1 {t2[0]} · T2 {t2[1]} · T3 {t2[2]}) — v3 {len(v3list)} "
        f"(T1 {t3[0]} · T2 {t3[1]} · T3 {t3[2]}); strategies removed by the new role filter: {role_out}\n"
    )
    print("| # | v2 firm | v2 score (tier) | v3 firm | v3 score (tier) | v3 size | ticket |")
    print("|---|---|---|---|---|---|---|")
    for i in range(top):
        a = v2[i] if i < len(v2) else None
        b = v3list[i] if i < len(v3list) else None
        print(
            f"| {i + 1} | {short(a['management_company']) if a else ''} | {a['score']:g} (T{a['tier']}) |"
            if a
            else f"| {i + 1} | | |",
            end="",
        )
        if b:
            sz = "n.d." if b["size"] is None else f"{b['size'] * 100:.0f}%"
            print(
                f" {short(b['company'])} | {b['score']:g} (T{b['tier']}) | {sz} | {b['ticket']} |"
            )
        else:
            print(" | | | |")
    return v2, v3list


def show_firm(op, names):
    v2 = v2_rank(op)
    v3list, _ = v3_rank(op)
    res = score_operation(op, base.funds)
    print(
        f"\n**{op.sector}, ticket €{op.equity_ticket_eur_m:g}m, EV €{op.enterprise_value_eur_m:g}m**\n"
    )
    print(
        "| Firm | v2 rank · score | v3 rank · score · tier | size | sector | thesis | type+role | activity | spec. | geo | note |"
    )
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    for name in names:
        a = next((c for c in v2 if name.lower() in (c["management_company"] or "").lower()), None)
        b = next((c for c in v3list if name.lower() in (c["company"] or "").lower()), None)
        a_txt = f"{a['rank']} · {a['score']:g}" if a else "excluded"
        if b:
            p = b["pts"]
            print(
                f"| {name} ({short(b['strategy'], 24)}) | {a_txt} | {b['rank']} · {b['score']:g} · T{b['tier']} | "
                f"{p['size']:.1f} | {p['sector']:.1f} | {p['thesis']:.1f} | {p['type_role']:.1f} | {p['activity']:.1f} | "
                f"{p['speciality']:.1f} | {p['geo']:.1f} | ticket {b['ticket']}{'; ' + ', '.join(b['notes']) if b['notes'] else ''} |"
            )
        else:
            why = [
                f"{e.strategy_name}: {'; '.join(e.exclusion_reasons)[:90]}"
                for e in res.excluded
                if name.lower() in (e.management_company or "").lower()
            ]
            print(
                f"| {name} | {a_txt} | excluded | | | | | | | | {' / '.join(why)[:200] or 'removed by the role filter'} |"
            )


if __name__ == "__main__":
    print("# v3 simulation (no engine change)\n")
    print(
        f"Data: origin/main, {len(base.funds)} active strategies, {sum(len(v) for v in HOLDINGS.values())} holdings for {len(HOLDINGS)} firms."
    )
    for sector in ("industrials", "healthcare"):
        for ticket in (8, 30, 120):
            compare(operation(sector, ticket, ticket * 2))
    print("\n## Data limits that cap the tiers\n")
    roles = defaultdict(int)
    one_bound = none = 0
    for f in base.funds:
        roles[f.buyer_role] += 1
        ch = ticket_for_strategy(data, f.strategy_id, base.tickets)
        lo, hi = (ch.min_eur_m, ch.max_eur_m) if ch else (None, None)
        r = data.strategies[f.strategy_id]
        elo, ehi = num(r.get("target_ev_min_eur_m")), num(r.get("target_ev_max_eur_m"))
        if not (lo or hi or elo or ehi):
            none += 1
        elif not ((lo and hi) or (elo and ehi)):
            one_bound += 1
    print(
        f"- CONTROL_NOT_VERIFIED strategies (never Tier 1): {roles['CONTROL_NOT_VERIFIED']} of {len(base.funds)}"
    )
    print(f"- Only one size bound, ticket and EV (size capped at 70%, never Tier 1): {one_bound}")
    print(f"- No size data at all (always Tier 3): {none}")
    print("\n## Astorg vs Initiative & Finance\n")
    for sector in ("healthcare", "business_services"):
        for ticket in (40, 150):
            show_firm(operation(sector, ticket, ticket * 2), ["Astorg", "Initiative & Finance"])
