"""Codes NAF des participations, par lots, à partir de leur site web (hors de l'app, une fois).

Pour chaque participation qui a un site (`company_website`), pays France ou vide : ouvre
l'accueil et les mentions légales, lit le SIREN, interroge le registre public
(recherche-entreprises.api.gouv.fr) et écrit le résultat. Même méthode que la recherche de la
cible (app/api/company_lookup.py).

    python scripts/naf_batch.py --part 1/2          # traite la 1re moitié des sites
    python scripts/naf_batch.py --part 2/2          # la 2e moitié (une autre personne)
    python scripts/naf_batch.py --status            # où en est-on, partie par partie

On peut l'arrêter quand on veut (Ctrl+C) : chaque site est écrit dès qu'il est traité, dans
data/naf_lookup/part-K-of-N.csv. Relancer la même commande reprend là où on s'était arrêté, sur
n'importe quel ordinateur qui a ce fichier (après un git pull). Le fichier des participations
(portfolio_extended.csv) n'est PAS modifié : un fichier par partie évite les conflits.

Colonnes du résultat :
- naf_source : `legal_notice` (SIREN lu sur le site : fiable) ; `no_siren` (site ouvert, pas de
  SIREN) ; `site_unreachable` (site qui ne s'ouvre pas) ; `siren_not_in_register`.
- name_check : `ok` si le nom du registre ressemble au nom de la participation, sinon `to_check`
  (ex. site publié par une autre société, ou groupe). À relire à la main avant de s'en servir.
- holding_code : `yes` pour 64.20Z, 64.30Z, 66.30Z, 70.10Z (ne dit pas le métier).
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import re
import sys
import unicodedata
from datetime import date
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.api import company_lookup as lookup  # noqa: E402
from app.logic.company_lookup import (  # noqa: E402
    is_holding_code,
    naf_label,
    normalize_website,
)

DATA = Path(__file__).resolve().parents[1] / "data"
PORTFOLIO = DATA / "portfolio_extended.csv"
OUT_DIR = DATA / "naf_lookup"
COLUMNS = (
    "company_website",
    "companies",
    "company_siren",
    "company_naf_code",
    "naf_label",
    "naf_source",
    "register_name",
    "register_town",
    "name_check",
    "holding_code",
    "siren_found_on",
    "checked_on",
)
WORKERS = 4
LEGAL_FORMS = {"sa", "sas", "sasu", "sarl", "eurl", "sca", "snc", "groupe", "group", "holding"}


def _words(name: str) -> set[str]:
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return {w for w in re.findall(r"[a-z0-9]{3,}", text) if w not in LEGAL_FORMS}


def name_check(holding_names: list[str], register_name: str) -> str:
    """`ok` si un mot significatif du nom de la participation est dans le nom du registre."""
    reg = _words(register_name)
    return "ok" if any(_words(n) & reg for n in holding_names) else "to_check"


def sites_to_do(portfolio: Path = PORTFOLIO) -> list[tuple[str, list[str]]]:
    """(site normalisé, noms des participations) : sites France ou pays vide, dans l'ordre."""
    sites: dict[str, list[str]] = {}
    with portfolio.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            if row["country"].strip() not in ("France", ""):
                continue
            site = normalize_website(row.get("company_website", ""))
            if site is None:
                continue
            names = sites.setdefault(site, [])
            if row["company_name"] not in names:
                names.append(row["company_name"])
    return list(sites.items())


def part_of(items: list, k: int, n: int) -> list:
    """La k-ième de n parts contiguës (1 ≤ k ≤ n)."""
    size = -(-len(items) // n)
    return items[(k - 1) * size : k * size]


def done_sites(out_dir: Path | None = None) -> set[str]:
    """Sites déjà traités, dans n'importe quel fichier de résultat (toutes parties confondues)."""
    seen: set[str] = set()
    for path in sorted((out_dir or OUT_DIR).glob("part-*.csv")):
        with path.open(encoding="utf-8", newline="") as f:
            seen.update(row["company_website"] for row in csv.DictReader(f))
    return seen


async def check_site(client: httpx.AsyncClient, site: str, names: list[str]) -> dict:
    row = dict.fromkeys(COLUMNS, "")
    row.update(
        company_website=site, companies="; ".join(names), checked_on=date.today().isoformat()
    )
    try:
        found = await asyncio.wait_for(
            lookup._sirens_from_site(client, site), lookup.TOTAL_BUDGET_S
        )
    except (asyncio.TimeoutError, lookup.BlockedAddress):
        found = {"opened": False, "sirens": [], "source": None}
    if not found["opened"]:
        row["naf_source"] = "site_unreachable"
        return row
    if not found["sirens"]:
        row["naf_source"] = "no_siren"
        return row
    siren = found["sirens"][0]
    row.update(company_siren=siren, siren_found_on=found["source"] or "")
    for attempt in range(3):
        try:
            entries = await lookup._registry(client, siren, 3)
            break
        except (httpx.HTTPError, ValueError):
            await asyncio.sleep(2 * (attempt + 1))
    else:
        raise RuntimeError("the public register does not answer; try again later")
    entry = next((e for e in entries if str(e.get("siren")) == siren), None)
    if entry is None:
        row["naf_source"] = "siren_not_in_register"
        return row
    naf = entry.get("activite_principale") or ""
    register_name = entry.get("nom_complet") or ""
    row.update(
        company_naf_code=naf,
        naf_label=naf_label(naf) or "",
        naf_source="legal_notice",
        register_name=register_name,
        register_town=(entry.get("siege") or {}).get("libelle_commune") or "",
        name_check=name_check(names, register_name),
        holding_code="yes" if is_holding_code(naf) else "",
    )
    return row


async def run(k: int, n: int) -> None:
    OUT_DIR.mkdir(exist_ok=True)
    out = OUT_DIR / f"part-{k}-of-{n}.csv"
    mine = part_of(sites_to_do(), k, n)
    seen = done_sites()
    todo = [(s, names) for s, names in mine if s not in seen]
    print(
        f"Part {k}/{n}: {len(mine)} sites, {len(mine) - len(todo)} already done, {len(todo)} to do."
    )
    print("Stop at any time with Ctrl+C: every finished site is already saved.")
    if not todo:
        return

    new_file = not out.exists()
    queue: asyncio.Queue = asyncio.Queue()
    for item in todo:
        queue.put_nowait(item)
    counter = {"done": 0, "naf": 0}
    headers = {"User-Agent": lookup.USER_AGENT, "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.5"}

    with out.open("a", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
        if new_file:
            writer.writeheader()

        async def worker(client: httpx.AsyncClient) -> None:
            while not queue.empty():
                site, names = queue.get_nowait()
                row = await check_site(client, site, names)
                writer.writerow(row)
                f.flush()
                counter["done"] += 1
                counter["naf"] += row["naf_source"] == "legal_notice"
                print(
                    f"  [{counter['done']}/{len(todo)}] {row['naf_source']:<22} "
                    f"{row['company_naf_code']:<7} {names[0][:40]}"
                )

        async with httpx.AsyncClient(
            timeout=lookup.PAGE_TIMEOUT_S, follow_redirects=False, headers=headers
        ) as client:
            await asyncio.gather(*(worker(client) for _ in range(WORKERS)))
    print(
        f"Finished part {k}/{n}: {counter['naf']} NAF codes found out of {counter['done']} sites."
    )


def status(n: int) -> None:
    sites = sites_to_do()
    seen = done_sites()
    for k in range(1, n + 1):
        mine = part_of(sites, k, n)
        done = sum(1 for s, _ in mine if s in seen)
        print(f"Part {k}/{n}: {done}/{len(mine)} sites done")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--part", default="1/1", help="K/N: the K-th of N parts (default 1/1)")
    parser.add_argument("--status", action="store_true", help="show progress, change nothing")
    args = parser.parse_args()
    match = re.fullmatch(r"(\d+)/(\d+)", args.part)
    if not match or not 1 <= int(match[1]) <= int(match[2]):
        parser.error("--part must look like 1/2")
    k, n = int(match[1]), int(match[2])
    if args.status:
        status(n)
        return 0
    try:
        asyncio.run(run(k, n))
    except KeyboardInterrupt:
        print("\nStopped. Everything finished so far is saved; run the same command to continue.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
