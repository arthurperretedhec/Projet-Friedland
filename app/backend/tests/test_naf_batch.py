"""Script de lots NAF (scripts/naf_batch.py) : découpage en parts, reprise, contrôle du nom.

Pas d'appel réseau : seules les règles pures et la lecture/écriture des fichiers sont testées.
"""

from __future__ import annotations

import csv
import importlib.util
from pathlib import Path

_SPEC = importlib.util.spec_from_file_location(
    "naf_batch", Path(__file__).resolve().parents[1] / "scripts" / "naf_batch.py"
)
naf_batch = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(naf_batch)


def test_parts_cover_every_site_once():
    items = list(range(10))
    parts = [naf_batch.part_of(items, k, 3) for k in (1, 2, 3)]
    assert parts == [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]
    assert naf_batch.part_of(items, 1, 1) == items


def test_name_check():
    assert naf_batch.name_check(["Lacroix Emballages"], "LACROIX EMBALLAGES") == "ok"
    assert naf_batch.name_check(["Cojean"], "COJEAN SAS (COJEAN SAS)") == "ok"
    # Cas réel du pilote : le site de CO2 Winery est publié par une autre société.
    assert naf_batch.name_check(["CO2 Winery"], "W PLATFORM") == "to_check"
    # Les formes juridiques seules ne suffisent pas à dire que c'est la même société.
    assert naf_batch.name_check(["Groupe Alpha SAS"], "BETA SAS") == "to_check"
    assert naf_batch.name_check(["Société Générale d'Éclairage"], "GENERALE ECLAIRAGE") == "ok"


def _portfolio(tmp_path: Path) -> Path:
    path = tmp_path / "portfolio.csv"
    rows = [
        {"company_name": "A", "country": "France", "company_website": "https://a.fr"},
        {"company_name": "A bis", "country": "France", "company_website": "a.fr"},
        {"company_name": "B", "country": "", "company_website": "www.b.fr"},
        {"company_name": "C", "country": "Germany", "company_website": "c.de"},
        {"company_name": "D", "country": "France", "company_website": ""},
    ]
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    return path


def test_sites_to_do_keeps_france_and_blank_country_and_groups_same_site(tmp_path):
    sites = naf_batch.sites_to_do(_portfolio(tmp_path))
    assert sites == [("https://a.fr/", ["A", "A bis"]), ("https://www.b.fr/", ["B"])]


def test_done_sites_reads_every_part_file(tmp_path):
    for name, site in (("part-1-of-2.csv", "https://a.fr/"), ("part-2-of-3.csv", "https://b.fr/")):
        with (tmp_path / name).open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=naf_batch.COLUMNS)
            writer.writeheader()
            writer.writerow(dict.fromkeys(naf_batch.COLUMNS, "") | {"company_website": site})
    assert naf_batch.done_sites(tmp_path) == {"https://a.fr/", "https://b.fr/"}
