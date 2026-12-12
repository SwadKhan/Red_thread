"""Exchange module. Owner: <add your name>.

Everything for this module lives in this folder:
  __init__.py      metadata (MODULE) and the backend API (router), served at /api/exchange/...
  static/module.js the screen: export mount(el, ctx) (and optionally unmount())
  static/module.css styles, scoped under .mod-exchange
Do not edit files outside this folder without telling the team.
"""
from fastapi import APIRouter

MODULE = {'title': 'Exchange', 'subtitle': 'Rates & conversions', 'order': 30, 'icon': '<path d="M7 7h11l-3-3M17 17H6l3 3"/>'}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "exchange", "status": "ok"}
