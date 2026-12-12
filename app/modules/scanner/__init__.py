"""Scan module. Photo of a menu, price tag or receipt -> items, translated, with prices converted.

Pipeline (one request at a time per model, see app/core/llm.py):
  1. OCR:        dots.mocr (VEZILKA gateway); falls back to paddleocr-v8 (fine-tuned for Macedonian Cyrillic)
  2. Structure:  our qwen4 instance turns the text into JSON items and translates each name
  3. Prices:     normalised in code (decimal commas, "ден", "250.-", ...)
  4. Convert:    public exchange rate at scan time (app/core/rates.py)
The browser saves the items to History (on the device; nothing is stored on the server).
"""
from __future__ import annotations

import base64
import json
import logging
import re
from datetime import datetime, timezone

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.core import llm, rates
from app.core.countries import get_country
from app.core.ratelimit import limit

log = logging.getLogger("redthread.scanner")

MODULE = {
    "title": "Scan",
    "subtitle": "Translate any item & convert its price",
    "featured": True,
    "order": 10,
    "icon": '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
}

router = APIRouter()

MAX_BYTES = 8 * 1024 * 1024
OCR_PROMPT = "Extract the text content from this image."


def _strip_reasoning(text: str) -> str:
    text = re.sub(r"<think>.*?</think>", "", text or "", flags=re.S | re.I)
    return text.strip()


def _parse_json(text: str) -> dict:
    text = _strip_reasoning(text)
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.M)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object in model output")
    return json.loads(text[start:end + 1])


def parse_price(value) -> float | None:
    """'1.250,00 ден' -> 1250.0 ; '250.-' -> 250.0 ; '12,5' -> 12.5 ; 99 -> 99.0"""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value) if value >= 0 else None
    s = str(value)
    # OCR often reads 0 as the letter o (Latin or Cyrillic) next to digits: "6о" -> "60", "1о0" -> "100".
    s = re.sub(r"(?<=[\d.,])[oOоО]|[oOоО](?=[\d.,])", "0", s)
    s = re.sub(r"[^\d.,]", "", s).strip(".,")
    if not s:
        return None
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        head, _, tail = s.rpartition(",")
        s = head.replace(",", "") + ("." + tail if len(tail) in (1, 2) else tail)
    elif s.count(".") > 1 or (s.count(".") == 1 and len(s.rpartition(".")[2]) == 3):
        s = s.replace(".", "")
    try:
        v = float(s)
    except ValueError:
        return None
    return v if 0 <= v < 1e9 else None


PRICE_RE = re.compile(r"\d[\d.,]*\s*(?:ден|den|mkd|€|eur|\$|lv|лв|din|дин|kn|ft|zł|kč|tl|₺|£)?", re.I)


def _ocr_score(text: str) -> int:
    """Rough quality score: price-like numbers plus letters, minus CJK noise (a sign of a hallucinated read)."""
    if not text:
        return -1
    prices = len(PRICE_RE.findall(text))
    letters = len(re.findall(r"[A-Za-zА-Яа-яЀ-ӿ]", text))
    cjk = len(re.findall(r"[\u3040-\u30ff\u4e00-\u9fff]", text))
    return prices * 20 + min(letters, 400) // 10 - cjk * 5


async def _ocr(b64: str, mime: str) -> tuple[str, str]:
    """PaddleOCR (fine-tuned for Macedonian Cyrillic) first; dots.mocr only if Paddle's read looks poor."""
    candidates: list[tuple[int, str, str]] = []
    try:
        t = (await llm.ocr_paddle(b64, mime=mime)).strip()
        candidates.append((_ocr_score(t), t, "paddleocr-v8"))
    except Exception as e:  # noqa: BLE001
        log.warning("paddleocr-v8 failed: %s", e)
    if not candidates or candidates[0][0] < 40:
        try:
            t = _strip_reasoning(await llm.ocr_dots(b64, OCR_PROMPT, mime=mime))
            candidates.append((_ocr_score(t), t, "dots.mocr"))
        except Exception as e:  # noqa: BLE001
            log.warning("dots.mocr failed: %s", e)
    if not candidates:
        raise RuntimeError("both OCR models failed")
    best = max(candidates, key=lambda c: c[0])
    log.info("OCR scores: %s -> %s", [(c[2], c[0]) for c in candidates], best[2])
    return best[1], best[2]


def _structure_prompt(ocr_text: str, src_lang: str, country: str, currency: str, target_lang: str) -> list[dict]:
    system = (
        "You extract purchasable items and their prices from OCR text of a menu, price tag or receipt. "
        "Respond with ONE JSON object and nothing else."
    )
    user = f"""Country: {country}. Local currency: {currency}. The text is probably in {src_lang}, but may mix scripts or languages.

Return JSON exactly in this shape:
{{"kind": "menu" | "price_tag" | "receipt" | "other",
  "items": [{{"original": "item name as written",
             "translated": "item name in {target_lang}",
             "price": "price exactly as written, e.g. 1.250,00",
             "currency": "ISO code only if a different currency is printed, else null",
             "unit": "e.g. 0.5 l, 100 g, per piece, or null",
             "confidence": 0.0-1.0}}]}}

Rules:
- One entry per item that has a price. Skip headings, addresses, phone numbers, VAT numbers, dates, totals and subtotals.
- Translate food and drink names naturally into {target_lang}; keep brand names unchanged; for a local dish give the dish name and a 2-5 word description in brackets.
- Never invent items or prices. If a price is unreadable, leave the item out.
- confidence below 0.6 if the OCR text looks garbled for that line.

OCR text:
<<<
{ocr_text[:6000]}
>>>"""
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


@router.post("/scan")
async def scan(
    request: Request,
    image: UploadFile = File(...),
    current: str = Form(...),
    home: str = Form(...),
    target_lang: str = Form("English"),
):
    limit(request, "scan", max_calls=12, per_seconds=600)
    cur, hom = get_country(current), get_country(home)
    if not cur or not hom:
        raise HTTPException(400, "Select both countries first.")
    data = await image.read()
    if not data:
        raise HTTPException(400, "Empty image.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image is too large (max 8 MB).")
    mime = image.content_type if (image.content_type or "").startswith("image/") else "image/jpeg"
    b64 = base64.b64encode(data).decode()

    try:
        ocr_text, ocr_model = await _ocr(b64, mime)
    except Exception as e:  # noqa: BLE001
        log.exception("OCR failed")
        raise HTTPException(502, f"Could not read the image right now ({type(e).__name__}). Try again.")
    if len(ocr_text) < 3:
        raise HTTPException(422, "No text found. Try a sharper, closer photo with good light.")

    target = (target_lang or "English")[:40]
    try:
        raw = await llm.chat(_structure_prompt(ocr_text, cur["language_name"], cur["name"], cur["currency"], target),
                             max_tokens=8192, temperature=0.1)
        parsed = _parse_json(raw)
    except Exception as e:  # noqa: BLE001
        log.exception("Structuring failed")
        raise HTTPException(502, f"Could not understand the text right now ({type(e).__name__}). Try again.")

    rate_cache: dict[str, dict] = {}

    async def rate_for(src: str) -> dict | None:
        if src not in rate_cache:
            try:
                rate_cache[src] = await rates.get_rate(src, hom["currency"])
            except Exception as e:  # noqa: BLE001
                log.warning("rate %s->%s failed: %s", src, hom["currency"], e)
                rate_cache[src] = None
        return rate_cache[src]

    items = []
    for it in (parsed.get("items") or [])[:80]:
        if not isinstance(it, dict):
            continue
        price = parse_price(it.get("price"))
        original = str(it.get("original") or "").strip()[:160]
        if price is None or not original:
            continue
        ccy = str(it.get("currency") or "").upper().strip()
        ccy = ccy if re.fullmatch(r"[A-Z]{3}", ccy) else cur["currency"]
        r = await rate_for(ccy)
        try:
            conf = max(0.0, min(1.0, float(it.get("confidence", 0.8))))
        except (TypeError, ValueError):
            conf = 0.8
        items.append({
            "original": original,
            "translated": str(it.get("translated") or original).strip()[:160],
            "unit": (str(it["unit"]).strip()[:30] if it.get("unit") else None),
            "price": round(price, 2),
            "currency": ccy,
            "price_home": round(price * r["rate"], 2) if r else None,
            "home_currency": hom["currency"],
            "rate": r["rate"] if r else None,
            "confidence": round(conf, 2),
        })

    any_rate = next((v for v in rate_cache.values() if v), None)
    return {
        "kind": parsed.get("kind") or "other",
        "items": items,
        "country": cur["code"],
        "home": hom["code"],
        "target_lang": target,
        "scanned_at": datetime.now(timezone.utc).isoformat(),
        "ocr_model": ocr_model,
        "llm_model": llm.config.LLM_MODEL,
        "ocr_text": ocr_text[:4000],
        "rate_source": any_rate["source"] if any_rate else None,
        "rate_source_url": any_rate["source_url"] if any_rate else None,
        "rate_updated": any_rate["updated"] if any_rate else None,
    }


@router.get("/ping")
def ping() -> dict:
    return {"module": "scanner", "status": "ok"}
