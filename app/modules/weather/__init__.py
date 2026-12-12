"""Weather module. The browser calls Open-Meteo directly (free, no key, CORS-enabled), so no backend is needed."""
from fastapi import APIRouter

MODULE = {
    "title": "Weather",
    "subtitle": "Now and next days",
    "order": 40,
    "icon": '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
}

router = APIRouter()


@router.get("/ping")
def ping() -> dict:
    return {"module": "weather", "status": "ok"}
