#!/usr/bin/env python3
"""Export the Polymarket paper arena (auto-trader bots/pm_arena, user_data/pm_arena.sqlite) into docs/pm-arena.json
for the "Polymarket" tab: generation and next cut, leaderboard, equity lines, event feed (fills, resolutions,
rewards, births, deaths), graveyard. Read-only on the DB. Run: python3 export_pm_arena.py [out] | --check"""
import json, os, sqlite3, sys, time
from pathlib import Path

from export_arena import PALETTE, iso, thin

DB = Path(os.environ.get("PM_ARENA_DB", Path.home() / "Documents/Private/auto-trader/user_data/pm_arena.sqlite"))  # Docker publisher sets it
OUT = Path(__file__).with_name("docs") / "pm-arena.json"
START, FEED, GRAVES = 25.0, 150, 100
FAM_RU = {"mm": "мейкер", "bond": "бондинг", "negrisk": "neg-risk", "monkey": "мартышка"}


def export(con, now_ms):
    con.row_factory = sqlite3.Row
    st = dict(con.execute("select k, v from state").fetchall())
    names = {r["id"]: r["name"] for r in con.execute("select id, name from bots")}
    roster = [dict(r) for r in con.execute("select * from bots where status != 'gone' order by id")]
    curves = {}
    for r in con.execute("select bot, at, eq from equity where bot in (%s) order by at" % (",".join(str(b["id"]) for b in roster) or "0")):
        curves.setdefault(r["bot"], []).append({"t": iso(r["at"]), "v": round(r["eq"], 3)})
    q = lambda s, *a: con.execute(s, a).fetchone()[0]
    bots = []
    for i, b in enumerate(roster):
        g, pos, orders = json.loads(b["genome"]), json.loads(b["pos"] or "{}"), json.loads(b["orders"] or "[]")
        eq = b["final_eq"] if b["status"] != "alive" else (curves[b["id"]][-1]["v"] if b["id"] in curves else b["cash"])
        what = []
        if b["mkt"]:
            what.append("котирует «" + ((json.loads(q("select data from markets where cond = ?", b["mkt"]) or "{}").get("q")) or "?")[:60] + "»")
        if pos:
            what.append(f"позиций {len(pos)}")
        if orders:
            what.append(f"лимиток {len(orders)}")
        bots.append({"id": b["id"], "name": b["name"], "family": FAM_RU.get(g["family"], g["family"]), "equity": round(eq, 2),
                     "pnlPct": round((eq / (("base" in b.keys() and b["base"]) or START) - 1) * 100, 1), "fills": b["fills"] or 0, "status": b["status"], "gen": b["gen"],
                     "parent": names.get(b["parent"], "") if b["parent"] else "",
                     "genes": ", ".join(f"{k} {v}" for k, v in g.items() if k != "family"), "open": ", ".join(what),
                     "rewards": round((b["rew_day"] or 0) + (b["rew_paid"] or 0), 3), "color": PALETTE[i % len(PALETTE)]})
    holding = {b["id"] for b in roster if json.loads(b["pos"] or "null")}
    # rank as the arena does: return since the last cut, bots with nothing traded or held this period below the rest
    active = {r[0] for r in con.execute("select distinct bot from fills where gen = ?", (int(st.get("gen", 1)),))}
    bots.sort(key=lambda b: (b["status"] != "alive", b["id"] not in active | holding, -b["pnlPct"]))
    for i, b in enumerate(bots):
        b["rank"] = i + 1
        del b["id"]
    lines = [{"name": b["name"], "color": b["color"], "alive": b["status"] == "alive", "pts": thin(curves.get(r["id"], []))}
             for b, r in ((b, next(x for x in roster if x["name"] == b["name"])) for b in bots)]
    feed = [{"at": iso(r["at"]), "kind": r["kind"], "text": r["text"]}
            for r in con.execute("select at, kind, text from events where kind != 'pick' order by id desc limit ?", (FEED,))]
    graves = []
    for r in con.execute("select * from bots where status = 'gone' order by died_at desc limit ?", (GRAVES,)):
        graves.append({"name": r["name"], "family": FAM_RU.get(json.loads(r["genome"])["family"], "?"), "gen": r["gen"],
                       "days": round((r["died_at"] - r["born_at"]) / 86_400_000, 1), "equity": round(r["final_eq"] or 0, 2), "cause": r["cause"] or ""})
    return {"gen": int(st.get("gen", 1)), "cut": iso(int(st.get("cut", 0))), "updated": iso(now_ms),
            "started": iso(q("select min(born_at) from bots") or 0),
            "fills24h": q("select count(*) from fills where at > ? and kind != 'merge'", now_ms - 86_400_000),
            "fillsTotal": q("select count(*) from fills where kind != 'merge'"),
            "resolved": q("select count(*) from fills where kind = 'resolve'"),
            "markets": q("select count(*) from markets"), "alive": sum(b["status"] == "alive" for b in bots),
            "rewards": round(sum(b["rewards"] for b in bots), 2), "bots": bots, "lines": lines, "feed": feed, "graveyard": graves}


def check():
    sys.path.insert(0, str(Path.home() / "Documents/Private/auto-trader"))
    import tempfile
    from bots.pm_arena.pm_arena import Arena
    db = Path(tempfile.mkdtemp()) / "a.sqlite"
    a = Arena(db, t0=1_796_000_000_000)
    b = next(iter(a.bots.values()))
    b["cash"], b["rew_day"] = 30.0, 0.4
    a.snapshot(1_796_000_600_000)
    a.event(1_796_000_600_000, "fill", b["id"], "x")
    a.record(1_796_000_600_000, b, "taker", None, "buy", 0.5, 5, 0.0)
    a.commit()
    d = export(sqlite3.connect(db), 1_796_000_700_000)
    assert len(d["bots"]) == 16 and d["bots"][0]["equity"] == 30.0 and d["bots"][0]["rank"] == 1 and d["bots"][0]["rewards"] == 0.4, d["bots"][0]
    assert d["feed"][0]["kind"] == "fill" and d["gen"] == 1 and d["alive"] == 16 and len(d["lines"]) == 16
    print("check ok")


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
        sys.exit()
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT
    if not DB.exists():
        sys.exit(f"no {DB}")
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    try:
        data = export(con, int(time.time() * 1000))
    finally:
        con.close()
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(out, data["fillsTotal"], "fills,", data["alive"], "alive")
