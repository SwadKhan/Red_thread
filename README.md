# Erasmus Helper

Made by Team **Red Thread** (team 50) for АЈ ХАК · VEZILKA Hackathon 2026 · FINKI, Skopje

A mobile-first travel helper. Set the country you are in and your home country, then:

| Module | What it does |
|---|---|
| **Scan** (star feature) | Point the camera at a menu, price tag or receipt: every item in the frame is translated and every price converted to your home currency; save it to History. |
| **History** | Every scanned item (country, translated name, local price, home-currency price, date), with an **Insights** tab: spending stats and an assistant that answers questions about your purchases. |
| **Exchange** | Current rate between the two currencies (public rates API). |
| **Embassy** | Your home country's embassy or consulate in the current country, with a Google Maps button (OpenStreetMap data). Says so if there is none. |
| **Weather** | Weather now and the next days in the current country. |
| **Advisory** | Official public travel advice for the current country. |

## Run locally

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # paste our LiteLLM key (from the team Discord channel)
./run.sh                    # http://localhost:8000
```

Also put the organisers' **`README.md` (agent brief)** from Discord `#ресурси-resources` into the repo as `docs/AJHAK_AGENT_BRIEF.md` and tell your coding agent to read it first.

## How the code is organised

```
app/
  main.py            shell: serves the home screen and auto-discovers modules (do not edit for module work)
  core/              shared code: countries, config (env vars), llm.py (VEZILKA gateway client)
  modules/
    scanner/         one folder = one module (backend + frontend + README)
    history/
    exchange/
    weather/
    advisory/
static/              home screen (index.html, css/app.css, js/app.js, img/logo.svg)
docker-compose.yml   RepoRun service (cpus + mem_limit, no ports, no env_file)
stack.yml            RepoRun ingress
```

Each module folder contains:

- `__init__.py`: `MODULE` metadata (title, subtitle, icon, order) and an optional FastAPI `router`, served at `/api/<module>/...`
- `static/module.js`: the screen. Export `mount(el, ctx)` (and optionally `unmount()`)
- `static/module.css`: styles, scoped under `.mod-<module>`
- `README.md`: owner and behaviour

`ctx` passed to `mount()`:

| Field | Meaning |
|---|---|
| `ctx.current`, `ctx.home` | Selected country objects or `null`: `{code, name, flag, currency, currency_name, language, language_name}` |
| `ctx.countries` | Full country list |
| `ctx.api(path, opts)` | `fetch` to this module's backend (`/api/<module><path>`), returns JSON |
| `ctx.store` | `localStorage` namespaced to this module: `get(key, fallback)`, `set(key, value)`, `remove(key)` |
| `ctx.navigate(hash)` | Go to another screen, e.g. `ctx.navigate('#/m/history')` |

**Add a module:** copy any module folder, rename it, change `MODULE`. It appears on the home screen automatically.
**Remove a module:** delete its folder, or set `"enabled": False` in `MODULE`.

## Rules for the team

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: work only inside your module folder, pull before you push, never commit keys.

## Deploy (RepoRun)

RepoRun deploys what is in Git: commit and push first. In reporun.finki.net.mk set the environment values `LITELLM_API_KEY` and `LLM_MODEL` (`qwen4-9`), then deploy. App data is kept in `.stack-data/` (git-ignored).

## Deploy (Render, public link)

`render.yaml` is a Render Blueprint. In Render: **New → Blueprint**, select this repository, enter `LITELLM_API_KEY` when asked, then **Apply**. Render builds the Dockerfile and serves the app on `0.0.0.0:$PORT` (Render sets `PORT=10000`) at a public `https://<name>.onrender.com` address. On the free plan the service sleeps after a period without traffic and the first request after that takes a while: open the link a minute before you demo.
