"""Exchange rates from public sources, shared by Scan, Exchange and History.

Primary:  open.er-api.com (ExchangeRate-API open access, no key, includes MKD)
Fallback: fawazahmed0/currency-api via jsDelivr (no key, daily, all currencies)
Results are cached for one hour per base currency.
"""
from __future__ import annotations

import time
from datetime import datetime, timezone

import httpx

_CACHE: dict[str, tuple[float, dict]] = {}
TTL = 3600


async def _primary(base: str) -> dict:
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(f"https://open.er-api.com/v6/latest/{base}")
        r.raise_for_status()
        d = r.json()
    if d.get("result") != "success":
        raise RuntimeError("rates API error")
    ts = d.get("time_last_update_unix")
    return {
        "base": base,
        "rates": {k.upper(): float(v) for k, v in d["rates"].items()},
        "source": "ExchangeRate-API (open.er-api.com)",
        "source_url": "https://www.exchangerate-api.com",
        "updated": datetime.fromtimestamp(ts, timezone.utc).isoformat() if ts else None,
    }


async def _fallback(base: str) -> dict:
    b = base.lower()
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(f"https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/{b}.json")
        r.raise_for_status()
        d = r.json()
    return {
        "base": base,
        "rates": {k.upper(): float(v) for k, v in d[b].items() if isinstance(v, (int, float))},
        "source": "fawazahmed0 currency-api",
        "source_url": "https://github.com/fawazahmed0/exchange-api",
        "updated": d.get("date"),
    }


async def get_rates(base: str) -> dict:
    base = base.upper()
    hit = _CACHE.get(base)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    last_err: Exception | None = None
    for fn in (_primary, _fallback):
        try:
            data = await fn(base)
            data["fetched_at"] = datetime.now(timezone.utc).isoformat()
            _CACHE[base] = (time.time(), data)
            return data
        except Exception as e:  # noqa: BLE001
            last_err = e
    if hit:  # stale is better than nothing
        return {**hit[1], "stale": True}
    raise RuntimeError(f"Exchange rates unavailable: {last_err}")


async def get_rate(src: str, dst: str) -> dict:
    """Rate to convert 1 unit of src into dst."""
    src, dst = src.upper(), dst.upper()
    if src == dst:
        return {"from": src, "to": dst, "rate": 1.0, "source": "same currency", "source_url": None,
                "updated": None, "fetched_at": datetime.now(timezone.utc).isoformat()}
    data = await get_rates(src)
    if dst not in data["rates"]:
        raise RuntimeError(f"No rate for {src} to {dst}")
    return {"from": src, "to": dst, "rate": data["rates"][dst], "source": data["source"],
            "source_url": data["source_url"], "updated": data["updated"], "fetched_at": data["fetched_at"],
            "stale": data.get("stale", False)}
