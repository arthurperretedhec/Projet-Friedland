"""GET /api/logo/{fund_id}: relays a fund logo hosted on another site (PowerPoint export).

The PowerPoint file is built in the browser, which may not read an image from another site into a
file. The server fetches it instead. Only the URL recorded for that fund in data/fund_logos.csv is
fetched, never an address chosen by the client. Logos under /logos/ are served by the frontend and
are not relayed.
"""

from __future__ import annotations

import httpx
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/api")

MAX_BYTES = 2 * 1024 * 1024
TIMEOUT_S = 8.0


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status, content={"error": {"code": code, "message": message, "details": []}}
    )


@router.get("/logo/{fund_id}")
async def logo(fund_id: str, request: Request) -> Response:
    entry = request.app.state.scoring_base.logos.get(fund_id)
    if entry is None or not entry[0].startswith("https://"):
        return _error(404, "logo_not_found", f"No remote logo for {fund_id}")
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_S, follow_redirects=True) as client:
            async with client.stream(
                "GET", entry[0], headers={"User-Agent": "logo-relay"}
            ) as remote:
                content_type = remote.headers.get("content-type", "").split(";")[0].strip()
                if remote.status_code != 200 or not content_type.startswith("image/"):
                    return _error(
                        502, "logo_unavailable", "The logo address did not return an image"
                    )
                content = bytearray()
                async for chunk in remote.aiter_bytes():
                    if len(content) + len(chunk) > MAX_BYTES:
                        return _error(502, "logo_unavailable", "The logo is too large")
                    content.extend(chunk)
    except httpx.HTTPError:
        return _error(502, "logo_unavailable", "The logo could not be downloaded")
    return Response(
        content=bytes(content),
        media_type=content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
