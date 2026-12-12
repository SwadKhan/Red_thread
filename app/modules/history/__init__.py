"""History module. Lists items saved from Scan, with an Insights tab (the insights module, mounted inside).

Data lives only in the browser (localStorage key rt.history.v1, see static/js/history-store.js),
so there is no account and nothing personal is stored on the server.
"""
from fastapi import APIRouter

MODULE = {
    "title": "History",
    "subtitle": "What you paid & insights",
    "order": 20,
    "icon": '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "history", "status": "ok"}
