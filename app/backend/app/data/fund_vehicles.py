"""Dernier véhicule levé par société de gestion : data/fund_vehicles.csv.

Une ligne par fund_id de funds.csv (collecte web du 2026-11-30). « Dernier véhicule » = le
fonds le plus récent levé par la société. `size_type` dit ce que mesure la taille :
`final_close` (closing final), `first_close`, `target` (objectif annoncé), ou `aum_only`
(seuls les encours de la société sont publiés : ce n'est PAS une taille de fonds, la taille
reste donc vide). Montants en M€ ; la devise et le taux de change éventuels sont notés dans
`source_paraphrase`. Rien n'est estimé : sans source, la ligne reste vide avec
`to_confirm=yes`.

Pas encore lu par le moteur de score : G3 (taille du fonds) et G4 (période d'investissement)
restent désactivés tant que le groupe n'a pas décidé de les rebrancher (app/docs/scoring.md).
"""

from __future__ import annotations

import csv
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from types import MappingProxyType

from app.data.investors import DATA_DIR

FILE_NAME = "fund_vehicles.csv"
SIZE_TYPES = ("final_close", "first_close", "target", "aum_only")
YEAR_MIN, YEAR_MAX = 1950, 2030


@dataclass(frozen=True)
class FundVehicle:
    management_company: str
    name: str  # "" = nom inconnu
    size_eur_m: float | None
    year: int | None
    size_type: str  # "" quand aucune taille n'est connue
    source_url: str
    source_paraphrase: str
    collected_on: str
    to_confirm: bool


def _amount(value: str) -> float | None:
    value = value.strip()
    return float(value) if value else None


def _year(value: str, where: str) -> int | None:
    value = value.strip()
    if not value:
        return None
    if not value.isdigit() or not YEAR_MIN <= int(value) <= YEAR_MAX:
        raise ValueError(f"{where}: implausible last_vehicle_year {value!r}")
    return int(value)


def load_fund_vehicles(directory: Path = DATA_DIR) -> Mapping[str, FundVehicle]:
    """Dernier véhicule par fund_id. Fichier absent = aucun véhicule."""
    path = directory / FILE_NAME
    if not path.exists():
        return MappingProxyType({})
    by_fund: dict[str, FundVehicle] = {}
    with path.open(encoding="utf-8-sig", newline="") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            where = f"{FILE_NAME}, line {line}"
            fund_id = row["fund_id"].strip()
            if fund_id in by_fund:
                raise ValueError(f"{where}: duplicate fund_id {fund_id}")
            size = _amount(row["last_vehicle_size_eur_m"])
            year = _year(row["last_vehicle_year"], where)
            size_type = row["size_type"].strip()
            source_url = row["source_url"].strip()
            if size_type and size_type not in SIZE_TYPES:
                raise ValueError(f"{where}: unknown size_type {size_type!r}")
            if size_type == "aum_only" and size is not None:
                raise ValueError(f"{where}: aum_only is not a fund size; leave the size empty")
            if size is not None and not size_type:
                raise ValueError(f"{where}: a size needs a size_type")
            if size is not None and size <= 0:
                raise ValueError(f"{where}: size must be positive")
            if (size is not None or year is not None or size_type) and not source_url:
                raise ValueError(f"{where}: a figure needs a source_url")
            if row["to_confirm"] not in ("yes", "no"):
                raise ValueError(f"{where}: to_confirm must be yes or no")
            by_fund[fund_id] = FundVehicle(
                management_company=row["management_company"].strip(),
                name=row["last_vehicle_name"].strip(),
                size_eur_m=size,
                year=year,
                size_type=size_type,
                source_url=source_url,
                source_paraphrase=row["source_paraphrase"].strip(),
                collected_on=row["collected_on"].strip(),
                to_confirm=row["to_confirm"] == "yes",
            )
    return MappingProxyType(by_fund)
