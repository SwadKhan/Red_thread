# Working together without breaking each other's work

## Ownership

| Area | Owner |
|---|---|
| Shell: `app/main.py`, `app/core/`, `static/` | _name_ |
| `app/modules/scanner/` | _name_ |
| `app/modules/history/` | _name_ |
| `app/modules/exchange/` | _name_ |
| `app/modules/weather/` | _name_ |
| `app/modules/advisory/` | _name_ |

**Only edit files inside your own module folder.** If you need something in `app/core/` or the shell, ask the shell owner first.

## Git routine (every time)

```bash
git pull --rebase origin main          # 1. get everyone's latest work
# ... work only in app/modules/<yours>/ ...
git add app/modules/<yours>/           # 2. add only your folder
git commit -m "<module>: what you changed"
git pull --rebase origin main          # 3. pull again just before pushing
git push origin main                   # 4. push
```

Because each module is its own folder, two people pushing at the same time will not conflict. If `git pull --rebase` ever reports a conflict in a file you did not touch, stop and ask in the team chat. Don't force-push.

## Never

- commit `.env` or any key (LiteLLM, RepoRun), or put a key in browser code;
- call the LiteLLM gateway in parallel: use `app/core/llm.py`, which keeps one request at a time per model (organiser rule);
- use non-public or personal data.

## Module checklist

- [ ] Works when no country is selected (shows a clear message instead of failing)
- [ ] Shows a loading state for anything slow (OCR and LLM calls can take 10–60 s)
- [ ] Errors are shown to the user, not only in the console
- [ ] Works on a phone screen (test at 375 px wide)
