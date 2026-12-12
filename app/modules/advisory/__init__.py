"""Advisory module: official public travel advice for the current country.

Sources (public, no key):
  - UK Foreign, Commonwealth & Development Office travel advice, via the GOV.UK Content API
  - US Department of State travel advisory level, via its public advisory feed
Responses are cached for 6 hours. HTML from GOV.UK is sanitised before it reaches the browser.
"""
from __future__ import annotations

import re
import time
import unicodedata

import httpx
import nh3
from fastapi import APIRouter, HTTPException, Request

from app.core.countries import get_country
from app.core.ratelimit import limit

MODULE = {
    "title": "Advisory",
    "subtitle": "Official travel advice",
    "order": 50,
    "icon": '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6Z"/><path d="M12 8v5M12 16h.01"/>',
}

router = APIRouter()
GOVUK = "https://www.gov.uk/api/content"
STATE = "https://cadataapi.state.gov/api/TravelAdvisories"
TTL = 6 * 3600
_cache: dict[str, tuple[float, object]] = {}

# CLDR English names that differ from GOV.UK / State Department names.
ALIASES = {
    "US": ["usa", "united states"], "TR": ["turkey"], "CZ": ["czech republic", "czechia"], "CI": ["cote d'ivoire", "ivory coast"],
    "MM": ["burma", "myanmar"], "CV": ["cape verde"], "SZ": ["eswatini", "swaziland"], "KR": ["south korea"],
    "KP": ["north korea"], "CD": ["democratic republic of the congo"], "CG": ["congo"], "PS": ["the occupied palestinian territories"],
    "VA": ["holy see", "italy"], "GB": [], "MK": ["north macedonia"], "XK": ["kosovo"], "TL": ["timor-leste"], "BN": ["brunei"],
    "LA": ["laos"], "RU": ["russia"], "SY": ["syria"], "VN": ["vietnam"], "IR": ["iran"], "BO": ["bolivia"], "VE": ["venezuela"],
    "TZ": ["tanzania"], "MD": ["moldova"], "FM": ["micronesia"], "BS": ["the bahamas", "bahamas"], "GM": ["the gambia", "gambia"],
}

ALLOWED_TAGS = {"p", "ul", "ol", "li", "h2", "h3", "h4", "strong", "em", "b", "i", "a", "br", "abbr", "table", "thead", "tbody", "tr", "th", "td"}


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]+", " ", s.replace("’", "'")).strip()


async def _get_json(url: str) -> object:
    hit = _cache.get(url)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    async with httpx.AsyncClient(timeout=15, headers={"User-Agent": "RedThread/1.0 (hackathon app)"}) as c:
        r = await c.get(url)
        r.raise_for_status()
        data = r.json()
    _cache[url] = (time.time(), data)
    return data


def _names(country: dict) -> list[str]:
    return [_norm(n) for n in [country["name"], *ALIASES.get(country["code"], [])]]


async def _fcdo(country: dict) -> dict | None:
    index = await _get_json(f"{GOVUK}/foreign-travel-advice")
    children = (index.get("links") or {}).get("children") or []
    wanted = _names(country)
    match = next((ch for ch in children if _norm(ch.get("details", {}).get("country", {}).get("name") or ch.get("title", "")) in wanted
                  or _norm(ch.get("title", "")) in wanted), None)
    if not match:
        return None
    page = await _get_json(f"{GOVUK}{match['base_path']}")
    parts = []
    for p in (page.get("details") or {}).get("parts") or []:
        body = nh3.clean(p.get("body") or "", tags=ALLOWED_TAGS, attributes={"a": {"href"}, "abbr": {"title"}}, link_rel="noopener noreferrer")
        body = body.replace('href="/', 'href="https://www.gov.uk/')
        parts.append({"title": p.get("title"), "slug": p.get("slug"), "html": body})
    return {
        "source": "UK Foreign, Commonwealth & Development Office (GOV.UK)",
        "url": f"https://www.gov.uk{match['base_path']}",
        "title": page.get("title"),
        "updated": page.get("public_updated_at"),
        "change": (page.get("details") or {}).get("change_description"),
        "parts": parts,
    }


async def _state(country: dict) -> dict | None:
    data = await _get_json(STATE)
    wanted = _names(country)
    for item in data if isinstance(data, list) else []:
        title = item.get("Title") or ""
        name, _, level = title.partition(" - ")
        if _norm(name) in wanted:
            m = re.search(r"Level\s*(\d)\s*:?\s*(.*)", level)
            return {
                "source": "U.S. Department of State",
                "url": item.get("Link"),
                "level": int(m.group(1)) if m else None,
                "label": (m.group(2).strip() if m else level.strip()) or None,
                "updated": item.get("Updated") or item.get("Published"),
            }
    return None


@router.get("/advice")
async def advice(request: Request, country: str) -> dict:
    limit(request, "advice", max_calls=30, per_seconds=60)
    c = get_country(country)
    if not c:
        raise HTTPException(404, "Unknown country.")
    out: dict = {"country": c["code"], "name": c["name"], "fcdo": None, "state": None, "errors": []}
    try:
        out["fcdo"] = await _fcdo(c)
    except Exception as e:  # noqa: BLE001
        out["errors"].append(f"GOV.UK unavailable ({type(e).__name__})")
    try:
        out["state"] = await _state(c)
    except Exception as e:  # noqa: BLE001
        out["errors"].append(f"State Department unavailable ({type(e).__name__})")
    return out


@router.get("/ping")
def ping() -> dict:
    return {"module": "advisory", "status": "ok"}
