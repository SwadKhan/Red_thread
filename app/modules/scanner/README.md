# Scan module

**Owner:** _add your name_

**What it does:** Point the camera at a menu, price tag or receipt: the text is read, translated and each price converted to the home currency. Each scanned item is saved to History.

## Files
- `__init__.py`: `MODULE` metadata (title, subtitle, icon, order) and the backend `router` (served at `/api/scanner/...`).
- `static/module.js`: the screen. Export `mount(el, ctx)`.
- `static/module.css`: styles, scoped under `.mod-scanner`.

## Status
First working version. Behaviour to be fine-tuned with the team.
