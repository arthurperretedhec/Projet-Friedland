"""Recherche de l'entreprise cible par son site web (GET /api/company-lookup).

Aucun test n'appelle internet : les sites et le registre sont simulés avec respx, et la résolution
des noms de site est remplacée. Valeurs attendues calculées à la main :
- clé de Luhn de 552 032 534 (Danone) : chiffres depuis la droite 4,3,5,2,3,0,2,5,5 ; un sur deux
  doublé (3->6, 2->4, 0->0, 5->10->1) ; somme 4+6+5+4+3+0+2+1+5 = 30, multiple de 10 -> valide ;
- 552 032 535 : somme 31 -> invalide.
"""

from __future__ import annotations

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.api import company_lookup as api
from app.logic.company_lookup import (
    find_sirens,
    legal_links,
    luhn_ok,
    normalize_website,
    registry_company,
    sector_for_naf,
)
from app.main import app

SITE = "https://www.brasserie-test.fr/"
LEGAL = "https://www.brasserie-test.fr/mentions-legales"
PINNED_SITE = "https://93.184.216.34/"
PINNED_LEGAL = "https://93.184.216.34/mentions-legales"
REGISTRY = api.REGISTRY_URL
HTML = {"content-type": "text/html; charset=utf-8"}


def registry_entry(siren="552032534", naf="11.05Z", name="BRASSERIE TEST", state="A"):
    return {
        "siren": siren,
        "nom_complet": name,
        "activite_principale": naf,
        "etat_administratif": state,
        "siege": {"libelle_commune": "LYON", "code_postal": "69002"},
        "finances": {"2024": {"ca": 12000000, "resultat_net": 1}, "2025": {"ca": 14500000}},
    }


# --- Règles pures ---------------------------------------------------------------------------------


def test_luhn_known_answers():
    assert luhn_ok("552032534")
    assert not luhn_ok("552032535")
    assert not luhn_ok("55203253A")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("www.exemple.fr", "https://www.exemple.fr/"),
        ("https://Exemple.fr/contact?x=1", "https://exemple.fr/"),
        ("http://exemple.fr", "http://exemple.fr/"),
        ("http://exemple.fr:443", "http://exemple.fr:443/"),
        ("exemple", None),
        ("ftp://exemple.fr", None),
        ("https://exemple.fr:8080", None),
        ("https://exemple.fr:bad", None),
        ("https://exemple.fr:65536", None),
        ("https://[::", None),
        ("https://user:pw@exemple.fr", None),
        ("exemple .fr", None),
        ("", None),
    ],
)
def test_normalize_website(raw, expected):
    assert normalize_website(raw) == expected


def test_sirens_from_rcs_siret_and_vat():
    assert find_sirens("RCS Lyon B 552 032 534") == ["552032534"]
    assert find_sirens("SIRET : 552 032 534 00012") == ["552032534"]
    assert find_sirens("N° TVA intracommunautaire : FR 27 552 032 534") == ["552032534"]
    assert find_sirens("TVA FR27552032534") == ["552032534"]


def test_sirens_ignore_invalid_keys_phones_and_hosts():
    assert find_sirens("SIREN 552 032 535") == []  # mauvaise clé
    assert find_sirens("Tél : 04 72 00 00 00, capital 10 000 €") == []  # pas de mot-clé
    # L'hébergeur (OVH) est cité dans les mentions légales, ce n'est pas l'entreprise.
    text = "Éditeur : RCS Lyon 552 032 534. Hébergeur : OVH SAS, RCS Lille 424 761 419."
    assert find_sirens(text) == ["552032534"]


def test_siren_in_the_hosting_block_is_ignored():
    # Cas réel (Albingia) : l'hébergeur AWS est cité deux fois, l'éditeur une seule.
    text = (
        "Éditeur : Albingia, RCS Nanterre 429 369 309. "
        "Hébergement : ce site est hébergé par la société Exemple Cloud SAS au capital de "
        "10 000 euros, RCS : Paris B 552 032 534, SIRET 552 032 534 00012."
    )
    assert find_sirens(text) == ["429369309"]


def test_publisher_block_after_the_host_is_kept():
    text = "Hébergeur : OVH. Éditeur du site : Brasserie Test, SIREN 552 032 534."
    assert find_sirens(text) == ["552032534"]


def test_most_cited_siren_comes_first():
    text = "SIREN 433 432 820. SIREN 552 032 534. SIRET 552 032 534 00012. TVA FR27552032534"
    assert find_sirens(text) == ["552032534", "433432820"]


def test_legal_links_stay_on_the_same_site():
    page = (
        '<a href="/contact">Contact</a>'
        '<a href="/mentions-legales">Mentions légales</a>'
        '<a href="https://autre-site.fr/legal">Legal</a>'
        '<a href="https://brasserie-test.fr/legal-notice">Legal notice</a>'
    )
    assert legal_links(page, SITE) == [LEGAL, "https://brasserie-test.fr/legal-notice"]


@pytest.mark.parametrize(
    ("naf", "sector"),
    [
        ("11.05Z", "food_beverage"),
        ("62.01Z", "software_it"),
        ("32.50A", "healthcare"),  # exception de classe : instruments médicaux
        ("58.29C", "software_it"),  # édition de logiciels
        ("70.10Z", None),  # holding : ne dit pas le métier
        ("64.20Z", None),
        ("70.22Z", "business_services"),  # conseil, pas holding
        # Commerce de gros : le produit se lit au groupe (3 chiffres), pas à la division 46.
        ("46.34Z", "food_beverage"),  # gros de boissons (ex. Fabulous French Brasseurs)
        ("46.31Z", "food_beverage"),  # gros de fruits et légumes
        ("46.21Z", "agriculture"),  # gros de céréales et aliments pour le bétail
        ("46.46Z", "healthcare"),  # exception de classe gardée : produits pharmaceutiques
        ("46.69B", "business_services"),  # autres équipements : reste à la division
        ("84.11Z", None),
        ("bad", None),
        (None, None),
    ],
)
def test_sector_for_naf(naf, sector):
    assert sector_for_naf(naf) == sector


def test_registry_company_keeps_latest_revenue_and_flags_holdings():
    company = registry_company(registry_entry(naf="70.10Z"), "legal_notice", LEGAL)
    assert company["revenue_eur"] == 14500000
    assert company["revenue_year"] == "2025"
    assert company["is_holding_code"] is True
    assert company["sector_suggestion"] is None
    assert company["town"] == "LYON"
    assert company["registry_url"].endswith("/552032534")


# --- Point d'entrée ------------------------------------------------------------


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("COMPANY_LOOKUP", "live")
    api._cache.clear()

    async def public(host):
        return ["93.184.216.34"]

    monkeypatch.setattr(api, "resolve_host", public)
    with TestClient(app) as c:
        yield c
    api._cache.clear()


def test_switched_off_by_default(monkeypatch):
    monkeypatch.delenv("COMPANY_LOOKUP", raising=False)
    with TestClient(app) as c:
        r = c.get("/api/company-lookup", params={"website": "www.brasserie-test.fr"})
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "lookup_disabled"


def test_invalid_website_is_422(client):
    r = client.get("/api/company-lookup", params={"website": "pas un site"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_website"


@pytest.mark.parametrize("website", ["https://exemple.fr:bad", "https://[::"])
def test_malformed_website_is_422_not_a_server_error(client, website):
    r = client.get("/api/company-lookup", params={"website": website})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_website"


@respx.mock
def test_site_connection_uses_the_validated_ip_but_keeps_hostname(client):
    home = respx.get(PINNED_SITE).mock(
        return_value=httpx.Response(200, text="<p>Bienvenue</p>", headers=HTML)
    )
    respx.get(url__startswith=PINNED_SITE).mock(return_value=httpx.Response(404))

    r = client.get("/api/company-lookup", params={"website": SITE})

    assert r.status_code == 200
    assert r.json()["pages_checked"] == [SITE]
    request = home.calls.last.request
    assert request.headers["host"] == "www.brasserie-test.fr"
    assert request.extensions["sni_hostname"] == "www.brasserie-test.fr"


@respx.mock
def test_siren_from_the_legal_notice(client):
    home = '<footer><a href="/mentions-legales">Mentions légales</a></footer>'
    legal = "<p>Brasserie Test SAS, RCS Lyon 552&nbsp;032&nbsp;534</p>"
    respx.get(PINNED_SITE).mock(return_value=httpx.Response(200, text=home, headers=HTML))
    respx.get(PINNED_LEGAL).mock(return_value=httpx.Response(200, text=legal, headers=HTML))
    registry = respx.get(REGISTRY).mock(
        return_value=httpx.Response(200, json={"results": [registry_entry()]})
    )

    r = client.get("/api/company-lookup", params={"website": "www.brasserie-test.fr"})

    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "found"
    assert body["pages_checked"] == [SITE, LEGAL]
    company = body["companies"][0]
    assert company["siren"] == "552032534"
    assert company["naf_code"] == "11.05Z"
    assert company["sector_suggestion"] == "food_beverage"
    assert company["found_by"] == "legal_notice"
    assert company["source_url"] == LEGAL
    assert registry.calls.last.request.url.params["q"] == "552032534"


@respx.mock
def test_siren_in_the_home_footer_when_no_legal_page(client):
    home = "<footer>SIREN 552 032 534</footer>"
    respx.get(PINNED_SITE).mock(return_value=httpx.Response(200, text=home, headers=HTML))
    respx.get(url__startswith=PINNED_SITE).mock(return_value=httpx.Response(404))
    respx.get(REGISTRY).mock(return_value=httpx.Response(200, json={"results": [registry_entry()]}))

    body = client.get("/api/company-lookup", params={"website": SITE}).json()

    assert body["status"] == "found"
    assert body["companies"][0]["source_url"] == SITE


@respx.mock
def test_no_siren_gives_name_candidates_to_check(client):
    respx.get(PINNED_SITE).mock(
        return_value=httpx.Response(200, text="<p>Bienvenue</p>", headers=HTML)
    )
    respx.get(url__startswith=PINNED_SITE).mock(return_value=httpx.Response(404))
    closed = registry_entry(siren="433432820", name="BRASSERIE FERMEE", state="C")
    respx.get(REGISTRY).mock(
        return_value=httpx.Response(200, json={"results": [closed, registry_entry()]})
    )

    body = client.get(
        "/api/company-lookup", params={"website": SITE, "name": "Brasserie Test"}
    ).json()

    assert body["status"] == "candidates"
    assert [c["siren"] for c in body["companies"]] == [
        "552032534"
    ]  # l'entreprise fermée est écartée
    assert body["companies"][0]["found_by"] == "name_search"


@respx.mock
def test_nothing_found_without_a_name(client):
    respx.get(PINNED_SITE).mock(
        return_value=httpx.Response(200, text="<p>Bienvenue</p>", headers=HTML)
    )
    respx.get(url__startswith=PINNED_SITE).mock(return_value=httpx.Response(404))

    body = client.get("/api/company-lookup", params={"website": SITE}).json()

    assert body["status"] == "not_found"
    assert body["companies"] == []


def test_private_address_is_refused(client, monkeypatch):
    async def local(host):
        return ["127.0.0.1"]

    monkeypatch.setattr(api, "resolve_host", local)
    r = client.get("/api/company-lookup", params={"website": "intranet.example.fr"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_website"


def test_mixed_public_and_private_dns_answers_are_refused(client, monkeypatch):
    async def mixed(host):
        return ["93.184.216.34", "10.0.0.5"]

    monkeypatch.setattr(api, "resolve_host", mixed)
    r = client.get("/api/company-lookup", params={"website": SITE})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_website"


@respx.mock
def test_redirect_to_a_private_address_is_refused(client, monkeypatch):
    async def resolve(host):
        return ["10.0.0.5"] if host == "internal.example.fr" else ["93.184.216.34"]

    monkeypatch.setattr(api, "resolve_host", resolve)
    respx.get(PINNED_SITE).mock(
        return_value=httpx.Response(302, headers={"location": "http://internal.example.fr/"})
    )
    r = client.get("/api/company-lookup", params={"website": SITE})
    assert r.status_code == 422


@respx.mock
def test_registry_down_is_502(client):
    respx.get(PINNED_SITE).mock(
        return_value=httpx.Response(200, text="SIREN 552 032 534", headers=HTML)
    )
    respx.get(url__startswith=PINNED_SITE).mock(return_value=httpx.Response(404))
    respx.get(REGISTRY).mock(return_value=httpx.Response(500))

    r = client.get("/api/company-lookup", params={"website": SITE})

    assert r.status_code == 502
    assert r.json()["error"]["code"] == "registry_unavailable"
