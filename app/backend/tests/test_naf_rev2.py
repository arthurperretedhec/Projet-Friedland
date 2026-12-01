"""La table NAF officielle (INSEE) et nos codes : chaque code utilisé par l'app existe vraiment.

Comptes attendus : nomenclature NAF rév. 2 publiée par l'INSEE (https://www.insee.fr/fr/information/2120875),
21 sections, 88 divisions, 272 groupes, 615 classes, 732 sous-classes.
"""

import csv

from app.data.investors import DATA_DIR
from app.data.naf_rev2 import load_naf_rev2
from app.logic.company_lookup import (
    _CLASS_SECTORS,
    _GROUP_SECTORS,
    DIVISION_SECTORS,
    HOLDING_CODES,
    naf_label,
)


def test_official_table_has_the_insee_counts() -> None:
    naf = load_naf_rev2()
    assert len(naf) == 732
    assert len({e.class_code for e in naf.values()}) == 615
    assert len({e.group for e in naf.values()}) == 272
    assert len({e.division for e in naf.values()}) == 88
    assert len({e.section for e in naf.values()}) == 21


def test_each_entry_is_consistent() -> None:
    for code, e in load_naf_rev2().items():
        assert code == e.code
        assert e.class_code == code[:5]
        assert e.group == code[:4]
        assert e.division == code[:2]
        assert e.label and e.division_label and e.section_label


def test_division_sectors_cover_exactly_the_88_insee_divisions() -> None:
    divisions = {e.division for e in load_naf_rev2().values()}
    assert set(DIVISION_SECTORS) == divisions


def test_exceptions_and_holding_codes_exist() -> None:
    naf = load_naf_rev2().values()
    assert set(_CLASS_SECTORS) <= {e.class_code for e in naf}
    assert set(_GROUP_SECTORS) <= {e.group for e in naf}
    assert HOLDING_CODES <= set(load_naf_rev2())


def test_every_naf_code_in_our_data_exists() -> None:
    known = set(load_naf_rev2())
    unknown = set()
    for path in sorted((DATA_DIR / "naf_lookup").glob("part-*.csv")):
        with path.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                code = (row.get("company_naf_code") or "").strip()
                if code and code not in known:
                    unknown.add((path.name, code))
    assert not unknown


def test_label_is_the_official_insee_label() -> None:
    assert naf_label("46.34Z") == "Commerce de gros (commerce interentreprises) de boissons"
    assert naf_label("10.82Z") == "Fabrication de cacao, chocolat et de produits de confiserie"
    assert naf_label("99.99Z") is None
    assert naf_label("pas un code") is None
