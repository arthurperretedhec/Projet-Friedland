"""Clean-up rules of scripts/normalize_portfolio.py, and the format the holdings file must keep.

Expected values are written by hand from the rule (not copied from the script's output). The last
test checks the real data/portfolio_extended.csv, so a new batch that does not follow the format
fails `npm run verify` and CI before it is merged.
"""

from __future__ import annotations

import csv
import importlib.util
import re
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
SCRIPT = BACKEND_DIR / "scripts" / "normalize_portfolio.py"
DATA_FILE = BACKEND_DIR / "data" / "portfolio_extended.csv"

_spec = importlib.util.spec_from_file_location("normalize_portfolio", SCRIPT)
assert _spec is not None and _spec.loader is not None
norm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(norm)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("France", "France"),
        ("", ""),
        ("USA", "United States"),
        ("United States; France", "France; United States"),
        ("DACH & USA", "DACH; United States"),
        ("North America, Europe", "Europe; North America"),
        ("Benelux; France", "France; Benelux"),
        ("Spain; Spain", "Spain"),
    ],
)
def test_country(raw: str, expected: str) -> None:
    assert norm.normalize_country(raw) == expected


@pytest.mark.parametrize(
    ("raw", "kept", "dropped"),
    [
        ("Pays-de-la-Loire", "Pays de la Loire", []),
        ("Île-de-France", "Île-de-France", []),
        ("Ouest", "", ["Ouest"]),
        ("Düsseldorf", "", ["Düsseldorf"]),
        ("Île-de-France; Bretagne", "Île-de-France; Bretagne", []),
    ],
)
def test_region(raw: str, kept: str, dropped: list[str]) -> None:
    assert norm.normalize_region(raw) == (kept, dropped)


@pytest.mark.parametrize(
    ("published", "expected"),
    [
        # France Invest stages
        ("Capital innovation", "Venture"),
        ("Capital risque", "Venture"),
        ("Capital développement", "Growth"),
        ("Cap.-dév", "Growth"),
        ("Capital transmission", "Buyout"),
        ("RETOURNEMENT", "Turnaround"),
        # buyout family (MBO = management buy-out, OBO = owner buy-out, MBI = management buy-in,
        # IBO = institutional buy-out, LBU = leveraged build-up)
        ("MBO", "Buyout"),
        ("OBO", "Buyout"),
        ("MBI", "Buyout"),
        ("BIMBO", "Buyout"),
        ("IBO", "Buyout"),
        ("LBU", "Buyout"),
        ("CARVE-OUT", "Buyout"),
        ("Recomposition de capital", "Buyout"),
        ("Reclassement de titres", "Buyout"),
        # a buyout named with growth stays a buyout; a minority wording wins over everything
        ("MBO et capital développement", "Buyout"),
        ("Capital transmission minoritaire", "Minority"),
        ("LBO Minority", "Minority"),
        ("Stake held 21.4%", "Minority"),
        ("Stake held ~97.7%", "Buyout"),
        ("Brownfield", "Infrastructure"),
        ("Dette Privée", "Debt"),
        ("Refinancement", "Debt"),
        # generic words say nothing about the deal
        ("Private Equity", ""),
        ("Equity", ""),
        ("Mid Cap", ""),
        ("Capital transition", ""),
        ("", ""),
    ],
)
def test_investment_type(published: str, expected: str) -> None:
    assert norm.normalize_investment_type(published) == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("2025", "2025"),
        ("03/2021", "2021-03"),
        ("Mar 2021", "2021-03"),
        ("Oct. 2022", "2022-10"),
        ("March, 2023", "2023-03"),
        ("Août 2013", "2013-08"),
        ("October 20, 2023", "2023-10-20"),
        ("28 juillet 2016", "2016-07-28"),
        ("Depuis 2019", "2019"),
        ("2015 – 2018", "2015; 2018"),
        ("2021 & 2023", "2021; 2023"),
        ("2015-2020", "2015; 2020"),
        ("", ""),
        ("01/2009 et recombinée en 09/2017 (LBO secondaire)", None),
    ],
)
def test_entry_date(raw: str, expected: str | None) -> None:
    assert norm.normalize_date(raw) == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("BRASSERIE DU BOUFFAY", "Brasserie du Bouffay"),
        ("LES BRONZES D’INDUSTRIE", "Les Bronzes d’Industrie"),
        ("RBL PLASTIQUES", "RBL Plastiques"),  # 3-letter acronym kept
        ("CAFPI", "CAFPI"),  # known acronym kept
        ("MY BACCHUS", "My Bacchus"),  # common short word
        ("CO2 DEMOLITIONS", "CO2 Demolitions"),  # word with a digit kept
        ("VINS+VINS", "Vins+Vins"),
        ("Elaia", "Elaia"),  # mixed case: not touched
        ("SPB", "SPB"),  # short name: not touched
    ],
)
def test_company_name(raw: str, expected: str) -> None:
    assert norm.normalize_name(raw) == expected


def test_rules_are_stable() -> None:
    """Running the clean-up twice changes nothing the second time."""
    with DATA_FILE.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    once, _ = norm.normalize_rows(rows)
    twice, _ = norm.normalize_rows(once)
    assert once == twice


def test_shipped_file_follows_the_format() -> None:
    """The holdings file is already clean: the rules would change nothing, and every value is from
    the agreed lists. A batch added without running the script fails here."""
    with DATA_FILE.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    cleaned, _ = norm.normalize_rows(rows)
    changed = [r["company_name"] for r, c in zip(rows, cleaned, strict=True) if r != c]
    assert not changed, f"run scripts/normalize_portfolio.py --write ({len(changed)} rows)"
    date = re.compile(r"^\d{4}(-\d{2}(-\d{2})?)?$")
    for row in rows:
        name = row["company_name"]
        assert row["investment_type"] in ("", *norm.INVESTMENT_TYPES), name
        assert not norm.unknown_countries(row["country"]), name
        assert all(r in norm.REGIONS for r in row["region"].split("; ") if r), name
        dates = row["entry_date_published"]
        assert (
            not dates
            or all(date.match(d) for d in dates.split("; "))
            or (norm.normalize_date(dates) is None)
        ), name


def test_descriptions_from_company_sites_name_their_page() -> None:
    """A description taken from the company's own site (not the fund's page) says where it comes
    from in company_description_url; an empty value means the fund's page (source_url)."""
    with DATA_FILE.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    for row in rows:
        url = row.get("company_description_url", "")
        if url:
            assert url.startswith(("http://", "https://")), row["company_name"]
            assert row["company_description"].strip(), row["company_name"]
