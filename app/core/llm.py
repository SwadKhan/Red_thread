"""Thin client for the VEZILKA LiteLLM gateway (OpenAI-compatible).

Organiser rule: every model is shared by all teams, so keep ONE request
in flight per model and back off on errors. This client enforces that
with a per-model lock and simple retries. Modules should use it rather
than calling the gateway themselves.
"""
from __future__ import annotations

import asyncio
import random
from collections import defaultdict

import httpx

from app.core import config

_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
TIMEOUT = httpx.Timeout(180.0, connect=15.0)


def _headers() -> dict:
    if not config.LITELLM_API_KEY:
        raise RuntimeError("LITELLM_API_KEY is not set")
    return {"Authorization": f"Bearer {config.LITELLM_API_KEY}"}


async def _post(path: str, model: str, *, json: dict | None = None, files=None, data=None, retries: int = 3) -> dict:
    url = f"{config.LITELLM_BASE_URL.rstrip('/')}/{path.lstrip('/')}"
    async with _locks[model]:
        for attempt in range(retries):
            try:
                async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                    r = await client.post(url, headers=_headers(), json=json, files=files, data=data)
                if r.status_code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                    raise httpx.HTTPStatusError("retryable", request=r.request, response=r)
                r.raise_for_status()
                return r.json()
            except (httpx.TransportError, httpx.HTTPStatusError):
                if attempt == retries - 1:
                    raise
                await asyncio.sleep(2 ** attempt + random.random())
    raise RuntimeError("unreachable")


async def chat(messages: list[dict], *, model: str | None = None, max_tokens: int = 4096, **kw) -> str:
    """Chat completion. qwen4 'thinks' first and that counts against
    max_tokens, so keep max_tokens generous."""
    model = model or config.LLM_MODEL
    body = {"model": model, "messages": messages, "max_tokens": max_tokens, **kw}
    res = await _post("chat/completions", model, json=body)
    return res["choices"][0]["message"]["content"] or ""


async def ocr_paddle(image_b64: str, mime: str = "image/jpeg") -> str:
    """PaddleOCR fine-tuned for Macedonian Cyrillic (Mistral OCR request shape)."""
    body = {"model": "paddleocr-v8", "document": {"type": "image_url", "image_url": f"data:{mime};base64,{image_b64}"}}
    res = await _post("ocr", "paddleocr-v8", json=body)
    return "\n\n".join(p.get("markdown", "") for p in res.get("pages", []))


async def ocr_dots(image_b64: str, prompt: str, mime: str = "image/jpeg", max_tokens: int = 4096) -> str:
    """dots.mocr vision-language OCR: send the image plus an instruction."""
    messages = [{"role": "user", "content": [
        {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{image_b64}"}},
        {"type": "text", "text": prompt},
    ]}]
    res = await _post("chat/completions", "dots.mocr", json={"model": "dots.mocr", "messages": messages, "max_tokens": max_tokens})
    return res["choices"][0]["message"]["content"] or ""
