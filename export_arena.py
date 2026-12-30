#!/usr/bin/env python3
"""Export the auto-trader battle royale (bots/arena, user_data/arena.sqlite) into docs/arena.json for the
"Королевская битва" tab: generation and next cut, leaderboard, downsampled equity lines, event feed, graveyard.
Read-only on the DB. Run: python3 export_arena.py [out] (default docs/arena.json) | --check (self-check)"""
import json, os, sqlite3, sys, time
from datetime import datetime, timezone
from pathlib import Path

DB = Path(os.environ.get("ARENA_DB", Path.home() / "Documents/Private/auto-trader/user_data/arena.sqlite"))  # Docker publisher sets it
OUT = Path(__file__).with_name("docs") / "arena.json"
START, FEED, GRAVES, POINTS = 25.0, 200, 100, 150
PALETTE = ["#E6194B", "#3CB44B", "#4363D8", "#F58231", "#911EB4", "#42D4F4", "#F032E6", "#BFEF45",
           "#FABED4", "#469990", "#DCBEFF", "#9A6324", "#FFD700", "#800000", "#AAFFC3", "#808000"]


def iso(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).strftime("%Y-%m-%dT%H:%MZ") if ms else ""


def thin(pts, n=POINTS):
    step = max(1, -(-len(pts) // n))
    return pts[::step] + ([pts[-1]] if pts and (len(pts) - 1) % step else [])


def export(con, now_ms):
    con.row_factory = sqlite3.Row
    st = dict(con.execute("select k, v from state").fetchall())
    names = {r["id"]: r["name"] for r in con.execute("select id, name from bots")}
    roster = [dict(r) for r in con.execute("select * from bots where status != 'gone' order by id")]
    curves = {}
    for r in con.execute("select bot, at, eq from equity where bot in (%s) order by at" % (",".join(str(b["id"]) for b in roster) or "0")):
        curves.setdefault(r["bot"], []).append({"t": iso(r["at"]), "v": round(r["eq"], 3)})
    bots = []
    for i, b in enumerate(roster):
        g, pos = json.loads(b["genome"]), json.loads(b["pos"]) if b["pos"] else None
        eq = b["final_eq"] if b["status"] != "alive" else (curves[b["id"]][-1]["v"] if b["id"] in curves else b["cash"])
        genes = ", ".join(f"{k} {v}" for k, v in g.items() if k not in ("family", "coin", "tf", "lev", "dir"))
        par = " × ".join(names.get(p, "?") for p in (b["parent"], b["parent2"]) if p)
        bots.append({"id": b["id"], "name": b["name"], "family": g["family"], "coin": g["coin"], "tf": g["tf"], "lev": g["lev"],
                     "dir": g["dir"], "equity": round(eq, 2), "pnlPct": round((eq / (("base" in b.keys() and b["base"]) or START) - 1) * 100, 1), "trades": b["trades"],
                     "wins": b["wins"], "status": b["status"], "gen": b["gen"], "parent": par, "genes": genes,
                     "open": f"{'long' if pos['side'] > 0 else 'short'} {g['coin']} x{g['lev']} с {iso(pos['at'])[11:16]}" if pos else "",
                     "color": PALETTE[i % len(PALETTE)]})
    holding = {b["id"] for b in roster if json.loads(b["pos"] or "null")}
    # rank as the arena does: return since the last cut, bots with nothing traded or held this period below the rest
    active = {r[0] for r in con.execute("select distinct bot from trades where gen = ?", (int(st.get("gen", 1)),))}
    bots.sort(key=lambda b: (b["status"] != "alive", b["id"] not in active | holding, -b["pnlPct"]))
    for i, b in enumerate(bots):
        b["rank"] = i + 1
    lines = [{"name": b["name"], "color": b["color"], "alive": b["status"] == "alive", "pts": thin(curves.get(b["id"], []))} for b in bots]
    feed = [{"at": iso(r["at"]), "kind": r["kind"], "text": r["text"]}
            for r in con.execute("select at, kind, text from events order by id desc limit ?", (FEED,))]
    graves = []
    for r in con.execute("select * from bots where status = 'gone' order by died_at desc limit ?", (GRAVES,)):
        g = json.loads(r["genome"])
        graves.append({"name": r["name"], "family": g["family"], "coin": g["coin"], "tf": g["tf"], "gen": r["gen"],
                       "born": iso(r["born_at"]), "died": iso(r["died_at"]), "days": round((r["died_at"] - r["born_at"]) / 86_400_000, 1),
                       "equity": round(r["final_eq"] or 0, 2), "cause": r["cause"] or ""})
    q = lambda s, *a: con.execute(s, a).fetchone()[0]
    return {"gen": int(st.get("gen", 1)), "cut": iso(int(st.get("cut", 0))), "updated": iso(now_ms),
            "started": iso(q("select min(born_at) from bots") or 0), "lastCandle": iso(int(st.get("last_ts", 0)) + 60_000),
            "trades24h": q("select count(*) from trades where exit_at > ?", now_ms - 86_400_000),
            "tradesTotal": q("select count(*) from trades"), "alive": sum(b["status"] == "alive" for b in bots),
            "bots": bots, "lines": lines, "feed": feed, "graveyard": graves}


def check():
    con = sqlite3.connect(":memory:")
    con.executescript("""create table bots(id integer primary key, name text, lineage text, parent integer, parent2 integer,
            gen integer, born_at integer, genome text, cash real, pos text, status text, died_at integer, cause text,
            final_eq real, peak real, maxdd real, trades integer, wins integer);
        create table trades(id integer primary key, exit_at integer, bot integer, gen integer);
        create table equity(at integer, bot integer, eq real);
        create table events(id integer primary key, at integer, kind text, bot integer, text text);
        create table state(k text primary key, v text);
        insert into state values ('gen', '2'), ('cut', '1796572800000'), ('last_ts', '1796000000000');
        insert into trades(exit_at, bot, gen) values (1796000000000, 1, 2), (1700000000000, 1, 1);""")
    g = json.dumps({"family": "ema", "coin": "SOL", "tf": "5m", "lev": 3, "dir": "both", "fast": 5, "slow": 20})
    con.executemany("insert into bots values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
        (1, "Хитрый Ёж", "L1", None, None, 1, 1795900000000, g, 20.0, None, "alive", None, None, None, 25, 0.1, 5, 2),
        (2, "Хитрый Ёж II", "L1", 1, None, 2, 1795900000000, g, 30.0, json.dumps({"side": 1, "at": 1796000000000}), "alive", None, None, None, 30, 0, 3, 3),
        (3, "Злой Крот", "L3", None, None, 1, 1795000000000, g, 4.0, None, "dead", 1795990000000, "ликвидация", 4.0, 25, 0.8, 9, 1),
        (5, "Ленивый Кот", "L5", None, None, 1, 1795900000000, g, 25.0, None, "alive", None, None, None, 25, 0, 0, 0),
        (4, "Сонный Сом", "L4", None, None, 1, 1795000000000, g, 10.0, None, "gone", 1795086400000, "отбор: 16 место из 16", 10.0, 25, 0.6, 9, 1)])
    con.executemany("insert into equity values (?,?,?)", [(1795900000000 + i * 600_000, 1, 25 - i * 0.01) for i in range(500)] + [(1795990000000, 2, 31.0)])
    con.execute("insert into events(at, kind, bot, text) values (1795990000000, 'died', 3, 'x')")
    d = export(con, 1796000000000)
    assert [b["name"] for b in d["bots"]] == ["Хитрый Ёж II", "Хитрый Ёж", "Ленивый Кот", "Злой Крот"], d["bots"]  # idle 0% below an active loser
    b0, b1, _, b2 = d["bots"]
    assert (b0["equity"], b0["pnlPct"], b0["parent"], b0["open"][:8], b1["equity"]) == (31.0, 24.0, "Хитрый Ёж", "long SOL", 20.01), d["bots"]
    assert (b2["rank"], b2["equity"], b2["status"]) == (4, 4.0, "dead") and len(d["lines"][1]["pts"]) <= POINTS + 1
    assert d["lines"][1]["pts"][-1]["v"] == 20.01 and d["graveyard"][0]["days"] == 1.0 and d["trades24h"] == 1, d
    assert (d["gen"], d["tradesTotal"], d["alive"], d["feed"][0]["kind"]) == (2, 2, 3, "died")
    print("check ok")


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
        sys.exit()
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT
    db = DB
    if not db.exists():
        sys.exit(f"no {db}")
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        data = export(con, int(time.time() * 1000))
    finally:
        con.close()
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(out, data["tradesTotal"], "trades,", data["alive"], "alive")
