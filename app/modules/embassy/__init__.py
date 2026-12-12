"""Embassy module: your home country's embassy or consulate in the country you are in.

Source: OpenStreetMap (diplomatic offices tagged office=diplomatic / amenity=embassy with country=<sending
country>). For North Macedonia a snapshot is bundled in data/MK.json (instant, works even when the public
Overpass servers are overloaded); other host countries are queried live through Overpass and cached for 24 hours.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException, Query, Request

from app.core.countries import get_country
from app.core.ratelimit import limit

MODULE = {
    "title": "Embassy",
    "subtitle": "Your embassy here",
    "order": 35,
    "icon": '<path d="M3 21h18"/><path d="M5 21V11l7-4 7 4v10"/><path d="M9 21v-5h6v5"/><path d="M12 7V3l4 1.5L12 6"/>',
}

router = APIRouter()

OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
TTL = 24 * 3600
DATA = Path(__file__).resolve().parent / "data"
_cache: dict[str, tuple[float, dict]] = {}

KINDS = {  # OSM diplomatic=* value -> label, sort rank
    "embassy": ("Embassy", 0), "high_commission": ("High Commission", 0),
    "consulate_general": ("Consulate General", 1), "consulate": ("Consulate", 2),
    "honorary_consulate": ("Honorary Consulate", 3), "delegation": ("Delegation", 4), "liaison": ("Liaison office", 4),
}


def _query(home: str, host: str) -> str:
    c = f'"country"~"(^|;) *{home} *(;|$)"'
    return (
        f'[out:json][timeout:25];'
        f'(area["ISO3166-1"="{host}"]["admin_level"="2"];area["ISO3166-1:alpha2"="{host}"]["admin_level"="2"];)->.a;'
        f'(nwr["office"="diplomatic"][{c}](area.a);nwr["amenity"="embassy"][{c}](area.a););'
        f'out center tags;'
    )


def _kind(t: dict) -> tuple[str, int] | None:
    if t.get("embassy") == "residence" or t.get("diplomatic") in {"ambassadors_residence", "residence"}:
        return None
    d = t.get("diplomatic") or ""
    c = t.get("consulate") or ""
    if t.get("embassy") == "high_commission":
        return KINDS["high_commission"]
    if c in {"honorary_consul", "honorary_consulate"}:
        return KINDS["honorary_consulate"]
    if c == "consulate_general":
        return KINDS["consulate_general"]
    if d in KINDS:
        return KINDS[d]
    if c:
        return KINDS["consulate"]
    if t.get("amenity") == "embassy" or not d:
        return KINDS["embassy"]
    return None  # e.g. permanent missions to international organisations


def _url(u: str | None) -> str | None:
    if not u:
        return None
    u = u.split(";")[0].strip()
    if not re.match(r"^https?://", u, re.I):
        u = "https://" + u.lstrip("/")
    return u if re.match(r"^https?://[\w.-]+", u) else None


def _parse(elements: list[dict]) -> list[dict]:
    out, seen = [], set()
    for e in elements:
        t = e.get("tags") or {}
        k = _kind(t)
        lat = e.get("lat") or (e.get("center") or {}).get("lat")
        lon = e.get("lon") or (e.get("center") or {}).get("lon")
        if not k or lat is None or lon is None:
            continue
        name = t.get("name:en") or t.get("official_name:en") or t.get("name") or k[0]
        key = (name.lower(), round(lat, 3), round(lon, 3))
        if key in seen:
            continue
        seen.add(key)
        street = " ".join(x for x in [t.get("addr:street"), t.get("addr:housenumber")] if x)
        address = ", ".join(x for x in [street, t.get("addr:postcode"), t.get("addr:city")] if x) or t.get("addr:full")
        out.append({
            "name": name,
            "kind": k[0],
            "rank": k[1],
            "lat": lat,
            "lon": lon,
            "address": address,
            "phone": (t.get("phone") or t.get("contact:phone") or "").split(";")[0].strip() or None,
            "email": (t.get("email") or t.get("contact:email") or "").split(";")[0].strip() or None,
            "website": _url(t.get("website") or t.get("contact:website") or t.get("url")),
            "hours": t.get("opening_hours"),
            "osm": f"https://www.openstreetmap.org/{e.get('type', 'node')}/{e.get('id')}",
        })
    out.sort(key=lambda m: (m["rank"], m["name"]))
    return out


def _snapshot(host: str) -> list[dict] | None:
    f = DATA / f"{host}.json"
    if not f.is_file():
        return None
    return json.loads(f.read_text(encoding="utf-8")).get("elements") or []


def _sends(t: dict, home: str) -> bool:
    return home in [x.strip().upper() for x in (t.get("country") or "").split(";")]


async def _overpass(q: str) -> dict:
    last: Exception | None = None
    async with httpx.AsyncClient(timeout=45, headers={"User-Agent": "ErasmusHelper/1.0 (Team Red Thread hackathon app)"}) as c:
        for attempt in range(2):
            for url in OVERPASS:
                try:
                    r = await c.post(url, data={"data": q})
                    r.raise_for_status()
                    data = r.json()
                    if "elements" in data:
                        return data
                    raise RuntimeError("Unexpected Overpass answer")
                except Exception as e:  # noqa: BLE001 - busy or broken mirror: try the next one
                    last = e
    raise last or RuntimeError("Overpass unavailable")


@router.get("/find")
async def find(request: Request, home: str = Query(min_length=2, max_length=2), current: str = Query(min_length=2, max_length=2)) -> dict:
    home, current = home.upper(), current.upper()
    h, c = get_country(home), get_country(current)
    if not h or not c:
        raise HTTPException(400, "Unknown country.")
    if home == current:
        return {"home": home, "current": current, "same": True, "missions": []}
    snap = _snapshot(current)
    if snap is not None:
        return {"home": home, "current": current, "same": False, "source": "OpenStreetMap contributors",
                "missions": _parse([e for e in snap if _sends(e.get("tags") or {}, home)])}
    key = f"{home}>{current}"
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    limit(request, "embassy", max_calls=20, per_seconds=600)
    try:
        data = await _overpass(_query(home, current))
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, "The map service is busy right now. Please try again in a minute.") from e
    result = {"home": home, "current": current, "same": False, "missions": _parse(data.get("elements") or []),
              "source": "OpenStreetMap contributors"}
    _cache[key] = (time.time(), result)
    return result


@router.get("/ping")
def ping() -> dict:
    return {"module": "embassy", "status": "ok"}
