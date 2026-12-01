#!/bin/sh
# Rebuild the site into docs/ (only needed when app/trader.declare changes).
# Needs the Declare toolchain cloned at $DECLARE (default ~/Documents/Private/declarelang).
set -e
cd "$(dirname "$0")"
DECLARE="${DECLARE:-$HOME/Documents/Private/declarelang}"
python3 export.py --check
python3 export_bots.py --check
python3 export_bots.py app/bots.json
python3 export_arena.py --check
# arena JSONs are published by the auto-trader server; declarec copies app/ into docs/, so carry the live ones over
cp docs/arena.json docs/pm-arena.json app/
python3 export.py
(cd "$DECLARE" && npx declarec "$OLDPWD/app/trader.declare" -o "$OLDPWD/docs")
echo trader.h0b0.dev > docs/CNAME
