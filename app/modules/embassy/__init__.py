"""Embassy module: your home country's embassy or consulate in the country you are in.

Source: OpenStreetMap (diplomatic offices tagged office=diplomatic / amenity=embassy with country=<sending
country>). For North Macedonia a snapshot is bundled in data/MK.json (instant). Other host countries are
looked up live with Nominatim (OpenStreetMap search, max 1 request per second), with Overpass as a backup.
Live results are cached for 24 hours.
"""
from __future__ import annotations

import asyncio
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


NOMINATIM = "https://nominatim.openstreetmap.org/search"
UA = {"User-Agent": "ErasmusHelper/1.0 (Team Red Thread, VEZILKA hackathon; github.com/SwadKhan/Red_thread)",
      "Accept-Language": "en"}
_nom_lock = asyncio.Lock()
_nom_last = 0.0


async def _nominatim(home: dict, host: str) -> list[dict]:
    """Search 'embassy <country>' and 'consulate <country>' inside the host country; keep offices of that country."""
    global _nom_last
    elements: list[dict] = []
    async with httpx.AsyncClient(timeout=15, headers=UA) as c:
        for word in ("embassy", "consulate"):
            async with _nom_lock:  # usage policy: at most 1 request per second
                wait = 1.05 - (time.time() - _nom_last)
                if wait > 0:
                    await asyncio.sleep(wait)
                r = await c.get(NOMINATIM, params={
                    "q": f"{word} {home['name']}", "countrycodes": host.lower(), "format": "jsonv2",
                    "extratags": 1, "addressdetails": 1, "namedetails": 1, "limit": 40})
                _nom_last = time.time()
            r.raise_for_status()
            for x in r.json():
                if (x.get("category"), x.get("type")) not in {("office", "diplomatic"), ("amenity", "embassy")}:
                    continue
                tags = dict(x.get("extratags") or {})
                tags["office" if x.get("category") == "office" else "amenity"] = x.get("type")
                nd, a = x.get("namedetails") or {}, x.get("address") or {}
                for k in ("name", "name:en", "official_name:en"):
                    if nd.get(k):
                        tags[k] = nd[k]
                tags.setdefault("name", x.get("name") or "")
                tags.update({k: v for k, v in {
                    "addr:street": a.get("road"), "addr:housenumber": a.get("house_number"), "addr:postcode": a.get("postcode"),
                    "addr:city": a.get("city") or a.get("town") or a.get("village") or a.get("municipality"),
                }.items() if v})
                if not _sends(tags, home["code"]):
                    continue
                elements.append({"type": x.get("osm_type"), "id": x.get("osm_id"),
                                 "lat": float(x["lat"]), "lon": float(x["lon"]), "tags": tags})
    return elements


def _snapshot(host: str) -> list[dict] | None:
    f = DATA / f"{host}.json"
    if not f.is_file():
        return None
    return json.loads(f.read_text(encoding="utf-8")).get("elements") or []


def _sends(t: dict, home: str) -> bool:
    return home in [x.strip().upper() for x in (t.get("country") or "").split(";")]


async def _overpass(q: str) -> dict:
    last: Exception | None = None
    async with httpx.AsyncClient(timeout=25, headers=UA) as c:
        for attempt in range(1):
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
        elements = await _nominatim(h, current)
    except Exception:  # noqa: BLE001 - Nominatim down: fall back to Overpass
        try:
            elements = (await _overpass(_query(home, current))).get("elements") or []
        except Exception as e:  # noqa: BLE001
            raise HTTPException(502, "The map service is busy right now. Please try again in a minute.") from e
    data = {"elements": elements}
    result = {"home": home, "current": current, "same": False, "missions": _parse(data.get("elements") or []),
              "source": "OpenStreetMap contributors"}
    _cache[key] = (time.time(), result)
    return result


@router.get("/ping")
def ping() -> dict:
    return {"module": "embassy", "status": "ok"}
