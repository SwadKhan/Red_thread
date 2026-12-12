"""Exchange module: current public exchange rate between the two selected currencies, plus a converter."""
import re

from fastapi import APIRouter, HTTPException, Request

from app.core import rates
from app.core.ratelimit import limit

MODULE = {
    "title": "Exchange",
    "subtitle": "Rates & conversions",
    "order": 30,
    "icon": '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
}

router = APIRouter()


@router.get("/rate")
async def rate(request: Request, src: str, dst: str) -> dict:
    limit(request, "rate", max_calls=60, per_seconds=60)
    if not (re.fullmatch(r"[A-Za-z]{3}", src) and re.fullmatch(r"[A-Za-z]{3}", dst)):
        raise HTTPException(400, "Use 3-letter currency codes.")
    try:
        return await rates.get_rate(src, dst)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, str(e)) from e


@router.get("/ping")
def ping() -> dict:
    return {"module": "exchange", "status": "ok"}
