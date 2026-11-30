#!/bin/sh
# Refresh docs/data.json from the bot and push it, only when it changed. Run after every bot check.
set -e
cd "$(dirname "$0")"
python3 export.py docs/data.json >/dev/null
cp docs/data.json app/data.json
python3 export_bots.py docs/bots.json >/dev/null  # Бот-трейдинг tab (auto-trader Freqtrade DBs)
cp docs/bots.json app/bots.json
# Королевская битва tab (auto-trader bots/arena); a failure must not stop the other tabs' publish
python3 export_arena.py docs/arena.json >/dev/null && cp docs/arena.json app/arena.json || echo "publish: arena export failed"
# Polymarket tab (auto-trader bots/pm_arena), same: failure tolerant
python3 export_pm_arena.py docs/pm-arena.json >/dev/null && cp docs/pm-arena.json app/pm-arena.json || echo "publish: pm arena export failed"
git add docs/data.json app/data.json docs/bots.json app/bots.json docs/arena.json app/arena.json docs/pm-arena.json app/pm-arena.json history.json
if git diff --cached --quiet; then echo "publish: no change"; exit 0; fi
git commit -qm "data: $(date -u +%Y-%m-%dT%H:%MZ)"
git pull -q --rebase --autostash origin main  # remote may have Pages commits; local WIP from editing sessions is set aside and restored
git push -q origin main
echo "publish: pushed"
