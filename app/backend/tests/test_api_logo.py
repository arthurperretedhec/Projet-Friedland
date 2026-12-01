"""GET /api/logo/{fund_id}: relays a fund logo hosted on another site, for the PowerPoint export.

The browser cannot put a logo from another site into a file it builds (cross-origin rule), so the
server fetches it. Only the URLs of data/fund_logos.csv are relayed: never an address sent by the
client.
"""

from dataclasses import replace

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.api import logos
from app.main import app

REMOTE = "https://example.org/logo.png"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20
IMAGE = {"content-type": "image/png"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        base = app.state.scoring_base
        app.state.scoring_base = replace(
            base,
            logos={
                "fund-remote": (REMOTE, False, "test"),
                "fund-local": ("/logos/fund-local.png", False, "test"),
            },
        )
        yield c
        app.state.scoring_base = base


@respx.mock
def test_remote_logo_is_relayed_with_its_image_type(client):
    respx.get(REMOTE).mock(return_value=httpx.Response(200, content=PNG, headers=IMAGE))
    r = client.get("/api/logo/fund-remote")
    assert r.status_code == 200
    assert r.content == PNG
    assert r.headers["content-type"] == "image/png"


def test_unknown_fund_is_404(client):
    r = client.get("/api/logo/fund-nope")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "logo_not_found"


def test_local_logo_is_not_relayed(client):
    # Files under /logos/ are served by the frontend itself, on the same site.
    assert client.get("/api/logo/fund-local").status_code == 404


@respx.mock
def test_a_page_that_is_not_an_image_is_refused(client):
    page = httpx.Response(200, content=b"<html>", headers={"content-type": "text/html"})
    respx.get(REMOTE).mock(return_value=page)
    r = client.get("/api/logo/fund-remote")
    assert r.status_code == 502
    assert r.json()["error"]["code"] == "logo_unavailable"


@respx.mock
def test_remote_error_or_timeout_gives_502(client):
    respx.get(REMOTE).mock(return_value=httpx.Response(404))
    assert client.get("/api/logo/fund-remote").status_code == 502
    respx.get(REMOTE).mock(side_effect=httpx.ConnectTimeout("slow"))
    assert client.get("/api/logo/fund-remote").status_code == 502


@respx.mock
def test_oversized_logo_is_refused(client):
    big = b"0" * (2 * 1024 * 1024 + 1)
    respx.get(REMOTE).mock(return_value=httpx.Response(200, content=big, headers=IMAGE))
    assert client.get("/api/logo/fund-remote").status_code == 502


@respx.mock
def test_oversized_logo_stops_download_at_limit(client, monkeypatch):
    monkeypatch.setattr(logos, "MAX_BYTES", 8)

    class TrackedStream(httpx.AsyncByteStream):
        chunks_read = 0

        async def __aiter__(self):
            for chunk in (b"12345", b"6789", b"must not be read"):
                self.chunks_read += 1
                yield chunk

    stream = TrackedStream()
    respx.get(REMOTE).mock(return_value=httpx.Response(200, stream=stream, headers=IMAGE))
    assert client.get("/api/logo/fund-remote").status_code == 502
    assert stream.chunks_read == 2
