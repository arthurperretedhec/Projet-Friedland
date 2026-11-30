"""Codes NAF des participations (critère G9), lus dans data/naf_lookup/part-*.csv.

Ces fichiers sont écrits par scripts/naf_batch.py (un par personne qui l'a lancé), une ligne par
site web. Ils sont reliés aux participations de portfolio_extended.csv par l'adresse du site.

Une ligne compte comme NAF VÉRIFIÉ seulement si :
- naf_source = legal_notice (SIREN lu sur le site, NAF lu au registre) ;
- name_check = ok (le nom du registre ressemble à celui de la participation ; une personne peut
  passer une ligne `to_check` à `ok` après l'avoir relue) ;
- holding_code vide (un code de holding ne dit pas le métier : on peut le remplacer à la main par
  le vrai code et vider holding_code).
naf_source = ai_estimated : NAF estimé, qui ne compte que pour le domaine (2 chiffres).
Le reste (no_siren, site_unreachable, to_check…) est ignoré. Dossier absent = aucun NAF.
"""

from __future__ import annotations

import csv
import re
from collections.abc import Mapping
from pathlib import Path
from types import MappingProxyType

from app.data.investors import DATA_DIR
from app.data.portfolio_extended import Holding
from app.logic.company_lookup import is_holding_code, normalize_website
from app.logic.scoring.models import HoldingNaf

FOLDER = "naf_lookup"
_NAF = re.compile(r"^\d{2}\.\d{2}[A-Z]$")


def _same_host(website: str, evidence_page: str) -> bool:
    from urllib.parse import urlsplit
    a, b = normalize_website(website), normalize_website(evidence_page)
    if not a or not b:
        return False
    return ((urlsplit(a).hostname or "").removeprefix("www.")
            == (urlsplit(b).hostname or "").removeprefix("www."))



def load_site_nafs(directory: Path = DATA_DIR) -> dict[str, tuple[str, bool]]:
    """Site normalisé -> (code NAF, vérifié ?), pour les lignes utilisables seulement."""
    found: dict[str, tuple[str, bool]] = {}
    for path in sorted((directory / FOLDER).glob("part-*.csv")):
        with path.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                site = normalize_website(row.get("company_website") or "")
                naf = (row.get("company_naf_code") or "").strip()
                if site is None or not _NAF.match(naf) or is_holding_code(naf):
                    continue
                if (row.get("holding_code") or "").strip():
                    continue
                source = (row.get("naf_source") or "").strip()
                if source == "legal_notice" and (row.get("name_check") or "").strip() == "ok":
                    found[site] = (naf, True)
                elif (source == "website_registry_correlated"
                      and (row.get("verification_level") or "") == "website_correlated"
                      and (row.get("website_identity_evidence_url") or "")
                      and normalize_website(row["company_website"])
                      and _same_host(row["company_website"], row["website_identity_evidence_url"])):
                    found[site] = (naf, True)
                elif source in ("registry_name_exact", "ai_estimated") and site not in found:
                    if (
                        source == "ai_estimated"
                        or (row.get("verification_level") or "") == "name_only"
                    ):
                        found[site] = (naf, False)
    return found


def holding_nafs_by_fund(
    holdings: Mapping[str, tuple[Holding, ...]], site_nafs: Mapping[str, tuple[str, bool]]
) -> Mapping[str, tuple[HoldingNaf, ...]]:
    """Par fund_id : les participations en equity dont le site a un NAF utilisable."""
    by_fund: dict[str, tuple[HoldingNaf, ...]] = {}
    for fund_id, held in holdings.items():
        nafs = []
        for h in held:
            site = normalize_website(h.website or "")
            if h.instrument != "equity" or site is None or site not in site_nafs:
                continue
            naf, verified = site_nafs[site]
            nafs.append(HoldingNaf(company_name=h.company_name, naf_code=naf, verified=verified))
        if nafs:
            by_fund[fund_id] = tuple(nafs)
    return MappingProxyType(by_fund)
