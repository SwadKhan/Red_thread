"""Advisory module. Owner: <add your name>.

Everything for this module lives in this folder:
  __init__.py      metadata (MODULE) and the backend API (router), served at /api/advisory/...
  static/module.js the screen: export mount(el, ctx) (and optionally unmount())
  static/module.css styles, scoped under .mod-advisory
Do not edit files outside this folder without telling the team.
"""
from fastapi import APIRouter

MODULE = {'title': 'Advisory', 'subtitle': 'Official travel advice', 'order': 50, 'icon': '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6Z"/><path d="M12 8v5M12 16h.01"/>'}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "advisory", "status": "ok"}
