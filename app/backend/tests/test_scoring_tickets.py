"""Tickets des critères E2/E3 : base, puis classeur des tickets (data/fund_tickets.csv).

Règle validée par Arthur le 2026-11-29 (app/docs/scoring.md, « Tickets ») :
1. strategies.csv si une borne est remplie ; 2. sinon le ticket du classeur au même label (label
identique, puis label approché) ; 3. sinon le ticket général de la société (label vide) ;
4. sinon donnée manquante. On n'applique jamais le ticket d'une autre stratégie.
Tolérance : le fonds passe si 0,75 x minimum publié <= ticket <= 1,25 x maximum publié.
Valeurs attendues recopiées à la main des lignes des CSV (numéro de ligne en commentaire).
"""

from __future__ import annotations

from datetime import date

import pytest

from app.data.fund_tickets import FundTicket, load_fund_tickets
from app.data.investors import load_investors
from app.logic.scoring import Operation, score_operation
from app.logic.scoring.real_data import (
    annotate_ticket_sources,
    fund_from_strategy,
    ticket_for_strategy,
)

DATA_CHANGED = "strategies.csv ou fund_tickets.csv a changé : refaire le calcul à la main"


@pytest.fixture(scope="module")
def data():
    return load_investors()


@pytest.fixture(scope="module")
def tickets():
    return load_fund_tickets()


def operation(ticket, deal_type="primary_lbo", stake="majority", sector="food_beverage"):
    return Operation(
        operation_id="t",
        company_name="t",
        deal_type=deal_type,
        equity_ticket_eur_m=ticket,
        enterprise_value_eur_m=60,
        sector=sector,
        stake_sought=stake,
        analysis_date=date(2026, 11, 29),
    )


def scored(data, tickets, strategy_id, op):
    fund = fund_from_strategy(data, strategy_id, tickets)
    result = annotate_ticket_sources(score_operation(op, [fund]), op, data, tickets)
    return (result.ranked or result.excluded)[0]


def criterion(result, criterion_id):
    return next(c for c in result.criteria if c.id == criterion_id)


# --- Source du ticket : les 4 cas de la règle -------------------------------------------------


def test_a_ticket_in_strategies_csv_is_kept(data, tickets):
    # strategies.csv ligne 2, str-abenex-industries-90 : equity_ticket 5 à 20 (la base gagne,
    # même si le classeur a aussi « Abenex Industries 9.0 » 5-20, fund_tickets.csv ligne 2).
    choice = ticket_for_strategy(data, "str-abenex-industries-90", tickets)
    assert (choice.min_eur_m, choice.max_eur_m, choice.source) == (5, 20, "base")


def test_b_same_label_in_the_workbook_is_used(data, tickets):
    # Le label exact de Sodero correspond au ticket publié de 0,5 à 10 M€.
    choice = ticket_for_strategy(data, "str-sodero-development", tickets)
    assert (choice.min_eur_m, choice.max_eur_m) == (0.5, 10)
    assert (choice.source, choice.label) == ("workbook_label", "Sodero - Capital Développement")


@pytest.mark.parametrize(
    ("strategy_id", "label", "bounds"),
    [
        ("str-pai-mid-market", "PAI Mid-Market", (50, 150)),  # « PAI Mid-Market Fund », ligne 89
        ("str-raise-invest", "RAISE Invest", (10, 60)),  # ligne 96
        ("str-raise-impact", "RAISE Impact", (5, 30)),  # ligne 97
    ],
)
def test_b_approximate_label_is_used(data, tickets, strategy_id, label, bounds):
    choice = ticket_for_strategy(data, strategy_id, tickets)
    assert (choice.min_eur_m, choice.max_eur_m) == bounds
    assert (choice.source, choice.label) == ("workbook_label_approx", label)


def test_c_only_a_general_ticket_of_the_company_is_used(data, tickets):
    # str-ext-arlane-smallcap, tickets vides ; fund_tickets.csv ligne 25 : fund-018 ARLANE,
    # label vide, 5 à 20.
    choice = ticket_for_strategy(data, "str-ext-arlane-smallcap", tickets)
    assert (choice.min_eur_m, choice.max_eur_m, choice.source) == (5, 20, "workbook_general")


@pytest.mark.parametrize(
    "strategy_id",
    [
        # Aucune ligne pour sa société dans le classeur (DEMEA Agro en a une depuis le 2026-11-30).
        "str-access-smallcap-coinvest",
        # Société avec un seul ticket, pour une AUTRE stratégie (ligne 102, « Sodero - Capital
        # Développement ») : on ne l'applique jamais à « Sodero - Capital Transmission ».
        "str-sodero-transmission",
        # CAPZA : tickets « CAPZA MidCap » et « CAPZA MidMarket » (lignes 38-39), pas « Flex ».
        "str-capza-flex",
    ],
)
def test_d_nothing_means_missing_data(data, tickets, strategy_id):
    assert ticket_for_strategy(data, strategy_id, tickets) is None
    fund = fund_from_strategy(data, strategy_id, tickets)
    assert (fund.ticket_min_eur_m, fund.ticket_max_eur_m) == (None, None)


def test_without_the_workbook_only_the_base_is_used(data):
    assert ticket_for_strategy(data, "str-ext-arlane-smallcap", {}) is None
    assert ticket_for_strategy(data, "str-abenex-industries-90", {}).source == "base"


# --- Tolérance 0,75 x minimum, 1,25 x maximum -------------------------------------------------


def test_tolerance_bounds_given_to_the_engine(data, tickets):
    # ARLANE 5-20 -> bornes données au moteur : 0,75 x 5 = 3,75 et 1,25 x 20 = 25.
    fund = fund_from_strategy(data, "str-ext-arlane-smallcap", tickets)
    assert (fund.ticket_min_eur_m, fund.ticket_max_eur_m) == (3.75, 25)


@pytest.mark.parametrize(
    ("ticket", "criterion_id", "status"),
    [
        (25, "E3", "pass"),  # 25 = 1,25 x 20 : juste dedans
        (25.01, "E3", "fail"),  # juste dehors
        (3.75, "E2", "pass"),  # 3,75 = 0,75 x 5 : juste dedans
        (3.74, "E2", "fail"),  # juste dehors
    ],
)
def test_tolerance_edges(data, tickets, ticket, criterion_id, status):
    result = scored(data, tickets, "str-ext-arlane-smallcap", operation(ticket))
    assert criterion(result, criterion_id).status == status


# --- Explications réécrites : borne publiée, tolérance, source --------------------------------


def test_explanation_shows_published_bound_tolerance_and_source(data, tickets):
    result = scored(data, tickets, "str-ext-arlane-smallcap", operation(25))
    assert criterion(result, "E3").explanation == (
        "Ticket of €25m ≤ published maximum €20m × 1.25 = €25m (tolerance); "
        "source: tickets workbook, general ticket of ARLANE."
    )
    assert criterion(result, "E2").explanation == (
        "Ticket of €25m ≥ published minimum €5m × 0.75 = €3.75m (tolerance); "
        "source: tickets workbook, general ticket of ARLANE."
    )


def test_exclusion_reason_shows_the_published_maximum_not_the_widened_one(data, tickets):
    # str-sodero-development (growth, minoritaire) ; fund_tickets.csv ligne 102 : 0,5 à 10.
    # Opération growth minoritaire à 80 M€ : 80 > 1,25 x 10 = 12,5 -> exclu par E3.
    op = operation(80, deal_type="growth", stake="minority")
    result = scored(data, tickets, "str-sodero-development", op)
    assert result.excluded is True
    reason = next(r for r in result.exclusion_reasons if r.startswith("Maximum ticket"))
    assert reason == (
        "Maximum ticket: Ticket of €80m above published maximum €10m × 1.25 = €12.5m "
        '(tolerance); source: tickets workbook, ticket labelled "Sodero - Capital Développement".'
    )
    assert "fund maximum (€12.5m)" not in reason


@pytest.mark.parametrize(
    ("strategy_id", "source_text"),
    [
        ("str-abenex-industries-90", "source: Friedland base (strategies.csv)."),
        (
            "str-sodero-development",
            'source: tickets workbook, ticket labelled "Sodero - Capital Développement".',
        ),
        (
            "str-pai-mid-market",
            'source: tickets workbook, ticket labelled "PAI Mid-Market" (approximate match with '
            '"PAI Mid-Market Fund") (internal intelligence).',
        ),
        ("str-ext-arlane-smallcap", "source: tickets workbook, general ticket of ARLANE."),
    ],
)
def test_source_is_shown_for_each_case(data, tickets, strategy_id, source_text):
    result = scored(data, tickets, strategy_id, operation(15))
    for criterion_id in ("E2", "E3"):
        assert criterion(result, criterion_id).explanation.endswith(source_text)


def test_missing_ticket_explanation_is_left_unchanged(data, tickets):
    result = scored(data, tickets, "str-sodero-transmission", operation(25))
    assert criterion(result, "E3").status == "missing"
    assert "source:" not in criterion(result, "E3").explanation


# --- Tickets à confirmer ----------------------------------------------------------------------


def test_to_confirm_ticket_is_used_with_a_warning(data, tickets):
    # fund_tickets.csv ligne 32 : fund-026 Butler Capital Partners, ticket général 10 à 50,
    # source web (mergr.com), to_confirm = yes. str-ext-butler-industries : tickets vides.
    choice = ticket_for_strategy(data, "str-ext-butler-industries", tickets)
    assert (choice.min_eur_m, choice.max_eur_m, choice.to_confirm) == (10, 50, True)
    result = scored(data, tickets, "str-ext-butler-industries", operation(20, sector="industrials"))
    assert (
        "Ticket size: third-party source to confirm "
        "(https://mergr.com/investor/butler-capital-partners)."
    ) in result.warnings


def test_confirmed_ticket_has_no_warning(data, tickets):
    result = scored(data, tickets, "str-ext-arlane-smallcap", operation(15))
    assert not any(w.startswith("Ticket size") for w in result.warnings)


# --- Bout en bout, par la route POST /api/score (cas test commun F&B) -------------------------

FB_LBO = {
    "deal_type": "primary_lbo",
    "sector": "food_beverage",
    "stake_sought": "majority",
    "analysis_date": "2026-11-29",
}


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


def tier1(client, ev, ticket):
    body = client.post(
        "/api/score", json={**FB_LBO, "enterprise_value_eur_m": ev, "equity_ticket_eur_m": ticket}
    ).json()
    return body, {c["management_company"] for c in body["companies"] if c["score"] >= 80}


def test_tier1_differs_between_a_25m_and_an_80m_ticket(client):
    # Ces 4 sociétés sont à 80 points à 25 M€, avec un ticket publié dont le maximum, même
    # avec la tolérance, est sous 80 M€ :
    #   ARLANE 5-20 (général, ligne 25)          -> 1,25 x 20 = 25    : 25 passe, 80 non
    #   I&F PME 3-20 (label, ligne 69)           -> 1,25 x 20 = 25    : idem
    #   MBO+ Buyout 10-45 (label, ligne 79)      -> 1,25 x 45 = 56,25 : idem
    #   Pleiade 8-25 (général, ligne 94)         -> 1,25 x 25 = 31,25 : idem
    # Leurs 80 points à 25 M€ (même calcul pour les 4 ; strategies.csv lignes 119, 132, 136, 147) :
    #   G1 secteur 40 x 0,5 = 20 (ARLANE, I&F : généralistes ; MBO & Co : généraliste avec
    #      préférences hors agroalimentaire ; Pleiade : secteur en donnée manquante, exclusion
    #      explicite d'un secteur, 50 %) ; G5 primary_bucket BUYOUT 25 ; G6 buyer_role
    #   CONTROL_POSSIBLE 15 ; G7 France 10 ; G8 transmission affichée 10.
    #   Total : 20 + 25 + 15 + 10 + 10 = 80 -> Tier 1 à 25 M€ ; exclus par E3 à 80 M€.
    _, at_25 = tier1(client, 60, 25)
    _, at_80 = tier1(client, 200, 80)
    moved = {
        "ARLANE",
        "Initiative & Finance Investissement SA",
        "MBO & Co",
        "Pleiade Investissement",
    }
    assert moved <= at_25, DATA_CHANGED
    assert not moved & at_80, DATA_CHANGED
    assert at_80 < at_25
    # Instantané (sortie du moteur, pas un calcul à la main) : 9 sociétés en Tier 1 à 25 M€, 4 à 80.
    # 2026-11-30 : DEMEA Agro « Food Buyout » 10–25 M€ (Unquote) : 25 ≤ 1,25 x 25 = 31,25 passe,
    # 80 non -> DEMEA reste en Tier 1 à 25 M€ et sort à 80 M€ (5 -> 4).
    # 2026-12-01 : Capelia 3–12 M€ (capelia.net) : 1,25 x 12 = 15 < 25 -> Capelia sort aux deux
    # montants (9 -> 8 à 25 M€, 4 -> 3 à 80 M€).
    assert (len(at_25), len(at_80)) == (8, 3), DATA_CHANGED
    assert "Capelia SAS" not in at_25 | at_80
    assert "DEMEA Agro SAS" in at_25 and "DEMEA Agro SAS" not in at_80
    # À 80 M€, ces 4 stratégies sont exclues par leur ticket maximum (E3).
    body_80, _ = tier1(client, 200, 80)
    for sid in (
        "str-ext-arlane-smallcap",
        "str-ext-if-pme",
        "str-ext-mbo-buyout",
        "str-ext-pleiade-longterm",
    ):
        excluded = next(e for e in body_80["excluded"] if e["strategy_id"] == sid)
        assert any(r.startswith("Maximum ticket") for r in excluded["exclusion_reasons"]), sid


def test_route_shows_the_published_maximum_in_the_exclusion_reason(client):
    body, _ = tier1(client, 200, 80)
    sodero = next(e for e in body["excluded"] if e["strategy_id"] == "str-sodero-development")
    reason = next(r for r in sodero["exclusion_reasons"] if r.startswith("Maximum ticket"))
    assert "published maximum €10m × 1.25 = €12.5m" in reason
    assert 'source: tickets workbook, ticket labelled "Sodero - Capital Développement"' in reason


def test_sc6_argos_now_has_a_ticket_and_high_confidence(data, tickets):
    # SC6 : Argos Mid-Market, build-up, ticket 40. La page officielle donne 30 à 100 M€.
    # 0,75 x 30 = 22,5 <= 40 <= 1,25 x 100 = 125 -> E2 et E3 remplis. Score inchangé (100) ;
    # confiance : 9 / 9 (élevé).
    op = Operation(
        operation_id="sc6",
        company_name="sc6",
        deal_type="build_up",
        equity_ticket_eur_m=40,
        enterprise_value_eur_m=150,
        sector="business_services",
        stake_sought="majority",
        analysis_date=date(2026, 11, 25),
    )
    result = scored(data, tickets, "str-argos-midmarket", op)
    assert result.score == 100
    assert (criterion(result, "E2").status, criterion(result, "E3").status) == ("pass", "pass")
    assert (result.confidence.criteria_known, result.confidence.level) == (9, "high")
    assert criterion(result, "E3").explanation.endswith("source: Friedland base (strategies.csv).")


# --- Ajouts après la relecture du 2026-11-29 --------------------------------------------------

# Classeur FICTIF (synthétique), pour tester l'ordre des règles : aucune société réelle n'a à la
# fois un ticket au label de sa stratégie et un ticket général, ni plusieurs labels approchés.
ARLANE_NAME = "ARLANE - Majority Small Cap LBO"  # strategies.csv ligne 119, fund-018


def synthetic(*rows):
    return {
        "fund-018": tuple(FundTicket(label, lo, hi, "base", "", False) for label, lo, hi in rows)
    }


def test_same_label_comes_before_the_general_ticket(data):
    choice = ticket_for_strategy(
        data, "str-ext-arlane-smallcap", synthetic(("", 1, 2), (ARLANE_NAME, 5, 20))
    )
    assert (choice.source, choice.min_eur_m, choice.max_eur_m) == ("workbook_label", 5, 20)


def test_identical_label_comes_before_an_approximate_label(data):
    tickets = synthetic(("ARLANE", 1, 2), (ARLANE_NAME.upper(), 5, 20))  # majuscules ignorées
    choice = ticket_for_strategy(data, "str-ext-arlane-smallcap", tickets)
    assert (choice.source, choice.min_eur_m) == ("workbook_label", 5)


def test_ambiguous_approximate_label_falls_back_to_the_general_ticket(data):
    # « ARLANE » et « ARLANE - Majority » sont tous deux contenus dans le nom : on ne choisit pas.
    tickets = synthetic(("ARLANE", 1, 2), ("ARLANE - Majority", 3, 4), ("", 7, 9))
    choice = ticket_for_strategy(data, "str-ext-arlane-smallcap", tickets)
    assert (choice.source, choice.min_eur_m, choice.max_eur_m) == ("workbook_general", 7, 9)


def test_ambiguous_approximate_label_without_general_ticket_is_missing(data):
    tickets = synthetic(("ARLANE", 1, 2), ("ARLANE - Majority", 3, 4))
    assert ticket_for_strategy(data, "str-ext-arlane-smallcap", tickets) is None


def test_base_wins_even_when_the_workbook_differs(data, tickets):
    # str-amethis-africa : strategies.csv 25 à 40 ; fund_tickets.csv ligne 10 : 25 à (vide).
    choice = ticket_for_strategy(data, "str-amethis-africa", tickets)
    assert (choice.min_eur_m, choice.max_eur_m, choice.source) == (25, 40, "base"), DATA_CHANGED


def test_one_base_bound_is_not_completed_from_the_workbook(data):
    # str-amethis-europe (strategies.csv ligne 14) : minimum 10, maximum vide. Le vrai classeur a
    # aussi 10-(vide) et ne permet pas de détecter le défaut ; on utilise donc un classeur FICTIF
    # (synthétique) qui publie 10-50 au même label : la base doit rester la source, et le maximum
    # une donnée manquante (jamais complété par le classeur).
    fake = {"fund-010": (FundTicket("Amethis Small Caps Europe", 10, 50, "base", "", False),)}
    choice = ticket_for_strategy(data, "str-amethis-europe", fake)
    assert (choice.min_eur_m, choice.max_eur_m, choice.source) == (10, None, "base")
    fund = fund_from_strategy(data, "str-amethis-europe", fake)
    assert (fund.ticket_min_eur_m, fund.ticket_max_eur_m) == (7.5, None)  # 0,75 x 10
    result = annotate_ticket_sources(
        score_operation(operation(80), [fund]), operation(80), data, fake
    )
    assert criterion((result.ranked or result.excluded)[0], "E3").status == "missing"


def test_tolerance_also_applies_to_base_tickets(data, tickets):
    # strategies.csv ligne 2, Abenex Industries 9.0 : 5 à 20 -> 0,75 x 5 = 3,75 ; 1,25 x 20 = 25.
    fund = fund_from_strategy(data, "str-abenex-industries-90", tickets)
    assert (fund.ticket_min_eur_m, fund.ticket_max_eur_m) == (3.75, 25), DATA_CHANGED


def test_exclusion_below_the_published_minimum_is_rewritten(data, tickets):
    # SC7 : str-antin-flagship, strategies.csv minimum 400 -> 0,75 x 400 = 300 > 15 -> exclu.
    result = scored(data, tickets, "str-antin-flagship", operation(15))
    reason = next(r for r in result.exclusion_reasons if r.startswith("Minimum ticket"))
    assert reason == (
        "Minimum ticket: Ticket of €15m below published minimum €400m × 0.75 = €300m "
        "(tolerance); source: Friedland base (strategies.csv)."
    ), DATA_CHANGED


def test_tolerance_bound_is_exact_in_decimal(data, tickets):
    # str-capital-grand-est-direct : base 0,15 à 4 -> 0,75 x 0,15 = 0,1125 exactement
    # (en binaire : 0,11249999999999999). Un ticket de 0,1125 doit passer E2.
    fund = fund_from_strategy(data, "str-capital-grand-est-direct", tickets)
    assert fund.ticket_min_eur_m == 0.1125
    result = scored(data, tickets, "str-capital-grand-est-direct", operation(0.1125))
    assert criterion(result, "E2").status == "pass"
    assert "€0.1125m ≥ published minimum €0.15m × 0.75 = €0.1125m" in (
        criterion(result, "E2").explanation
    )


def test_small_amounts_are_shown_with_three_decimals(data, tickets):
    # str-ext-nord-croissance : base 0,3 à 1 -> 0,75 x 0,3 = 0,225 ; un ticket de 0,223 échoue,
    # et l'explication ne doit pas afficher « 0.22 » des deux côtés.
    result = scored(data, tickets, "str-ext-nord-croissance", operation(0.223))
    assert criterion(result, "E2").explanation.startswith(
        "Ticket of €0.223m below published minimum €0.3m × 0.75 = €0.225m (tolerance)"
    )


def test_sc5_abenex_score_and_confidence_with_the_workbook(data, tickets):
    # SC5 : Abenex Industries 9.0, LBO small (industrie, ticket 15) : ticket de la base, 90 points,
    # 9 / 9, élevé (inchangé).
    op = operation(15, sector="industrials")
    result = scored(data, tickets, "str-abenex-industries-90", op)
    assert (result.score, result.confidence.level) == (90, "high"), DATA_CHANGED
    assert criterion(result, "E2").explanation == (
        "Ticket of €15m ≥ published minimum €5m × 0.75 = €3.75m (tolerance); "
        "source: Friedland base (strategies.csv)."
    ), DATA_CHANGED


def test_sc8_aldebaran_unchanged_with_the_workbook(data, tickets):
    # SC8 : str-aldebaran-transform, base 10 à 50 -> 7,5 à 62,5, ticket 15 dedans ; 77,5 points.
    op = operation(15, sector="industrials")
    assert scored(data, tickets, "str-aldebaran-transform", op).score == 77.5, DATA_CHANGED


def test_ticket_and_bound_are_not_shown_equal_when_they_differ(data, tickets):
    # ARLANE 5-20 -> maximum élargi 25 ; un ticket de 25,001 échoue (25,001 > 25). Avec 2
    # décimales, on lirait « €25m above … = €25m » : on passe à 3 décimales.
    result = scored(data, tickets, "str-ext-arlane-smallcap", operation(25.001))
    assert criterion(result, "E3").explanation.startswith(
        "Ticket of €25.001m above published maximum €20m × 1.25 = €25m (tolerance)"
    )


def test_screen_counts_through_the_route(client):
    # Instantané (sortie du moteur) de l'ÉCRAN : la route retire les 8 stratégies de
    # screening_exclusions.csv (Simon) -> 145 stratégies. LBO type (industrie, VE 40, ticket 15).
    body = client.post(
        "/api/score",
        json={
            "deal_type": "primary_lbo",
            "sector": "industrials",
            "stake_sought": "majority",
            "enterprise_value_eur_m": 40,
            "equity_ticket_eur_m": 15,
            "analysis_date": "2026-11-25",
        },
    ).json()
    # Deux sorties : 15 < 25 × 0,75 (AREV) et 15 > 10 × 1,25 (Verdoso).
    # 2026-11-30 : ticket d'Alpha PE 50–125 (alphape.com) : 15 < 50 × 0,75 = 37,5 -> sa seule
    # stratégie sort : 73 -> 72 classées, 72 -> 73 exclues, 65 -> 64 sociétés.
    assert body["counts"] == {
        "strategies_total": 145,
        "strategies_ranked": 72,
        "strategies_excluded": 73,
        "companies_ranked": 64,
    }, DATA_CHANGED


def test_internal_ticket_explanation_qualifies_the_bound(data):
    ticket = FundTicket("", 1.5, 15, "internal", "", False)
    result = scored(data, {"fund-018": (ticket,)}, "str-ext-arlane-smallcap", operation(15))
    for cid in ("E2", "E3"):
        explanation = criterion(result, cid).explanation
        assert "published" not in explanation
        assert "internal intelligence" in explanation
