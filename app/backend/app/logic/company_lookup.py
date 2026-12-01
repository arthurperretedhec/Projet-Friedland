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

from app.data.naf_rev2 import load_naf_rev2

# --- Adresse du site ------------------------------------------------------------------------------


def normalize_website(raw: str) -> str | None:
    """« www.exemple.fr » -> « https://www.exemple.fr/ ». None si ce n'est pas une adresse web."""
    text = raw.strip()
    if not text or len(text) > 300 or any(c.isspace() for c in text):
        return None
    if "://" not in text:
        text = "https://" + text
    try:
        parts = urlsplit(text)
        port = parts.port  # Invalid ports and malformed IPv6 addresses raise ValueError.
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    if parts.username or parts.password:
        return None
    if port not in (None, 80, 443):
        return None
    host = parts.hostname.lower()
    if "." not in host:
        return None
    return f"{parts.scheme}://{host}{f':{port}' if port is not None else ''}/"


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

# Division NAF (2 chiffres) -> secteur de l'app proposé (None = pas de secteur). Les 88 divisions
# sont celles de l'INSEE (data/naf_rev2.csv, test_naf_rev2.py) ; le choix du secteur est le NÔTRE
# (nos 10 secteurs suivent le vocabulaire des fonds, pas la NAF) : proposition que l'utilisateur
# confirme à l'écran, table complète dans app/docs/scoring.md. Exceptions plus bas.
DIVISION_SECTORS: dict[str, str | None] = {
    "01": "agriculture",  # A Culture et production animale, chasse et services annexes
    "02": "agriculture",  # A Sylviculture et exploitation forestière
    "03": "agriculture",  # A Pêche et aquaculture
    "05": "energy_environment",  # B Extraction de houille et de lignite
    "06": "energy_environment",  # B Extraction d'hydrocarbures
    "07": "industrials",  # B Extraction de minerais métalliques
    "08": "industrials",  # B Autres industries extractives
    "09": "energy_environment",  # B Services de soutien aux industries extractives
    "10": "food_beverage",  # C Industries alimentaires
    "11": "food_beverage",  # C Fabrication de boissons
    "12": "food_beverage",  # C Fabrication de produits à base de tabac
    "13": "industrials",  # C Fabrication de textiles
    "14": "consumer_retail",  # C Industrie de l'habillement
    "15": "consumer_retail",  # C Industrie du cuir et de la chaussure
    "16": "industrials",  # C Travail du bois et fabrication d'articles en bois et en liège, à l'…
    "17": "industrials",  # C Industrie du papier et du carton
    "18": "industrials",  # C Imprimerie et reproduction d'enregistrements
    "19": "energy_environment",  # C Cokéfaction et raffinage
    "20": "industrials",  # C Industrie chimique
    "21": "healthcare",  # C Industrie pharmaceutique
    "22": "industrials",  # C Fabrication de produits en caoutchouc et en plastique
    "23": "industrials",  # C Fabrication d'autres produits minéraux non métalliques
    "24": "industrials",  # C Métallurgie
    "25": "industrials",  # C Fabrication de produits métalliques, à l'exception des machines et …
    "26": "industrials",  # C Fabrication de produits informatiques, électroniques et optiques
    "27": "industrials",  # C Fabrication d'équipements électriques
    "28": "industrials",  # C Fabrication de machines et équipements n.c.a.
    "29": "industrials",  # C Industrie automobile
    "30": "industrials",  # C Fabrication d'autres matériels de transport
    "31": "consumer_retail",  # C Fabrication de meubles
    "32": "consumer_retail",  # C Autres industries manufacturières
    "33": "industrials",  # C Réparation et installation de machines et d'équipements
    "35": "energy_environment",  # D Production et distribution d'électricité, de gaz, de vapeur …
    "36": "energy_environment",  # E Captage, traitement et distribution d'eau
    "37": "energy_environment",  # E Collecte et traitement des eaux usées
    "38": "energy_environment",  # E Collecte, traitement et élimination des déchets ; récupération
    "39": "energy_environment",  # E Dépollution et autres services de gestion des déchets
    "41": "construction_real_estate",  # F Construction de bâtiments
    "42": "construction_real_estate",  # F Génie civil
    "43": "construction_real_estate",  # F Travaux de construction spécialisés
    "45": "consumer_retail",  # G Commerce et réparation d'automobiles et de motocycles
    "46": "business_services",  # G Commerce de gros, à l'exception des automobiles et des motocy…
    "47": "consumer_retail",  # G Commerce de détail, à l'exception des automobiles et des motocy…
    "49": "transport_logistics",  # H Transports terrestres et transport par conduites
    "50": "transport_logistics",  # H Transports par eau
    "51": "transport_logistics",  # H Transports aériens
    "52": "transport_logistics",  # H Entreposage et services auxiliaires des transports
    "53": "transport_logistics",  # H Activités de poste et de courrier
    "55": "consumer_retail",  # I Hébergement
    "56": "consumer_retail",  # I Restauration
    "58": "media_telecom",  # J Édition
    "59": "media_telecom",  # J Production de films cinématographiques, de vidéo et de programmes…
    "60": "media_telecom",  # J Programmation et diffusion
    "61": "media_telecom",  # J Télécommunications
    "62": "software_it",  # J Programmation, conseil et autres activités informatiques
    "63": "software_it",  # J Services d'information
    "64": "financial_services",  # K Activités des services financiers, hors assurance et caisses…
    "65": "financial_services",  # K Assurance
    "66": "financial_services",  # K Activités auxiliaires de services financiers et d'assurance
    "68": "construction_real_estate",  # L Activités immobilières
    "69": "business_services",  # M Activités juridiques et comptables
    "70": "business_services",  # M Activités des sièges sociaux ; conseil de gestion
    "71": "business_services",  # M Activités d'architecture et d'ingénierie ; activités de contr…
    "72": "business_services",  # M Recherche-développement scientifique
    "73": "business_services",  # M Publicité et études de marché
    "74": "business_services",  # M Autres activités spécialisées, scientifiques et techniques
    "75": "healthcare",  # M Activités vétérinaires
    "77": "business_services",  # N Activités de location et location-bail
    "78": "business_services",  # N Activités liées à l'emploi
    "79": "consumer_retail",  # N Activités des agences de voyage, voyagistes, services de réserv…
    "80": "business_services",  # N Enquêtes et sécurité
    "81": "business_services",  # N Services relatifs aux bâtiments et aménagement paysager
    "82": "business_services",  # N Activités administratives et autres activités de soutien aux …
    "84": None,  # O Administration publique et défense ; sécurité sociale obligatoire
    "85": "education",  # P Enseignement
    "86": "healthcare",  # Q Activités pour la santé humaine
    "87": "healthcare",  # Q Hébergement médico-social et social
    "88": "healthcare",  # Q Action sociale sans hébergement
    "90": "media_telecom",  # R Activités créatives, artistiques et de spectacle
    "91": "media_telecom",  # R Bibliothèques, archives, musées et autres activités culturelles
    "92": "consumer_retail",  # R Organisation de jeux de hasard et d'argent
    "93": "consumer_retail",  # R Activités sportives, récréatives et de loisirs
    "94": None,  # S Activités des organisations associatives
    "95": "business_services",  # S Réparation d'ordinateurs et de biens personnels et domestiques
    "96": "consumer_retail",  # S Autres services personnels
    "97": None,  # T Activités des ménages en tant qu'employeurs de personnel domestique
    "98": None,  # T Activités indifférenciées des ménages en tant que producteurs de biens et se…
    "99": None,  # U Activités des organisations et organismes extraterritoriaux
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

# Exceptions par groupe (3 chiffres) : la division 46 (commerce de gros) mélange tous les produits ;
# le groupe dit lequel. Une exception de classe (_CLASS_SECTORS) reste prioritaire.
_GROUP_SECTORS = {
    "46.2": "agriculture",  # gros de produits agricoles bruts et d'animaux vivants
    "46.3": "food_beverage",  # gros de produits alimentaires, de boissons et de tabac
}

_NAF = re.compile(r"^\d{2}\.\d{2}[A-Z]$")


def naf_division(naf: str | None) -> str | None:
    return naf[:2] if naf and _NAF.match(naf) else None


def is_holding_code(naf: str | None) -> bool:
    return naf in HOLDING_CODES


def naf_label(naf: str | None) -> str | None:
    """Libellé officiel INSEE de la sous-classe (data/naf_rev2.csv) ; None si code inconnu."""
    if not naf or not _NAF.match(naf):
        return None
    entry = load_naf_rev2().get(naf)
    return entry.label if entry else None


def sector_for_naf(naf: str | None) -> str | None:
    """Le secteur de l'app proposé pour un code NAF ; None pour un code de holding ou inconnu."""
    division = naf_division(naf)
    if division is None or is_holding_code(naf):
        return None
    assert naf is not None
    if naf[:5] in _CLASS_SECTORS:
        return _CLASS_SECTORS[naf[:5]]
    if naf[:4] in _GROUP_SECTORS:
        return _GROUP_SECTORS[naf[:4]]
    return DIVISION_SECTORS.get(division)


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
