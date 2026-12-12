# SOLUTION.md

**Тим / Team:** Red Thread (team50)
**Членови / Members:** Swad Mustasin Khan, Kenan Kitt, Richard Montalvo
**Тема / Theme:** 3. Документи и архиви / Documents and archives (invoices and forms), with 11. Доверлива ВИ / Trustworthy AI

## 1. Идеја / Idea

Erasmus and other international students, and any visitor to North Macedonia, cannot read Cyrillic menus, price tags and receipts. **Erasmus Helper** lets them point the phone camera at one: every item in the frame is translated and every price is converted into their home currency.

## 2. Цел / Goal

Understand any menu or receipt in under a minute, with every number traceable to its source and unsure lines flagged. Tested on real Skopje price tags: a clear sign is read, translated and converted in about 10 seconds (e.g. 75 MKD → €1.22).

## 3. Податоци / Data

Our own photos of Skopje menus and receipts; ExchangeRate-API; OpenStreetMap (embassies); Open-Meteo; UK FCDO and U.S. State Department travel advice; Unicode CLDR.

## 4. Модели / Models

Via the VEZILKA LiteLLM gateway: **paddleocr-v8** (reads the photo), **dots.mocr** (fallback reader), **qwen4-9** (extracts and translates items; answers questions about the user's spending).

## 5. Како е направено / How it is built

- FastAPI backend, mobile-first web app, independent modules: **Scan** (main feature), History with Insights, Exchange, Embassy, Weather, Advisory.
- Scan: OCR with a quality check, JSON extraction by qwen4, price normalisation in code, conversion at the day's rate.
- Embassy: finds the home country's embassy or consulate in the host country, with a Google Maps button.
- Trustworthy: low-confidence lines are left unticked for the user to confirm; prices are calculated in code, not by the AI, so the model cannot invent a converted amount; rates show source and time; history stays on the phone, no accounts.
- Limitation: works best on one label or receipt at a time; full shelves with many small labels are not read reliably yet.

## 6. Линк / Link

**App:** https://red-thread-jh79.onrender.com
**Video demo:** https://youtu.be/s56_KVnM7ys
**Try it:** no login. Set your current and home country, open **Scan**, upload a menu or receipt, save it, then open **History → Insights**. The first load may take up to a minute.
**Code:** https://github.com/SwadKhan/Red_thread
