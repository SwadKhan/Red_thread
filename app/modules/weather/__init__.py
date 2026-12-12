"""Weather module. Owner: <add your name>.

Everything for this module lives in this folder:
  __init__.py      metadata (MODULE) and the backend API (router), served at /api/weather/...
  static/module.js the screen: export mount(el, ctx) (and optionally unmount())
  static/module.css styles, scoped under .mod-weather
Do not edit files outside this folder without telling the team.
"""
from fastapi import APIRouter

MODULE = {'title': 'Weather', 'subtitle': 'Now and next days', 'order': 40, 'icon': '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>'}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "weather", "status": "ok"}
