"""Insights module: spending stats from History (computed in the browser) and a small assistant
that answers questions about your own purchases.

Privacy: History stays on the device. Only when you ask a question, the browser sends a compact
table of your last 3 months of items with that question; the server passes it to our VEZILKA
model and does not store it.
"""
from __future__ import annotations

import re

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.core import llm
from app.core.ratelimit import limit

MODULE = {
    "title": "Insights",
    "subtitle": "Stats & ask AI",
    "order": 25,
    "home": False,  # opened from the Insights tab inside History, not from the home screen
    "icon": '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
}

router = APIRouter()

MAX_ROWS = 400


class Row(BaseModel):
    date: str = Field(max_length=40)
    country: str = Field(max_length=60)
    item: str = Field(max_length=160)
    original: str = Field(default="", max_length=160)
    price: float | None = None
    currency: str = Field(max_length=3)
    price_home: float | None = None
    home_currency: str = Field(max_length=3)


class Ask(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    rows: list[Row] = Field(default_factory=list, max_length=MAX_ROWS)
    history: list[dict] = Field(default_factory=list, max_length=6)  # previous Q/A turns {q, a}
    today: str = Field(default="", max_length=40)


SYSTEM = (
    "You are the assistant inside Erasmus Helper, a travel app. You answer questions about the user's own "
    "purchases, using ONLY the table of scanned items provided. Rules: "
    "1) Use only the data given; never invent items, prices or dates. If the data cannot answer, say so briefly. "
    "2) Give amounts in the home currency, and also the local currency when useful. Do arithmetic carefully. "
    "3) Be short and friendly: at most 5 sentences or a short list. "
    "4) Reply in the language the question is written in. "
    "5) Dates are when the item was scanned. 6) Do not give financial or medical advice; you may give simple saving tips."
)


@router.post("/ask")
async def ask(request: Request, body: Ask) -> dict:
    limit(request, "ask", max_calls=15, per_seconds=600)
    if not body.rows:
        return {"answer": "You have no saved purchases yet. Scan a menu, price tag or receipt and save the items, then ask me again."}
    table = "\n".join(
        f"{r.date[:16]} | {r.country} | {r.item}{f' ({r.original})' if r.original and r.original != r.item else ''} | "
        f"{'' if r.price is None else round(r.price, 2)} {r.currency} | {'' if r.price_home is None else round(r.price_home, 2)} {r.home_currency}"
        for r in body.rows
    )
    messages = [{"role": "system", "content": SYSTEM}]
    for turn in body.history[-3:]:
        q, a = str(turn.get("q", ""))[:500], str(turn.get("a", ""))[:1500]
        if q and a:
            messages += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    messages.append({"role": "user", "content": (
        f"Today is {body.today or 'unknown'}.\n"
        f"My scanned items (date | country | item (original name) | local price | price in home currency):\n{table}\n\n"
        f"Question: {body.question}"
    )})
    try:
        raw = await llm.chat(messages, max_tokens=4096, temperature=0.2)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"The assistant is busy right now ({type(e).__name__}). Please try again.") from e
    answer = re.sub(r"<think>.*?</think>", "", raw or "", flags=re.S | re.I).strip()
    return {"answer": answer or "Sorry, I could not answer that. Try asking in a different way."}


@router.get("/ping")
def ping() -> dict:
    return {"module": "insights", "status": "ok"}
