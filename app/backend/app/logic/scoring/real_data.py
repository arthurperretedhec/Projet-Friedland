"""Branchement du moteur de score sur la vraie base de fonds (app/backend/data/, chargeur de Simon).

Traduit chaque stratégie de la base en fiche `Fund` avec les tables de app/logic/reference.py
(source unique), puis appelle le moteur. Fonctions pures : la base est chargée UNE fois ailleurs
(au démarrage de l'application, `app.state.investor_data`, ou dans un test) par le chargeur de
Simon `app.data.investors.load_investors`, puis passée ici. Ce module ne lit aucun fichier
(partie « Logic » d'architecture.md). Aucune règle de score ici : elles restent dans engine.py.

Règles de traduction (validées par Arthur le 2026-11-25, détail dans app/docs/scoring.md) :
- types d'opération : union de ce que couvrent les libellés ; libellés hors PE -> `non_pe` ;
  libellés vagues ignorés ; rien de connu -> donnée manquante ;
- secteurs : codes traduits ; généraliste selon `sector_scope` ; exclusion explicite -> donnée
  manquante (le moteur ne sait pas exprimer une exclusion) ;
- position : majoritaire + minoritaire -> `both` ; libellés vagues ignorés ;
- taille et année du dernier fonds : absentes de la base -> donnée manquante (G3, G4) ;
- tickets (E2, E3, règle validée par Arthur le 2026-11-29) : strategies.csv si une borne est
  remplie, sinon le classeur des tickets (data/fund_tickets.csv) au même label (identique, puis
  approché), sinon le ticket général de la société, sinon donnée manquante ; jamais le ticket d'une
  autre stratégie. Tolérance : bornes données au moteur = 0,75 x minimum et 1,25 x maximum publiés.
  `annotate_ticket_sources` réécrit ensuite les explications avec la borne publiée et la source.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal
from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel

from app.data.investors import InvestorData, tokens
from app.logic.investor_scoring import buyer_longlist
from app.logic.reference import (
    DATA_DEAL_TYPE_COVERAGE,
    DATA_EXCLUDED_POLARITY,
    DATA_GENERALIST_OPEN,
    DATA_GENERALIST_PLUS_PREFERENCES,
    DATA_KNOWN_POLARITIES,
    DATA_KNOWN_SECTOR_SCOPES,
    DATA_NON_PE_DEAL_TAGS,
    DATA_SECTORS,
    DATA_STAKES,
    DATA_VAGUE_DEAL_TAGS,
    DEAL_TYPES,
    GENERALIST_SECTOR,
    GEO_FRANCE,
    GEO_FRENCH_REGIONS,
    GEO_OTHER,
    GEO_WIDE_INCLUDING_FRANCE,
    NON_PE_DEAL_TYPE,
)

from .engine import score_operation
from .models import (
    Confidence,
    CriterionResult,
    Fund,
    FundResult,
    Operation,
    ScoringConfig,
    ScoringResult,
)

if TYPE_CHECKING:  # type seulement : ce module ne lit aucun fichier
    from app.data.fund_tickets import FundTicket


def deal_types_from_tags(tags: tuple[str, ...]) -> list[str] | None:
    """Libellés de la base -> types du moteur (None = donnée manquante)."""
    covered = {t for tag in tags for t in DATA_DEAL_TYPE_COVERAGE.get(tag, ())}
    if covered:
        return [t for t in DEAL_TYPES if t in covered]  # ordre fixe : résultat déterministe
    if any(tag in DATA_NON_PE_DEAL_TAGS for tag in tags):
        return [NON_PE_DEAL_TYPE]
    return None  # aucun libellé, ou seulement des libellés vagues


def stake_from_tags(tags: tuple[str, ...]) -> str | None:
    stakes = {DATA_STAKES[tag] for tag in tags if DATA_STAKES.get(tag)}
    if stakes == {"majority", "minority"}:
        return "both"
    return next(iter(stakes), None)


def sectors_for(data: InvestorData, strategy_id: str) -> list[str] | None:
    if any(
        row["polarity"] == DATA_EXCLUDED_POLARITY
        for row in data.strategy_sectors.get(strategy_id, ())
    ):
        return None
    scope = data.sector_summary.get(strategy_id, {}).get("sector_scope")
    if scope == DATA_GENERALIST_OPEN:
        return [GENERALIST_SECTOR]
    codes = tokens(data.strategies[strategy_id]["normalized_sector_codes"])
    if not codes or any(code not in DATA_SECTORS for code in codes):
        return None
    sectors = list(dict.fromkeys(s for code in codes for s in DATA_SECTORS[code]))
    if scope == DATA_GENERALIST_PLUS_PREFERENCES:
        sectors.append(GENERALIST_SECTOR)
    return sectors


# --- Tickets (E2, E3) : base, puis classeur des tickets -------------------------------------

# Les tickets publiés sont indicatifs : le fonds passe si 0,75 x minimum <= ticket <= 1,25 x
# maximum (décision d'Arthur, 2026-11-29).
TICKET_MIN_TOLERANCE = 0.75
TICKET_MAX_TOLERANCE = 1.25

TicketSource = Literal["base", "workbook_label", "workbook_label_approx", "workbook_general"]


@dataclass(frozen=True)
class TicketChoice:
    """Le ticket retenu pour une stratégie (bornes PUBLIÉES, avant tolérance) et sa source."""

    min_eur_m: float | None
    max_eur_m: float | None
    source: TicketSource
    label: str | None = None  # label du classeur (cas workbook_label*)
    management_company: str | None = None
    strategy_name: str | None = None
    to_confirm: bool = False
    source_url: str | None = None

    def source_text(self) -> str:
        if self.source == "base":
            return "Friedland base (strategies.csv)"
        if self.source == "workbook_label":
            return f'tickets workbook, ticket labelled "{self.label}"'
        if self.source == "workbook_label_approx":
            return (
                f'tickets workbook, ticket labelled "{self.label}" (approximate match with '
                f'"{self.strategy_name}")'
            )
        return f"tickets workbook, general ticket of {self.management_company}"


def _norm(text: str | None) -> str:
    return " ".join((text or "").lower().split())


def _amount(value: object) -> float | None:
    return None if value is None else float(value)


def ticket_for_strategy(
    data: InvestorData,
    strategy_id: str,
    tickets: Mapping[str, tuple[FundTicket, ...]],
) -> TicketChoice | None:
    """Le ticket d'une stratégie selon la règle 1 > 2 > 3 ; None = donnée manquante (règle 4)."""
    row = data.strategies[strategy_id]
    low, high = _amount(row["equity_ticket_min_eur_m"]), _amount(row["equity_ticket_max_eur_m"])
    if low is not None or high is not None:
        return TicketChoice(low, high, "base")
    name, company = row["strategy_name"], row["management_company"]
    candidates = tickets.get(row["fund_id"], ())
    wanted = _norm(name)
    exact = [t for t in candidates if t.label and _norm(t.label) == wanted]
    # Label approché (comme choose_ticket de l'affichage) : l'un contient l'autre.
    # Label approché : l'un contient l'autre, sans être identique (l'identique est l'étape 2).
    approx = [
        t
        for t in candidates
        if t.label
        and wanted
        and _norm(t.label) != wanted
        and (_norm(t.label) in wanted or wanted in _norm(t.label))
    ]
    general = [t for t in candidates if not t.label]
    # Label approché ambigu (plusieurs labels conviennent) : on ne choisit pas (décision d'Arthur,
    # 2026-11-29), pour ne jamais risquer le ticket d'une autre stratégie.
    if len(approx) > 1:
        approx = []
    for found, source in ((exact, "workbook_label"), (approx, "workbook_label_approx")):
        if found:
            t = found[0]
            return TicketChoice(
                t.min_eur_m,
                t.max_eur_m,
                source,
                t.label,
                company,
                name,
                t.to_confirm,
                t.source_url or None,
            )
    if general:
        t = general[0]
        return TicketChoice(
            t.min_eur_m,
            t.max_eur_m,
            "workbook_general",
            None,
            company,
            name,
            t.to_confirm,
            t.source_url or None,
        )
    # Les tickets d'AUTRES stratégies de la société ne sont jamais appliqués.
    return None


def _widened(choice: TicketChoice | None) -> tuple[float | None, float | None]:
    if choice is None:
        return None, None
    return _times(choice.min_eur_m, TICKET_MIN_TOLERANCE), _times(
        choice.max_eur_m, TICKET_MAX_TOLERANCE
    )


def _times(bound: float | None, factor: float) -> float | None:
    """bound x factor calculé en décimal : 0,3 x 0,75 = 0,225 (et non 0,22499999999999998)."""
    if bound is None:
        return None
    return float(Decimal(str(bound)) * Decimal(str(factor)))


def fund_from_strategy(
    data: InvestorData,
    strategy_id: str,
    tickets: Mapping[str, tuple[FundTicket, ...]] | None = None,
) -> Fund:
    """Fiche du moteur pour une stratégie ; `tickets` = classeur des tickets (vide si absent)."""
    row = data.strategies[strategy_id]
    ticket_min, ticket_max = _widened(ticket_for_strategy(data, strategy_id, tickets or {}))
    return Fund.model_validate(
        {
            "strategy_id": strategy_id,
            "management_company": row["management_company"],
            "strategy_name": row["strategy_name"],
            # Bornes avec tolérance (0,75 x min, 1,25 x max) ; les bornes publiées et la source
            # sont remises dans les explications par annotate_ticket_sources.
            "ticket_min_eur_m": ticket_min,
            "ticket_max_eur_m": ticket_max,
            "ev_min_eur_m": row["target_ev_min_eur_m"],
            "ev_max_eur_m": row["target_ev_max_eur_m"],
            "stake": stake_from_tags(tokens(row["stake"])),
            "deal_types": deal_types_from_tags(tokens(row["deal_types"])),
            "sectors": sectors_for(data, strategy_id),
            # Absents de la base actuelle (153 / 153) : donnée manquante (G3, G4, désactivés
            # en v2).
            "last_fund_size_eur_m": None,
            "last_fund_year": None,
            # Critères v2 : colonnes reprises telles quelles (valeurs vérifiées par le modèle Fund).
            "primary_bucket": row["primary_bucket"],
            "secondary_buckets": list(tokens(row["secondary_buckets"])) or None,
            "buyer_role": row["buyer_role"],
            "geography_tags": list(tokens(row["geography_tags"])) or None,
            "transaction_modifiers": list(tokens(row["transaction_modifiers"])) or None,
            "classification_basis": row["classification_basis"],
        }
    )


def funds_from_base(
    data: InvestorData, tickets: Mapping[str, tuple[FundTicket, ...]] | None = None
) -> list[Fund]:
    return [fund_from_strategy(data, strategy_id, tickets) for strategy_id in data.strategies]


def _fmt(value: float) -> str:
    """Comme le moteur (15.0 -> "15", 12.5 -> "12.5"), avec 3 décimales sous 1 M€ pour que
    0,223 et 0,225 ne s'affichent pas tous les deux « 0.22 »."""
    decimals = 3 if abs(value) < 1 else 2
    return f"{value:.{decimals}f}".rstrip("0").rstrip(".")


def _ticket_explanation(criterion_id: str, status: str, ticket: float, choice: TicketChoice) -> str:
    if criterion_id == "E2":
        bound, factor = choice.min_eur_m, TICKET_MIN_TOLERANCE
        verb = "≥" if status == "pass" else "below"
        what = "published minimum"
    else:
        bound, factor = choice.max_eur_m, TICKET_MAX_TOLERANCE
        verb = "≤" if status == "pass" else "above"
        what = "published maximum"
    widened = _times(bound, factor)
    shown_ticket, shown_widened = _fmt(ticket), _fmt(widened)
    if shown_ticket == shown_widened and ticket != widened:
        # Ex. ticket 25,001 contre borne 25 : afficher 3 décimales, sinon « 25 above 25 ».
        shown_ticket, shown_widened = _fmt3(ticket), _fmt3(widened)
    return (
        f"Ticket of €{shown_ticket}m {verb} {what} €{_fmt(bound)}m × {factor:g} = "
        f"€{shown_widened}m (tolerance); source: {choice.source_text()}."
    )


def _fmt3(value: float) -> str:
    return f"{value:.3f}".rstrip("0").rstrip(".")


def annotate_ticket_sources(
    result: ScoringResult,
    operation: Operation,
    data: InvestorData,
    tickets: Mapping[str, tuple[FundTicket, ...]],
) -> ScoringResult:
    """Réécrit les explications E2/E3 (et les raisons d'exclusion) avec la borne publiée, la
    tolérance et la source du ticket ; ajoute un avertissement si le ticket est à confirmer.
    Ne change ni les scores, ni les exclusions, ni le classement."""

    def annotate(fund_result: FundResult) -> FundResult:
        choice = ticket_for_strategy(data, fund_result.strategy_id, tickets)
        if choice is None:
            return fund_result
        criteria = [
            c.model_copy(
                update={
                    "explanation": _ticket_explanation(
                        c.id, c.status, operation.equity_ticket_eur_m, choice
                    )
                }
            )
            if c.id in ("E2", "E3") and c.status in ("pass", "fail")
            else c
            for c in fund_result.criteria
        ]
        # Même construction que le moteur : « libellé : explication » des critères non remplis.
        reasons = [
            f"{c.label}: {c.explanation}"
            for c in criteria
            if c.kind == "eliminatory" and c.status == "fail"
        ]
        warnings = list(fund_result.warnings)
        if choice.to_confirm:
            where = f" ({choice.source_url})" if choice.source_url else ""
            warnings.append(f"Ticket size: third-party source to confirm{where}.")
        return fund_result.model_copy(
            update={"criteria": criteria, "exclusion_reasons": reasons, "warnings": warnings}
        )

    return result.model_copy(
        update={
            "ranked": [annotate(r) for r in result.ranked],
            "excluded": [annotate(r) for r in result.excluded],
        }
    )


def unclassified_values(data: InvestorData) -> dict[str, set[str]]:
    """Valeurs de la base absentes des tables de reference.py (doit rester vide)."""
    known_deals = DATA_DEAL_TYPE_COVERAGE.keys() | DATA_NON_PE_DEAL_TAGS | DATA_VAGUE_DEAL_TAGS
    found: dict[str, set[str]] = {"deal_types": set(), "stake": set(), "sectors": set()}
    for row in data.strategies.values():
        found["deal_types"] |= set(tokens(row["deal_types"])) - known_deals
        found["stake"] |= set(tokens(row["stake"])) - DATA_STAKES.keys()
        found["sectors"] |= set(tokens(row["normalized_sector_codes"])) - DATA_SECTORS.keys()
    return found


def unclassified_sector_metadata(data: InvestorData) -> dict[str, set[str]]:
    """Valeurs de `sector_scope` et `polarity` inconnues de reference.py (doit rester vide)."""
    found: dict[str, set[str]] = {"sector_scope": set(), "polarity": set()}
    for summary in data.sector_summary.values():
        if summary["sector_scope"] not in DATA_KNOWN_SECTOR_SCOPES:
            found["sector_scope"].add(summary["sector_scope"])
    for rows in data.strategy_sectors.values():
        found["polarity"] |= {r["polarity"] for r in rows} - DATA_KNOWN_POLARITIES
    return found


def unclassified_geography(data: InvestorData) -> set[str]:
    """Libellés de `geography_tags` absents des listes de reference.py (doit rester vide)."""
    known = {GEO_FRANCE} | GEO_FRENCH_REGIONS | GEO_WIDE_INCLUDING_FRANCE | GEO_OTHER
    return {
        tag for row in data.strategies.values() for tag in tokens(row["geography_tags"])
    } - known


def score_operation_on_base(
    operation: Operation,
    data: InvestorData,
    config: ScoringConfig | None = None,
    tickets: Mapping[str, tuple[FundTicket, ...]] | None = None,
) -> ScoringResult:
    """Score et classe toutes les stratégies d'une base déjà chargée pour une opération.

    `tickets` : le classeur des tickets (chargé ailleurs) ; sans lui, seule la base sert aux
    tickets. Même chemin que la route POST /api/score : tolérance, puis explications annotées.
    """
    tickets = tickets or {}
    result = score_operation(operation, funds_from_base(data, tickets), config)
    return annotate_ticket_sources(result, operation, data, tickets)


def best_strategy_per_management_company(
    data: InvestorData, result: ScoringResult
) -> list[FundResult]:
    """Une ligne par société de gestion : sa stratégie la mieux classée (buyer_longlist de Simon).

    Le regroupement se fait par `fund_id` ; dans la base actuelle, un `fund_id` correspond à une
    seule société de gestion (et inversement).
    """
    return buyer_longlist(data, result.ranked)


# --- Classement par société de gestion (démo, interface d'Antoine) ----------------------------


class OtherStrategy(BaseModel):
    """Une autre stratégie de la même société de gestion (classée plus bas, ou exclue)."""

    strategy_id: str
    strategy_name: str | None
    rank: int | None  # rang dans le classement des stratégies ; None si exclue
    score: float
    excluded: bool
    exclusion_reasons: list[str]


class CompanyResult(BaseModel):
    """Une ligne du classement par société de gestion."""

    rank: int  # 1 = meilleure société
    fund_id: str
    management_company: str | None
    best_strategy_id: str
    best_strategy_name: str | None
    score: float
    criteria: list[CriterionResult]
    confidence: Confidence
    missing_data: list[str]
    warnings: list[str]
    other_strategies: list[OtherStrategy]


def rank_management_companies(data: InvestorData, result: ScoringResult) -> list[CompanyResult]:
    """Classement par société de gestion : pour chaque société, sa meilleure stratégie classée
    (même ordre que le classement des stratégies, départage compris), son score, son détail par
    critère, son indice de confiance et la liste de ses autres stratégies.

    Une société dont toutes les stratégies sont exclues n'apparaît pas.
    """
    fund_of = {sid: row["fund_id"] for sid, row in data.strategies.items()}
    by_company: dict[str, list[FundResult]] = {}
    for strategy in [*result.ranked, *result.excluded]:
        by_company.setdefault(fund_of[strategy.strategy_id], []).append(strategy)

    companies = []
    for best in best_strategy_per_management_company(data, result):
        fund_id = fund_of[best.strategy_id]
        others = [
            OtherStrategy(
                strategy_id=s.strategy_id,
                strategy_name=s.strategy_name,
                rank=s.rank,
                score=s.score,
                excluded=s.excluded,
                exclusion_reasons=s.exclusion_reasons,
            )
            for s in by_company[fund_id]
            if s.strategy_id != best.strategy_id
        ]
        companies.append(
            CompanyResult(
                rank=len(companies) + 1,
                fund_id=fund_id,
                management_company=best.management_company,
                best_strategy_id=best.strategy_id,
                best_strategy_name=best.strategy_name,
                score=best.score,
                criteria=best.criteria,
                confidence=best.confidence,
                missing_data=best.missing_data,
                warnings=best.warnings,
                other_strategies=others,
            )
        )
    return companies
