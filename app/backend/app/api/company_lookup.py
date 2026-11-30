"""GET /api/company-lookup?website=...&name=... : l'entreprise française derrière un site web.

Désactivé par défaut. Il ne fonctionne que si le serveur est lancé avec COMPANY_LOOKUP=live
(`COMPANY_LOOKUP=live npm run dev`). Sinon il répond 503 `lookup_disabled`, et l'app reste
hors-ligne comme le prévoit product.md : `npm run demo` et `npm run verify` ne l'activent jamais.

En mode live :
1. le serveur ouvre la page d'accueil, puis la page des mentions légales, et y cherche un SIREN ;
2. il interroge le registre public (recherche-entreprises.api.gouv.fr, gratuit, sans clé) ;
3. sans SIREN, et si un nom est donné, il propose jusqu'à 3 entreprises trouvées par le nom,
   marquées `name_search` : l'utilisateur choisit, rien n'est retenu automatiquement.

Ouvrir une adresse donnée par l'utilisateur demande des garde-fous : http(s) seulement, ports 80
et 443, adresse publique (jamais le réseau local ni la machine elle-même), redirections vérifiées
une par une, délai et taille limités.
"""

from __future__ import annotations

import asyncio
import ipaddress
import os
import socket
import time
from urllib.parse import urljoin, urlsplit

import httpx
from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse

from app.logic.company_lookup import (
    FALLBACK_PATHS,
    find_sirens,
    html_to_text,
    legal_links,
    normalize_website,
    registry_company,
)

router = APIRouter(prefix="/api")

REGISTRY_URL = "https://recherche-entreprises.api.gouv.fr/search"
USER_AGENT = "Mozilla/5.0 (compatible; company-lookup/0.1)"
PAGE_TIMEOUT_S = 6.0
TOTAL_BUDGET_S = 25.0
MAX_PAGE_BYTES = 2 * 1024 * 1024
MAX_REDIRECTS = 4
CACHE_TTL_S = 3600.0

_cache: dict[tuple[str, str], tuple[float, dict]] = {}


def lookup_enabled() -> bool:
    return os.environ.get("COMPANY_LOOKUP", "off").strip().lower() == "live"


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status, content={"error": {"code": code, "message": message, "details": []}}
    )


class BlockedAddress(Exception):
    """L'adresse mène à un réseau privé ou à un port non autorisé."""


async def resolve_host(host: str) -> list[str]:
    """Adresses IP d'un nom de site. Remplacé dans les tests."""
    loop = asyncio.get_running_loop()
    infos = await loop.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    return [info[4][0] for info in infos]


async def _check_public(url: str) -> bool:
    """False si le site n'existe pas ; BlockedAddress s'il mène à une adresse non publique."""
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or parts.port not in (None, 80, 443):
        raise BlockedAddress(url)
    try:
        addresses = await resolve_host(parts.hostname or "")
    except OSError:
        return False
    if not addresses or not all(ipaddress.ip_address(a.split("%")[0]).is_global for a in addresses):
        raise BlockedAddress(url)
    return True


async def fetch_page(client: httpx.AsyncClient, url: str) -> tuple[str, str] | None:
    """(adresse finale, HTML) d'une page, ou None. Vérifie chaque redirection."""
    for _ in range(MAX_REDIRECTS + 1):
        if not await _check_public(url):
            return None
        try:
            async with client.stream("GET", url) as response:
                if response.is_redirect and "location" in response.headers:
                    url = urljoin(url, response.headers["location"])
                    continue
                kind = response.headers.get("content-type", "")
                if response.status_code != 200 or "html" not in kind.lower():
                    return None
                body = b""
                async for chunk in response.aiter_bytes():
                    body += chunk
                    if len(body) > MAX_PAGE_BYTES:
                        break
                return str(response.url), body[:MAX_PAGE_BYTES].decode(
                    response.encoding or "utf-8", errors="replace"
                )
        except httpx.HTTPError:
            return None
    return None


async def _registry(client: httpx.AsyncClient, query: str, per_page: int) -> list[dict]:
    response = await client.get(REGISTRY_URL, params={"q": query, "per_page": per_page})
    response.raise_for_status()
    return response.json().get("results") or []


async def _sirens_from_site(client: httpx.AsyncClient, website: str) -> dict:
    """Ouvre l'accueil puis les mentions légales ; s'arrête au premier SIREN trouvé."""
    checked: list[str] = []
    home = await fetch_page(client, website)
    if home is None:
        return {"opened": False, "checked": checked, "sirens": [], "source": None}
    home_url, home_html = home
    checked.append(home_url)
    pages = legal_links(home_html, home_url)
    pages += [urljoin(home_url, p) for p in FALLBACK_PATHS if urljoin(home_url, p) not in pages]
    for url in pages:
        page = await fetch_page(client, url)
        if page is None:
            continue
        checked.append(page[0])
        sirens = find_sirens(html_to_text(page[1]))
        if sirens:
            return {"opened": True, "checked": checked, "sirens": sirens, "source": page[0]}
        if len(checked) >= 4:
            break
    # Beaucoup de sites mettent le SIREN dans le pied de page de l'accueil.
    sirens = find_sirens(html_to_text(home_html))
    return {
        "opened": True,
        "checked": checked,
        "sirens": sirens,
        "source": home_url if sirens else None,
    }


async def _lookup(website: str, name: str) -> dict:
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.5"}
    async with httpx.AsyncClient(
        timeout=PAGE_TIMEOUT_S, follow_redirects=False, headers=headers
    ) as client:
        try:
            site = await asyncio.wait_for(_sirens_from_site(client, website), TOTAL_BUDGET_S)
        except asyncio.TimeoutError:
            site = {"opened": False, "checked": [], "sirens": [], "source": None}

        companies: list[dict] = []
        for siren in site["sirens"][:3]:
            for entry in await _registry(client, siren, 3):
                if str(entry.get("siren")) == siren:
                    companies.append(registry_company(entry, "legal_notice", site["source"]))
                    break
        if companies:
            return {
                "status": "found",
                "website": website,
                "pages_checked": site["checked"],
                "companies": companies,
                "message": "Company found from the SIREN published on the website.",
            }

        reason = (
            "The website could not be opened."
            if not site["opened"]
            else "No SIREN was found on the website."
        )
        if name:
            entries = [
                e for e in await _registry(client, name, 5) if e.get("etat_administratif") == "A"
            ]
            companies = [registry_company(e, "name_search", None) for e in entries[:3]]
        if companies:
            return {
                "status": "candidates",
                "website": website,
                "pages_checked": site["checked"],
                "companies": companies,
                "message": reason
                + " Companies with a similar name are shown: check before using one.",
            }
        return {
            "status": "not_found",
            "website": website,
            "pages_checked": site["checked"],
            "companies": [],
            "message": reason + " Enter the sector by hand.",
        }


@router.get("/company-lookup")
async def company_lookup(
    website: str = Query(..., max_length=300), name: str = Query("", max_length=120)
):
    if not lookup_enabled():
        return _error(
            503,
            "lookup_disabled",
            "Website lookup is switched off. Start the app with COMPANY_LOOKUP=live to use it.",
        )
    normalized = normalize_website(website)
    if normalized is None:
        return _error(422, "invalid_website", "Enter a website address such as www.example.fr")
    key = (normalized, name.strip().lower())
    cached = _cache.get(key)
    if cached and time.monotonic() - cached[0] < CACHE_TTL_S:
        return cached[1]
    try:
        result = await _lookup(normalized, name.strip())
    except BlockedAddress:
        return _error(422, "invalid_website", "This address cannot be opened by the server.")
    except (httpx.HTTPError, ValueError):
        return _error(
            502, "registry_unavailable", "The public company register did not answer. Try again."
        )
    _cache[key] = (time.monotonic(), result)
    return result
