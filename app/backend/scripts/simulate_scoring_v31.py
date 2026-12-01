# ruff: noqa: E501  (exploration script: long f-strings print markdown tables)
"""v3.1 simulation: v3 plus five changes, still without touching the engine.

1. Fit and confidence are separate: missing data lowers the confidence, never the tier.
2. Lead capacity deduced from the portfolio: >= 2 Buyout holdings since 2021 for the firm.
3. A missing size bound is estimated from the median max/min ratio of strategies publishing both.
4. Thesis counts only comparable holdings: same sector, type not Venture/Infrastructure/Debt
   (untyped holdings count). Proof = >= 2 such holdings since 2021, or >= 1 since 2021 and >= 15%.
5. Tier 1 also needs a score >= 65. Activity and recency are graded instead of all-or-nothing.

Exploration script, not part of the app. Results and caveats: app/docs/scoring-v3-simulation.md.
Run from app/backend:
    PYTHONPATH=. .venv/bin/python scripts/simulate_scoring_v31.py > /tmp/report_v31.md
"""

from __future__ import annotations

import statistics

import simulate_scoring_v3 as v3
from simulate_scoring_v3 import (
    CANNOT_LEAD,
    FUNDS,
    HOLDINGS,
    LBO,
    MISSING,
    SUMMARY,
    W,
    _source_quality_rank,
    base,
    data,
    data_sector_codes,
    num,
    operation,
    score_operation,
    short,
    size_ratio,
    ticket_for_strategy,
    v2_rank,
    year,
)

NOT_COMPARABLE = {"Venture", "Infrastructure", "Debt"}
T1_MIN_SCORE = 65


def _ratios(pairs):
    r = [hi / lo for lo, hi in pairs if lo and hi and hi > lo]
    return statistics.median(r)


TICKET_RATIO = _ratios(
    [
        (c.min_eur_m, c.max_eur_m)
        for c in (ticket_for_strategy(data, f.strategy_id, base.tickets) for f in base.funds)
        if c
    ]
)
EV_RATIO = _ratios(
    [
        (
            num(data.strategies[f.strategy_id].get("target_ev_min_eur_m")),
            num(data.strategies[f.strategy_id].get("target_ev_max_eur_m")),
        )
        for f in base.funds
    ]
)


def complete(lo, hi, ratio):
    """Fill one missing bound with the typical ratio; returns (lo, hi, estimated)."""
    if lo and not hi:
        return lo, lo * ratio, True
    if hi and not lo:
        return hi / ratio, hi, True
    return lo, hi, False


def buyout_lead(fid):
    return (
        sum(
            1
            for h in HOLDINGS.get(fid, [])
            if h["investment_type"] == "Buyout" and (year(h) or 0) >= 2021
        )
        >= 2
    )


def criteria_v31(op, fund, v2):
    sid = fund.strategy_id
    srow = data.strategies[sid]
    fid = str(srow["fund_id"])
    codes = data_sector_codes(op.sector)
    out, check = {}, []
    lbo = op.deal_type in LBO

    # Size (30), missing bound estimated.
    ch = ticket_for_strategy(data, sid, base.tickets)
    tlo, thi, test = complete(
        ch.min_eur_m if ch else None, ch.max_eur_m if ch else None, TICKET_RATIO
    )
    elo, ehi, eest = complete(
        num(srow.get("target_ev_min_eur_m")), num(srow.get("target_ev_max_eur_m")), EV_RATIO
    )
    t = size_ratio(op.equity_ticket_eur_m, tlo, thi)
    e = size_ratio(op.enterprise_value_eur_m, elo, ehi)
    known = [r for r in (t, e) if r is not None]
    size = sum(known) / len(known) if known else None
    if size is None:
        check.append("size unknown")
    elif (t is None or test) and (e is None or eest):
        check.append("size bound estimated")
    out["size"] = W["size"] * (MISSING if size is None else size)
    tick = (
        f"{ch.min_eur_m or f'~{tlo:.0f}'}-{ch.max_eur_m or f'~{thi:.0f}'}"
        if ch and (ch.min_eur_m or ch.max_eur_m)
        else "n.d."
    )

    # Sector (25), unchanged from v3.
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
        check.append("sector unknown")
    out["sector"] = W["sector"] * (MISSING if sec is None else sec)
    specialist = sec == 1.0

    # Proven thesis (20): comparable holdings only, graded recency.
    allh = HOLDINGS.get(fid, [])
    comp = [h for h in allh if h["investment_type"] not in NOT_COMPARABLE] if lbo else list(allh)
    proof = platform = False
    if not allh:
        out["thesis"] = W["thesis"] * MISSING
        check.append("portfolio not collected")
    else:
        ins = [h for h in comp if h["sector"] in codes]
        recent = sum(1 for h in ins if (year(h) or 0) >= 2021)
        rec = 10 if recent >= 2 else 6 if recent == 1 else 3 if ins else 0
        with_sector = [h for h in comp if h["sector"]]
        share = len(ins) / len(with_sector) if with_sector else 0
        conc_w = 6 if op.deal_type == "build_up" else 10
        conc = conc_w * (1.0 if share >= 0.30 else 0.5 if share >= 0.15 else 0.0)
        plat = 4 if op.deal_type == "build_up" and ins else 0
        platform = bool(plat)
        proof = recent >= 2 or (recent >= 1 and share >= 0.15)
        out["thesis"] = rec + conc + plat

    # Type & role (10): as v3, but lead capacity can be deduced from the portfolio.
    def ratio(cid):
        c = next((c for c in v2.criteria if c.id == cid), None)
        if c is None or c.status == "missing" or c.max_points in (None, 0):
            return None
        return (c.points or 0) / c.max_points

    r5, r6 = ratio("G5"), ratio("G6")
    lead = r6 == 1.0
    if not lead and fund.buyer_role == "CONTROL_NOT_VERIFIED" and buyout_lead(fid):
        lead, r6 = True, 1.0
        check.append("lead deduced from portfolio")
    elif not lead and fund.buyer_role == "CONTROL_NOT_VERIFIED":
        check.append("lead not verified")
    out["type_role"] = W["type_role"] * (
        (25 * (MISSING if r5 is None else r5) + 15 * (MISSING if r6 is None else r6)) / 40
    )

    # Recent activity (5), graded: holdings entered since 2023.
    years = [year(h) for h in allh if year(h)]
    n23 = sum(1 for y in years if y >= 2023)
    out["activity"] = W["activity"] * (
        MISSING if not years else 1.0 if n23 >= 3 else 0.7 if n23 == 2 else 0.4 if n23 == 1 else 0.0
    )
    active = n23 >= 1

    for key, cid in (("speciality", "G8"), ("geo", "G7")):
        r = ratio(cid)
        out[key] = W[key] * (MISSING if r is None else r)

    score = round(sum(out.values()), 1)
    # Tiers on evidence; unknown data never pushes a fund down, it is flagged instead.
    size_ok_t1 = size is None or size >= 0.75
    lead_ok = lead or fund.buyer_role == "CONTROL_NOT_VERIFIED"
    if (
        size_ok_t1
        and (specialist or proof or platform)
        and lead_ok
        and score >= T1_MIN_SCORE
        and size is not None
    ):
        tier = 1
    elif (size is None or size >= 0.5) and (active or proof or specialist):
        tier = 2
    else:
        tier = 3
    flags = [c for c in check if c != "lead deduced from portfolio"]
    conf = "high" if not flags else "medium" if len(flags) == 1 else "low"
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
        "missing": len(flags),
        "conf": conf,
        "check": check,
        "quality": _source_quality_rank(fund.classification_basis),
    }


def v31_rank(op):
    res = score_operation(op, base.funds)
    passed = []
    for r in res.ranked:
        fund = FUNDS[r.strategy_id]
        if op.stake_sought == "majority" and op.deal_type in LBO and fund.buyer_role in CANNOT_LEAD:
            continue
        passed.append(criteria_v31(op, fund, r))
    passed.sort(key=lambda c: (c["tier"], -c["score"], c["missing"], c["quality"], c["sid"]))
    best = {}
    for c in passed:
        best.setdefault(c["fid"], c)
    ranked = list(best.values())
    for i, c in enumerate(ranked, 1):
        c["rank"] = i
    return ranked


def tiers(lst):
    return [sum(1 for c in lst if c["tier"] == t) for t in (1, 2, 3)]


def compare(op, top=15):
    a = v2_rank(op)
    b, _ = v3.v3_rank(op)
    c = v31_rank(op)
    print(
        f"\n### {op.sector} · ticket €{op.equity_ticket_eur_m:g}m · EV €{op.enterprise_value_eur_m:g}m\n"
    )
    print(
        f"Tiers T1/T2/T3 — v2 {'/'.join(map(str, tiers(a)))} · v3 {'/'.join(map(str, tiers(b)))} · v3.1 {'/'.join(map(str, tiers(c)))}"
    )

    def gap(lst):
        t1 = [x["score"] for x in lst if x["tier"] == 1]
        t2 = [x["score"] for x in lst if x["tier"] == 2]
        return f"{max(t2) - min(t1):+.0f}" if t1 and t2 else "n/a"

    ties = len(c) - len({x["score"] for x in c})
    print(
        f"v3.1: tied scores {ties} (v2 {len(a) - len({x['score'] for x in a})}, v3 {len(b) - len({x['score'] for x in b})}); best T2 minus weakest T1: v3 {gap(b)} pts, v3.1 {gap(c)} pts\n"
    )
    print("| # | v2 | v3 | v3.1 firm | score · tier | conf. | ticket | to check |")
    print("|---|---|---|---|---|---|---|---|")
    for i in range(top):
        x = a[i] if i < len(a) else None
        y = b[i] if i < len(b) else None
        z = c[i] if i < len(c) else None
        if not z:
            break
        print(
            f"| {i + 1} | {short(x['management_company'], 22) if x else ''} | {short(y['company'], 22) if y else ''} (T{y['tier'] if y else ''}) | "
            f"{short(z['company'], 26)} | {z['score']:g} · T{z['tier']} | {z['conf']} | {z['ticket']} | {', '.join(z['check'])} |"
        )


def spread(op):
    """Top-15 spread: standard deviation, #1 minus #10, neighbours less than 1 point apart, ties."""

    def m(scores):
        t = sorted(scores, reverse=True)[:15]
        close = sum(1 for i in range(len(t) - 1) if t[i] - t[i + 1] < 1)
        return f"{statistics.pstdev(t):.1f} · {t[0] - t[9]:.1f} · {close} · {len(t) - len(set(t))}"

    a = [x["score"] for x in v2_rank(op)]
    b = [x["score"] for x in v3.v3_rank(op)[0]]
    c = [x["score"] for x in v31_rank(op)]
    print(f"| {op.sector} {op.equity_ticket_eur_m:g} | {m(a)} | {m(b)} | {m(c)} |")


def where(op, names):
    a = v2_rank(op)
    b, _ = v3.v3_rank(op)
    c = v31_rank(op)
    print(f"\n**{op.sector}, ticket €{op.equity_ticket_eur_m:g}m**\n")
    print("| Firm | v2 | v3 | v3.1 | v3.1 to check |")
    print("|---|---|---|---|---|")

    def find(lst, key, name):
        return next((x for x in lst if name.lower() in (x[key] or "").lower()), None)

    def cell(r, with_tier):
        if not r:
            return "excluded"
        return f"{r['rank']} · {r['score']:g}{' · T' + str(r['tier']) if with_tier else ''}"

    for n in names:
        x, y, z = find(a, "management_company", n), find(b, "company", n), find(c, "company", n)
        print(
            f"| {n} | {cell(x, False)} | {cell(y, True)} | {cell(z, True)} | {', '.join(z['check']) if z else ''} |"
        )


if __name__ == "__main__":
    print("# v2 vs v3 vs v3.1 simulation (no engine change)\n")
    print(
        f"Typical ratios used to estimate a missing bound: ticket max/min {TICKET_RATIO:.1f}×, EV max/min {EV_RATIO:.1f}×."
    )
    deduced = sum(
        1
        for f in base.funds
        if f.buyer_role == "CONTROL_NOT_VERIFIED"
        and buyout_lead(str(data.strategies[f.strategy_id]["fund_id"]))
    )
    cnv = sum(1 for f in base.funds if f.buyer_role == "CONTROL_NOT_VERIFIED")
    print(
        f"Lead capacity deduced from the portfolio: {deduced} of {cnv} CONTROL_NOT_VERIFIED strategies."
    )
    for sector in ("industrials", "healthcare"):
        for ticket in (8, 30, 120):
            compare(operation(sector, ticket, ticket * 2))
    print("\n## Top-15 spread (σ · #1−#10 · gaps < 1 pt · ties)\n")
    print("| Deal | v2 | v3 | v3.1 |")
    print("|---|---|---|---|")
    for sector in ("industrials", "healthcare"):
        for ticket in (8, 30, 120):
            spread(operation(sector, ticket, ticket * 2))
    print("\n## Watched firms\n")
    for sector in ("healthcare", "industrials"):
        for ticket in (40, 150):
            where(
                operation(sector, ticket, ticket * 2),
                [
                    "Astorg",
                    "Initiative & Finance",
                    "ArchiMed",
                    "InfraVia",
                    "Chequers",
                    "PAI",
                    "Eurazeo",
                    "Sparring",
                ],
            )
