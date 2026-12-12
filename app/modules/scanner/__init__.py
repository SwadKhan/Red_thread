"""Scan module. Owner: <add your name>.

Everything for this module lives in this folder:
  __init__.py      metadata (MODULE) and the backend API (router), served at /api/scanner/...
  static/module.js the screen: export mount(el, ctx) (and optionally unmount())
  static/module.css styles, scoped under .mod-scanner
Do not edit files outside this folder without telling the team.
"""
from fastapi import APIRouter

MODULE = {'title': 'Scan', 'subtitle': 'Menus, tags, receipts', 'order': 10, 'icon': '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>'}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "scanner", "status": "ok"}
