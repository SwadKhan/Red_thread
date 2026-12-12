# Advisory module

**Owner:** _add your name_

**What it does:** Official public travel advice for the current country, emergency numbers and links to the source.

## Files
- `__init__.py`: `MODULE` metadata (title, subtitle, icon, order) and the backend `router` (served at `/api/advisory/...`).
- `static/module.js`: the screen. Export `mount(el, ctx)`.
- `static/module.css`: styles, scoped under `.mod-advisory`.

## Status
First working version. Behaviour to be fine-tuned with the team.
