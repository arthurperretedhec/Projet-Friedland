"""Critère G9 « expérience prouvée » (codes NAF), validé pour test le 2026-11-30.

Valeurs attendues calculées à la main (app/docs/scoring.md, « Proposition G9 », mêmes fonds A à D).
Cible fictive : brasserie, NAF 11.05Z, food_beverage, LBO primaire majoritaire, France, VE 60,
ticket 15. Les quatre fonds (fictifs) passent tous les critères éliminatoires, sont BUYOUT,
CONTROL_POSSIBLE, France et affichent `transmission`.

Avec NAF : critères v2 inchangés (G1 40, G5 25, G6 15, G7 10, G8 10) + G9 en bonus jusqu'à +15,
score plafonné à 100. G9 (2026-12-01) : chaque participation comparable ajoute, à son niveau le plus
proche, 7,5 (même code complet), 5 (même classe, autre lettre), 3 (même groupe, 3 chiffres) ou 1,5
(même division) ; les trois premiers niveaux exigent un NAF vérifié.
- A, spécialiste, détient une brasserie 11.05Z vérifiée : 100 + 7,5 = 107,5 -> 100 ;
- B, spécialiste, détient des sodas 11.07A : même groupe 11.0 -> 3 -> 103 -> 100 ;
- C, spécialiste, détient une boulangerie 10.71C : division 10 ≠ 11, G9 = 0 -> 100 ;
- D, généraliste, aucun NAF : G1 = 40 × 0,5 = 20, G9 = 0 -> 20 + 25 + 15 + 10 + 10 = 80 ;
- E, généraliste, détient une brasserie 11.05Z vérifiée : 80 + 7,5 = 87,5.
A, B et C sont à égalité à 100 sans donnée manquante : les points de G9 les départagent (A, B, C).
Sans NAF (critères v2) : A, B, C = 100 ; D = 80 ; E = 80.
"""

from __future__ import annotations

import csv

import pytest
from fastapi.testclient import TestClient

from app.data.naf_codes import holding_nafs_by_fund, load_site_nafs
from app.data.portfolio_extended import Holding
from app.logic.scoring import Fund, Operation, score_operation
from app.logic.scoring.models import HoldingNaf
from app.main import app

BASE_FUND = {
    "ticket_min_eur_m": 5,
    "ticket_max_eur_m": 50,
    "stake": "majority",
    "deal_types": ["primary_lbo"],
    "primary_bucket": "BUYOUT",
    "buyer_role": "CONTROL_POSSIBLE",
    "geography_tags": ["France"],
    "transaction_modifiers": ["transmission"],
}


def naf(name: str, code: str, verified: bool = True) -> HoldingNaf:
    return HoldingNaf(company_name=name, naf_code=code, verified=verified)


def fund(strategy_id: str, sectors: list[str], holdings: tuple[HoldingNaf, ...] = ()) -> Fund:
    return Fund(strategy_id=strategy_id, sectors=sectors, holding_nafs=holdings, **BASE_FUND)


FUNDS = [
    fund("fund-a", ["food_beverage"], (naf("Brasserie Fictive", "11.05Z"),)),
    fund("fund-b", ["food_beverage"], (naf("Sodas Fictifs", "11.07A"),)),
    fund("fund-c", ["food_beverage"], (naf("Boulangerie Fictive", "10.71C"),)),
    fund("fund-d", ["generalist"]),
    fund("fund-e", ["generalist"], (naf("Brasserie Fictive 2", "11.05Z"),)),
]


def operation(naf_code: str | None) -> Operation:
    return Operation(
        operation_id="brasserie",
        company_name="Brasserie cible (fictive)",
        deal_type="primary_lbo",
        equity_ticket_eur_m=15,
        enterprise_value_eur_m=60,
        sector="food_beverage",
        stake_sought="majority",
        analysis_date="2026-11-30",
        naf_code=naf_code,
    )


def scores(result) -> dict[str, float]:
    return {r.strategy_id: r.score for r in result.ranked}


def g9(result, strategy_id: str):
    ranked = next(r for r in result.ranked if r.strategy_id == strategy_id)
    return next(c for c in ranked.criteria if c.id == "G9")


def test_hand_worked_examples_with_a_naf_code():
    result = score_operation(operation("11.05Z"), FUNDS)
    assert result.config_version == "2026-12-01-v2-naf-depth"
    assert scores(result) == {
        "fund-a": 100,
        "fund-b": 100,
        "fund-c": 100,
        "fund-e": 87.5,
        "fund-d": 80,
    }
    assert [r.strategy_id for r in result.ranked] == [
        "fund-a",
        "fund-b",
        "fund-c",
        "fund-e",
        "fund-d",
    ]
    assert g9(result, "fund-a").bonus is True
    assert g9(result, "fund-a").points == 7.5
    assert g9(result, "fund-a").status == "partial"
    assert g9(result, "fund-b").points == 3
    assert g9(result, "fund-e").points == 7.5
    assert "Brasserie Fictive (11.05Z)" in g9(result, "fund-a").explanation
    assert g9(result, "fund-b").status == "partial"
    assert "same group" in g9(result, "fund-b").explanation
    assert g9(result, "fund-c").status == "none"


def test_without_naf_code_scores_are_unchanged():
    result = score_operation(operation(None), FUNDS)
    assert result.config_version == "2026-11-25-v2"
    assert scores(result) == {
        "fund-a": 100,
        "fund-b": 100,
        "fund-c": 100,
        "fund-d": 80,
        "fund-e": 80,
    }
    assert all(c.id != "G9" for r in result.ranked for c in r.criteria)


def test_holding_code_for_the_target_is_ignored():
    # 70.10Z (siège social) ne dit pas le métier : on reste sur les critères v2.
    assert score_operation(operation("70.10Z"), FUNDS).config_version == "2026-11-25-v2"


def test_no_naf_known_is_a_bonus_not_missing_data():
    result = score_operation(operation("11.05Z"), FUNDS)
    d = next(r for r in result.ranked if r.strategy_id == "fund-d")
    assert g9(result, "fund-d").status == "none"
    assert g9(result, "fund-d").points == 0
    assert "No holding of this fund has a known NAF code" in g9(result, "fund-d").explanation
    assert d.missing_data == []
    assert d.confidence.criteria_known == d.confidence.criteria_total


def test_estimated_naf_counts_only_for_the_field():
    # Généraliste (80 sans G9) : le NAF estimé ne vaut que la division, +1,5 -> 81,5.
    estimated = fund("fund-x", ["generalist"], (naf("Brasserie estimée", "11.05Z", False),))
    result = score_operation(operation("11.05Z"), [estimated])
    assert g9(result, "fund-x").status == "partial"
    assert result.ranked[0].score == 81.5


def test_more_and_closer_holdings_give_more_points():
    # Cible : boulangerie-pâtisserie artisanale 10.71C ; fonds généralistes (80 sans G9).
    two_exact = fund(
        "fund-2", ["generalist"], (naf("Boulangerie 1", "10.71C"), naf("B2", "10.71C"))
    )
    three_exact = fund(
        "fund-3",
        ["generalist"],
        (naf("B1", "10.71C"), naf("B2", "10.71C"), naf("B3", "10.71C")),
    )
    levels = fund(
        "fund-l",
        ["generalist"],
        # 10.71A même classe autre lettre (5), 10.73A même groupe 10.7 (3), 10.11Z division (1,5).
        (
            naf("Boulangerie industrielle", "10.71A"),
            naf("Pâtes", "10.73A"),
            naf("Viande", "10.11Z"),
        ),
    )
    one_exact = fund("fund-1", ["generalist"], (naf("B1", "10.71C"),))
    result = score_operation(operation("10.71C"), [two_exact, three_exact, levels, one_exact])
    assert scores(result) == {"fund-2": 95, "fund-3": 95, "fund-l": 89.5, "fund-1": 87.5}
    assert g9(result, "fund-2").status == "full" and g9(result, "fund-2").points == 15
    assert g9(result, "fund-3").points == 15  # 3 × 7,5 = 22,5, plafonné à 15
    assert g9(result, "fund-l").points == 9.5
    assert g9(result, "fund-1").points == 7.5


def test_other_weights_are_unchanged_with_a_naf_code():
    result = score_operation(operation("11.05Z"), FUNDS)
    a = next(r for r in result.ranked if r.strategy_id == "fund-a")
    weights = {c.id: c.max_points for c in a.criteria if c.kind == "graded"}
    assert weights == {"G1": 40, "G5": 25, "G6": 15, "G7": 10, "G8": 10, "G9": 15}
    assert [c.id for c in a.criteria if c.kind == "graded" and c.bonus] == ["G9"]


def test_holding_codes_of_holdings_are_ignored():
    top = fund("fund-h", ["food_beverage"], (naf("Holding Fictive", "64.20Z"),))
    result = score_operation(operation("11.05Z"), [top])
    assert g9(result, "fund-h").explanation.startswith("No holding of this fund")


def test_invalid_naf_code_is_refused():
    with pytest.raises(ValueError):
        operation("1105Z")


# --- Lecture des fichiers de data/naf_lookup --------------------------------------------------

COLUMNS = ("company_website", "company_naf_code", "naf_source", "name_check", "holding_code")


def write_part(tmp_path, rows):
    folder = tmp_path / "naf_lookup"
    folder.mkdir()
    with (folder / "part-1-of-1.csv").open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS)
        writer.writeheader()
        for row in rows:
            writer.writerow(dict(zip(COLUMNS, row, strict=True)))


def test_only_checked_rows_are_used(tmp_path):
    write_part(
        tmp_path,
        [
            ("https://ok.fr/", "11.05Z", "legal_notice", "ok", ""),
            ("https://check.fr/", "11.05Z", "legal_notice", "to_check", ""),
            ("https://holding.fr/", "64.20Z", "legal_notice", "ok", "yes"),
            ("https://estimate.fr/", "11.07A", "ai_estimated", "", ""),
            ("https://nothing.fr/", "", "no_siren", "", ""),
        ],
    )
    assert load_site_nafs(tmp_path) == {
        "https://ok.fr/": ("11.05Z", True),
        "https://estimate.fr/": ("11.07A", False),
    }


def holding(name: str, website: str | None, instrument: str = "equity") -> Holding:
    return Holding(
        fund_id="fund-001",
        company_name=name,
        entry_year=None,
        country="France",
        instrument=instrument,
        description=None,
        description_short=None,
        description_short_by_ai=False,
        source_url="https://fund.example/portfolio",
        order=1,
        website=website,
    )


def test_holdings_are_joined_by_website_equity_only():
    held = {
        "fund-001": (
            holding("Brasserie", "www.ok.fr"),
            holding("Prêt", "ok.fr", instrument="debt"),
            holding("Sans site", None),
        )
    }
    by_fund = holding_nafs_by_fund(held, {"https://www.ok.fr/": ("11.05Z", True)})
    assert by_fund == {"fund-001": (naf("Brasserie", "11.05Z"),)}


# --- Route POST /api/score ------------------------------------------------------------

REQUEST = {
    "deal_type": "primary_lbo",
    "sector": "food_beverage",
    "equity_ticket_eur_m": 15,
    "stake_sought": "majority",
    "enterprise_value_eur_m": 60,
    "company_name": "Brasserie test",
}


def test_route_uses_g9_only_with_a_naf_code():
    with TestClient(app) as client:
        without = client.post("/api/score", json=REQUEST).json()
        with_naf = client.post("/api/score", json=REQUEST | {"naf_code": "11.05z"}).json()
        refused = client.post("/api/score", json=REQUEST | {"naf_code": "brasserie"})
    assert without["config_version"] == "2026-11-25-v2"
    assert with_naf["config_version"] == "2026-12-01-v2-naf-depth"
    assert refused.status_code == 422
    assert "NAF code must look like 11.05Z" in refused.json()["error"]["message"]


# --- Configuration -------------------------------------------------------------------------------


def test_bonus_weight_is_outside_the_100_points():
    import copy

    from app.logic.scoring import ConfigError, load_config
    from app.logic.scoring.config import SCORING_CONFIG_NAF

    assert load_config(SCORING_CONFIG_NAF).version == "2026-12-01-v2-naf-depth"
    # Sans le drapeau bonus, les poids font 115 : configuration refusée.
    not_bonus = copy.deepcopy(SCORING_CONFIG_NAF)
    next(c for c in not_bonus["graded"] if c["id"] == "G9")["bonus"] = False
    with pytest.raises(ConfigError, match="font 115"):
        load_config(not_bonus)
