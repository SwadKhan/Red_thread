"""Shared country data: name, ISO code, flag, currency and main language.

Generated once from Unicode CLDR (via the `babel` package) into
data/countries.json, so the app has no runtime dependency for it.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data" / "countries.json"


@lru_cache(maxsize=1)
def load_countries() -> list[dict]:
    return json.loads(DATA.read_text(encoding="utf-8"))


def get_country(code: str) -> dict | None:
    code = (code or "").upper()
    return next((c for c in load_countries() if c["code"] == code), None)
