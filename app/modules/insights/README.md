# Insights module

**Owner:** _add your name_

**What it does:** Stats on what you saved from Scan, for the last 3 months at most (or less if there is less data):
total, per active day, average per item, by month, most expensive items, items you buy most,
habits (day of week, time of day) and by country. Plus a small assistant that answers questions
about your own purchases using only your saved data.

## Files
- `__init__.py`: `MODULE` metadata and `POST /api/insights/ask` (question + compact item table → our qwen4 model).
- `static/module.js`: stats (computed in the browser from `rt.history.v1`) and the chat.
- `static/module.css`: styles, scoped under `.mod-insights`.

## Privacy
History stays on the device. Only when the user asks a question, up to 400 items from the last 3 months are sent with it; the server does not store them.
