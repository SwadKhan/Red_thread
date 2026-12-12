# Exchange module

**Owner:** _add your name_

**What it does:** Current exchange rate between the destination currency and the home currency, from a public rates API.

## Files
- `__init__.py`: `MODULE` metadata (title, subtitle, icon, order) and the backend `router` (served at `/api/exchange/...`).
- `static/module.js`: the screen. Export `mount(el, ctx)`.
- `static/module.css`: styles, scoped under `.mod-exchange`.

## Status
First working version. Behaviour to be fine-tuned with the team.
