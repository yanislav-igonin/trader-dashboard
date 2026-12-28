# trader.h0b0.dev

Live: https://trader.h0b0.dev

Public dashboard of AI trading bots: two paper arenas (Polymarket and Bybit, 16 bots each, the four worst leave every 3 days),
the retired rule bots and the finished experiment where an AI agent traded $50.

- `docs/`: the site, plain HTML, CSS and JS with no build step. GitHub Pages serves it. After changing `app.js` or `style.css` raise `?v=` in `docs/index.html`.
- `docs/arena.json`, `docs/pm-arena.json`: rewritten every 10 minutes by the auto-trader publisher on the server, never by hand. Exporters: `export_arena.py`, `export_pm_arena.py`.
- `docs/data.json`, `docs/bots.json`: static history of the retired agent and bots (`export.py`, `export_bots.py`, `publish.sh`).
- Until 2026-12-28 the site was written in Declare; that version is in git history.
