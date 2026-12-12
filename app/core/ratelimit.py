"""Tiny in-memory rate limiter, so a public link cannot burn the shared VEZILKA models."""
from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

_hits: dict[str, deque] = defaultdict(deque)


def limit(request: Request, key: str, max_calls: int, per_seconds: int) -> None:
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    q = _hits[f"{key}:{ip}"]
    now = time.time()
    while q and now - q[0] > per_seconds:
        q.popleft()
    if len(q) >= max_calls:
        raise HTTPException(429, f"Too many requests. Please wait a little and try again.")
    q.append(now)
