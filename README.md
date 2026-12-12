<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="static/img/logo-dark.svg">
    <img src="static/img/logo-light.svg" alt="Erasmus Helper" width="314">
  </picture>
</p>

**Erasmus Helper** is a mobile web app built by Erasmus students for anyone settling into life abroad. Point your phone at a shelf label, menu or receipt to find out what an item is and how much it costs in a currency you know.

Start by choosing your **Home Country** and your **Current Country** (your host country). For example, if you’re from Jordan and studying in North Macedonia, you’ll see local prices in Macedonian denars (MKD) alongside their value in Jordanian dinars (JOD).

## Features

| Module | What you can do |
| --- | --- |
| **Scan** | Photograph a shelf label, menu or receipt. Read the translated item names, see prices in your home currency and choose which items to save to History. |
| **History** | Look up saved items to compare prices the next time you scan. Filter by country, open **Insights** to explore spending patterns and ask questions about purchases, or export your records as a CSV file. |
| **Exchange** | Enter an amount in your home currency to see how much you’ll have in the host currency, or convert the other way around. Check the rate, its source and when it was updated. |
| **Embassy** | Find your home country’s embassy or consulates in the host country and open available locations in Google Maps. |
| **Weather** | Allow location access to get today’s forecast and the next few days for your current location, or search for a city manually. |
| **Advisory** | Check the U.S. Department of State travel advisory for your host country and read additional travel advice from the UK government. |

**A tip for tracking spending** — Save only the items you bought if you want Insights to reflect your purchases. History stays in your browser on that device. Export a CSV before clearing browser data or switching phones.

## How scanning works

The scanner uses optical character recognition (OCR) to read the photo. A language model separates the text into items and translates their names. The app then uses exchange rates to convert prices. You can review the results before saving them.

## Run locally

Use Python 3.12 and a VEZILKA LiteLLM API key for the AI features. From the repository root, run the following in a Bash shell.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Set `LITELLM_API_KEY` in `.env`, then run `./run.sh` and open [localhost:8000](http://localhost:8000). Keep your API key out of version control.

## Project links

- [Hackathon submission and technical overview](SOLUTION.md)
- [Contributing guidelines](CONTRIBUTING.md)
- Deployment configuration for [RepoRun](stack.yml) and [Render](render.yaml)

Built by **Team Red Thread (Team 50)** for [АЈ ХАК · VEZILKA Hackathon 2026](https://vezilka.ai/hackathon/) at FINKI in Skopje.

## Licence

Copyright (c) 2026 Team Red Thread. All rights reserved. The code is public to view only; no use, copying or redistribution without our written permission. See [LICENSE](LICENSE).
