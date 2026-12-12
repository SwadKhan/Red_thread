"""Red Thread: app shell.

The shell only does three things:
  1. serves the home screen (static/),
  2. serves the country list (/api/countries),
  3. discovers every package under app/modules/ and mounts it.

Modules are independent: adding, changing or deleting a folder in
app/modules/ never requires editing this file.
"""
from __future__ import annotations

import importlib
import logging
import pkgutil
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.countries import load_countries

log = logging.getLogger("redthread")
ROOT = Path(__file__).resolve().parent.parent
MODULES_DIR = Path(__file__).resolve().parent / "modules"

app = FastAPI(title="Red Thread", docs_url="/api/docs", openapi_url="/api/openapi.json")

_manifest: list[dict] = []


def _discover_modules() -> None:
    """Import every module package. A broken module is skipped, never fatal."""
    import app.modules as pkg

    for info in pkgutil.iter_modules(pkg.__path__):
        if not info.ispkg or info.name.startswith("_"):
            continue
        name = info.name
        try:
            mod = importlib.import_module(f"app.modules.{name}")
        except Exception:  # noqa: BLE001 - one bad module must not take the app down
            log.exception("Module %s failed to import and was skipped", name)
            continue

        meta = dict(getattr(mod, "MODULE", {}))
        if not meta.get("enabled", True):
            continue
        meta.setdefault("id", name)
        meta.setdefault("title", name.title())
        meta.setdefault("order", 100)
        meta["entry"] = f"/modules/{name}/module.js"

        router = getattr(mod, "router", None)
        if router is not None:
            app.include_router(router, prefix=f"/api/{name}", tags=[name])

        static_dir = MODULES_DIR / name / "static"
        if static_dir.is_dir():
            app.mount(f"/modules/{name}", StaticFiles(directory=static_dir), name=f"module-{name}")

        _manifest.append(meta)

    _manifest.sort(key=lambda m: (m["order"], m["title"]))


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "modules": [m["id"] for m in _manifest]}


@app.get("/api/modules")
def modules() -> JSONResponse:
    return JSONResponse(_manifest, headers={"Cache-Control": "no-store"})


@app.get("/api/countries")
def countries() -> JSONResponse:
    return JSONResponse(load_countries(), headers={"Cache-Control": "public, max-age=86400"})


_discover_modules()
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(ROOT / "static" / "index.html")
