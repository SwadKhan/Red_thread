# SOLUTION.md

**Тим / Team:** Red Thread (team50)
**Членови / Members:** S M Khan (Swad Mustasin Khan), SSTM, Richill21
**Тема и предизвик / Theme and challenge:** 3. Документи и архиви: фактури и обрасци / Documents and archives: invoices and forms, with 11. Доверлива ВИ / Trustworthy AI

## 1. Идеја / Idea

International students and visitors in North Macedonia cannot read Cyrillic menus, price tags and receipts, and do not know what a price means in their own money. **Erasmus Helper** reads them with a phone camera, translates each item and converts each price into the user's home currency.

## 2. Цел / Goal

A traveller should understand any menu or receipt in under a minute, with every number traceable to its source. Success: items and prices extracted correctly from real Skopje menus and receipts, each price converted at the public exchange rate of the day, and a clear warning on lines the model was unsure about.

## 3. Податоци / Data

- Our own photos of menus, price tags and receipts from Skopje, used for testing.
- Exchange rates: ExchangeRate-API (open access, public).
- Weather: Open-Meteo. Travel advice: UK FCDO (GOV.UK Content API) and the U.S. Department of State.
- Country, currency and language data: Unicode CLDR.

## 4. Модели / Models

All through the VEZILKA LiteLLM gateway:

- **paddleocr-v8** (fine-tuned for Macedonian Cyrillic): reads the photo.
- **dots.mocr**: fallback reader when PaddleOCR finds no prices.
- **qwen4-9**: turns the text into structured items, translates them, and answers questions about the user's own spending.

## 5. Како е направено / How it is built

- FastAPI backend and a mobile-first web front end.
- Each feature is an independent module, auto-discovered: Scan, History, Insights, Exchange, Weather and Advisory.
- **Scan pipeline:** OCR, with an automatic quality check between the two readers, then JSON extraction by qwen4, then price normalisation in code (`1.250,00`, `250.-`, `ден`), then conversion at the rate of the day.
- **Trustworthy by design:**
  - Low-confidence lines are flagged and left unticked, so the user confirms them.
  - The recognised text is shown, and every rate shows its source and time.
  - History stays on the phone; there are no accounts.
  - The assistant answers only from the user's own data.
  - Requests to the shared models are rate-limited and queued.
- Deployed on Render from GitHub.

## 6. Линк до решението / Link to the solution

**Апликација или сервис / App or service:** https://red-thread-jh79.onrender.com

**Како да се проба / How to try it:**

1. No login is needed. The first load can take up to a minute while the free server wakes up.
2. Set **Current country: North Macedonia** and your **Home country**.
3. Open **Scan**, take or upload a photo of a menu, price tag or receipt, wait for the result, and tap **Save to History**.
4. Open **Insights** to see your stats and ask, for example, "What did I spend the most on?".

**Код (опционално) / Code (optional):** https://github.com/SwadKhan/Red_thread

## 7. Што следува во недела / Next steps for Sunday

- Tune Scan on more real Macedonian menus and receipts.
- Add a quick spoken phrasebook using VEZILKA's Macedonian speech models (Moonshine and OmniVoice).
