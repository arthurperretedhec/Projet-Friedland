"""Tests de la route POST /api/score (vraie base, critères v2 par défaut).

Valeurs attendues : cas SC5 d'acceptance.md, calculé à la main (Abenex Industries 9.0, 90).
"""

from __future__ import annotations

import dataclasses
from datetime import date
from types import MappingProxyType

import pytest
from fastapi.testclient import TestClient

import app.api.score as score_module
from app.api.score import build_scoring_base
from app.data.screening_exclusions import load_screening_exclusions
from app.main import app

LBO_SMALL = {
    "deal_type": "primary_lbo",
    "sector": "industrials",
    "equity_ticket_eur_m": 15,
    "stake_sought": "majority",
    "enterprise_value_eur_m": 40,
    "company_name": "PME industrielle (exemple)",
    "analysis_date": "2026-11-25",
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


# --- Appel réussi -----------------------------------------------------------------------------


def test_lbo_small_returns_the_company_ranking_with_abenex_at_90(client):
    response = client.post("/api/score", json=LBO_SMALL)
    assert response.status_code == 200
    body = response.json()
    assert body["config_version"] == "2026-11-25-v2"
    assert body["message"] is None
    assert body["counts"]["strategies_total"] == len(app.state.scoring_base.funds)
    assert (
        body["counts"]["strategies_ranked"] + body["counts"]["strategies_excluded"]
        == body["counts"]["strategies_total"]
    )
    assert body["counts"]["companies_ranked"] == len(body["companies"])
    # Abenex Capital (SC5, calculé à la main) : meilleure stratégie Abenex Industries 9.0,
    # 40 + 25 + 15 + 10 + 0 = 90, aucune donnée manquante, confiance élevée.
    abenex = next(c for c in body["companies"] if c["management_company"] == "Abenex Capital SAS")
    assert abenex["best_strategy_id"] == "str-abenex-industries-90"
    assert abenex["score"] == 90
    assert abenex["missing_data"] == []
    assert abenex["confidence"] == {
        "criteria_known": 9,
        "criteria_total": 9,
        "level": "high",
        "missing_data": [],
    }
    graded = {c["id"]: c["points"] for c in abenex["criteria"] if c["kind"] == "graded"}
    assert graded == {"G1": 40, "G5": 25, "G6": 15, "G7": 10, "G8": 0}
    assert all(c["explanation"] for c in abenex["criteria"])
    assert [o["strategy_id"] for o in abenex["other_strategies"]] == ["str-abenex-smallcap-ii"]


def test_ranking_is_ordered_and_excluded_funds_have_a_reason(client):
    body = client.post("/api/score", json=LBO_SMALL).json()
    companies = body["companies"]
    assert [c["rank"] for c in companies] == list(range(1, len(companies) + 1))
    scores = [c["score"] for c in companies]
    assert scores == sorted(scores, reverse=True)
    assert len(body["excluded"]) == body["counts"]["strategies_excluded"]
    assert all(e["exclusion_reasons"] for e in body["excluded"])
    antin = next(e for e in body["excluded"] if e["strategy_id"] == "str-antin-flagship")
    assert antin["exclusion_reasons"][0].startswith("Deal type")


def test_optional_fields_have_defaults(client):
    payload = {k: v for k, v in LBO_SMALL.items() if k not in ("company_name", "analysis_date")}
    body = client.post("/api/score", json=payload).json()
    assert body["company_name"] == "Unnamed deal"
    assert body["analysis_date"] == date.today().isoformat()
    assert body["counts"]["companies_ranked"] == len(body["companies"])


# --- Entrées invalides ------------------------------------------------------------------------


def test_invalid_values_are_refused_with_field_messages(client):
    payload = {
        **LBO_SMALL,
        "deal_type": "seed",
        "sector": "aerospace",
        "equity_ticket_eur_m": 0,
        "stake_sought": "both",
        "unexpected": 1,
    }
    response = client.post("/api/score", json=payload)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "invalid_request"
    details = {d["field"]: d["message"] for d in error["details"]}
    assert details["deal_type"].startswith('unknown deal type "seed"')
    assert "primary_lbo" in details["deal_type"]  # les valeurs autorisées sont listées
    assert details["sector"].startswith('unknown sector "aerospace"')
    assert "generalist" not in details["sector"]  # pas un secteur d'opération
    assert details["equity_ticket_eur_m"] == "must be strictly greater than 0"
    assert details["stake_sought"].startswith('unknown stake "both"')
    assert details["unexpected"] == "unknown field"
    assert error["message"].startswith("Invalid request: ")


@pytest.mark.parametrize(
    ("change", "field", "message"),
    [
        ({"equity_ticket_eur_m": -5}, "equity_ticket_eur_m", "must be strictly greater than 0"),
        ({"equity_ticket_eur_m": "quinze"}, "equity_ticket_eur_m", "must be a number"),
        ({"analysis_date": "25/11/2026"}, "analysis_date", "invalid date"),
    ],
)
def test_single_invalid_field(client, change, field, message):
    response = client.post("/api/score", json={**LBO_SMALL, **change})
    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert len(details) == 1
    assert details[0]["field"] == field
    assert details[0]["message"].startswith(message)


FINITE_MESSAGE = "must be a finite number (Infinity and NaN are not accepted)"


def _post_raw(client, ticket: str, ev: str):
    """Corps JSON écrit à la main : Infinity, NaN et 1e999 ne sont pas du JSON standard, mais le
    lecteur JSON de Python les accepte (1e999 devient l'infini)."""
    body = (
        '{"deal_type": "primary_lbo", "sector": "industrials", "stake_sought": "majority", '
        f'"equity_ticket_eur_m": {ticket}, "enterprise_value_eur_m": {ev}}}'
    )
    return client.post("/api/score", content=body, headers={"content-type": "application/json"})


@pytest.mark.parametrize(
    ("ticket", "ev", "field"),
    [
        ("Infinity", "40", "equity_ticket_eur_m"),  # accepté (200) avant la correction
        ("1e999", "40", "equity_ticket_eur_m"),  # même infini, écrit autrement
        ("15", "NaN", "enterprise_value_eur_m"),  # refusé avant, mais avec « > 0 »
        ("15", "Infinity", "enterprise_value_eur_m"),
        ("NaN", "40", "equity_ticket_eur_m"),
        ("-Infinity", "40", "equity_ticket_eur_m"),  # relecture : refusé avant « > 0 »
    ],
)
def test_infinity_and_nan_are_refused_with_a_clear_message(client, ticket, ev, field):
    response = _post_raw(client, ticket, ev)
    assert response.status_code == 422
    assert response.json()["error"]["details"] == [{"field": field, "message": FINITE_MESSAGE}]


def test_both_amounts_non_finite_give_one_detail_per_field(client):
    details = _post_raw(client, "Infinity", "NaN").json()["error"]["details"]
    assert details == [
        {"field": "equity_ticket_eur_m", "message": FINITE_MESSAGE},
        {"field": "enterprise_value_eur_m", "message": FINITE_MESSAGE},
    ]


MAX_MESSAGE = "must be at most 100000 (amounts are in €m)"


@pytest.mark.parametrize(
    ("ticket", "ev", "field"),
    [
        ("100001", "200000", "equity_ticket_eur_m"),
        ("15", "1e308", "enterprise_value_eur_m"),  # fini mais absurde : accepté (200) avant
        ("1e308", "40", "equity_ticket_eur_m"),
    ],
)
def test_amounts_above_100_000_eur_m_are_refused(client, ticket, ev, field):
    details = _post_raw(client, ticket, ev).json()["error"]["details"]
    assert {"field": field, "message": MAX_MESSAGE} in details


def test_amounts_exactly_at_the_cap_are_accepted(client):
    assert _post_raw(client, "100000", "100000").status_code == 200


@pytest.mark.parametrize(
    "ticket",
    ["true", "false", '"15"', '"inf"', '"1_000"'],  # true et "15" acceptés (200) avant
)
def test_amounts_must_be_real_json_numbers(client, ticket):
    details = _post_raw(client, ticket, "40").json()["error"]["details"]
    assert details == [{"field": "equity_ticket_eur_m", "message": "must be a number"}]


def test_integer_and_decimal_json_numbers_stay_accepted(client):
    assert _post_raw(client, "15", "40").status_code == 200
    assert _post_raw(client, "15.5", "40.25").status_code == 200


def test_refused_values_are_shortened_in_the_error_message(client):
    long_value = "x" * 5000
    response = client.post("/api/score", json={**LBO_SMALL, "deal_type": long_value})
    error = response.json()["error"]
    detail = error["details"][0]["message"]
    assert detail.startswith('unknown deal type "' + "x" * 40 + '…"; allowed values: ')
    assert long_value not in error["message"]
    assert len(response.content) < 1000


def test_minority_deal_applies_the_minority_lead_capacity_rule(client):
    """G6 sur une opération minoritaire (scoring.md, « Capacité à mener ») :
    MINORITY_CAPITAL_PARTNER 15 / 15 ; CONTROL_POSSIBLE et CONTROL_NOT_VERIFIED 7,5 / 15 ;
    autres rôles 0. Valeurs écrites à la main depuis la règle, pas tirées du moteur."""
    expected = {
        "MINORITY_CAPITAL_PARTNER": ("full", 15.0),
        "CONTROL_POSSIBLE": ("partial", 7.5),
        "CONTROL_NOT_VERIFIED": ("partial", 7.5),
    }
    payload = {
        "deal_type": "growth",
        "sector": "software_it",
        "stake_sought": "minority",
        "equity_ticket_eur_m": 8,
        "enterprise_value_eur_m": 30,
    }
    response = client.post("/api/score", json=payload)
    assert response.status_code == 200
    companies = response.json()["companies"]
    assert companies
    strategies = client.app.state.investor_data.strategies
    seen = set()
    for company in companies:
        role = strategies[company["best_strategy_id"]]["buyer_role"]
        g6 = next(c for c in company["criteria"] if c["id"] == "G6")
        status, points = expected.get(role, ("none", 0.0))
        assert (g6["status"], g6["points"], g6["max_points"]) == (status, points, 15.0), role
        assert "minority" in g6["explanation"]
        seen.add(status)
    # Le test n'a de sens que si la règle est exercée sur ses trois niveaux.
    assert seen == {"full", "partial", "none"}

    # Même opération en majoritaire : un fonds de contrôle classé dans les deux cas passe de
    # 7,5 / 15 (minoritaire) à 15 / 15 (majoritaire).
    majority = client.post("/api/score", json={**payload, "stake_sought": "majority"}).json()
    g6_majority = {
        c["best_strategy_id"]: next(k for k in c["criteria"] if k["id"] == "G6")
        for c in majority["companies"]
    }
    control_in_both = [
        c["best_strategy_id"]
        for c in companies
        if strategies[c["best_strategy_id"]]["buyer_role"] == "CONTROL_POSSIBLE"
        and c["best_strategy_id"] in g6_majority
    ]
    assert control_in_both  # sinon la comparaison ne vérifierait rien
    for strategy_id in control_in_both:
        g6 = g6_majority[strategy_id]
        assert (g6["status"], g6["points"]) == ("full", 15.0), strategy_id


def test_missing_required_field(client):
    payload = {k: v for k, v in LBO_SMALL.items() if k != "sector"}
    details = client.post("/api/score", json=payload).json()["error"]["details"]
    assert details == [{"field": "sector", "message": "required field missing"}]


def test_body_that_is_not_json(client):
    response = client.post(
        "/api/score", content="pas du json", headers={"content-type": "application/json"}
    )
    assert response.status_code == 422
    assert response.json()["error"]["details"][0] == {
        "field": "request body",
        "message": "invalid JSON",
    }


# --- Aucun fonds compatible -------------------------------------------------------------------


def test_no_compatible_fund_returns_an_empty_ranking_and_a_message(client):
    # Sur la base complète, aucune opération n'exclut les 153 stratégies (une donnée manquante
    # n'exclut jamais). On utilise donc une sous-partie de la vraie base : les 3 stratégies
    # d'Antin Infrastructure Partners, toutes hors PE (infrastructure_equity), donc exclues
    # d'un LBO.
    full = app.state.scoring_base
    antin = {sid: row for sid, row in full.data.strategies.items() if sid.startswith("str-antin-")}
    assert len(antin) == 3
    subset = dataclasses.replace(full.data, strategies=MappingProxyType(antin))
    app.state.scoring_base = build_scoring_base(subset)
    try:
        response = client.post("/api/score", json=LBO_SMALL)
    finally:
        app.state.scoring_base = full
    assert response.status_code == 200
    body = response.json()
    assert body["companies"] == []
    assert body["message"] == "No fund in the database is compatible with this deal."
    assert body["counts"] == {
        "strategies_total": 3,
        "strategies_ranked": 0,
        "strategies_excluded": 3,
        "companies_ranked": 0,
    }
    assert all("Deal type" in e["exclusion_reasons"][0] for e in body["excluded"])


# --- Chargement unique ------------------------------------------------------------------------


def test_base_is_translated_once_at_startup_not_per_call(client, monkeypatch):
    base = app.state.scoring_base

    def fail(*args, **kwargs):
        raise AssertionError("la base ne doit pas être retraduite à chaque appel")

    monkeypatch.setattr(score_module, "funds_from_base", fail)
    for _ in range(2):
        assert client.post("/api/score", json=LBO_SMALL).status_code == 200
    assert app.state.scoring_base is base
    n_excluded = sum(
        row["fund_id"] in load_screening_exclusions()
        for row in base.data.strategies.values()
    )
    assert len(base.funds) == len(base.data.strategies) - n_excluded


# --- Fiche publiée de la meilleure stratégie (écran de classement, 2026-11-26) ----------------


def test_each_company_carries_the_published_profile_of_its_best_strategy(client):
    # Valeurs lues à la main dans data/strategies.csv, ligne 2 (Abenex Industries 9.0) :
    # ticket 5-20 M€, VE min non publiée, VE max 60 M€, site et source renseignés.
    body = client.post("/api/score", json=LBO_SMALL).json()
    abenex = next(c for c in body["companies"] if c["management_company"] == "Abenex Capital SAS")
    profile = dict(abenex["profile"])
    latest = profile.pop("latest_investments_france")
    in_sector = profile.pop("sector_investments")
    for logo_field in ("logo_url", "logo_white", "logo_verified"):  # testés à part
        profile.pop(logo_field)
    # La base stratégies est prioritaire pour Abenex Industries 9.0 (5–20 M€).
    assert profile.pop("ticket") == {
        "label": "Abenex Industries 9.0",
        "min_eur_m": 5,
        "max_eur_m": 20,
        "source_type": "base",
        "source_url": "https://www.abenex.com/en/publications/abenex-industries-9-fund-first-closing",
        "to_confirm": False,
    }
    assert profile.pop("holdings_collected") is True
    # data/fund_vehicles.csv, ligne 2 (lue à la main) : objectif de 150 M€, 2026, site d'Abenex.
    assert profile.pop("last_vehicle") == {
        "name": "Abenex Industries 9.0",
        "size_eur_m": 150,
        "year": 2026,
        "size_type": "target",
        "source_url": "https://www.abenex.com/en/publications/abenex-industries-9-fund-first-closing",
        "to_confirm": False,
    }
    assert profile == {
        "website": "https://www.abenex.com/en",
        "source_url": "https://www.abenex.com/en/publications/abenex-industries-9-fund-first-closing",
        "last_fund_name": "Abenex Industries 9.0",
        "equity_ticket_min_eur_m": 5,
        "equity_ticket_max_eur_m": 20,
        "target_ev_min_eur_m": None,
        "target_ev_max_eur_m": 60,
    }
    # portfolio_extended.csv (site Abenex, 2026-11-26) : equity, pays France ou non publié, plus
    # récentes d'abord ; Zato (2025) n'y est pas car sa description publiée la dit italienne.
    # Colonne France sans les sociétés déjà citées dans la colonne secteur (Tethys).
    assert [(i["company_name"], i["entry_year"]) for i in latest] == [
        ("Santis LAB", 2024),
        ("Only", 2024),
        ("Phenomen", 2023),
    ]
    assert latest[0]["description_short_by_ai"] is True
    # Colonne secteur (industrie, tous pays, plus récentes d'abord) : secteurs classés par l'IA chez
    # Abenex, qui n'en publie pas ; Zato (Italie) y figure, Tethys (2026) en tête.
    assert [(i["company_name"], i["entry_year"]) for i in in_sector] == [
        ("Tethys", 2026),
        ("Zato", 2025),
        ("Origin Group", 2022),
    ]
    assert all(i["sector"] == "INDUSTRIALS" and i["sector_by_ai"] for i in in_sector)
    assert all("profile" in c for c in body["companies"])


def test_excluded_companies_are_funds_absent_from_the_ranking(client):
    body = client.post("/api/score", json=LBO_SMALL).json()
    ranked = {c["fund_id"] for c in body["companies"]}
    excluded = body["excluded_companies"]
    assert excluded, "LBO small exclut au moins une société de gestion entière"
    for company in excluded:
        assert company["fund_id"] not in ranked
        assert company["strategies"] and all(
            s["fund_id"] == company["fund_id"] and s["exclusion_reasons"]
            for s in company["strategies"]
        )
    # Toute stratégie exclue d'une société absente du classement figure dans excluded_companies.
    listed = {s["strategy_id"] for c in excluded for s in c["strategies"]}
    expected = {s["strategy_id"] for s in body["excluded"] if s["fund_id"] not in ranked}
    assert listed == expected


def test_profile_turns_blank_text_into_none():
    from app.api.score import _text

    assert _text("  ") is None
    assert _text(None) is None
    assert _text(" https://x.fr ") == "https://x.fr"


def test_food_deal_shows_demea_food_holdings_with_their_descriptions(client):
    food = {**LBO_SMALL, "sector": "food_beverage"}
    body = client.post("/api/score", json=food).json()
    demea = next(c for c in body["companies"] if c["fund_id"] == "fund-038")
    # Participations equity de DEMEA classées FOOD_AGRI, plus récentes d'abord (site DEMEA :
    # Polaris et L2PI 2026, Vincent Guerlais 2025) ; descriptions lues sur leurs sites.
    names = [(i["company_name"], i["entry_year"]) for i in demea["profile"]["sector_investments"]]
    assert names == [("Polaris", 2026), ("L2PI", 2026), ("Vincent Guerlais", 2025)]
    assert all(i["description_short"] for i in demea["profile"]["sector_investments"])
    france = [i["company_name"] for i in demea["profile"]["latest_investments_france"]]
    assert france == ["Sophie Lebreuilly", "Marbour", "Isnard"]  # suivantes, sans doublon


def test_profile_carries_the_logo_when_collected(client):
    body = client.post("/api/score", json=LBO_SMALL).json()
    abenex = next(c for c in body["companies"] if c["fund_id"] == "fund-001")
    # data/fund_logos.csv : Abenex vient de l'annuaire France Invest (vérifié).
    assert abenex["profile"]["logo_url"].startswith("https://france-invest.")
    assert abenex["profile"]["logo_verified"] is True


def test_local_logo_file_is_served_as_a_relative_path(client):
    # data/fund_logos.csv : CAPZA (fund-031) a un logo en fichier local (frontend/public/logos/),
    # extrait de son site le 2026-11-27 ; un chemin « /logos/... » est accepté comme une URL https.
    body = client.post("/api/score", json=LBO_SMALL).json()
    capza = next(
        c for c in body["companies"] + body["excluded_companies"] if c["fund_id"] == "fund-031"
    )
    assert capza["profile"]["logo_url"] == "/logos/fund-031.png"
    assert capza["profile"]["logo_white"] is True


def test_profile_uses_only_the_ticket_selected_for_scoring():
    from app.data.fund_tickets import FundTicket
    from app.data.investors import load_investors
    from app.logic.scoring.real_data import fund_from_strategy

    data = load_investors()
    unrelated = FundTicket("Unrelated vehicle", 500, 600, "web", "", True)
    tickets = {"fund-001": (unrelated,)}
    known = "str-abenex-industries-90"
    unknown = "str-abenex-smallcap-ii"
    profile = score_module.fund_profile(data, known, tickets=tickets)
    assert profile.ticket is not None
    assert (profile.ticket.min_eur_m, profile.ticket.max_eur_m) == (5, 20)
    scored = fund_from_strategy(data, known, tickets)
    assert (scored.ticket_min_eur_m, scored.ticket_max_eur_m) == (3.75, 25)
    assert score_module.fund_profile(data, unknown, tickets=tickets).ticket is None

    general = FundTicket("", 10, 40, "web", "https://example.org/ticket", True)
    tickets = {"fund-001": (unrelated, general)}
    profile = score_module.fund_profile(data, unknown, tickets=tickets)
    assert profile.ticket is not None
    assert (profile.ticket.min_eur_m, profile.ticket.max_eur_m) == (10, 40)
    assert profile.ticket.source_type == "web" and profile.ticket.to_confirm


@pytest.mark.parametrize(
    ("ticket", "excluded"), [(11.24, True), (11.25, False), (125, False), (125.01, True)]
)
def test_argos_climate_applies_tolerance_to_the_public_ticket(client, ticket, excluded):
    response = client.post(
        "/api/score",
        json={**LBO_SMALL, "equity_ticket_eur_m": ticket, "enterprise_value_eur_m": 150},
    )
    assert response.status_code == 200
    excluded_ids = {row["strategy_id"] for row in response.json()["excluded"]}
    assert ("str-argos-climate" in excluded_ids) == excluded


# --- Dernier fonds levé (data/fund_vehicles.csv), bandeau « Amount » / « Vintage » -------------


def test_profile_has_no_last_vehicle_when_nothing_is_public(client):
    # Une ligne sans taille ni année (rien de public) ne crée pas de « dernier fonds » vide.
    base = app.state.scoring_base
    empty = [f for f, v in base.vehicles.items() if v.size_eur_m is None and v.year is None]
    assert empty, "fund_vehicles.csv should keep some rows empty on purpose"
    sid = next(s for s, row in base.data.strategies.items() if str(row["fund_id"]) == empty[0])
    profile = score_module.fund_profile(base.data, sid, vehicles=base.vehicles)
    assert profile.last_vehicle is None
