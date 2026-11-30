"""Trouver une entreprise française à partir de son site web : règles pures, sans appel réseau.

Méthode validée par le pilote (app/docs/naf-pilot.md) : un site d'entreprise française doit publier
ses mentions légales, qui contiennent le SIREN (9 chiffres, clé de Luhn). On lit ce numéro, puis le
registre public (API Recherche d'entreprises, base Sirene) donne le nom, la commune et le code NAF.

Ce module ne fait que du texte : normaliser l'adresse, trouver les liens « mentions légales »,
extraire les SIREN, traduire un code NAF en secteur de l'app et repérer les codes de holding.
Les appels réseau sont dans app/api/company_lookup.py.
"""

from __future__ import annotations

import html
import re
from collections import Counter
from urllib.parse import urljoin, urlsplit

# --- Adresse du site ------------------------------------------------------------------------------


def normalize_website(raw: str) -> str | None:
    """« www.exemple.fr » -> « https://www.exemple.fr/ ». None si ce n'est pas une adresse web."""
    text = raw.strip()
    if not text or len(text) > 300 or any(c.isspace() for c in text):
        return None
    if "://" not in text:
        text = "https://" + text
    parts = urlsplit(text)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    if parts.username or parts.password:
        return None
    if parts.port not in (None, 80, 443):
        return None
    host = parts.hostname.lower()
    if "." not in host:
        return None
    return f"{parts.scheme}://{host}/"


# --- Texte d'une page HTML ------------------------------------------------------------------------

_DROP = re.compile(r"<(script|style|noscript|svg)\b.*?</\1\s*>", re.I | re.S)
_TAG = re.compile(r"<[^>]+>")
_SPACES = re.compile(r"[ \t\r\f\v  ]+")


def html_to_text(page: str) -> str:
    """Le texte visible d'une page, assez fidèle pour y lire un numéro."""
    text = _TAG.sub(" ", _DROP.sub(" ", page))
    return _SPACES.sub(" ", html.unescape(text)).replace(" ", " ")


_LINK = re.compile(r"<a\b[^>]*?href\s*=\s*[\"']([^\"'#]+)[\"'][^>]*>(.*?)</a>", re.I | re.S)
_LEGAL_WORDS = re.compile(
    r"mentions?[\s_-]*l[ée]gales?|informations?[\s_-]*l[ée]gales?|legal[\s_-]*(notice|mentions|information)"
    r"|imprint|impressum|\blegal\b",
    re.I,
)


def legal_links(page: str, base_url: str, limit: int = 2) -> list[str]:
    """Les liens de la page qui mènent aux mentions légales, sur le même site, dans l'ordre."""
    host = urlsplit(base_url).hostname or ""
    found: list[str] = []
    for href, label in _LINK.findall(page):
        if not _LEGAL_WORDS.search(href + " " + html_to_text(label)):
            continue
        url = urljoin(base_url, html.unescape(href.strip()))
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https"):
            continue
        # Même site (www. ou non) : on ne suit pas un lien vers un autre domaine.
        if (parts.hostname or "").removeprefix("www.") != host.removeprefix("www."):
            continue
        if url not in found:
            found.append(url)
        if len(found) == limit:
            break
    return found


# Adresses essayées quand la page d'accueil n'a pas de lien lisible (menu construit en JavaScript).
FALLBACK_PATHS = ("/mentions-legales", "/mentions-legales/", "/legal", "/legal-notice")


# --- SIREN ----------------------------------------------------------------------------------------


def luhn_ok(number: str) -> bool:
    """Clé de contrôle du SIREN (algorithme de Luhn)."""
    if not number.isdigit():
        return False
    total = 0
    for i, c in enumerate(reversed(number)):
        x = int(c) * (2 if i % 2 else 1)
        total += x - 9 if x > 9 else x
    return total % 10 == 0


_KEYWORD = re.compile(
    r"siren|siret|r\.?\s?c\.?\s?s\b|registre du commerce|immatricul|tva|vat|n°\s*d'identification",
    re.I,
)
_NUMBER = re.compile(
    r"FR\s?[0-9A-Z]{2}\s?(?P<vat>\d{3}[\s.]?\d{3}[\s.]?\d{3})(?!\d)|(?P<num>(?:\d[\s.]?){9,14})",
    re.I,
)

# SIREN d'hébergeurs souvent cités dans les mentions légales : jamais l'entreprise cherchée.
HOSTING_SIRENS = frozenset(
    {
        "424761419",  # OVH
        "423093459",  # Gandi
        "510909807",  # o2switch
        "431303775",  # IONOS France
        "831001334",  # Amazon Web Services EMEA (succursale française)
    }
)

_HOST_WORDS = re.compile(r"h[ée]berg|hosting|hosted|\bhost\b", re.I)
_PUBLISHER_WORDS = re.compile(r"[ée]dit[ée]|[ée]diteur|publication|publisher|propri[ée]taire", re.I)


def _in_hosting_block(text: str, position: int, lookback: int = 250) -> bool:
    """Vrai si le numéro suit de près « hébergé par… » sans bloc « éditeur » entre les deux."""
    before = text[max(0, position - lookback) : position]
    hosts = [m.end() for m in _HOST_WORDS.finditer(before)]
    if not hosts:
        return False
    publishers = [m.end() for m in _PUBLISHER_WORDS.finditer(before)]
    return not publishers or hosts[-1] > publishers[-1]


def find_sirens(text: str) -> list[str]:
    """Les SIREN valides cités près d'un mot-clé (SIREN, SIRET, RCS, TVA…), le plus cité d'abord.

    Un SIRET (14 chiffres) donne son SIREN (les 9 premiers). Un numéro de TVA français
    (FR + 2 caractères + 9 chiffres) donne les 9 derniers. Les autres longueurs (téléphone, capital)
    sont ignorées, comme les hébergeurs : connus, ou cités dans le bloc « hébergement ».
    """
    counts: Counter[str] = Counter()
    order: list[str] = []
    for keyword in _KEYWORD.finditer(text):
        if _in_hosting_block(text, keyword.start()):
            continue
        window = text[keyword.start() : keyword.start() + 120]
        for match in _NUMBER.finditer(window):
            if match.group("vat"):
                candidates = [re.sub(r"\D", "", match.group("vat"))]
            else:
                digits = re.sub(r"\D", "", match.group("num"))
                candidates = [digits[:9]] if len(digits) in (9, 14) else []
            for siren in candidates:
                if luhn_ok(siren) and siren not in HOSTING_SIRENS:
                    if siren not in counts:
                        order.append(siren)
                    counts[siren] += 1
    return sorted(order, key=lambda s: (-counts[s], order.index(s)))


# --- Code NAF -> secteur de l'app -----------------------------------------------------------------

# Codes d'une société de tête (holding, siège, gestion de fonds) : ils ne disent pas le métier.
HOLDING_CODES = frozenset({"64.20Z", "64.30Z", "66.30Z", "70.10Z"})

# Division NAF (2 chiffres) -> (libellé court, secteur de l'app ou None). Proposition, à confirmer
# par l'utilisateur à l'écran ; les exceptions par classe (4 chiffres) sont dans _CLASS_SECTORS.
NAF_DIVISIONS: dict[str, tuple[str, str | None]] = {
    "01": ("Crop and animal production", "agriculture"),
    "02": ("Forestry and logging", "agriculture"),
    "03": ("Fishing and aquaculture", "agriculture"),
    "05": ("Mining of coal", "energy_environment"),
    "06": ("Extraction of oil and gas", "energy_environment"),
    "07": ("Mining of metal ores", "industrials"),
    "08": ("Other mining and quarrying", "industrials"),
    "09": ("Mining support services", "energy_environment"),
    "10": ("Food products", "food_beverage"),
    "11": ("Beverages", "food_beverage"),
    "12": ("Tobacco products", "food_beverage"),
    "13": ("Textiles", "industrials"),
    "14": ("Wearing apparel", "consumer_retail"),
    "15": ("Leather and footwear", "consumer_retail"),
    "16": ("Wood products", "industrials"),
    "17": ("Paper products", "industrials"),
    "18": ("Printing", "industrials"),
    "19": ("Refined petroleum products", "energy_environment"),
    "20": ("Chemicals", "industrials"),
    "21": ("Pharmaceuticals", "healthcare"),
    "22": ("Rubber and plastics", "industrials"),
    "23": ("Non-metallic mineral products", "industrials"),
    "24": ("Basic metals", "industrials"),
    "25": ("Fabricated metal products", "industrials"),
    "26": ("Computer, electronic and optical products", "industrials"),
    "27": ("Electrical equipment", "industrials"),
    "28": ("Machinery and equipment", "industrials"),
    "29": ("Motor vehicles", "industrials"),
    "30": ("Other transport equipment", "industrials"),
    "31": ("Furniture", "consumer_retail"),
    "32": ("Other manufacturing", "consumer_retail"),
    "33": ("Repair and installation of machinery", "industrials"),
    "35": ("Electricity, gas and steam", "energy_environment"),
    "36": ("Water supply", "energy_environment"),
    "37": ("Sewerage", "energy_environment"),
    "38": ("Waste management and recycling", "energy_environment"),
    "39": ("Remediation", "energy_environment"),
    "41": ("Construction of buildings", "construction_real_estate"),
    "42": ("Civil engineering", "construction_real_estate"),
    "43": ("Specialised construction", "construction_real_estate"),
    "45": ("Motor vehicle trade and repair", "consumer_retail"),
    "46": ("Wholesale trade", "business_services"),
    "47": ("Retail trade", "consumer_retail"),
    "49": ("Land transport", "transport_logistics"),
    "50": ("Water transport", "transport_logistics"),
    "51": ("Air transport", "transport_logistics"),
    "52": ("Warehousing and transport support", "transport_logistics"),
    "53": ("Postal and courier", "transport_logistics"),
    "55": ("Accommodation", "consumer_retail"),
    "56": ("Restaurants and bars", "consumer_retail"),
    "58": ("Publishing", "media_telecom"),
    "59": ("Film, video and music", "media_telecom"),
    "60": ("Broadcasting", "media_telecom"),
    "61": ("Telecommunications", "media_telecom"),
    "62": ("Computer programming and consultancy", "software_it"),
    "63": ("Information services", "software_it"),
    "64": ("Financial services", "financial_services"),
    "65": ("Insurance", "financial_services"),
    "66": ("Auxiliary financial services", "financial_services"),
    "68": ("Real estate", "construction_real_estate"),
    "69": ("Legal and accounting", "business_services"),
    "70": ("Head offices and management consultancy", "business_services"),
    "71": ("Architecture and engineering", "business_services"),
    "72": ("Scientific research", "business_services"),
    "73": ("Advertising and market research", "business_services"),
    "74": ("Other professional activities", "business_services"),
    "75": ("Veterinary activities", "healthcare"),
    "77": ("Rental and leasing", "business_services"),
    "78": ("Employment activities", "business_services"),
    "79": ("Travel agencies", "consumer_retail"),
    "80": ("Security services", "business_services"),
    "81": ("Building services and landscaping", "business_services"),
    "82": ("Office support services", "business_services"),
    "84": ("Public administration", None),
    "85": ("Education", "education"),
    "86": ("Human health", "healthcare"),
    "87": ("Residential care", "healthcare"),
    "88": ("Social work", "healthcare"),
    "90": ("Creative and arts activities", "media_telecom"),
    "91": ("Libraries and museums", "media_telecom"),
    "92": ("Gambling", "consumer_retail"),
    "93": ("Sports and recreation", "consumer_retail"),
    "94": ("Membership organisations", None),
    "95": ("Repair of computers and household goods", "business_services"),
    "96": ("Other personal services", "consumer_retail"),
    "97": ("Households as employers", None),
    "98": ("Households' own production", None),
    "99": ("Extraterritorial organisations", None),
}

_CLASS_SECTORS = {
    "26.60": "healthcare",  # equipements électromédicaux
    "32.50": "healthcare",  # instruments médicaux et dentaires
    "46.46": "healthcare",  # commerce de gros de produits pharmaceutiques
    "47.73": "healthcare",  # pharmacies
    "47.74": "healthcare",  # articles médicaux et orthopédiques
    "58.21": "software_it",  # édition de jeux électroniques
    "58.29": "software_it",  # édition de logiciels
}

_NAF = re.compile(r"^\d{2}\.\d{2}[A-Z]$")


def naf_division(naf: str | None) -> str | None:
    return naf[:2] if naf and _NAF.match(naf) else None


def is_holding_code(naf: str | None) -> bool:
    return naf in HOLDING_CODES


def naf_label(naf: str | None) -> str | None:
    division = naf_division(naf)
    return NAF_DIVISIONS[division][0] if division in NAF_DIVISIONS else None


def sector_for_naf(naf: str | None) -> str | None:
    """Le secteur de l'app proposé pour un code NAF ; None pour un code de holding ou inconnu."""
    division = naf_division(naf)
    if division is None or is_holding_code(naf):
        return None
    assert naf is not None
    if naf[:5] in _CLASS_SECTORS:
        return _CLASS_SECTORS[naf[:5]]
    return NAF_DIVISIONS.get(division, (None, None))[1]


# --- Réponse du registre --------------------------------------------------------------------------


def registry_company(entry: dict, found_by: str, source_url: str | None) -> dict:
    """Une entrée de l'API Recherche d'entreprises -> les champs que l'écran affiche."""
    naf = entry.get("activite_principale")
    siege = entry.get("siege") or {}
    finances = entry.get("finances") or {}
    year = max(finances, default=None)
    revenue = (finances.get(year) or {}).get("ca") if year else None
    siren = str(entry.get("siren", ""))
    return {
        "siren": siren,
        "name": entry.get("nom_complet") or entry.get("nom_raison_sociale") or siren,
        "naf_code": naf,
        "naf_label": naf_label(naf),
        "town": siege.get("libelle_commune"),
        "postcode": siege.get("code_postal"),
        "active": entry.get("etat_administratif") == "A",
        "revenue_eur": revenue if isinstance(revenue, (int, float)) else None,
        "revenue_year": year if isinstance(revenue, (int, float)) else None,
        "is_holding_code": is_holding_code(naf),
        "sector_suggestion": sector_for_naf(naf),
        "found_by": found_by,
        "source_url": source_url,
        "registry_url": f"https://annuaire-entreprises.data.gouv.fr/entreprise/{siren}",
    }
