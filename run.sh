#!/usr/bin/env sh
# Local development: http://localhost:8000
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
