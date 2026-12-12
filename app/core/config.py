"""Settings read from environment variables.

Locally: put them in a git-ignored .env file (see .env.example).
On RepoRun: set them as RepoRun environment values (no env_file allowed).
Never commit keys, never send them to the browser.
"""
from __future__ import annotations

import os
from pathlib import Path


def _load_dotenv() -> None:
    env = Path(__file__).resolve().parents[2] / ".env"
    if not env.is_file():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()

LITELLM_BASE_URL = os.getenv("LITELLM_BASE_URL", "https://litellm.vezilka.ai/v1")
LITELLM_API_KEY = os.getenv("LITELLM_API_KEY", "")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen4-9")  # our team's chat instance
DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parents[2] / ".stack-data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
