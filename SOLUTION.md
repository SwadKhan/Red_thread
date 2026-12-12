# SOLUTION.md

**Тим / Team:** Red Thread (team50)
**Членови / Members:** S M Khan (Swad Mustasin Khan), SSTM, Richill21
**Тема / Theme:** 3. Документи и архиви / Documents and archives (invoices and forms), with 11. Доверлива ВИ / Trustworthy AI

## 1. Идеја / Idea

International students in North Macedonia cannot read Cyrillic menus, price tags and receipts. **Erasmus Helper** reads them with the phone camera, translates each item and converts each price into the user's home currency.

## 2. Цел / Goal

Understand any menu or receipt in under a minute, with every number traceable to its source and unsure lines flagged.

## 3. Податоци / Data

Our own photos of Skopje menus and receipts; ExchangeRate-API; Open-Meteo; UK FCDO and U.S. State Department travel advice; Unicode CLDR.

## 4. Модели / Models

Via the VEZILKA LiteLLM gateway: **paddleocr-v8** (reads the photo), **dots.mocr** (fallback reader), **qwen4-9** (extracts and translates items; answers questions about the user's spending).

## 5. Како е направено / How it is built

- FastAPI backend, mobile-first web app, independent modules: Scan, History, Insights, Exchange, Weather, Advisory.
- Scan: OCR with a quality check, JSON extraction by qwen4, price normalisation in code, conversion at the day's rate.
- Trustworthy: low-confidence lines are left unticked for the user to confirm; rates show source and time; history stays on the phone, no accounts.

## 6. Линк / Link

**App:** https://red-thread-jh79.onrender.com
**Try it:** no login. Set your current and home country, open **Scan**, upload a menu or receipt, save it, then open **Insights**. The first load may take up to a minute.
**Code:** https://github.com/SwadKhan/Red_thread
