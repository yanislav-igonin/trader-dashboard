"use strict";
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $("#view"), DAY = 864e5, PERIOD = 3 * DAY;
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch {} },
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const ms = iso => Date.parse(iso || "");

// ── numbers and words
const usd = n => "$" + Number(n || 0).toFixed(2);
const sign = (n, d) => { const s = Math.abs(n).toFixed(d); return Number(s) === 0 ? s : (n < 0 ? "-" : "+") + s };
const pct = (n, d = 1) => sign(n || 0, d) + "%";
const tone = (n, d = 1) => { const v = Number((n || 0).toFixed(d)); return v > 0 ? "up" : v < 0 ? "down" : "" };
const price = n => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 4 : 2 });
const one = n => n % 10 === 1 && n % 100 !== 11;
const few = n => n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20);
const bots = n => n + " " + (one(n) ? "бот" : few(n) ? "бота" : "ботов");
const ofBots = n => n + " " + (one(n) ? "бота" : "ботов");
const RU = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const RUL = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = iso => /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(iso || "");
const whenRu = iso => { const m = parts(iso); return m ? `${+m[3]} ${RU[m[2] - 1]}, ${m[4]}` : iso };
const whenEn = iso => { const m = parts(iso); return m ? `${EN[m[2] - 1]} ${+m[3]}, ${m[4]}` : iso };
const isoMin = t => new Date(t).toISOString().slice(0, 16) + "Z";
function left(t) {
  if (!(t > 0)) return "идёт отбор";
  const m = Math.floor(t / 6e4), d = Math.floor(m / 1440);
  return (d ? d + "д " : "") + Math.floor(m % 1440 / 60) + "ч " + m % 60 + "м";
}
function ago(t) {
  const m = Math.max(0, Math.round(t / 6e4));
  return m < 1 ? "только что" : m < 60 ? m + " мин назад" : m < 2880 ? Math.floor(m / 60) + " ч назад" : Math.floor(m / 1440) + " дн. назад";
}

// ── the two arenas
const FAM = { bb: "Боллинджер", roc: "импульс", rsi: "RSI", ema: "EMA", macd: "MACD", vwap: "VWAP", donchian: "Дончиан", donch: "Дончиан", monkey: "мартышка" };
const fam = f => FAM[f] || f;
const isMonkey = b => b.family === "monkey" || b.family === "мартышка";
const KIND = { born: "рождение", died: "смерть", win: "куш", loss: "минус", gen: "поколение", leader: "лидер", fill: "сделка", resolve: "исход", reward: "награда" };
const KTONE = { died: "down", loss: "down", win: "up", leader: "up", reward: "up" };
const GROUPS = [["all", "Все"], ["cuts", "Отборы", "gen born died"], ["deals", "Сделки", "win loss fill resolve"], ["lead", "Лидеры", "leader"], ["rew", "Награды", "reward"]];
const ARENAS = {
  arena: {
    file: "arena.json", title: "Bybit: королевская битва 16 ботов на фьючерсах", dead: "мёртв",
    deals: d => [d.trades24h, d.tradesTotal],
    meta: b => [fam(b.family), `${b.coin} ${b.tf}`, `x${b.lev}`, b.dir, `сделок ${b.trades}`],
    now: b => b.open ? "сейчас " + b.open : "",
    more: b => [["Сделки", `${b.trades}, в плюс ${b.wins}`]],
    grave: g => [fam(g.family), `${g.coin} ${g.tf}`],
    facts: () => [],
    rules: ["16 ботов торгуют фьючерсами Bybit на живых ценах, бумажно: по 25 USDT, плечо до 5x, комиссии и проскальзывание учтены.",
      "У каждого свой геном: стратегия (EMA, RSI, Боллинджер, Дончиан, импульс, MACD, VWAP), монета, таймфрейм, плечо, стопы.",
      "Кто потерял 80%, умирает. Раз в 3 дня 4 худших по доходности за эти 3 дня выбывают, их места занимают мутанты 4 лучших; процент в таблице считается с прошлого отбора, так что все стартуют на равных.",
      "Мартышка входит в сделки наугад: она контрольная, её не отсеивают."],
  },
  pm: {
    file: "pm-arena.json", title: "Polymarket: королевская битва 16 ботов на настоящих стаканах", dead: "банкрот",
    deals: d => [d.fills24h, d.fillsTotal],
    meta: b => [b.family, `сделок ${b.fills}`, ...(b.rewards > 0 ? [`награды ${usd(b.rewards)}`] : [])],
    now: b => b.open || "",
    more: b => [["Награды", usd(b.rewards)]],
    grave: g => [g.family],
    facts: d => [["Рынков в работе", d.markets, ""], ["Награды всего", usd(d.rewards), "оценка"]],
    rules: ["Бумажная торговля, настоящие стаканы.",
      "Денег и кошелька нет: боты читают живые стаканы и сделки Polymarket и торгуют виртуальными 25 USD.",
      "Мейкеры ставят лимитки с двух сторон на рынках с наградами за ликвидность; лимитка встаёт в конец очереди и исполняется, только когда настоящие сделки съели всё, что стояло перед ней. Бондеры покупают почти решённые исходы по <span class='nb'>0.90-0.99</span>, neg-risk сканеры ищут корзины дешевле 1 после комиссий.",
      "Награды считаются по официальной формуле, выплата раз в сутки от 1 USD.",
      "Кто упал до 5 USD, банкрот. Раз в 3 дня 4 худших по доходности за эти 3 дня выбывают, их места занимают мутанты 4 лучших; процент в таблице считается с прошлого отбора, так что все стартуют на равных.",
      "Мартышка покупает наугад, она контрольная."],
  },
};
const FILES = { arena: "arena.json", pm: "pm-arena.json", bots: "bots.json", agent: "data.json" };
const PANES = ["table", "events", "graves", "rules"];

// ── state and address: #arena/events, #arena/table?bot=..., #bots/ema
const S = { tab: "pm", pane: "table", sub: "", open: "", sel: "", view: "now", filter: "all", shown: 40, gsort: "last", feed: "all" };
const data = {}, failed = {}, seen = {};
const wide = matchMedia("(min-width:1000px)");
const first = () => wide.matches && ARENAS[S.tab] ? 16 : 40; // beside the table the feed starts short

function parse() {
  const [path, q] = location.hash.slice(1).split("?"), [tab, sub] = path.split("/").map(x => { try { return decodeURIComponent(x) } catch { return "" } });
  const was = S.tab;
  S.tab = FILES[tab] ? tab : FILES[store.get("walt.tab")] ? store.get("walt.tab") : "pm";
  S.pane = ARENAS[S.tab] && PANES.includes(sub) ? sub : "table";
  S.sub = S.tab === "bots" ? sub || "" : "";
  S.open = new URLSearchParams(q || "").get("bot") || "";
  S.sel = S.open || (was === S.tab ? S.sel : "");
  if (was !== S.tab) { S.filter = "all"; S.shown = first(); S.feed = "all" }
}
const address = () => "#" + S.tab + (ARENAS[S.tab] ? (S.pane === "table" ? "" : "/" + S.pane) + (S.open ? "?bot=" + encodeURIComponent(S.open) : "") : S.sub ? "/" + encodeURIComponent(S.sub) : "");
function go(patch, push = true) {
  Object.assign(S, patch);
  history[push ? "pushState" : "replaceState"](null, "", address());
}

// ── data
async function load(tab, quiet) {
  try {
    const r = await fetch(FILES[tab], { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    data[tab] = await r.json(); failed[tab] = false;
  } catch { failed[tab] = !data[tab] }
  loadedAt[tab] = Date.now();
  if (S.tab === tab) render(quiet);
}
const loadedAt = {};
const want = tab => { if (!data[tab]) load(tab) };

// ── who is out next. The worst four leave; the monkey is the control and stays.
function standing(d) {
  const all = d.bots || [], smart = all.filter(b => !isMonkey(b)), key = b => (b.pnlPct || 0).toFixed(1).replace("-0.0", "0.0");
  const doomed = smart.slice(-4), edge = doomed[0], safe = smart[smart.length - 5];
  const tie = edge && safe && edge.status === "alive" && key(edge) === key(safe) ? smart.filter(b => b.status === "alive" && key(b) === key(edge)) : [];
  const lead = all[0], top = lead ? all.filter(b => b.status === "alive" && key(b) === key(lead)) : [];
  return { all, smart, doomed: new Set(doomed.map(b => b.name)), list: doomed, tie, edge, lead, top, monkey: all.find(isMonkey) };
}

// ── colours: the bot's own colour, pushed until it can be seen on this background
const dark = () => document.documentElement.dataset.theme === "dark";
const lum = c => { const f = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] };
const inkCache = {};
function ink(hex) {
  const k = hex + dark(); if (inkCache[k]) return inkCache[k];
  let c = (/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#888888").slice(1).match(/../g).map(x => parseInt(x, 16));
  const bg = lum(dark() ? [22, 27, 34] : [246, 248, 250]), to = dark() ? 255 : 0;
  for (let i = 0; i < 20; i++) {
    const l = lum(c), r = (Math.max(l, bg) + .05) / (Math.min(l, bg) + .05);
    if (r >= 3) break;
    c = c.map(v => Math.round(v + (to - v) * .09));
  }
  return inkCache[k] = `rgb(${c})`;
}
const mark = b => isMonkey(b)
  ? `<circle class="dot" cx="-6.500" cy="-1" r="3.600"/><circle class="dot" cx="6.500" cy="-1" r="3.600"/><circle class="dot" r="6.800"/><ellipse class="in" cy="1.200" rx="4.600" ry="3.900"/><circle class="dot" cx="-1.800" cy=".4" r="1.100"/><circle class="dot" cx="1.800" cy=".4" r="1.100"/><path d="M-1.600 3h3.200" stroke="var(--c)" stroke-width="1"/>`
  : `<circle class="dot" r="6"/>`;
const chip = b => `<svg class="chip" viewBox="-10.500 -10.500 21 21" style="--c:${ink(b.color)}" aria-hidden="true">${mark(b)}</svg>`;

// ── arena page
function arena(tab) {
  const A = ARENAS[tab], d = data[tab], st = standing(d);
  const [dn, dt] = A.deals(d), avg = st.smart.length ? st.smart.reduce((s, b) => s + b.pnlPct, 0) / st.smart.length : 0;
  const m = st.monkey, over = st.smart.filter(b => b.pnlPct > (m ? m.pnlPct : 0)).length;
  const facts = [["Сделок за 24ч", dn ?? 0, "всего " + (dt ?? 0)],
    ["Арена за период", pct(avg, 2), `в плюсе ${st.smart.filter(b => b.pnlPct > 0).length} из ${st.smart.length}`, tone(avg, 2)],
    ["Мартышка", m ? pct(m.pnlPct) : "нет", `умных выше неё: ${over} из ${st.smart.length}`, m ? tone(m.pnlPct) : ""], ...A.facts(d)];
  const fresh = newCount(tab, d);
  view.innerHTML = `<div class="arena">
  <div class="head"><h1>${esc(A.title)}</h1><p class="gen">Поколение ${esc(d.gen ?? 1)}</p><p class="left" id="left"></p>
    <p class="fresh" id="fresh"></p><p class="cutat" id="cutat"></p></div>
  <section class="fig" aria-label="Положение ботов">
    <div class="views">${[["now", "Кто где"], ["cut", "С отбора"], ["all", "Вся история"]].map(([k, t]) => `<button type="button" data-view="${k}" aria-pressed="${S.view === k}">${t}</button>`).join("")}</div>
    <button type="button" class="read" id="read"></button>
    <div class="plot" id="plot" tabindex="0" role="slider" aria-label="Выбрать бота" aria-valuemin="1" aria-valuemax="${st.all.length}"></div>
  </section>
  <div class="side">
    <section class="doom"${st.list.length ? "" : " hidden"}><h2>На вылет</h2><ol>${st.list.map(b => `<li><button type="button" data-bot="${esc(b.name)}">${chip(b)}<span>${esc(b.name)}</span><span class="pct ${tone(b.pnlPct)}">${pct(b.pnlPct)}</span></button></li>`).join("")}</ol>
    ${st.tie.length ? `<p>У ${ofBots(st.tie.length)} сейчас поровну, по ${pct(st.edge.pnlPct)}. Кто из них вылетит, ещё не решено.</p>` : ""}</section>
    <dl class="facts">${facts.map(([t, v, n, c]) => `<div><dt>${t}</dt><dd class="${c || ""}">${esc(v)}${n ? `<small>${esc(n)}</small>` : ""}</dd></div>`).join("")}</dl>
  </div>
  <div class="seg" role="tablist" aria-label="Подробности">
    <button role="tab" data-pane="table">Таблица</button><button role="tab" data-pane="events">События${fresh ? ` <i aria-label="новых ${fresh}">${fresh > 99 ? "99+" : "+" + fresh}</i>` : ""}</button>
    <button role="tab" data-pane="graves">Кладбище</button><button role="tab" data-pane="rules">Правила</button></div>
  <section class="pane" data-p="table" aria-label="Таблица">${table(A, d, st)}</section>
  <section class="pane" data-p="events" aria-label="События"></section>
  <section class="pane" data-p="graves" aria-label="Кладбище"></section>
  <section class="pane" data-p="rules" aria-label="Правила"><div class="rules">${A.rules.map(p => `<p>${p}</p>`).join("")}<p class="muted">Отбор раз в 3 дня, в 20:00 по Дубаю. Арена работает с ${esc(whenRu(d.started))} UTC. Данные на ${esc(whenRu(d.updated))} UTC, сервер обновляет их каждые 10 минут.</p></div></section>
  </div>`;
  panes(); tick(); figure(true);
}

function table(A, d, st) {
  if (!st.all.length) return `<p class="msg">Ботов пока нет.</p>`;
  let cut = false;
  return st.all.map(b => {
    const dz = st.doomed.has(b.name), dead = b.status !== "alive", now = A.now(b);
    let line = "";
    if (dz && !cut) { cut = true; line = `<p class="cutline">На вылет <span>${st.list.length} худших за эти 3 дня</span></p>` }
    return `${line}<details class="row${dz ? " dz" : ""}${dead ? " gone" : ""}" name="bot" data-name="${esc(b.name)}"${S.open === b.name ? " open" : ""}>
    <summary><span class="rk">${b.rank}</span>${chip(b)}<span class="who"><span class="nm">${esc(b.name)}${dead ? ` <em>(${A.dead})</em>` : isMonkey(b) ? " <em>не отсеивают</em>" : ""}</span><span class="mt">${A.meta(b).map(x => `<span class="nb">${esc(x)}</span>`).join(" · ")}</span></span>
    ${now ? `<span class="now">${esc(now)}</span>` : ""}<span class="eq"><b class="${tone(b.pnlPct)}">${pct(b.pnlPct)}</b><span>${usd(b.equity)}</span></span></summary>
    <div class="more-in">${S.open === b.name ? detail(A, d, b) : ""}</div></details>`;
  }).join("");
}
function detail(A, d, b) {
  const has = n => (d.bots || []).some(x => x.name === n);
  const genes = (b.genes || "").split(", ").filter(Boolean).map(g => { const i = g.indexOf(" "); return `<span class="nb">${esc(g.slice(0, i))} <b>${esc(g.slice(i + 1))}</b></span>` }).join("");
  const mine = (d.feed || []).filter(e => named(e.text, b.name)).slice(0, 4);
  return `<dl><div><dt>Геном</dt><dd class="genes">${genes || "нет"}</dd></div>
    <div><dt>Порода</dt><dd>${b.parent ? `потомок ${b.parent.split(" × ").map(p => has(p) ? `<button type="button" class="linkish" data-bot="${esc(p)}">${esc(p)}</button>` : esc(p)).join(" × ")}, ` : ""}поколение ${esc(b.gen)}</dd></div>
    ${A.more(b).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join("")}
    ${mine.length ? `<div><dt>Последние события</dt><dd>${mine.map(e => `<div class="ev"><p><span class="muted">${esc(whenRu(e.at))}</span> ${bold(e.text, [b.name])}</p></div>`).join("")}</dd></div>` : ""}</dl>`;
}
const reName = n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![IVXLC])(?! [IVXLC])";
const named = (t, n) => t.includes(n) && new RegExp(reName(n)).test(t);
let nameKey = "", nameRe = null;
function bold(text, names) {
  const k = names.join("|");
  if (k !== nameKey) { nameKey = k; nameRe = names.length ? new RegExp("(" + [...names].sort((a, b) => b.length - a.length).map(reName).join("|") + ")") : null }
  if (!nameRe) return esc(text);
  return esc(text).replace(nameRe, "<b>$1</b>");
}

// ── events: by day, filtered, with a line where the last visit ended
const seenKey = tab => "walt.seen." + tab;
function newCount(tab, d) {
  if (!(tab in seen)) seen[tab] = store.get(seenKey(tab)) || "";
  return seen[tab] ? (d.feed || []).filter(e => e.at > seen[tab]).length : 0;
}
function events(tab, d) {
  const feed = d.feed || [];
  if (feed[0]) store.set(seenKey(tab), feed.reduce((m, e) => e.at > m ? e.at : m, ""));
  if (!feed.length) return `<p class="msg">Событий пока нет.</p>`;
  const kinds = Object.fromEntries(GROUPS.map(g => [g[0], g[2] ? g[2].split(" ") : null]));
  const pick = k => kinds[k] ? feed.filter(e => kinds[k].includes(e.kind)) : feed;
  const list = pick(S.filter), names = [...(d.bots || []), ...(d.graveyard || [])].map(b => b.name);
  let day = "", past = false, out = "";
  list.slice(0, S.shown).forEach((e, i) => {
    const m = parts(e.at) || [], dd = m[1] + m[2] + m[3];
    if (seen[tab] && !past && e.at <= seen[tab]) { past = true; if (i) out += `<p class="seen">Выше новое с прошлого захода</p>` }
    if (dd !== day) { day = dd; out += `<h3 class="day">${m[3] ? +m[3] + " " + RUL[m[2] - 1] : ""} <span>UTC</span></h3>` }
    out += `<div class="ev ${e.kind === "gen" ? "big-ev" : ""}"><time datetime="${esc(e.at)}">${esc(m[4] || "")}</time><p><span class="k ${KTONE[e.kind] || ""}">${esc(KIND[e.kind] || e.kind)}</span> ${e.kind === "gen" ? esc(e.text) : bold(e.text, names)}</p></div>`;
  });
  return `<div class="chips" role="group" aria-label="Какие события">${GROUPS.map(([k, t]) => [k, t, pick(k).length]).filter(x => x[2]).map(([k, t, n]) => `<button type="button" data-filter="${k}" aria-pressed="${S.filter === k}">${t} <span class="muted">${n}</span></button>`).join("")}</div>${out}${list.length > S.shown ? `<button type="button" class="more" data-more>Показать ещё ${Math.min(40, list.length - S.shown)}</button>` : ""}`;
}
function graves(A, d) {
  const g = [...(d.graveyard || [])];
  if (!g.length) return `<p class="msg">Пока пусто. Первые выбывшие появятся после отбора.</p>`;
  if (S.gsort === "days") g.sort((a, b) => b.days - a.days);
  if (S.gsort === "rich") g.sort((a, b) => b.equity - a.equity);
  return `<div class="chips" role="group" aria-label="Порядок">${[["last", "Свежие"], ["days", "Долгожители"], ["rich", "Богатые"]].map(([k, t]) => `<button type="button" data-gsort="${k}" aria-pressed="${S.gsort === k}">${t}</button>`).join("")}</div>` +
    g.map(b => `<div class="grave"><div><span class="nm">${esc(b.name)}</span><span class="mt">${[...A.grave(b), "поколение " + b.gen, `прожил ${b.days} дн.`, b.cause].map(esc).join(" · ")}</span></div><span class="pct ${b.equity < 24.995 ? "down" : b.equity > 25.005 ? "up" : ""}">${usd(b.equity)}</span></div>`).join("");
}
function panes() {
  const d = data[S.tab], A = ARENAS[S.tab]; if (!A || !d) return;
  const side = wide.matches && S.pane === "table" ? "events" : S.pane;
  $$(".pane", view).forEach(p => {
    const k = p.dataset.p, on = k === side || (k === "table" && wide.matches);
    p.hidden = !on;
    if (on && k === "events") p.innerHTML = events(S.tab, d);
    if (on && k === "graves") p.innerHTML = graves(A, d);
  });
  $$(".seg [data-pane]", view).forEach(b => { const on = b.dataset.pane === side; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1 });
}

// ── the figure: sixteen marks that stand by place, or ride at the end of their lines
const NS = "http://www.w3.org/2000/svg";
let fig = null;
function figure(fresh) {
  const box = $("#plot"); if (!box) return;
  const d = data[S.tab], st = standing(d), W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  if (fresh || !$("svg", box)) {
    box.innerHTML = `<svg aria-hidden="true"><defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v7" stroke="var(--hatch)" stroke-width="2.500"/></pattern></defs><g class="under"></g><g class="lines"></g>${st.all.map(b => `<g class="mk" data-n="${esc(b.name)}" style="--c:${ink(b.color)}"><rect class="stem" x="-2" width="4" height="1"/><circle class="halo" r="10.500"/>${mark(b)}</g>`).join("")}<g class="over"></g></svg>`;
  }
  const svg = $("svg", box); svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const under = $(".under", svg), lines = $(".lines", svg), over = $(".over", svg);
  const paths = S.view !== "now", pos = {}, L = 6, R = W - 6;
  const sel = S.sel && st.all.some(b => b.name === S.sel) ? S.sel : "", auto = !sel && st.lead && st.top.length === 1 ? st.lead.name : "", on = sel || auto;
  let u = "", o = "", ln = "", curves = [];
  if (!paths) {
    const n = st.all.length, cw = (R - L) / Math.max(1, n), top = 54, bot = H - 52;
    const hi = Math.max(0, ...st.all.map(b => b.pnlPct)), lo = Math.min(0, ...st.all.map(b => b.pnlPct)), span = Math.max(hi - lo, 4);
    const mid = hi - lo < 4 ? (hi + lo) / 2 + 2 : hi, Y = v => top + (mid - v) / span * (bot - top), X = i => L + cw * (i + .5);
    let run = null, runs = [];
    st.all.forEach((b, i) => {
      if (st.doomed.has(b.name)) { if (run && run[1] === i - 1) run[1] = i; else runs.push(run = [i, i]) }
      pos[b.name] = [X(i), Y(b.pnlPct || 0), Y(0)];
      o += `<text class="rankt${b.name === on ? " on" : ""}" x="${X(i)}" y="${H - 5}" text-anchor="middle">${b.rank}</text>`;
    });
    runs.forEach(([a, b]) => u += `<rect x="${L + cw * a}" y="22" width="${cw * (b - a + 1)}" height="${H - 42}" fill="url(#hatch)"/>`);
    if (runs[0]) { const a = L + cw * runs[0][0], z = L + cw * (runs[runs.length - 1][1] + 1); u += `<path d="M${a} 22V${H - 20}" stroke="var(--text)" stroke-width="2"/>`; o += `<text class="zonet" x="${(a + z) / 2}" y="14" text-anchor="middle">на вылет</text>` }
    u += `<path class="axis" d="M${L} ${Y(0)}H${R}"/>`;
    // the first four breed, once they have actually earned something
    const breed = st.smart.filter(b => !st.doomed.has(b.name)).slice(0, 4);
    if (breed.length === 4 && breed[3].pnlPct > 0) { const xs = breed.map(b => pos[b.name][0]); u += `<path d="M${xs[0] - cw / 2 + 2} 26v-4H${xs[3] + cw / 2 - 2}v4" fill="none" stroke="var(--muted)"/>`; o += `<text x="${xs[0] - cw / 2 + 2}" y="14">дадут мутантов</text>` }
    const lab = (b, below) => { const [x, y] = pos[b.name]; o += `<text class="val" x="${Math.max(pct(b.pnlPct).length * 4, Math.min(W - pct(b.pnlPct).length * 4, x))}" y="${below ? y + 25 : y - 13}" text-anchor="middle">${pct(b.pnlPct)}</text>` };
    const ls = st.all[st.all.length - 1], worst = st.all.reduce((m, b) => b.pnlPct < m.pnlPct ? b : m, ls || {});
    if (st.lead && tone(st.lead.pnlPct) === "up") lab(st.lead, false);
    if (worst && worst.name && tone(worst.pnlPct) === "down") lab(worst, true);
    if (st.lead && !tone(st.lead.pnlPct)) o += `<text x="${L + 2}" y="${Y(0) - 14}">0.0%</text>`;
  } else {
    const cut = ms(d.cut), since = S.view === "cut", now = ms(d.updated), a = since ? cut - PERIOD : 0;
    const by = Object.fromEntries((d.lines || []).map(l => [l.name, l]));
    st.all.forEach(b => {
      const l = by[b.name]; if (!l) return;
      const base = since ? b.equity / (1 + (b.pnlPct || 0) / 100) || 25 : 0;
      let pts = l.pts.map(p => [ms(p.t), since ? (p.v / base - 1) * 100 : p.v]);
      if (since) pts = [[a, 0], ...pts.filter(p => p[0] > a)];
      if (pts.length > 1) curves.push({ b, pts });
    });
    if (!curves.length) o = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Первые точки появятся через 10-20 минут</text>`;
    else {
      const all = curves.flatMap(c => c.pts), t0 = since ? a : Math.min(...all.map(p => p[0])), t1 = since ? Math.max(cut, now) : Math.max(...all.map(p => p[0]));
      const zero = since ? 0 : 25, vs = all.map(p => p[1]).concat(zero);
      let hi = Math.max(...vs), lo = Math.min(...vs); if (since && hi - lo < 4) { hi += 2; lo -= 2 }
      const x0 = 40, x1 = since ? R - 2 : R - 12, top = since ? 20 : 32, bot = H - 26;
      const X = t => x0 + (t - t0) / Math.max(1, t1 - t0) * (x1 - x0), Y = v => top + (hi - v) / Math.max(.01, hi - lo) * (bot - top);
      const f = v => since ? pct(v, 0) : "$" + Math.round(v);
      for (let k = 0, t = cut; k < 200 && t > t0 - PERIOD; k++, t -= PERIOD) { // every cut, with the generation it opened
        if (since) break;
        const from = Math.max(t - PERIOD, t0), g = d.gen - k;
        if (t - PERIOD > t0) u += `<path class="axis" d="M${X(t - PERIOD)} ${top - 14}V${bot + 4}"/>`;
        const to = Math.min(t, t1); if (g > 0 && X(to) - X(from) > 15) o += `<text x="${(X(from) + X(to)) / 2}" y="12" text-anchor="middle">${g}</text>`;
      }
      if (!since) o += `<text x="0" y="12">покол.</text>`;
      const lev = [[hi, 0], [zero, "zero"], [lo, 0]]; if (!since && 5 > lo) lev.push([5, "deadl"]);
      let used = [];
      [lev[1], ...lev.slice(3), lev[0], lev[2]].forEach(([v, c]) => {
        if (used.some(y => Math.abs(y - Y(v)) < 14)) return; used.push(Y(v));
        if (c) u += `<path class="${c}" d="M${x0} ${Y(v)}H${x1}"/>`;
        o += `<text x="${x0 - 6}" y="${Y(v) + 4}" text-anchor="end">${f(v)}</text>`;
      });
      if (since) {
        u += `<path class="fin" d="M${x1} ${top - 6}V${bot + 4}"/>`;
        o += `<text class="fint" x="${R}" y="${H - 6}" text-anchor="end">отбор ${esc(whenRu(d.cut).split(",")[0])}</text>`;
      } else o += `<text x="${R}" y="${H - 6}" text-anchor="end">${esc(whenRu(isoMin(t1)))}</text>`;
      o += `<text x="${x0}" y="${H - 6}">${esc(whenRu(isoMin(t0)))}</text>`;
      curves.forEach(c => {
        c.xy = c.pts.map(p => [X(p[0]), Y(p[1])]);
        const e = c.xy[c.xy.length - 1]; pos[c.b.name] = [e[0], e[1], e[1]];
      });
      const order = curves.filter(c => c.b.name !== on).reverse().concat(curves.filter(c => c.b.name === on));
      ln = order.map(c => `<path class="ln${c.b.name === on ? " on" : ""}" style="--c:${ink(c.b.color)}" d="M${c.xy.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L")}"/>`).join("");
    }
  }
  box.className = "plot" + (paths ? " paths" : "") + (sel ? " focus" : "");
  under.innerHTML = u; over.innerHTML = o; lines.innerHTML = ln;
  $$(".mk", svg).forEach(g => {
    const p = pos[g.dataset.n]; g.style.opacity = p ? "" : 0; if (!p) return;
    g.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
    $(".stem", g).style.transform = `scaleY(${(p[2] - p[1]).toFixed(1)})`;
    g.classList.toggle("on", g.dataset.n === on);
  });
  const top = $$(".mk", svg).find(g => g.dataset.n === on); if (top && paths) svg.insertBefore(top, over);
  fig = { st, pos, curves, W };
  readout(st, sel);
  const cur = st.all.find(b => b.name === on) || st.all[0];
  if (cur) { box.setAttribute("aria-valuenow", cur.rank); box.setAttribute("aria-valuetext", `${cur.rank} место, ${cur.name}, ${pct(cur.pnlPct)}, ${usd(cur.equity)}`) }
}
function readout(st, sel) {
  const el = $("#read"), b = sel ? st.all.find(x => x.name === sel) : st.lead; if (!b) { el.innerHTML = ""; return }
  if (!sel && st.top.length > 1) {
    const zero = !tone(b.pnlPct);
    el.dataset.bot = "";
    el.innerHTML = `<span><small>${zero ? "С прошлого отбора" : "Первое место делят"}</small><strong>${zero ? "Никто не ведёт" : bots(st.top.length)}</strong></span><span class="n"><small>у ${ofBots(st.top.length)}</small><strong class="${tone(b.pnlPct)}">${pct(b.pnlPct)}</strong></span>`;
    return;
  }
  el.dataset.bot = b.name;
  const role = !sel ? "Ведёт" : `${b.rank} место` + (b.status !== "alive" ? ", " + ARENAS[S.tab].dead : st.doomed.has(b.name) ? ", на вылет" : isMonkey(b) ? ", не отсеивают" : "");
  el.innerHTML = `<span><small>${role}</small><strong>${esc(b.name)}</strong></span><span class="n"><small>${usd(b.equity)}</small><strong class="${tone(b.pnlPct)}">${pct(b.pnlPct)}</strong></span>`;
}
function pickAt(e) {
  if (!fig) return;
  const r = $("#plot").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, dist = 1e9;
  if (S.view === "now") for (const b of fig.st.all) { const q = Math.abs(fig.pos[b.name][0] - x); if (q < dist) { dist = q; best = b.name } }
  else for (const c of fig.curves) {
    let i = c.xy.findIndex(p => p[0] >= x); if (i < 0) i = c.xy.length - 1;
    const p = c.xy[i], o = c.xy[Math.max(0, i - 1)], k = p[0] > o[0] ? Math.min(1, Math.max(0, (x - o[0]) / (p[0] - o[0]))) : 1;
    const q = Math.abs(o[1] + (p[1] - o[1]) * k - y) + (x < c.xy[0][0] - 8 ? 200 : 0);
    if (q < dist) { dist = q; best = c.b.name }
  }
  if (best && best !== S.sel) { S.sel = best; figure() }
}
function openBot(name, scroll) {
  const on = () => $$(".row", view).find(r => r.dataset.name === name);
  if (!on()) return;
  go({ open: name, sel: name, pane: wide.matches ? S.pane : "table" }); panes();
  const row = on(); fill(row); row.open = true; figure();
  if (scroll) row.scrollIntoView({ block: "center" });
  $("summary", row).focus({ preventScroll: true });
}
function fill(row) {
  const d = data[S.tab], b = d.bots.find(x => x.name === row.dataset.name), box = $(".more-in", row);
  if (b && !box.firstChild) box.innerHTML = detail(ARENAS[S.tab], d, b);
}

function tick() {
  const d = data[S.tab]; if (!ARENAS[S.tab] || !d || !$("#left")) return;
  const now = Date.now(), old = now - ms(d.updated), stale = old > 30 * 6e4;
  $("#left").textContent = !d.cut ? "" : left(ms(d.cut) - now);
  const m = ms(d.cut) ? parts(new Date(ms(d.cut) + 4 * 36e5).toISOString()) : null;
  $("#cutat").textContent = ms(d.cut) > now && m ? `до отбора ${+m[3]} ${RU[m[2] - 1]}, ${m[4]} Дубай` : "";
  const f = $("#fresh"); f.classList.toggle("stale", stale);
  f.textContent = !d.updated ? "" : stale ? `Данные отстали: ${whenRu(d.updated)} UTC` : `Данные ${ago(old)}`;
  f.title = `Данные на ${whenRu(d.updated)} UTC`;
}

// ── the archive: rule bots and the $50 agent
function curve(pts, start, kill, marks) {
  if (!pts || pts.length < 2) return "";
  return `<div class="eqc" data-curve role="img" aria-label="Equity over time, from ${usd(pts[0].v)} to ${usd(pts[pts.length - 1].v)}"></div>`;
}
function drawCurve(pts, start, kill, marks) {
  const box = $("[data-curve]", view); if (!box) return;
  const W = box.clientWidth, H = box.clientHeight, x0 = 36, x1 = W - 8, top = 22, bot = H - 24;
  const t0 = ms(pts[0].t), t1 = ms(pts[pts.length - 1].t), vs = pts.map(p => p.v).concat(start, kill ?? start);
  const hi = Math.max(...vs) + .3, lo = Math.min(...vs) - .3, X = t => x0 + (t - t0) / Math.max(1, t1 - t0) * (x1 - x0), Y = v => top + (hi - v) / (hi - lo) * (bot - top);
  let s = "", used = [];
  const lev = (v, c, t) => { s += c ? `<path class="${c}" d="M${x0} ${Y(v)}H${x1}"/>` : ""; if (!used.some(y => Math.abs(y - Y(v)) < 14)) { used.push(Y(v)); s += `<text class="${c === "kl" ? "klt" : ""}" x="${x0 - 6}" y="${Y(v) + 4}" text-anchor="end">${t}</text>` } };
  lev(start, "z", "$" + start); if (kill != null) lev(kill, "kl", "$" + kill);
  const mx = Math.max(...pts.map(p => p.v)), mn = Math.min(...pts.map(p => p.v)); lev(mx, "", mx.toFixed(1)); lev(mn, "", mn.toFixed(1));
  // rule changes; labels closer than their width are joined into one, "v6-8"
  let gr = [];
  [...(marks || [])].sort((a, b) => ms(a.at) - ms(b.at)).forEach(c => {
    const t = ms(c.at); if (t < t0 || t > t1) return; const x = X(t); s += `<path class="g" d="M${x} ${top - 4}V${bot}"/>`;
    const g = gr[gr.length - 1]; if (g && x - g.end < 24) { g.b = c.version; g.end = x } else gr.push({ a: c.version, b: c.version, x, end: x });
  });
  gr.forEach(g => { const r = g.x > x1 - 24; s += `<text x="${r ? x1 : g.x}" y="12" text-anchor="${r ? "end" : "start"}">v${g.a}${g.b !== g.a ? "-" + g.b : ""}</text>` });
  const l = pts[pts.length - 1];
  s += `<path class="crv" d="M${pts.map(p => X(ms(p.t)).toFixed(1) + " " + Y(p.v).toFixed(1)).join("L")}"/><circle class="now" cx="${X(t1)}" cy="${Y(l.v)}" r="4"/><text x="${x0}" y="${H - 5}">${whenEn(pts[0].t)}</text><text x="${x1}" y="${H - 5}" text-anchor="end">${whenEn(l.t)}</text>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}</svg>`;
}
const bet = t => t.kind === "casino" ? (t.thesis ? `<p>Bet: ${esc(t.thesis)}</p>` : "") + (t.invalidation ? `<p class="muted">Wrong if: ${esc(t.invalidation)}</p>` : "") : "";
const count = (n, w, many) => `${n} ${n === 1 ? w : many}`;
function archFeed(feed, row, title) {
  const pick = k => k === "all" ? feed : feed.filter(x => x.type === k), list = pick(S.feed);
  return `<section class="feed"><h2>${title}</h2><div class="chips" role="group" aria-label="Filter">${[["all", "All"], ["change", "Rule changes"], ["trade", "Trades"]].map(([k, t]) => `<button type="button" data-feed="${k}" aria-pressed="${S.feed === k}">${t} <span class="muted">${pick(k).length}</span></button>`).join("")}</div>
  ${list.slice(0, S.shown).map(x => x.type === "change" ? `<article class="chg"><h3><span>v${x.version}</span> ${esc(x.title)}</h3><p class="what">${esc(x.what)}</p><p class="muted">Changed ${esc(whenEn(x.at))} UTC. ${x.trades ? `<b class="${tone(x.pnl, 2)}">${count(x.trades, "trade", "trades")}, ${count(x.wins || 0, "win", "wins")}, ${sign(x.pnl, 2)}</b>` : "No trades under it"}</p></article>` : row(x)).join("") || `<p class="msg">Nothing here.</p>`}
  ${list.length > S.shown ? `<button type="button" class="more" data-more>Show ${Math.min(40, list.length - S.shown)} more</button>` : ""}</section>`;
}
const tile = ([t, v, n, c]) => `<div><dt>${t}</dt><dd class="${c || ""}">${esc(v)}<small>${esc(n)}</small></dd></div>`;
function botsPage() {
  const d = data.bots, list = d.bots || [], b = list.find(x => short(x.name) === S.sub) || list[0];
  if (!b) { view.innerHTML = `<p class="msg">${esc(d.retired || "No bots")}</p>`; return }
  view.innerHTML = `<div class="arch"><h1 class="epi">${esc(d.retired)}</h1>
  <div class="seg" role="tablist" aria-label="Bots">${list.map(x => `<button role="tab" data-sub="${esc(short(x.name))}" aria-selected="${x === b}" tabindex="${x === b ? 0 : -1}">${esc(short(x.name))}<small class="${tone(x.pnl, 2)}">${sign(x.pnl, 2)}</small></button>`).join("")}</div>
  <section class="sum"><div class="ttl"><h2>${esc(b.name)}</h2><span class="tag">${esc(b.mode)}</span>${b.version ? `<span class="tag">v${b.version}</span>` : ""}</div>
    <p>${esc(b.exchange)}. ${esc(b.strategy)}</p>${b.status ? `<p class="muted">${esc(b.status)}</p>` : ""}
    <dl class="facts">${[["Balance", usd(b.balance), "start " + usd(b.start)], ["PnL", sign(b.pnl, 2), "net of fees", tone(b.pnl, 2)], ["Trades", b.trades, b.wins + " wins"], ["Win rate", b.trades ? b.winRate + "%" : "none", b.trades ? (b.open || []).length + " open now" : "no trades"]].map(tile).join("")}</dl>
    <div><h3 class="day">Balance over time</h3>${curve(b.curve) || `<p class="muted">No closed trades</p>`}</div>
    <div><h3 class="day">Open positions</h3>${(b.open || []).map(p => `<div class="pos"><b>${esc(p.pair)} ${esc(p.side)}</b> <span class="muted">entry ${price(p.entry)}, ${usd(p.stake)}, ${whenEn(p.at)}</span></div>`).join("") || `<p class="muted">No open positions</p>`}</div></section>
  ${archFeed(b.feed || [], t => `<div class="tr"><div><b>${esc(t.coin)} ${esc(t.side)}</b><p class="muted">${whenEn(t.at)} UTC, ${esc(t.why)}, ${price(t.entry)} → ${price(t.exit)}</p></div><span class="pct ${tone(t.pnl, 2)}">${sign(t.pnl, 2)}</span></div>`, b.shown < b.trades ? `Latest ${b.shown} of ${b.trades} trades` : "Trades and behaviour changes")}</div>`;
  if ((b.curve || []).length > 1) drawCurve(b.curve, b.start, null, (b.feed || []).filter(x => x.type === "change"));
  clamp();
}
const short = n => n.replace("bybit-", "");
function agentPage() {
  const d = data.agent, eq = d.equity || [], tr = d.trades || [], start = d.startEquity ?? 50, now = eq.length ? eq[eq.length - 1].v : start, delta = now - start, over = d.status === "STOPPED" || d.status === "KILLED";
  const sum = tr.reduce((s, t) => s + t.pnl, 0), P = d.prices || {};
  view.innerHTML = `<div class="arch">${over ? `<p class="epi">Выбыл. Агент остановлен 30.11 по решению Яна, последние три позиции закрыты вручную по его просьбе.</p>` : ""}
  <section class="sum"><div class="ttl"><h1>AI Trader: $50 experiment</h1><span class="tag ${over ? "down" : ""}">${esc(d.status)}</span></div>
    <div><p class="big">${usd(now)}</p><p class="${tone(delta, 2)}"><b>${sign(delta, 2)} (${pct(delta / start * 100, 2)}) vs ${usd(start)} start</b></p><p class="muted">Last check ${esc(whenEn(d.lastCheck))} UTC</p></div>
    <p>An AI agent trades crypto perpetuals with $50 on its own: a daily trend on BTC, ETH and the month's top-6 altcoins (all trend positions together risk at most 7.5%), plus one AI-picked casino bet a week, checking the market every 4 hours. Warns at $35, stops for good at $20.</p>
    <div><h2 class="day">Equity over time</h2>${curve(eq) || `<p class="muted">No points yet</p>`}</div>
    <dl class="facts">${[["Trades", tr.length, `${tr.filter(t => t.pnl > 0).length} wins / ${tr.filter(t => t.pnl < 0).length} losses`], ["Sum PnL", sign(sum, 2), "all closed trades, net of fees", tone(sum, 2)], ["BTC", price(P.BTC), "last price"], ["ETH", price(P.ETH), "last price"]].map(tile).join("")}</dl>
    <div><h2 class="day">${over ? "Positions at the last check" : "Open positions"}</h2>${(d.positions || []).map(p => `<div class="pos"><b>${esc(p.coin)} ${esc(p.side)}</b> <span class="tag">${esc(p.kind)}</span><p class="muted">entry ${p.entry == null ? "?" : price(p.entry)}, stop ${p.sl == null ? "none" : price(p.sl)}${p.tp == null ? "" : ", take profit " + price(p.tp)}</p>${bet(p)}</div>`).join("") || `<p class="muted">No open positions</p>`}</div></section>
  ${archFeed(d.feed || [], t => `<div class="tr"><div><b>${esc(t.coin)} ${esc(t.side)}</b>${t.kind === "casino" ? ` <span class="tag">casino</span>` : ""}<p class="muted">${whenEn(t.at)} UTC, ${esc(t.why)}</p>${bet(t)}</div><span class="pct ${tone(t.pnl, 2)}">${sign(t.pnl, 2)}</span></div>`, "Trades and rules changes")}</div>`;
  if (eq.length > 1) drawCurve(eq, start, 20, d.changes);
  clamp();
}
function clamp() { // a long change folds after three lines
  $$(".chg .what", view).forEach(p => { if (p.scrollHeight > p.clientHeight + 2) p.insertAdjacentHTML("afterend", `<button type="button" class="linkish" data-unfold aria-expanded="false">Show all</button>`) });
}

// ── render
function render(quiet) {
  $$(".tabs [role=tab]").forEach(b => { const on = b.dataset.tab === S.tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on) view.setAttribute("aria-labelledby", b.id) });
  store.set("walt.tab", S.tab);
  const y = scrollY;
  if (failed[S.tab]) { const f = FILES[S.tab]; view.innerHTML = `<div class="fail"><p>Не удалось загрузить ${f}. Проверь сеть и попробуй ещё раз.</p><button type="button" data-retry>Повторить</button></div>`; return }
  if (!data[S.tab]) { view.innerHTML = `<p class="msg">Загружаю...</p>`; want(S.tab); return }
  if (ARENAS[S.tab]) arena(S.tab); else if (S.tab === "bots") botsPage(); else agentPage();
  if (quiet) scrollTo(0, y);
}
function toSeg() { const s = $(".arena .seg", view); if (!s || wide.matches) return; const t = s.parentElement.getBoundingClientRect().top + scrollY, y = $(".side", view).getBoundingClientRect().bottom + scrollY + 20; if (scrollY > y && y > t) scrollTo(0, y) }

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const D = b.dataset;
  if (D.tab) { if (D.tab !== S.tab) { go({ tab: D.tab, pane: "table", sub: "", open: "", sel: "", filter: "all", shown: 40, feed: "all" }); S.shown = first(); render(); scrollTo(0, 0) } }
  else if (D.pane) { go({ pane: D.pane, shown: first() }); panes(); toSeg() }
  else if (D.view) { S.view = D.view; $$("[data-view]", view).forEach(x => x.setAttribute("aria-pressed", x === b)); figure() }
  else if (D.bot) openBot(D.bot, true);
  else if (D.filter) { S.filter = D.filter; S.shown = first(); panes(); $(`[data-filter=${D.filter}]`, view).focus({ preventScroll: true }); toSeg() }
  else if (D.gsort) { S.gsort = D.gsort; panes(); $(`[data-gsort=${D.gsort}]`, view).focus({ preventScroll: true }) }
  else if ("more" in D) { S.shown += 40; const y = scrollY; ARENAS[S.tab] ? panes() : render(); scrollTo(0, y) }
  else if (D.sub) { go({ sub: D.sub, shown: 40, feed: "all" }); render(); $(`[data-sub="${CSS.escape(D.sub)}"]`, view).focus({ preventScroll: true }) }
  else if (D.feed) { S.feed = D.feed; S.shown = first(); const y = scrollY; render(); scrollTo(0, y); $(`[data-feed=${D.feed}]`, view).focus({ preventScroll: true }) }
  else if ("unfold" in D) { const on = b.parentElement.classList.toggle("open"); b.textContent = on ? "Show less" : "Show all"; b.setAttribute("aria-expanded", on) }
  else if ("retry" in D) { failed[S.tab] = false; delete data[S.tab]; render() }
  else if (b.id === "theme") theme(dark() ? "light" : "dark", true);
});
view.addEventListener("click", e => { // a row in the table: open it and light its mark
  const sum = e.target.closest(".row > summary"); if (!sum) return;
  const row = sum.parentElement; if (!row.open) { fill(row); go({ open: row.dataset.name, sel: row.dataset.name }, false) } else go({ open: "", sel: "" }, false);
  $$(".row[open]", view).forEach(r => { if (r !== row) r.open = false });
  figure();
});
let held = false;
view.addEventListener("pointerdown", e => { if (e.target.closest("#plot")) { held = true; if (e.pointerType === "mouse") pickAt(e) } });
view.addEventListener("pointermove", e => { if (held && e.target.closest("#plot")) pickAt(e) });
addEventListener("pointerup", e => { if (held && e.target.closest && e.target.closest("#plot")) pickAt(e); held = false });
addEventListener("pointercancel", () => held = false);
document.addEventListener("keydown", e => {
  const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!dir) return;
  if (e.target.id === "plot" && fig) {
    const a = fig.st.all, i = a.findIndex(b => b.name === S.sel), n = a[i < 0 ? 0 : Math.max(0, Math.min(a.length - 1, i + dir))];
    if (n) { S.sel = n.name; figure() } e.preventDefault();
  } else if (e.target.getAttribute("role") === "tab" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    const t = $$("[role=tab]", e.target.parentElement).filter(x => x.offsetWidth), n = t[(t.indexOf(e.target) + dir + t.length) % t.length]; n.click();
    const D = n.dataset; const again = D.sub ? $(`[data-sub="${CSS.escape(D.sub)}"]`, view) : n; again && again.focus(); e.preventDefault();
  }
});
addEventListener("popstate", () => { parse(); render() });
addEventListener("hashchange", () => { if (address() !== location.hash) { parse(); render() } });

function theme(v, keep) {
  document.documentElement.dataset.theme = v; if (keep) store.set("walt.theme", v);
  $("meta[name=theme-color]").content = v === "dark" ? "#0D1117" : "#F6F8FA";
  $("#theme").setAttribute("aria-pressed", v === "dark");
  if (keep && data[S.tab]) render(true);
}
$("#theme").setAttribute("aria-pressed", dark());
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", e => { const s = store.get("walt.theme"); if (s !== "dark" && s !== "light") { theme(e.matches ? "dark" : "light"); render(true) } });

let rw = innerWidth, rt = 0;
addEventListener("resize", () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rt); rt = setTimeout(() => { if (!data[S.tab]) return; ARENAS[S.tab] ? (panes(), figure()) : render(true) }, 120) });
setInterval(tick, 15e3);
// the server rewrites the arenas every 10 minutes
const refresh = age => { if (!document.hidden && ARENAS[S.tab] && data[S.tab] && Date.now() - loadedAt[S.tab] > age) load(S.tab, true) };
setInterval(() => refresh(5 * 6e4), 6e4);
document.addEventListener("visibilitychange", () => { tick(); refresh(6e4) });

S.shown = first(); parse(); history.replaceState(null, "", address()); render();
})();
