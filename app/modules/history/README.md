# History module

**Owner:** _add your name_

**What it does:** Every scanned item: country, translated item name, price in local currency, price in home currency, rate used and date.

## Files
- `__init__.py`: `MODULE` metadata (title, subtitle, icon, order) and the backend `router` (served at `/api/history/...`).
- `static/module.js`: the screen. Export `mount(el, ctx)`.
- `static/module.css`: styles, scoped under `.mod-history`.

## Status
First working version. Behaviour to be fine-tuned with the team.
