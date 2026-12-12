"""History module. Owner: <add your name>.

Everything for this module lives in this folder:
  __init__.py      metadata (MODULE) and the backend API (router), served at /api/history/...
  static/module.js the screen: export mount(el, ctx) (and optionally unmount())
  static/module.css styles, scoped under .mod-history
Do not edit files outside this folder without telling the team.
"""
from fastapi import APIRouter

MODULE = {'title': 'History', 'subtitle': 'What you paid', 'order': 20, 'icon': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "history", "status": "ok"}
