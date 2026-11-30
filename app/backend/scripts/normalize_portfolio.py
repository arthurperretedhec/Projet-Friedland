"""Clean-up of data/portfolio_extended.csv: one format for every fund, whoever collected it.

The holdings were collected in about fifteen batches by several people, so the same thing is written
in different ways ("USA" / "United States", "Capital développement" / "Cap.-dév", "03/2021" /
"Mar 2021", names in capitals...). This script applies fixed rules (no AI, same result every run).

    python scripts/normalize_portfolio.py                 # report only, the CSV is not changed
    python scripts/normalize_portfolio.py --write         # apply the rules to the CSV
    python scripts/normalize_portfolio.py --report FILE   # write the report to FILE (Markdown)

Rules (each one is a function below, tested in tests/test_normalize_portfolio.py):
- country: one English name per country, zones from a short list, several values joined by
  "; " with France first and the others in alphabetical order;
- region: the 18 French administrative regions, official spelling; anything else is blanked
  (cities, "Ouest"...);
- investment_type: a short list (Buyout, Growth, Venture, Minority, Turnaround, Infrastructure,
  Debt); the
  site's own wording moves to investment_type_published;
- entry_date_published: "YYYY", "YYYY-MM" or "YYYY-MM-DD"; several dates joined by "; ";
- company_name: names written all in capitals get normal capitals; words of 3 letters or less
  (acronyms such as "SPB", "LDA"), known acronyms (ACRONYMS) and words with digits stay as they are.
Values the rules do not know are left unchanged and listed in the report, to decide by hand.
"""

from __future__ import annotations

import argparse
import csv
import io
import re
import sys
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data" / "portfolio_extended.csv"

# --- country -------------------------------------------------------------------------------------

COUNTRY_ALIASES = {
    "USA": "United States",
    "US": "United States",
    "U.S.": "United States",
    "UK": "United Kingdom",
    "The Netherlands": "Netherlands",
}
ZONES = ("Africa", "Benelux", "DACH", "Europe", "International", "North America", "Southern Africa")
COUNTRIES = (
    "Australia",
    "Austria",
    "Belgium",
    "Brazil",
    "Bulgaria",
    "Canada",
    "China",
    "Côte d'Ivoire",
    "Czech Republic",
    "Denmark",
    "Egypt",
    "Estonia",
    "Finland",
    "France",
    "Germany",
    "Greece",
    "Hungary",
    "India",
    "Ireland",
    "Israel",
    "Italy",
    "Jordan",
    "Kenya",
    "Luxembourg",
    "Mauritius",
    "Monaco",
    "Morocco",
    "Netherlands",
    "Nigeria",
    "Poland",
    "Portugal",
    "Senegal",
    "South Korea",
    "Spain",
    "Sweden",
    "Switzerland",
    "United Kingdom",
    "United States",
)


def normalize_country(value: str) -> str:
    """'United States; France' -> 'France; United States'; 'DACH & USA' -> 'DACH; United States'."""
    parts = [p.strip() for p in re.split(r";|,|&| and ", value) if p.strip()]
    parts = [COUNTRY_ALIASES.get(p, p) for p in parts]
    unique = list(dict.fromkeys(parts))
    return "; ".join(sorted(unique, key=lambda p: (p != "France", p)))


def unknown_countries(value: str) -> list[str]:
    return [p for p in value.split("; ") if p and p not in COUNTRIES and p not in ZONES]


# --- region --------------------------------------------------------------------------------------

REGIONS = (
    "Auvergne-Rhône-Alpes",
    "Bourgogne-Franche-Comté",
    "Bretagne",
    "Centre-Val de Loire",
    "Corse",
    "Grand Est",
    "Guadeloupe",
    "Guyane",
    "Hauts-de-France",
    "Île-de-France",
    "La Réunion",
    "Martinique",
    "Mayotte",
    "Normandie",
    "Nouvelle-Aquitaine",
    "Occitanie",
    "Pays de la Loire",
    "Provence-Alpes-Côte d'Azur",
)
REGION_ALIASES = {"Pays-de-la-Loire": "Pays de la Loire", "Ile-de-France": "Île-de-France"}


def normalize_region(value: str) -> tuple[str, list[str]]:
    """Official spelling of each French region; anything else is dropped (and returned)."""
    kept, dropped = [], []
    for part in (p.strip() for p in value.split(";") if p.strip()):
        part = REGION_ALIASES.get(part, part)
        (kept if part in REGIONS else dropped).append(part)
    return "; ".join(dict.fromkeys(kept)), dropped


# --- investment type -----------------------------------------------------------------------------

# France Invest's four stages (innovation = Venture, développement = Growth, transmission = Buyout,
# retournement = Turnaround), plus minority stakes, infrastructure and debt. A change of
# shareholders (recomposition / réorganisation capitalistique, reclassement de titres) is a
# "capital-transmission" for France Invest, so Buyout. When a wording names both a buyout and
# growth ("MBO et capital développement"), the buyout wins. Generic words ("Equity", "Private
# Equity", "Mid Cap", "Small Cap") and Sodero's "Capital transition" give no type (left blank).
INVESTMENT_TYPES = (
    "Buyout",
    "Growth",
    "Venture",
    "Minority",
    "Turnaround",
    "Infrastructure",
    "Debt",
)
_TYPE_RULES = (  # first match wins; tested on the lower-case published value
    (r"minorit|reference shareholder|significant minority", "Minority"),
    (r"dette|debt|refinanc|senior loan", "Debt"),
    (r"infrastructure|brownfield|greenfield|critical metals", "Infrastructure"),
    (r"retournement|turnaround", "Turnaround"),
    (r"venture|innovation|risque|seed|amorçage", "Venture"),
    (
        r"\b(mbo|obo|mbi|bimbo|lbo|ibo|lbu)\b|buy-?out|transmission|majorit|carve-?out|"
        r"spin-?off|build-?up|buy&build|recomposition|réorganisation capitalistique|"
        r"reclassement",
        "Buyout",
    ),
    (r"d[ée]v|growth|expansion|flex", "Growth"),
)
_STAKE = re.compile(r"stake held\s*~?\s*([\d.]+)\s*%")


def normalize_investment_type(published: str) -> str:
    """Short list value for the site's wording; '' when the wording says nothing usable."""
    text = published.strip().lower()
    if not text:
        return ""
    stake = _STAKE.search(text)
    if stake:
        return "Buyout" if float(stake.group(1)) > 50 else "Minority"
    for pattern, kind in _TYPE_RULES:
        if re.search(pattern, text):
            return kind
    return ""


# --- entry date ----------------------------------------------------------------------------------

MONTHS = {
    "jan": 1,
    "janv": 1,
    "janvier": 1,
    "january": 1,
    "feb": 2,
    "févr": 2,
    "février": 2,
    "february": 2,
    "mar": 3,
    "mars": 3,
    "march": 3,
    "apr": 4,
    "avr": 4,
    "avril": 4,
    "april": 4,
    "may": 5,
    "mai": 5,
    "jun": 6,
    "juin": 6,
    "june": 6,
    "jul": 7,
    "juil": 7,
    "juillet": 7,
    "july": 7,
    "aug": 8,
    "août": 8,
    "aout": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "septembre": 9,
    "oct": 10,
    "october": 10,
    "octobre": 10,
    "nov": 11,
    "november": 11,
    "novembre": 11,
    "dec": 12,
    "déc": 12,
    "december": 12,
    "décembre": 12,
}


def _one_date(text: str) -> str | None:
    text = text.strip().lower().replace(".", "").replace(",", "")
    text = re.sub(r"^(depuis|since) ", "", text)
    if m := re.fullmatch(r"(\d{4})", text):
        return m.group(1)
    if m := re.fullmatch(r"(\d{1,2})/(\d{4})", text):
        return f"{m.group(2)}-{int(m.group(1)):02d}"
    if m := re.fullmatch(r"([a-zéû]+) (\d{4})", text):
        month = MONTHS.get(m.group(1))
        return f"{m.group(2)}-{month:02d}" if month else None
    if m := re.fullmatch(r"([a-zéû]+) (\d{1,2}) (\d{4})", text):
        month = MONTHS.get(m.group(1))
        return f"{m.group(3)}-{month:02d}-{int(m.group(2)):02d}" if month else None
    if m := re.fullmatch(r"(\d{1,2}) ([a-zéû]+) (\d{4})", text):
        month = MONTHS.get(m.group(2))
        return f"{m.group(3)}-{month:02d}-{int(m.group(1)):02d}" if month else None
    return None


def normalize_date(value: str) -> str | None:
    """'03/2021' -> '2021-03'; 'Oct. 2022' -> '2022-10'; '2015 – 2018' -> '2015; 2018'.

    None when a part is not understood (the value is then left as it is)."""
    if not value.strip():
        return ""
    parts = [p for p in re.split(r"\s*[–&;]\s*|(?<=\d{4})-(?=\d{4})", value) if p.strip()]
    dates = [_one_date(p) for p in parts]
    return None if None in dates else "; ".join(dates)  # type: ignore[arg-type]


# --- company name --------------------------------------------------------------------------------

# Acronyms and brands written in capitals by the company itself (checked by hand in the report).
ACRONYMS = {
    "ACAMS",
    "ACFRI",
    "AGESA",
    "CAFPI",
    "CARSO",
    "CETIH",
    "CRITT",
    "FTAPI",
    "IPCOM",
    "IPSSI",
    "JVWEB",
    "MEKF",
    "NAMSA",
    "SAFTI",
    "SATEB",
    "SFEIR",
    "SPTMI",
}
_COMMON_SHORT = {"MY", "MR", "NEO", "GUY", "PAM", "COM", "IN", "LE", "LA", "LES"}
_SMALL = {"de", "du", "des", "et", "en", "of", "and", "the", "&"}


def _word(word: str, first: bool) -> str:
    bare = word.strip("()").upper()
    if not first and word.lower() in _SMALL:
        return word.lower()
    if bare in ACRONYMS or re.search(r"\d", word) or (len(bare) <= 3 and bare not in _COMMON_SHORT):
        return word
    out = re.sub(r"(^|[-'’/+])(\w)", lambda m: m.group(1) + m.group(2).upper(), word.lower())
    if not first and re.match(r"[DL][’']", out):  # D’Industrie -> d’Industrie
        out = out[0].lower() + out[1:]
    return out


def normalize_name(name: str) -> str:
    """'BRASSERIE DU BOUFFAY' -> 'Brasserie du Bouffay'; mixed-case names are not touched."""
    letters = [c for c in name if c.isalpha()]
    if len(letters) < 5 or not all(c.isupper() for c in letters):
        return name
    return " ".join(_word(w, i == 0) for i, w in enumerate(name.split(" ")))


# --- whole file ----------------------------------------------------------------------------------


def normalize_rows(rows: list[dict[str, str]]) -> tuple[list[dict[str, str]], dict]:
    """Rules applied to every row; returns the new rows and what changed (for the report)."""
    log: dict = {
        k: Counter()
        for k in (
            "country",
            "country_unknown",
            "region",
            "region_dropped",
            "type",
            "type_unmapped",
            "date",
            "date_unparsed",
            "name",
        )
    }
    out = []
    for row in rows:
        new = dict(row)
        country = normalize_country(row["country"])
        if country != row["country"]:
            log["country"][(row["country"], country)] += 1
        for part in unknown_countries(country):
            log["country_unknown"][part] += 1
        new["country"] = country

        region, dropped = normalize_region(row["region"])
        if region != row["region"]:
            log["region"][(row["region"], region)] += 1
        for part in dropped:
            log["region_dropped"][part] += 1
        new["region"] = region

        published = row.get("investment_type_published", "") or row["investment_type"]
        kind = normalize_investment_type(published)
        new["investment_type_published"] = published
        new["investment_type"] = kind
        if published:
            log["type"][(published, kind)] += 1
            if not kind:
                log["type_unmapped"][published] += 1

        date = normalize_date(row["entry_date_published"])
        if date is None:
            log["date_unparsed"][row["entry_date_published"]] += 1
        else:
            if date != row["entry_date_published"]:
                log["date"][(row["entry_date_published"], date)] += 1
            new["entry_date_published"] = date

        name = normalize_name(row["company_name"])
        if name != row["company_name"]:
            log["name"][(row["company_name"], name)] += 1
        new["company_name"] = name
        out.append(new)
    return out, log


def gaps(rows: list[dict[str, str]]) -> dict[str, Counter]:
    """Empty fields that the text pass (AI) will have to fill, by fund."""
    result = {k: Counter() for k in ("description_short", "sector", "company_description")}
    for row in rows:
        for key in result:
            if not row[key].strip():
                result[key][row["fund_id"]] += 1
    return result


def report(rows: list[dict[str, str]], log: dict) -> str:
    def table(counter: Counter, head: str, limit: int = 200) -> list[str]:
        lines = [f"| {head} | Rows |", "|---|---|"]
        for key, n in counter.most_common(limit):
            cell = " → ".join(f"`{k}`" for k in key) if isinstance(key, tuple) else f"`{key}`"
            lines.append(f"| {cell} | {n} |")
        return lines

    g = gaps(rows)
    lines = [
        "# Holdings clean-up: what the rules change",
        "",
        f"{len(rows)} rows, {len({r['fund_id'] for r in rows})} funds. Generated by "
        "`app/backend/scripts/normalize_portfolio.py`; nothing below is applied until the script "
        "is run with `--write`.",
        "",
        "## Summary",
        "",
        "| Rule | Rows changed | Left for a decision |",
        "|---|---|---|",
        f"| Country | {sum(log['country'].values())} | "
        f"{sum(log['country_unknown'].values())} unknown |",
        f"| Region | {sum(log['region'].values())} | "
        f"{sum(log['region_dropped'].values())} dropped |",
        f"| Investment type (short list) | {sum(log['type'].values())} | "
        f"{sum(log['type_unmapped'].values())} without a usable type |",
        f"| Entry date format | {sum(log['date'].values())} | "
        f"{sum(log['date_unparsed'].values())} not understood |",
        f"| Company name capitals | {sum(log['name'].values())} | – |",
        "",
        "Still empty after the rules (for the text pass, by AI, flagged `ai_summary` / "
        "`ai_classified`):",
        "",
        f"- short summary (`description_short`): {sum(g['description_short'].values())} rows",
        f"- sector: {sum(g['sector'].values())} rows",
        f"- description (`company_description`): {sum(g['company_description'].values())} rows "
        "(no text on the fund's site; left empty)",
        "",
        "## Investment type: published wording → short list",
        "",
        *table(log["type"], "Published → short list"),
        "",
        "## Country",
        "",
        *table(log["country"], "Before → after"),
        "",
        "## Region",
        "",
        *table(log["region"], "Before → after"),
        "",
        "## Entry date",
        "",
        *table(log["date"], "Before → after"),
        "",
        *(
            ["Not understood (left as is):", "", *table(log["date_unparsed"], "Value"), ""]
            if log["date_unparsed"]
            else []
        ),
        "## Company names",
        "",
        *table(log["name"], "Before → after", limit=1000),
        "",
        "## Empty fields by fund",
        "",
        "| Fund | No short summary | No sector | No description |",
        "|---|---|---|---|",
        *[
            f"| {f} | {g['description_short'][f]} | {g['sector'][f]} | "
            f"{g['company_description'][f]} |"
            for f in sorted(set().union(*g.values()))
        ],
        "",
    ]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--write", action="store_true", help="apply the rules to the CSV")
    parser.add_argument("--report", type=Path, help="write the Markdown report to this file")
    parser.add_argument("--file", type=Path, default=DATA)
    args = parser.parse_args(argv)

    with args.file.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        columns = list(reader.fieldnames or [])
        rows = list(reader)
    new_rows, log = normalize_rows(rows)
    text = report(new_rows, log)
    if args.report:
        args.report.write_text(text, encoding="utf-8")
    else:
        print(text)
    if args.write:
        if "investment_type_published" not in columns:
            columns.insert(columns.index("investment_type") + 1, "investment_type_published")
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(new_rows)
        args.file.write_text(buf.getvalue(), encoding="utf-8")
        print(f"{args.file.name}: {len(new_rows)} rows written", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
