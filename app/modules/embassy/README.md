# Embassy module

Shows your **home** country's embassy or consulate in your **current** country, with a button to open it on Google Maps. If none is found, it says so.

- `__init__.py`: `MODULE` metadata and `GET /api/embassy/find?home=BD&current=MK`. Queries OpenStreetMap through the public Overpass API (three mirrors), cached for 24 hours, rate-limited.
- `static/module.js`: the screen.
- `static/module.css`: styles, scoped under `.mod-embassy`.

Data © OpenStreetMap contributors (ODbL).
