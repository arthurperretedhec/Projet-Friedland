"""Nomenclature officielle NAF rév. 2 (INSEE, 2008) : data/naf_rev2.csv.

Une ligne par sous-classe (732), avec sa classe, son groupe, sa division (88) et sa section (21),
et les libellés officiels. Source : fichiers INSEE « NAF rév. 2, 2008 » (niveaux 1, 2, 5 et
« 5 niveaux »), https://www.insee.fr/fr/information/2120875, téléchargés le 2026-12-01, licence
ouverte. Le fichier n'est pas modifié à la main : il sert de référence pour vérifier les codes.
"""

from __future__ import annotations

import csv
from collections.abc import Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from types import MappingProxyType

from app.data.investors import DATA_DIR

FILE_NAME = "naf_rev2.csv"


@dataclass(frozen=True)
class NafEntry:
    code: str  # sous-classe, ex. 46.34Z
    label: str
    class_code: str  # 46.34
    group: str  # 46.3
    division: str  # 46
    division_label: str
    section: str  # G
    section_label: str


@cache
def load_naf_rev2(directory: Path = DATA_DIR) -> Mapping[str, NafEntry]:
    """Sous-classe -> entrée officielle."""
    with (directory / FILE_NAME).open(encoding="utf-8", newline="") as f:
        return MappingProxyType(
            {
                row["code"]: NafEntry(
                    code=row["code"],
                    label=row["label"],
                    class_code=row["class"],
                    group=row["group"],
                    division=row["division"],
                    division_label=row["division_label"],
                    section=row["section"],
                    section_label=row["section_label"],
                )
                for row in csv.DictReader(f)
            }
        )
