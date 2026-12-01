"""Dernier véhicule levé par société de gestion (data/fund_vehicles.csv).

Collecte web du 2026-11-30 (Dhruv) : une ligne par fund_id de funds.csv ; taille et année du
dernier fonds levé, avec la source. Les critères G3 / G4 du moteur restent désactivés : ce
fichier n'est pas encore lu par le score (décision de groupe à prendre).
"""

import csv

import pytest

from app.data.fund_vehicles import FILE_NAME, SIZE_TYPES, FundVehicle, load_fund_vehicles
from app.data.investors import DATA_DIR

HEADER = (
    "fund_id,management_company,last_vehicle_name,last_vehicle_size_eur_m,last_vehicle_year,"
    "size_type,source_url,source_paraphrase,collected_on,to_confirm\n"
)


def _write(tmp_path, *rows):
    (tmp_path / FILE_NAME).write_text(HEADER + "".join(r + "\n" for r in rows), encoding="utf-8")
    return tmp_path


def test_missing_file_means_no_vehicle(tmp_path):
    assert load_fund_vehicles(tmp_path) == {}


def test_final_close_row_is_read(tmp_path):
    d = _write(
        tmp_path,
        "fund-001,Abenex,Abenex Fund VII,550,2023,final_close,"
        "https://ex.com/a,Closed at 550m,2026-11-30,no",
    )
    v = load_fund_vehicles(d)["fund-001"]
    assert v == FundVehicle(
        management_company="Abenex",
        name="Abenex Fund VII",
        size_eur_m=550.0,
        year=2023,
        size_type="final_close",
        source_url="https://ex.com/a",
        source_paraphrase="Closed at 550m",
        collected_on="2026-11-30",
        to_confirm=False,
    )


def test_empty_row_is_kept_as_missing(tmp_path):
    d = _write(tmp_path, "fund-002,Access,,,,,,,2026-11-30,yes")
    v = load_fund_vehicles(d)["fund-002"]
    assert (v.size_eur_m, v.year, v.size_type, v.to_confirm) == (None, None, "", True)


def test_aum_only_never_carries_a_fund_size(tmp_path):
    d = _write(tmp_path, "fund-003,X,,900,,aum_only,https://ex.com,AUM 900m,2026-11-30,yes")
    with pytest.raises(ValueError, match="aum_only"):
        load_fund_vehicles(d)


def test_a_figure_needs_a_source(tmp_path):
    d = _write(tmp_path, "fund-004,X,Fund I,100,2022,final_close,,Closed,2026-11-30,no")
    with pytest.raises(ValueError, match="source_url"):
        load_fund_vehicles(d)


def test_size_needs_a_size_type(tmp_path):
    d = _write(tmp_path, "fund-005,X,Fund I,100,2022,,https://ex.com,Closed,2026-11-30,no")
    with pytest.raises(ValueError, match="size_type"):
        load_fund_vehicles(d)


def test_unknown_size_type_is_refused(tmp_path):
    d = _write(tmp_path, "fund-006,X,Fund I,100,2022,estimate,https://ex.com,x,2026-11-30,no")
    with pytest.raises(ValueError, match="size_type"):
        load_fund_vehicles(d)


@pytest.mark.parametrize("year", ["1899", "2031", "20x2"])
def test_implausible_year_is_refused(tmp_path, year):
    d = _write(tmp_path, f"fund-007,X,Fund I,,{year},,https://ex.com,x,2026-11-30,no")
    with pytest.raises(ValueError):
        load_fund_vehicles(d)


def test_duplicate_fund_is_refused(tmp_path):
    row = "fund-008,X,,,,,,,2026-11-30,yes"
    d = _write(tmp_path, row, row)
    with pytest.raises(ValueError, match="duplicate"):
        load_fund_vehicles(d)


def test_to_confirm_must_be_yes_or_no(tmp_path):
    d = _write(tmp_path, "fund-009,X,,,,,,,2026-11-30,maybe")
    with pytest.raises(ValueError, match="to_confirm"):
        load_fund_vehicles(d)


# --- Le vrai fichier -------------------------------------------------------------------


@pytest.fixture(scope="module")
def vehicles():
    return load_fund_vehicles()


def test_one_row_per_management_company(vehicles):
    with (DATA_DIR / "funds.csv").open(encoding="utf-8-sig", newline="") as f:
        fund_ids = {row["fund_id"] for row in csv.DictReader(f)}
    assert set(vehicles) == fund_ids


def test_every_figure_has_a_source(vehicles):
    for fund_id, v in vehicles.items():
        if v.size_eur_m is not None or v.year is not None:
            assert v.source_url.startswith("http"), fund_id
            assert v.source_paraphrase, fund_id


def test_size_types_are_known(vehicles):
    assert {v.size_type for v in vehicles.values()} <= set(SIZE_TYPES) | {""}


# --- Dernier fonds par stratégie (data/strategy_vehicles.csv, collecte du 2026-12-01) ----------

from app.api.score import build_scoring_base, fund_profile  # noqa: E402
from app.data.fund_vehicles import STRATEGY_FILE_NAME, load_strategy_vehicles  # noqa: E402
from app.data.investors import load_investors  # noqa: E402

STRATEGY_HEADER = (
    "strategy_id,fund_id,management_company,strategy_name,last_vehicle_name,"
    "last_vehicle_size_eur_m,last_vehicle_year,size_type,source_url,source_paraphrase,"
    "source_kind,collected_on,to_confirm,note\n"
)


def test_strategy_rows_follow_the_same_rules(tmp_path):
    (tmp_path / STRATEGY_FILE_NAME).write_text(
        STRATEGY_HEADER
        + "str-a,fund-1,Firm,Growth,Growth II,120,2024,first_close,https://ex.com/g,"
        "First close at 120m,press,2026-12-01,yes,\n"
        + "str-b,fund-1,Firm,Buyout,,,,,,Balance sheet,none,2026-12-01,yes,\n",
        encoding="utf-8",
    )
    found = load_strategy_vehicles(tmp_path)
    assert found["str-a"].size_eur_m == 120 and found["str-a"].size_type == "first_close"
    assert found["str-b"].name == "" and found["str-b"].size_eur_m is None


def test_strategy_figure_without_source_is_refused(tmp_path):
    (tmp_path / STRATEGY_FILE_NAME).write_text(
        STRATEGY_HEADER + "str-a,fund-1,Firm,Growth,Growth II,120,2024,first_close,,x,press,"
        "2026-12-01,yes,\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="needs a source_url"):
        load_strategy_vehicles(tmp_path)


@pytest.fixture(scope="module")
def base():
    return build_scoring_base(load_investors())


def test_every_strategy_has_a_row(base):
    assert set(base.strategy_vehicles) == set(base.data.strategies)


def test_strategy_row_wins_over_the_firm_row(base):
    # Antin : le dernier fonds de la société (Flagship V) n'est pas celui de la stratégie Mid Cap.
    sid = "str-antin-midcap"
    firm = base.vehicles[str(base.data.strategies[sid]["fund_id"])]
    own = base.strategy_vehicles[sid]
    assert own.name and own.name != firm.name
    profile = fund_profile(
        base.data, sid, vehicles=base.vehicles, strategy_vehicles=base.strategy_vehicles
    )
    assert profile.last_vehicle is not None and profile.last_vehicle.name == own.name


def test_an_empty_strategy_row_does_not_fall_back_to_the_firm(base):
    # Ligne vide voulue (le fonds de la société sert une autre stratégie) : pas de dernier fonds.
    sid = next(
        s
        for s, v in base.strategy_vehicles.items()
        if v.size_eur_m is None
        and v.year is None
        and (f := base.vehicles.get(str(base.data.strategies[s]["fund_id"]))) is not None
        and (f.size_eur_m is not None or f.year is not None)
    )
    profile = fund_profile(
        base.data, sid, vehicles=base.vehicles, strategy_vehicles=base.strategy_vehicles
    )
    assert profile.last_vehicle is None
    # Sans le fichier par stratégie, la valeur de la société reviendrait.
    assert fund_profile(base.data, sid, vehicles=base.vehicles).last_vehicle is not None
