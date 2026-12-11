// host side of the quiz itself: run show (each question's stages), timer, scores, score log + undo, show clock,
// "phones down" paper fallback and manual buzzes. round content is edited in the quiz builder (builder.js) and
// saved to your private library (library.js), never to the public repo.

const esc3 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const norm = s => String(s || "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
export function Q() {
  if (!S.quiz) S.quiz = { rounds: [], r: 0, i: -1, stage: "intro", t0: 0, pause: 0, results: {}, scores: {}, log: [] };
  const q = S.quiz; if (!q.log) q.log = []; if (!q.elf) q.elf = { on: false, target: 6, shown: 0, now: null }; if (!q.seen) q.seen = {};
  return q;
}
export function miles(a, b) {
  const R = 3958.8, rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
const shuffle2 = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const num = v => { const n = parseFloat(String(v).replace(/[£,\s]/g, "")); return isFinite(n) ? n : null; };

/* ---------- round types ----------
   fields: what the builder shows for each item. parse: one pasted line (split on |) -> item. */
export const TYPES = {
  paper: {
    title: "general knowledge", how: "pen and paper", unit: "questions", dur: 30, perItem: 40,
    rules: "write your answers on your team's sheet. answers are revealed at the end of the round.",
    fields: [{ k: "q", label: "question", wide: 1 }, { k: "a", label: "answer" }, { k: "note", label: "host note (only you see it)" }, { k: "img", label: "picture on the tv (optional): upload one or paste a link", kind: "url", wide: 1 }],
    help: "question | answer | host note (optional)", example: "What is the capital of Australia? | Canberra",
    parse(c) { return c[0] && c[1] ? { q: c[0], a: c[1], note: c[2] || "" } : null; }
  },
  tune: {
    title: "guess that tune", how: "pen and paper · you play the songs", unit: "songs", dur: 30, perItem: 45,
    rules: "listen and write the song and the artist. a point for each. answers at the end of the round.",
    fields: [{ k: "a", label: "song – artist", wide: 1 }, { k: "note", label: "host note (e.g. start at 0:30)" }],
    help: "song – artist | host note (optional)", example: "Fairytale of New York – The Pogues | start at 0:20",
    parse(c) { return c[0] ? { a: c[0], note: c[1] || "" } : null; }
  },
  unique: {
    title: "be unique", how: "phones · type an answer", unit: "prompts", dur: 30, perItem: 50,
    rules: "type an answer no other team will think of. unique answers score 2.",
    fields: [{ k: "q", label: "prompt", wide: 1 }, { k: "img", label: "picture on the tv (optional): upload one or paste a link", kind: "url", wide: 1 }],
    help: "one prompt per line", example: "Name a planet",
    parse(c) { return c[0] ? { q: c[0] } : null; }
  },
  map: {
    title: "pin the map", how: "phones · drop a pin", unit: "places", dur: 25, perItem: 45,
    rules: "drop a pin. closest pin gets 3 points, then 2, then 1.",
    fields: [{ k: "q", label: "place" }, { k: "map", label: "map", kind: "select", opts: ["uk", "europe", "world"] }, { k: "lat", label: "latitude", kind: "num" }, { k: "lon", label: "longitude", kind: "num" }],
    help: "place | map | lat, long   (map is uk, europe or world)", example: "Cardiff | uk | 51.48, -3.18",
    parse(c) { const ll = (c[2] || "").split(/[,\s]+/).filter(Boolean).map(Number), map = (c[1] || "").toLowerCase(); if (!c[0] || ll.length < 2 || !ll.every(isFinite) || !["uk", "europe", "world"].includes(map)) return null; return { q: c[0], map, lat: ll[0], lon: ll[1] }; }
  },
  price: {
    title: "price is right", how: "phones · enter a price", unit: "items", dur: 25, perItem: 45,
    rules: "guess the price. closest without going over wins 3, then 2, then 1. go over and you're bust.",
    fields: [{ k: "q", label: "item", wide: 1 }, { k: "price", label: "price (£)", kind: "num" }, { k: "img", label: "picture (optional): upload one or paste a link", kind: "url", wide: 1 }],
    help: "item | price in £ | picture link (optional)", example: "A 600g tin of Quality Street | 6.50",
    parse(c) { const p = num(c[1]); return c[0] && p != null ? { q: c[0], price: p, img: /^(https:\/\/|pic:)/.test(c[2] || "") ? c[2] : "" } : null; }
  },
  first: {
    title: "which came first?", how: "phones · tap A or B", unit: "pairs", dur: 15, perItem: 22,
    rules: "two things: tap the one that came first. a point for every right answer.",
    fields: [{ k: "a", label: "thing A" }, { k: "ya", label: "year A", kind: "num" }, { k: "b", label: "thing B" }, { k: "yb", label: "year B", kind: "num" }],
    help: "thing A | year | thing B | year", example: "thing A | 1900 | thing B | 1950",
    parse(c) { const ya = num(c[1]), yb = num(c[3]); return c[0] && c[2] && ya != null && yb != null && ya !== yb ? { a: c[0], ya, b: c[2], yb } : null; }
  },
  closest: {
    title: "closest wins", how: "phones · enter a number", unit: "questions", dur: 30, perItem: 50,
    rules: "nobody knows these, so just guess. closest gets 3, then 2, then 1. spot on gets 2 extra.",
    fields: [{ k: "q", label: "question", wide: 1 }, { k: "a", label: "answer", kind: "num" }, { k: "u", label: "unit (optional, e.g. miles)" }, { k: "img", label: "picture on the tv (optional): upload one or paste a link", kind: "url", wide: 1 }],
    help: "question | answer | unit (optional)", example: "How many of these are there? | 100 | steps",
    parse(c) { const a = num(c[1]); return c[0] && a != null ? { q: c[0], a, u: c[2] || "" } : null; }
  },
  bluff: {
    title: "bluffage", how: "phones · write a fake, then vote", unit: "facts", dur: 60, perItem: 110,
    rules: "write a believable fake answer, then spot the real one. 2 for finding it, 1 for every team you fool (up to 3).",
    fields: [{ k: "q", label: "fact (use ____ for the blank)", wide: 1 }, { k: "a", label: "real answer" }, { k: "img", label: "picture on the tv (optional): upload one or paste a link", kind: "url", wide: 1 }],
    help: "fact with ____ for the blank | the real answer", example: "A group of owls is called a ____ | parliament",
    parse(c) { return c[0] && c[1] && c[0].includes("_") ? { q: c[0].replace(/_{2,}/, "____"), a: c[1] } : null; }
  },
  clue: {
    title: "clue ladder", how: "phones · buzzer", unit: "ladders", dur: 0, perItem: 60,
    rules: "the clues get easier. buzz early for more points: 5 down to 1. wrong answers lock you out.",
    fields: [{ k: "a", label: "answer" }, { k: "clues", label: "clues, hardest first", kind: "clues" }],
    help: "answer | clue 1 (hardest) | clue 2 | clue 3 | clue 4 | clue 5 (easiest)", example: "the Moon | I have almost no atmosphere | I control the tides | 12 people have walked on me | I orbit the Earth | I'm full once a month",
    parse(c) { const clues = c.slice(1).filter(Boolean); return c[0] && clues.length >= 2 ? { a: c[0], clues: clues.slice(0, 5) } : null; }
  },
  pixel: {
    title: "pixel reveal", how: "phones · buzzer", unit: "pictures", dur: 25, perItem: 40,
    rules: "the picture sharpens on the TV. buzz early for more points: 5 down to 1.",
    fields: [{ k: "a", label: "answer" }, { k: "img", label: "picture: upload one or paste a link (https://…)", kind: "url", wide: 1 }],
    help: "answer | picture web address (https://...)", example: "the answer | https://example.com/picture.jpg",
    parse(c) { return c[0] && /^(https:\/\/|pic:)/.test(c[1] || "") ? { a: c[0], img: c[1] } : null; }
  },
  elf: {
    title: "spot the elf", how: "running game · phones at the end", unit: "", dur: 25, perItem: 0, fixed: 1,
    rules: "an elf has been hiding on the TV all night. how many times did you spot it? closest gets 4 points, then 2, then 1.",
    fields: [], help: "no questions needed: the elf appears on its own during the quiz", example: "",
    parse() { return null; }
  }
};
// one pasted or loaded line -> item. a picture link or upload can sit in any cell for the rounds that take an optional picture
export const PICQ = ["paper", "unique", "closest", "bluff"];
const ISPIC = v => /^(https:\/\/|pic:)/.test(v || "");
export function parseItem(type, c) {
  const T = TYPES[type]; if (!T) return null;
  let img = "";
  if (PICQ.includes(type)) { const k = c.findIndex(ISPIC); if (k >= 0) { img = c[k]; c = c.filter((x, j) => j !== k); } }
  const it = T.parse(c); if (it && PICQ.includes(type)) it.img = img;
  return it;
}
/* ---------- points: balanced defaults, each round can change its own in the builder ---------- */
export const SCORE = {
  paper: { each: 2 }, tune: { each: 1 }, unique: { each: 2 }, first: { each: 1 },
  map: { places: "3,2,1" }, price: { places: "3,2,1", rescue: 1 }, closest: { places: "3,2,1", bonus: 2 }, elf: { places: "4,2,1" },
  bluff: { find: 3, fool: 1, cap: 3 }, clue: { ladder: "3,3,2,2,1" }, pixel: { ladder: "3,3,2,2,1" }
};
export const sc = r => Object.assign({}, SCORE[r.type] || {}, r.score || {});
// buzzer rounds: points for each step, first clue / sharpest moment first
export const ladderOf = r => { const l = String(sc(r).ladder || "").split(/[,\s]+/).map(Number).filter(n => isFinite(n) && n > 0); return l.length ? l : [5, 4, 3, 2, 1]; };
export const worthAt = (r, i) => { const l = ladderOf(r); return l[Math.max(0, Math.min(i, l.length - 1))]; };
export const placesOf = s => String(s || "").split(/[,\s]+/).map(Number).filter(n => isFinite(n) && n > 0);
const pl = (n, w) => n + " " + (w || "point") + (n === 1 ? "" : "s");
const placesText = p => !p.length ? "nothing" : pl(p[0]) + (p.length > 1 ? ", then " + p.slice(1).join(", then ") : "");
export function rulesText(r) {
  const s = sc(r), p = placesOf(s.places);
  switch (r.type) {
    case "paper": return "write your answers on your team's sheet. " + pl(s.each) + " per right answer. answers at the end of the round.";
    case "tune": return "listen and write the song and the artist. " + pl(s.each) + " for each. answers at the end of the round.";
    case "unique": return "type an answer no other team will think of. unique answers score " + s.each + ".";
    case "first": return "two things: tap the one that came first. " + pl(s.each) + " for every right answer.";
    case "map": return "drop a pin. closest pin gets " + placesText(p) + ".";
    case "price": return "guess the price. closest without going over wins " + placesText(p) + ". go over and you're bust" + (s.rescue ? " (if everyone goes over, the closest still gets 1)" : "") + ".";
    case "closest": if (r.tb) return "tie-breaker for " + r.tb.map(k => tname(k)).join(" and ") + ". closest answer wins the night.";
      return "nobody knows these, so just guess. closest gets " + placesText(p) + "." + (s.bonus ? " spot on gets " + s.bonus + " extra." : "");
    case "elf": return "an elf has been hiding on the TV all night. how many times did you spot it? closest gets " + placesText(p) + ".";
    case "bluff": return "write a believable fake answer, then spot the real one. " + s.find + " for finding it, " + s.fool + " for every team you fool (up to " + s.fool * s.cap + ").";
    case "clue": { const l = ladderOf(r); return "the clues get easier. buzz early for more points: " + l[0] + " down to " + l[l.length - 1] + ". wrong answers lock you out."; }
    case "pixel": { const l = ladderOf(r); return "the picture sharpens on the TV. buzz early for more points: " + l[0] + " down to " + l[l.length - 1] + ". wrong answers lock you out."; }
    default: return TYPES[r.type] ? TYPES[r.type].rules : "";
  }
}
// most points one team can win in a round, for balancing in the builder
export function maxPts(r) {
  const s = sc(r), p = placesOf(s.places), n = r.type === "elf" ? 1 : r.items.length;
  switch (r.type) {
    case "paper": case "unique": case "first": return n * s.each;
    case "tune": return n * 2 * s.each;
    case "map": case "price": case "elf": return n * (p[0] || 0);
    case "closest": return n * ((p[0] || 0) + (+s.bonus || 0));
    case "bluff": return n * (s.find + s.fool * s.cap);
    case "clue": case "pixel": return n * ladderOf(r)[0];
  }
  return 0;
}
// share out places: equal distances share a place, the next team drops down (3, 3, 1)
function ranked(order, dist, places) {
  const pts = {}; let place = 0, prev = null;
  order.forEach((k, idx) => { const d = dist(k); if (d !== prev) place = idx; prev = d; if (places[place]) pts[k] = places[place]; });
  return pts;
}
export const BUZZ = t => t === "clue" || t === "pixel";
export const PAPER = t => t === "paper" || t === "tune";
export const PHONE = t => ["unique", "map", "price", "bluff", "elf", "first", "closest"].includes(t);
export { ranked };
export const NUMQ = t => t === "price" || t === "elf" || t === "closest";
const yr = v => +v < 0 ? (-v).toLocaleString("en-GB") + " BC" : String(v);
const firstIdx = it => (+it.ya < +it.yb ? 0 : 1);
const fmtN = (r, it, v) => r.type === "price" ? "£" + (+v).toFixed(2) : (+v).toLocaleString("en-GB") + (r.type === "closest" && it && it.u ? " " + it.u : "");
export function estMin(x) {
  const T = TYPES[x.type]; if (!T) return 0;
  if (x.type === "elf") return 2;
  const n = x.items.length, base = n * (T.perItem || 40) / 60;
  return (PAPER(x.type) ? base + 1 + n * 12 / 60 + 1 : base + .5) + (hasEx(x) ? (T.perItem || 40) / 60 : 0);
}
// practice question at the start of every round: always the same one for each round type, never scores
export const EXQ = {
  paper: { q: "What colour is a London bus?", a: "red" },
  tune: { a: "Happy Birthday", note: "hum it or sing it yourself" },
  unique: { q: "Name a fruit" },
  map: { q: "London", map: "uk", lat: 51.507, lon: -0.128 },
  price: { q: "A first class stamp (2025)", price: 1.7 },
  first: { a: "The telephone", ya: 1876, b: "The television", yb: 1927 },
  closest: { q: "How many keys are there on a piano?", a: 88, u: "keys" },
  bluff: { q: "A group of crows is called a ____", a: "murder" },
  clue: { a: "a banana", clues: ["I'm technically a berry", "I grow in bunches called hands", "I go brown as I get older", "Monkeys are famous for loving me", "I'm long and yellow, and you peel me"] },
  pixel: { a: "an apple", img: "./img/example-pixel.png" }
};
// seconds on the clock while a question is open (0 = no timer, the host moves on). paper rounds and clue ladders are off unless set
export const askDur = r => !r ? 0 : PAPER(r.type) ? (+r.pdur || 0) : r.type === "clue" ? (+r.cdur || 0) : r.dur != null ? +r.dur : (TYPES[r.type] || {}).dur || 0;
export const voteDur = r => +(r && r.vdur) || 30;
export const hasEx = r => !!(r && EXQ[r.type] && !r.tb && r.ex !== false);
const round = () => Q().rounds[Q().r];
const items = r => r ? (r.type === "elf" ? [{ elf: 1 }] : r.items) : [];
const item = () => { const r = round(); return r && (Q().ex ? EXQ[r.type] : items(r)[Q().i]); };
const key = () => Q().r + ":" + (Q().ex ? "ex" : Q().i);
const res = () => Q().results[key()];
const teamsN = () => (S.teams || []).length;
const tname = k => (S.teams && S.teams[k] && S.teams[k].name) || "team " + (+k + 1);
const P2 = () => window.Phones || { setPrompt() {}, closePrompt() {}, patchPrompt() {}, lockTeam() {}, clearBuzz() {}, sendBack() {}, hostAnswer() {} };
const liveAns = () => (S.live && S.live.answers) || {};
const ansText = a => a && typeof a.v === "string" ? a.v.trim().replace(/\s+/g, " ") : null;
const phonesDown = () => !!Q().phonesDown;
function pointsNow() { // buzzer rounds: what a correct answer is worth right now
  const q = Q(), r = round(); if (!r || !item()) return 0;
  if (r.type === "clue") return worthAt(r, q.clue || 0);
  const el = ((q.pause || Date.now()) - q.t0) / 1000;
  return worthAt(r, Math.floor(el / (r.dur / ladderOf(r).length)));
}

/* ---------- scores: every change goes through the log, so it can be undone ---------- */
function addPts(label, pts) {
  const q = Q(), clean = {};
  Object.entries(pts || {}).forEach(([k, p]) => { p = +p || 0; if (p) { clean[k] = p; q.scores[k] = (q.scores[k] || 0) + p; } });
  if (!Object.keys(clean).length) return null; // nothing scored: no log entry, so nothing to undo later
  const id = Math.max(Date.now(), ((q.log[q.log.length - 1] || {}).id || 0) + 1);
  q.log.push({ id, label, pts: clean }); return id;
}
function undo() {
  const q = Q(), last = q.log.pop(); if (!last) return;
  Object.entries(last.pts).forEach(([k, p]) => { q.scores[k] = (q.scores[k] || 0) - p; });
  Object.values(q.results).forEach(R => { if (R.logId === last.id) R.scored = false; });
  save(); renderHost();
}

/* ---------- the show clock: time into the show vs the plan ---------- */
function clock() {
  const q = Q(); if (!q.started) return 'show <b>not started</b>';
  const el = (Date.now() - q.started) / 60000;
  let plan = 0; q.rounds.forEach((x, k) => { if (k < q.r || (k === q.r && q.stage === "done")) plan += estMin(x); else if (k === q.r && q.i >= 0) plan += estMin(x) * Math.min(1, (q.i + 1) / Math.max(1, items(x).length)); });
  const diff = el - plan, mm = Math.floor(el), ss = String(Math.floor((el - mm) * 60)).padStart(2, "0");
  const tag = Math.abs(diff) < 1 ? 'on time' : Math.round(Math.abs(diff)) + ' min ' + (diff > 0 ? 'behind' : 'ahead');
  return '<span class="' + (diff > 1 ? 'behind' : diff < -1 ? 'ahead' : '') + '" style="display:contents">show <b>' + mm + ':' + ss + '</b> · <b>' + tag + '</b></span>';
}

/* ---------- spot the elf: a running game. the host secretly decides when the elf peeks out ---------- */
// the elf waits a few seconds after the question opens, so the host gets a countdown before it peeks out
const ELF_OUT = 5200, ELF_SPOT = ["left side, upper", "left side, lower", "right side, upper", "right side, lower", "bottom, left", "bottom, right", "top, right", "top, middle"];
// clear the elf. if it was still counting down it never appeared, so it does not count
function elfOff() { const E = Q().elf; if (E.now && E.now.at > Date.now()) E.shown = Math.max(0, E.shown - 1); E.now = null; }
function elfNote() {
  const E = Q().elf, n = E.now; if (!n) return null;
  const left = Math.ceil(((n.at || 0) - Date.now()) / 1000), where = ELF_SPOT[n.spot % ELF_SPOT.length];
  if (left > 0) return { cls: "soon", text: "elf peeks out in " + left, sub: where + " of the tv" };
  if (Date.now() < (n.at || n.id) + ELF_OUT) return { cls: "out", text: "the elf is out now", sub: where + " of the tv" };
  return { cls: "gone", text: "the elf has gone", sub: E.shown + " of " + E.target + " appearances so far" };
}
const elfHTML = () => { const n = elfNote(); return n ? '<span class="elfico">🧝</span><b>' + n.text + '</b><span>' + n.sub + '</span>' : ''; };
function maybeElf() {
  const q = Q(), E = q.elf; elfOff();
  if (!E.on || E.shown >= E.target) return;
  let left = 0; q.rounds.forEach((x, k) => { if (x.type === "elf") return; if (k > q.r) left += items(x).length; else if (k === q.r) left += Math.max(0, items(x).length - q.i); });
  if (Math.random() < (E.target - E.shown) / Math.max(1, left)) { E.shown++; E.now = { id: Date.now(), spot: Math.floor(Math.random() * 8), at: Date.now() + 5000 + Math.floor(Math.random() * 4000) }; }
}

/* ---------- break: a countdown over the tv at any moment. timers pause and pick up where they were ---------- */
function setBreak(on, mins) {
  const q = Q(), now = Date.now();
  if (on) { elfOff(); q.brk = { on: true, start: now, until: now + (mins || 10) * 60000 }; P2().patchPrompt({ brk: q.brk.until }); }
  else if (q.brk && q.brk.on) {
    const gap = now - q.brk.start;
    if (q.stage === "ask" || q.stage === "vote") { q.t0 += gap; if (q.pause) q.pause += gap; }
    if (q.started) q.started += gap;
    q.brk = null; P2().patchPrompt({ brk: null });
  }
  save(); renderHost();
}
function addBreak(mins) { const q = Q(); if (!q.brk || !q.brk.on) return; q.brk.until = Math.max(Date.now(), q.brk.until) + mins * 60000; P2().patchPrompt({ brk: q.brk.until }); save(); renderHost(); }
/* ---------- practice question: no points, just proves every phone works ---------- */
function setPractice(on) {
  const q = Q();
  const plain = typeof S !== "undefined" && S.theme === "plain";
  if (on) {
    if (S.phase === "quiz" && ["ask", "closed", "vote", "mark", "score"].includes(q.stage)) return;
    q.prac = { on: true, id: Date.now() };
    P2().setPrompt("choice", { round: "practice", title: "practice: tap one", sub: "no points. this just checks your phone works.", options: plain ? ["cats", "dogs"] : ["mince pies", "christmas pudding"], big: true });
  } else if (q.prac) {
    q.prac = null;
    if (S.phase === "quiz" && q.stage === "intro" && round()) return startRound(q.r);
    P2().setPrompt("idle", { rules: "practice over. watch the TV." });
  }
  save(); renderHost();
}
/* ---------- tie-breaker: level at the top after the last round -> one closest-wins question just for them ---------- */
const DEF_TIE_XMAS = { q: "How many minutes are there in the whole of December?", a: 44640, u: "minutes" }, DEF_TIE_PLAIN = { q: "How many minutes are there in a week?", a: 10080, u: "minutes" };
const defTie = () => typeof S !== "undefined" && S.theme === "plain" ? DEF_TIE_PLAIN : DEF_TIE_XMAS;
const tieQ = () => Q().tieq || defTie();
function tiedTop() {
  const n = teamsN(), s = Q().scores; if (n < 2) return [];
  const all = Array.from({ length: n }, (_, k) => s[k] || 0), top = Math.max(...all), ks = all.map((v, k) => v === top ? k : -1).filter(k => k >= 0);
  return ks.length > 1 ? ks : [];
}
function runTie() {
  const q = Q(), t = tieQ(), ks = tiedTop(), a = num(t.a); if (!ks.length || !String(t.q || "").trim() || a == null) return false;
  q.rounds.push({ type: "closest", title: "tie-breaker", dur: 30, tb: ks, items: [{ q: String(t.q).trim(), a, u: t.u || "" }], score: { places: "1", bonus: 0 } });
  q.tieq = { q: "", a: "", u: "" }; // a second tie-breaker needs a new question
  startRound(q.rounds.length - 1); return true;
}
const tieFields = () => { const t = tieQ(); return '<div class="tief"><label class="bf wide"><span>tie-breaker question</span><input data-tie="q" value="' + esc3(t.q) + '" placeholder="a number nobody will know exactly"></label><label class="bf"><span>answer (a number)</span><input data-tie="a" type="number" step="any" value="' + esc3(t.a) + '"></label><label class="bf"><span>unit (optional)</span><input data-tie="u" value="' + esc3(t.u) + '"></label></div>'; };
/* ---------- the final results as a spreadsheet file ---------- */
function resultsCSV() {
  const q = Q(), T = S.teams || [], cell = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const per = q.rounds.map((r, k) => { const p = {}; Object.entries(q.results).forEach(([id, R]) => { if (+id.split(":")[0] === k && R.scored) Object.entries(R.pts || {}).forEach(([t, v]) => { p[t] = (p[t] || 0) + (+v || 0); }); }); return p; });
  const order = T.map((t, k) => k).sort((a, b) => (q.scores[b] || 0) - (q.scores[a] || 0));
  const rows = [["place", "team"].concat(q.rounds.map((r, k) => (k + 1) + ". " + r.title), ["adjusted by hand", "total"])];
  let place = 0;
  order.forEach((k, i) => { const tot = q.scores[k] || 0; if (i === 0 || tot !== (q.scores[order[i - 1]] || 0)) place = i + 1; const each = per.map(p => p[k] || 0); rows.push([place, tname(k)].concat(each, [tot - each.reduce((s, v) => s + v, 0), tot])); });
  return rows.map(r => r.map(cell).join(",")).join(String.fromCharCode(13, 10));
}
function saveResults() {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([String.fromCharCode(0xFEFF) + resultsCSV()], { type: "text/csv" })); a.download = "quiz-results.csv"; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- stages ---------- */
function ensureTv() { if (S.phase !== "quiz") S.phase = "quiz"; const q = Q(); if (!q.started) q.started = Date.now(); }
function meta() { const q = Q(), r = round(); return { round: "round " + (q.r + 1) + " · " + r.title, n: q.ex ? "practice · no points" : (q.i + 1) + " / " + items(r).length, type: r.type, how: PAPER(r.type) ? "pen" : "phone" }; }
// leaving a question that is open and not scored yet: close the phones and forget the half-collected answers
function leave() {
  const q = Q(); if (!round()) return;
  if (q.stage === "ask" || q.stage === "closed" || q.stage === "vote") { const R = res(); if (R && !R.scored) delete q.results[key()]; P2().closePrompt(); }
}
// pull up any question in any round. scored questions come back as a review of their reveal (no points change).
function goto(r, i) {
  const q = Q(); if (!q.rounds[r]) return;
  leave(); q.ex = false; if (i < 0) return startRound(r);
  if (r !== q.r) { q.r = r; q.mi = -1; }
  q.i = Math.min(i, items(q.rounds[r]).length - 1) - 1; ask();
}
function back() {
  const q = Q(), r = round(); if (!r) return;
  if (q.ex) { leave(); return startRound(q.r); }
  if (q.stage === "intro") { if (q.r > 0) startRound(q.r - 1); return; }
  if (q.stage === "score") {
    if (PAPER(r.type)) { q.stage = "mark"; q.mi = r.items.length - 1; }
    else { q.stage = "ask"; q.grid = {}; q.t0 = Date.now(); q.pause = 0; P2().setPrompt("idle", Object.assign(meta(), { rules: "phones are off for this one: write your answer on paper." })); } // reverse of closeAsk's phones-down branch
    save(); renderHost(); return;
  }
  if (q.stage === "mark") { if (q.mi >= 0) { q.mi--; P2().patchPrompt({ mark: q.mi >= 0 ? markOf(r, q.mi) : null }); save(); renderHost(); } else goto(q.r, items(r).length - 1); return; }
  if (q.stage === "done") return goto(q.r, items(r).length - 1);
  if (q.i > 0) return goto(q.r, q.i - 1);
  leave(); startRound(q.r);
}
function unjudge() {
  const q = Q(), r = round(), R = res(); if (!R || q.stage !== "reveal") return;
  if (R.scored) dropLog(R.logId); R.scored = false; R.logId = null; R.over = null;
  if (R.base) { R.pts = Object.assign({}, R.base); R.base = null; } R.jok = 0;
  const clear = { pts: null, answer: null, detail: null, reveal: null, last: null };
  if (BUZZ(r.type)) { q.manualBuzz = R.winner != null ? R.winner : null; R.winner = null; R.pts = {}; q.stage = "ask"; q.pause = Date.now(); P2().patchPrompt(Object.assign(clear, { open: true })); }
  else if (r.type === "bluff") { q.stage = "vote"; q.pause = Date.now(); P2().patchPrompt(Object.assign(clear, { open: true })); }
  else { q.stage = "closed"; P2().patchPrompt(clear); }
  save(); renderHost();
}
// ask a scored question again: its points come off first
function reask() {
  const q = Q(), R = res(); if (!R) return;
  if (R.scored) dropLog(R.logId);
  if (q.ex) return ask(true);
  delete q.results[key()]; q.i--; ask();
}
/* ---------- on the night: score fixes, re-marking a result, jokers, flashes on the tv ---------- */
export const fmtP = n => { const a = Math.abs(n), w = Math.floor(a), h = a - w >= .5 ? "\u00bd" : ""; return (n < 0 ? "\u2212" : "+") + (w || !h ? w : "") + h; };
function flash(text, good) { Q().flash = { id: Date.now(), text, good: good !== false }; }
export const REASONS = [["near", "near miss", .5], ["name", "best team name", 1], ["spot", "spot prize", 1], ["bonus", "bonus point", 1], ["phones", "phones out", -1], ["shout", "shouting answers", -1]];
// any team, any moment: +1, -1, a half point, or a named bonus or penalty. goes in the log like everything else
function adjust(k, d, why) {
  d = Math.round((+d || 0) * 2) / 2; if (!d || !(S.teams || [])[k]) return;
  addPts("\u270e " + (why || "changed by hand"), { [k]: d });
  flash(tname(k) + " " + fmtP(d) + (why ? " \u00b7 " + why : ""), d > 0);
  save(); renderHost();
}
// after the reveal: change one team's points for this question (marked right but it was wrong, or the other way)
function amend(k, d) {
  const q = Q(), r = round(), R = res(); if (!R || !R.scored || q.stage !== "reveal" || q.ex) return;
  k = String(k); R.pts = R.pts || {};
  const was = +R.pts[k] || 0, now = Math.max(0, Math.round((was + d) * 2) / 2), dd = now - was; if (!dd) return;
  if (now) R.pts[k] = now; else delete R.pts[k];
  (R.over || (R.over = {}))[k] = 1;
  const e = q.log.find(l => l.id === R.logId);
  if (e) { e.pts[k] = (+e.pts[k] || 0) + dd; if (!e.pts[k]) delete e.pts[k]; q.scores[k] = (q.scores[k] || 0) + dd; }
  else R.logId = addPts(r.title + " " + (q.i + 1), { [k]: dd });
  flash(tname(k) + " " + fmtP(dd) + " \u00b7 answer re-marked", dd > 0);
  if (!q.review) P2().patchPrompt({ pts: R.pts, detail: detail(r, item(), R) });
  save(); renderHost();
}
// jokers: each team doubles its points on one round of its choice, picked before the round's real questions
const jokersOn = () => !Q().noJokers;
const roundPlayed = () => { const q = Q(); return Object.keys(q.results || {}).some(k => k.split(":")[0] === String(q.r) && k !== q.r + ":ex" && q.results[k] && q.results[k].scored); };
function jokerOK(k, ri) { const q = Q(), r = round(); return jokersOn() && r && !r.tb && !roundPlayed() && (ri == null || ri === q.r) && (q.stage === "intro" || (q.ex && q.i < 0)) && (q.jokers || {})[k] == null && !!(S.teams || [])[k]; }
function playJoker(k, off, ri) {
  const q = Q(); q.jokers = q.jokers || {};
  if (off) { if (q.jokers[k] !== q.r || !(q.stage === "intro" || q.ex)) return false; delete q.jokers[k]; }
  else { if (!jokerOK(k, ri)) return false; q.jokers[k] = q.r; flash(tname(k) + " played their joker: double points this round"); }
  save(); renderHost(); return true;
}
function jokerize(pts) { const q = Q(), J = q.jokers || {}; if (q.ex) return pts; Object.keys(pts).forEach(k => { if (J[k] === q.r) pts[k] = pts[k] * 2; }); return pts; }
const jokerNames = () => { const q = Q(), J = q.jokers || {}; return Object.keys(J).filter(k => J[k] === q.r).map(k => tname(k)); };
// paper rounds: who marks whose sheet (each team hands its sheet to the next team along)
const swapOf = () => { const n = teamsN(), m = {}; if (n < 2) return m; for (let k = 0; k < n; k++) m[k] = (k + 1) % n; return m; };
// the middle of the quiz: the scoreboard after this round is the halfway one
const halfway = () => { const q = Q(), n = q.rounds.filter(x => !x.tb).length; return n >= 4 && q.r === Math.ceil(n / 2) - 1; };
export function dropLog(id) {
  const q = Q(), k = q.log.findIndex(l => l.id === id); if (k < 0) return;
  Object.entries(q.log[k].pts).forEach(([t, p]) => { q.scores[t] = (q.scores[t] || 0) - p; }); q.log.splice(k, 1);
}
const markOf = (r, i) => ({ n: i + 1, q: r.type === "tune" ? "" : r.items[i].q, a: r.items[i].a });
// one short line per team for the phones at the reveal
function detail(r, it, R) {
  const d = {}, each = k => (S.teams || []).forEach((t, i) => { const v = k(String(i)); if (v) d[i] = v; });
  if (r.type === "map" && R.dist) each(k => R.dist[k] != null ? Math.round(R.dist[k]).toLocaleString("en-GB") + " miles away" : "");
  else if (NUMQ(r.type) && R.answers) each(k => { if (R.answers[k] == null) return ""; const df = R.answers[k] - R.truth, f = v => r.type === "price" ? "£" + Math.abs(v).toFixed(2) : (+Math.abs(v).toFixed(2)).toLocaleString("en-GB"); return df === 0 ? "spot on!" : (R.bust || []).includes(k) ? "bust: " + f(df) + " over" : r.type === "price" ? f(df) + " under" : f(df) + " away"; });
  else if (r.type === "unique" && R.answers) each(k => { if (R.answers[k] == null) return ""; if (R.bad[k]) return "not accepted"; const g = R.groups[R.merge[k] || norm(R.answers[k])] || [+k]; return g.length === 1 ? "unique!" : "clashed with " + (g.length - 1) + " team" + (g.length === 2 ? "" : "s"); });
  else if (r.type === "first" && R.votes) each(k => R.votes[k] == null ? "" : R.votes[k] === R.right ? "right" : "wrong");
  else if (r.type === "bluff" && R.options) each(k => { const bits = []; const v = R.votes[k], o = v != null ? R.options[v] : null; if ((R.found || []).includes(+k)) bits.push("you wrote the real answer"); if (o && o.truth) bits.push("you found it"); else if (o) bits.push("fooled by \u201c" + o.text + "\u201d"); const n = Object.entries(R.votes).filter(([t, x]) => t !== k && R.options[x] && !R.options[x].truth && R.options[x].teams.includes(+k)).length; if (n) bits.push("you fooled " + n + " team" + (n === 1 ? "" : "s")); return bits.join(" · "); });
  else if (BUZZ(r.type)) each(k => R.winner != null && String(R.winner) === k ? "you got it" : "");
  Object.keys(R.over || {}).forEach(k => { d[k] = +((R.pts || {})[k]) ? "re-marked by the quizmaster: " + fmtP(+R.pts[k]) : "re-marked by the quizmaster: no points"; });
  return d;
}
function startRound(k) {
  const q = Q(); q.r = k; q.i = -1; q.ex = false; q.stage = "intro"; q.mi = -1; q.review = false; ensureTv();
  const r = round(); P2().setPrompt("idle", { round: "round " + (k + 1) + " · " + r.title, rules: rulesText(r), type: r.type, how: PAPER(r.type) ? "pen" : "phone", jok: jokersOn() && !r.tb && !roundPlayed(), ri: k });
  save(); renderHost();
}
function ask(exStart) {
  const q = Q(), r = round(); if (!r) return;
  if (exStart === true) { q.ex = true; q.i = -1; delete q.results[key()]; }
  else {
    if (q.ex) { q.ex = false; q.i = -1; }
    if (q.i + 1 >= items(r).length) return PAPER(r.type) ? startMarking() : finish();
  }
  ensureTv();
  if (!q.ex) q.i++;
  q.review = false; q.locked = [];
  if (q.prac) q.prac = null; // a real question ends any practice overlay; the prompt set below replaces the practice prompt
  const old = res();
  if (old && old.scored && !PAPER(r.type)) { q.stage = "reveal"; q.review = true; elfOff(); P2().setPrompt("idle", Object.assign(meta(), { rules: "looking back at an earlier question." })); save(); renderHost(); return; }
  q.stage = "ask"; q.t0 = Date.now(); q.pause = 0; q.clue = 0; q.manualBuzz = null;
  const it = item(), m = meta();
  q.results[key()] = { scored: false, pts: {} };
  if (r.type !== "elf" && !q.ex && !q.seen[key()]) { q.seen[key()] = 1; maybeElf(); } else elfOff();
  if (phonesDown() && (PHONE(r.type))) P2().setPrompt("idle", Object.assign(m, { rules: "phones are off for this one: write your answer on paper." }));
  else if (r.type === "map") P2().setPrompt("map", Object.assign(m, { map: it.map, title: "where is " + it.q + "?" }));
  else if (r.type === "unique") P2().setPrompt("text", Object.assign(m, { title: it.q, sub: "only answers no other team gives will score" }));
  else if (r.type === "bluff") P2().setPrompt("text", Object.assign(m, { title: "write a fake answer", sub: it.q, keep: true }));
  else if (r.type === "price") P2().setPrompt("number", Object.assign(m, { title: "how much is it?", sub: it.q, fmt: "money" }));
  else if (r.type === "first") P2().setPrompt("choice", Object.assign(m, { title: "which came first?", options: [it.a, it.b], big: true }));
  else if (r.type === "closest") P2().setPrompt("number", Object.assign(m, { title: it.q, sub: it.u ? "answer in " + it.u : "closest wins", fmt: Number.isInteger(+it.a) ? "int" : "num", unit: it.u || "" }));
  else if (r.type === "elf") P2().setPrompt("number", Object.assign(m, { title: "how many times did you spot the elf?", sub: "count every time it peeked out tonight", fmt: "int" }));
  else if (r.type === "clue") P2().setPrompt("buzzer", Object.assign(m, { title: "who or what am I?", clues: it.clues.slice(0, 1), worth: worthAt(r, 0), ladder: ladderOf(r) }));
  else if (r.type === "pixel") P2().setPrompt("buzzer", Object.assign(m, { title: "what's in the picture?", sub: "watch the TV: it gets sharper. buzz early for more points." }));
  else P2().setPrompt("idle", Object.assign(m, { rules: r.type === "tune" ? "listen, then write the song and artist on your sheet." : "write your answer on your team's sheet.", q: r.type === "paper" ? it.q : "", title: q.ex ? "practice " + (r.type === "tune" ? "song" : "question") : r.type === "tune" ? "song " + (q.i + 1) : "question " + (q.i + 1) }));
  save(); renderHost();
}
function closeAsk() {
  const q = Q(), r = round(), it = item(), R = res(); if (!it || q.stage !== "ask") return;
  if (phonesDown() && PHONE(r.type) && q.ex) { P2().closePrompt(); return reveal(); }
  if (phonesDown() && PHONE(r.type)) { P2().closePrompt(); q.stage = "score"; q.grid = {}; save(); renderHost(); return; }
  if (r.type === "map") {
    P2().closePrompt(); q.stage = "closed";
    const ans = {}, dist = {};
    Object.entries(liveAns()).forEach(([k, a]) => { const v = a && a.v; if (v && isFinite(v.lat) && isFinite(v.lon)) { ans[k] = { lat: v.lat, lon: v.lon }; dist[k] = miles(v, it); } });
    const order = Object.keys(dist).sort((a, b) => dist[a] - dist[b]);
    R.pts = ranked(order, k => Math.round(dist[k]), placesOf(sc(r).places));
    Object.assign(R, { answers: ans, dist, order });
  } else if (r.type === "first") {
    P2().closePrompt(); q.stage = "closed";
    const right = firstIdx(it); R.votes = {}; R.right = right; R.pts = {};
    Object.entries(liveAns()).forEach(([k, a]) => { const L = a && a.v, idx = typeof L === "string" ? L.charCodeAt(0) - 65 : -1; if (idx === 0 || idx === 1) R.votes[k] = idx; });
    const each = +sc(r).each || 1; Object.entries(R.votes).forEach(([k, v]) => { if (v === right) R.pts[k] = each; });
  } else if (NUMQ(r.type)) {
    P2().closePrompt(); q.stage = "closed";
    const truth = r.type === "elf" ? q.elf.shown : r.type === "closest" ? +it.a : it.price, ans = {};
    Object.entries(liveAns()).forEach(([k, a]) => { if (r.tb && !r.tb.includes(+k)) return; const v = num(a && a.v); if (v != null) ans[k] = v; });
    const ok = Object.keys(ans).filter(k => r.type !== "price" || ans[k] <= truth);
    const dist = k => Math.abs(truth - ans[k]), order = ok.sort((a, b) => dist(a) - dist(b)), s = sc(r);
    R.pts = ranked(order, dist, placesOf(s.places));
    if (r.type === "closest" && +s.bonus) order.forEach(k => { if (dist(k) === 0) R.pts[k] = (R.pts[k] || 0) + +s.bonus; });
    // price: if every team went over, the closest still gets 1 rather than nobody scoring
    if (r.type === "price" && s.rescue && !ok.length && Object.keys(ans).length) { const all = Object.keys(ans).sort((a, b) => dist(a) - dist(b)); all.filter(k => dist(k) === dist(all[0])).forEach(k => { R.pts[k] = 1; }); R.rescued = true; }
    Object.assign(R, { answers: ans, order, bust: Object.keys(ans).filter(k => !ok.includes(k)), truth });
  } else if (r.type === "unique") {
    P2().closePrompt(); q.stage = "closed";
    R.answers = {}; Object.entries(liveAns()).forEach(([k, a]) => { const t = ansText(a); if (t) R.answers[k] = t; });
    R.merge = {}; R.bad = {}; uniqueScore(R);
  } else if (r.type === "bluff") {
    // writing closes; build the voting list from the fakes plus the truth, then open voting on the phones
    R.fakes = {}; Object.entries(liveAns()).forEach(([k, a]) => { const t = ansText(a); if (t) R.fakes[k] = t; });
    const opts = [], seen = new Map();
    opts.push({ text: it.a, teams: [], truth: true }); seen.set(norm(it.a), 0);
    Object.entries(R.fakes).forEach(([k, t]) => {
      const n = norm(t);
      if (n === norm(it.a)) { R.found = R.found || []; R.found.push(+k); return; }
      if (seen.has(n)) opts[seen.get(n)].teams.push(+k); else { seen.set(n, opts.length); opts.push({ text: t, teams: [+k], truth: false }); }
    });
    R.options = shuffle2(opts); R.votes = {};
    q.stage = "vote"; q.t0 = Date.now();
    P2().setPrompt("choice", Object.assign(meta(), { title: "which one is real?", sub: it.q, options: R.options.map(o => o.text), noSelf: true }));
  }
  save(); renderHost();
}
function uniqueScore(R) {
  const groups = {};
  Object.entries(R.answers).forEach(([k, t]) => { if (R.bad[k]) return; const g = R.merge[k] || norm(t); (groups[g] = groups[g] || []).push(+k); });
  R.groups = groups; R.pts = {}; R.jok = 0; const each = +sc(round()).each || 2;
  Object.values(groups).forEach(ks => { if (ks.length === 1) R.pts[ks[0]] = each; });
}
function reveal() {
  const q = Q(), r = round(), it = item(), R = res(); if (!it || !R) return;
  if (r.type === "bluff" && q.stage === "vote") {
    P2().closePrompt();
    R.votes = {}; Object.entries(liveAns()).forEach(([k, a]) => { const L = a && a.v; const idx = typeof L === "string" ? L.charCodeAt(0) - 65 : -1; if (R.options[idx]) R.votes[k] = idx; });
    R.pts = {}; R.jok = 0; const s = sc(r);
    (R.found || []).forEach(k => { R.pts[k] = (R.pts[k] || 0) + s.find; });
    const fooled = {}; // 1 per team fooled, capped at 3 a fact so one lucky fake cannot swing the night
    Object.entries(R.votes).forEach(([k, idx]) => { const o = R.options[idx]; if (o.truth) R.pts[k] = (R.pts[k] || 0) + s.find; else o.teams.forEach(t => { if (String(t) !== k) fooled[t] = (fooled[t] || 0) + 1; }); });
    Object.entries(fooled).forEach(([t, n]) => { R.pts[t] = (R.pts[t] || 0) + Math.min(s.cap, n) * s.fool; });
  }
  if (BUZZ(r.type)) P2().closePrompt();
  q.stage = "reveal";
  if (!R.scored) { if (!q.ex && !R.jok) { R.base = Object.assign({}, R.pts || {}); jokerize(R.pts || (R.pts = {})); R.jok = 1; } R.logId = q.ex ? null : addPts(r.title + " " + (q.i + 1), R.pts); R.scored = true; }
  const answer = r.type === "map" ? it.q : r.type === "unique" ? null : r.type === "price" ? "£" + it.price.toFixed(2) : r.type === "elf" ? q.elf.shown + " elves" : r.type === "closest" ? fmtN(r, it, it.a) : r.type === "first" ? [it.a, it.b][firstIdx(it)] + " (" + yr([it.ya, it.yb][firstIdx(it)]) + ")" : it.a;
  P2().patchPrompt(Object.assign({ pts: R.pts || {}, answer, open: false, detail: detail(r, it, R) }, r.type === "map" ? { reveal: { lat: it.lat, lon: it.lon, name: it.q } } : {}));
  save(); renderHost();
}
function firstBuzz() {
  const q = Q(); if (q.manualBuzz != null) return q.manualBuzz;
  const L = S.live || {}, lk = (L.prompt && L.prompt.locked) || []; const b = (L.buzz || []).find(x => !lk.includes(x.team)); return b ? b.team : null;
}
function judge(ok, half) {
  const q = Q(), R = res(), b = firstBuzz(); if (b == null || q.stage !== "ask") return;
  if (ok) { R.winner = b; R.pts = { [b]: half ? Math.round(pointsNow()) / 2 : pointsNow() }; R.jok = 0; q.manualBuzz = null; reveal(); }
  else { P2().lockTeam(b); if (round().type === "clue" || round().type === "pixel") P2().clearBuzz(true); /* clue ladder and pixel: everyone else gets a fresh buzz */ q.locked = Array.from(new Set([...(q.locked || []), b])); q.manualBuzz = null; if (q.pause) { q.t0 += Date.now() - q.pause; q.pause = 0; } save(); renderHost(); }
}
// paper rounds: after the last question, swap sheets and reveal answers one by one, then type scores
function startMarking() { const q = Q(); q.stage = "mark"; q.mi = -1; elfOff(); const sw = swapOf(), mk = {}, n = teamsN(); Object.entries(sw).forEach(([a, b]) => { mk[a] = { m: tname(b), g: tname((+a - 1 + n) % n) }; }); P2().setPrompt("idle", Object.assign(meta(), { n: null, how: null, rules: "swap sheets and mark them as the answers come up.", marks: mk })); save(); renderHost(); }
function finish() { const q = Q(), r = round(); q.stage = "done"; elfOff(); P2().setPrompt("idle", { round: "round " + (q.r + 1) + " · " + r.title, rules: "round over. check the TV for the scores." }); save(); renderHost(); }
function saveGrid(vals) {
  const q = Q(), r = round(), pts = {};
  const mult = PAPER(r.type) ? (+sc(r).each || 1) : 1;
  (S.teams || []).forEach((t, k) => { const el = document.getElementById("qg-" + k); const v = vals ? num(vals[k]) : el ? num(el.value) : null; if (v) pts[k] = v * mult; });
  const label = r.title + (q.stage === "score" && !PAPER(r.type) ? " " + (q.i + 1) + " (paper)" : "");
  const base = Object.assign({}, pts); jokerize(pts);
  const gk = q.r + ":grid"; if (PAPER(r.type) && q.results[gk]) dropLog(q.results[gk].logId);
  const lid = addPts(label, pts);
  if (PAPER(r.type)) { q.results[gk] = { scored: true, grid: true, pts, logId: lid }; finish(); }
  else { const R = res(); if (R) { R.pts = pts; R.base = base; R.jok = 1; R.over = null; R.scored = true; R.logId = lid; } q.stage = "reveal"; P2().patchPrompt({ pts, open: false }); save(); renderHost(); }
}
function primary() {
  const q = Q(), r = round(); if (!r) return;
  if (q.stage === "intro") return ask(hasEx(r) ? true : undefined);
  if (q.stage === "reveal") return ask();
  if (q.stage === "ask") {
    if (PAPER(r.type)) return q.ex ? reveal() : ask();
    if (r.type === "clue") { if ((q.clue || 0) < item().clues.length - 1) { q.clue = (q.clue || 0) + 1; q.manualBuzz = null; q.t0 = Date.now(); q.pause = 0; P2().clearBuzz(true); P2().patchPrompt({ clues: item().clues.slice(0, q.clue + 1), worth: worthAt(r, q.clue) }); save(); renderHost(); } else reveal(); return; }
    if (r.type === "pixel") return reveal();
    return closeAsk();
  }
  if (q.stage === "closed" || q.stage === "vote") return reveal();
  if (q.stage === "mark") { if (q.mi < r.items.length - 1) { q.mi++; P2().patchPrompt({ mark: markOf(r, q.mi) }); save(); renderHost(); } else { q.stage = "score"; save(); renderHost(); } return; }
  if (q.stage === "score") return saveGrid();
  if (q.stage === "done") { if (q.r < q.rounds.length - 1) startRound(q.r + 1); }
}
function primaryLabel() {
  const q = Q(), r = round(); if (!r) return "";
  const n = items(r).length, last = q.i >= n - 1;
  if (q.stage === "intro") return r.type === "elf" ? "ask the elf question →" : hasEx(r) ? "try the practice question →" : "ask the first one →";
  if (q.ex && q.stage === "reveal") return "start the real questions →";
  if (q.stage === "reveal") return last ? "finish the round →" : "next one →";
  if (q.stage === "ask") {
    if (PAPER(r.type) && q.ex) return "show the answer →";
    if (PAPER(r.type)) return last ? "start marking →" : "next " + (r.type === "tune" ? "song" : "question") + " →";
    if (r.type === "clue") return (q.clue || 0) < item().clues.length - 1 ? "next clue (now worth " + worthAt(r, (q.clue || 0) + 1) + ") →" : "nobody got it: reveal →";
    if (r.type === "pixel") return "nobody got it: reveal →";
    if (phonesDown() && PHONE(r.type)) return "close, then type scores →";
    if (r.type === "bluff") return "close writing, start voting →";
    return "close answers now";
  }
  if (q.stage === "closed" || q.stage === "vote") return "reveal on the tv →";
  if (q.stage === "mark") return q.mi < r.items.length - 1 ? "reveal answer " + (q.mi + 2) + " →" : "type the scores →";
  if (q.stage === "score") return "save scores →";
  if (q.stage === "done") return q.r < q.rounds.length - 1 ? "start round " + (q.r + 2) + " →" : "";
  return "";
}

// the elf warning counts down on its own
setInterval(() => { const el = document.getElementById("elfwarn"); if (!el) return; const n = elfNote(); if (!n) return; const h = elfHTML(); if (el.dataset.h !== h) { el.dataset.h = h; el.className = "elfwarn " + n.cls; el.innerHTML = h; } }, 200);
// timer + buzz watching runs on the host (it owns the phones); the tv only draws
setInterval(() => {
  if (view !== "host") return;
  const q = Q(), r = round(); if (!r || !(q.stage === "ask" || q.stage === "vote")) return;
  if (q.brk && q.brk.on) return;
  if (BUZZ(r.type) && q.stage === "ask") {
    const b = firstBuzz();
    if (b != null && !q.pause) { q.pause = Date.now(); save(); renderHost(); }
    if (r.type === "pixel" && !q.pause && Date.now() - q.t0 > r.dur * 1000 + 8000) reveal();
    const cd = r.type === "clue" ? askDur(r) : 0, cl = cd ? Math.ceil((q.t0 + cd * 1000 - (q.pause || Date.now())) / 1000) : 0;
    if (cd && cl <= 0 && !q.pause && b == null) { primary(); return; }
    const e = document.getElementById("qleft"); if (e) e.textContent = "worth " + pointsNow() + (cd ? " · " + Math.max(0, cl) + "s on this clue" + (q.pause ? " · paused" : "") : "");
    return;
  }
  if (PAPER(r.type)) {
    const pd = askDur(r); if (q.stage !== "ask" || !pd) return;
    const pl2 = Math.ceil((q.t0 + pd * 1000 - (q.pause || Date.now())) / 1000), pe = document.getElementById("qleft");
    if (pe) pe.textContent = pl2 > 0 ? pl2 + "s left" + (q.pause ? " · paused" : "") : "time's up: move on when you're ready";
    return;
  }
  liveList(q, r);
  const dur = q.stage === "vote" ? voteDur(r) : askDur(r); if (!dur) return;
  const left = Math.ceil((q.t0 + dur * 1000 - (q.pause || Date.now())) / 1000);
  const el = document.getElementById("qleft"); if (el) el.textContent = Math.max(0, left) + "s left" + (q.pause ? " · paused" : "");
  const got = Object.keys(liveAns()).length, ga = document.getElementById("qgot"); if (ga) ga.textContent = phonesDown() ? "phones off: paper answers" : got + " of " + teamsN() + " in";
  const pr = (S.live && S.live.prompt) || {};
  if (left > 0 && left <= 10 && !q.pause && pr.open && !pr.last && !phonesDown()) P2().patchPrompt({ last: Date.now() + left * 1000 });
  if (left <= 0 && !q.pause) { if (q.stage === "vote") reveal(); else closeAsk(); }
}, 250);

// answers as they arrive, each with "send back" so a team can answer again
let liveSig = "";
function liveList(q, r) {
  const box = document.getElementById("qlive"); if (!box) return;
  const it = item(), R = res(), A = liveAns();
  const pr = (S.live && S.live.prompt) || {}, kind = pr.kind, open = !!pr.open;
  const sig = q.stage + kind + open + teamsN() + JSON.stringify(A); if (sig === liveSig && box.childElementCount) return; liveSig = sig;
  const keep = {}; box.querySelectorAll("input[data-ty]").forEach(i => { if (i.value) keep[i.dataset.ty] = i.value; });
  const foc = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.ty : null;
  const entry = k => {
    if (!open) return '<span class="sub">no answer</span>';
    if (kind === "choice") { const n = q.stage === "vote" && R && R.options ? R.options.length : 2; return '<span class="tyrow"><span class="sub">no phone? tap for them</span>' + Array.from({ length: n }, (_, i) => '<button class="btn sm" data-q="tyc" data-k="' + k + '" data-v="' + String.fromCharCode(65 + i) + '">' + String.fromCharCode(65 + i) + '</button>').join("") + '</span>'; }
    if (kind === "text" || kind === "number") return '<span class="tyrow"><input data-ty="' + k + '"' + (kind === "number" ? ' type="number" step="any" inputmode="decimal"' : ' maxlength="40"') + ' placeholder="no phone? type their answer" aria-label="answer for ' + esc3(tname(k)) + '"><button class="btn sm" data-q="ty" data-k="' + k + '">enter</button></span>';
    return '<span class="sub">no pin yet</span>';
  };
  const show = a => {
    const v = a && a.v; if (v == null) return "";
    if (typeof v === "object" && "lat" in v) return Math.round(miles(v, it)).toLocaleString() + " mi away";
    if (r.type === "price") return "£" + (+v).toFixed(2) + (+v > it.price ? " · bust" : "");
    if (r.type === "first") return v + ": " + (v === "A" ? it.a : it.b);
    if (r.type === "closest") return fmtN(r, it, v);
    if (q.stage === "vote" && R && R.options) { const o = R.options[String(v).charCodeAt(0) - 65]; return v + ": " + (o ? o.text : ""); }
    const t = String(v), clash = r.type === "bluff" && norm(t) === norm(it.a);
    return "“" + t + "”" + (clash ? " · that's the real answer!" : "");
  };
  const ks = (S.teams || []).map((t, k) => String(k));
  box.innerHTML = ks.length ? ks.map(k => '<div class="pitem"><b>' + esc3(tname(k)) + '</b>' + (A[k] ? '<span>' + esc3(show(A[k])) + (A[k].host ? ' · entered by you' : '') + '</span><span class="grow"></span><button class="btn sm" data-q="sendback" data-k="' + k + '">send back</button>' : '<span class="grow"></span>' + entry(k)) + '</div>').join("") : '<p class="sub">answers appear here as they come in.</p>';
  Object.entries(keep).forEach(([k, v]) => { const i = box.querySelector('input[data-ty="' + k + '"]'); if (i) i.value = v; });
  if (foc != null) { const i = box.querySelector('input[data-ty="' + foc + '"]'); if (i) i.focus(); }
}

/* ---------- run show screen ---------- */
let openR = null;
const itemLabel = (r, it) => r.type === "tune" || r.type === "clue" || r.type === "pixel" ? it.a : r.type === "first" ? it.a + " / " + it.b : it.q;
const STAGE = { intro: "round intro", ask: "answers open", closed: "answers closed", vote: "voting", reveal: "answer shown", mark: "marking", score: "type the scores", done: "scoreboard" };
function sheetHTML(q) {
  const cur = openR == null ? q.r : openR;
  let h = '<div class="ph"><h3>run sheet</h3><span class="sub">tap any question to put it on the tv</span></div><ol class="sheet">';
  q.rounds.forEach((x, k) => {
    const its = items(x), open = k === cur, done = k < q.r || (k === q.r && q.stage === "done");
    h += '<li class="' + (k === q.r ? 'on' : '') + (open ? ' open' : '') + '"><button class="shr" data-q="open" data-r="' + k + '" aria-expanded="' + open + '"><b>' + (k + 1) + '</b><span>' + esc3(x.title) + '<small>' + TYPES[x.type].how + ' · ' + its.length + ' · ~' + Math.round(estMin(x)) + ' min</small></span>' + (k === q.r ? '<em class="chip">' + (q.stage === "done" ? 'done' : 'now') + '</em>' : done ? '<em class="tick">✓</em>' : '') + '</button>';
    if (open) h += '<ol class="shq"><li><button data-q="goto" data-r="' + k + '" data-i="-1" class="' + (k === q.r && q.stage === "intro" ? 'now' : '') + '"><b>›</b><span>round intro and rules</span></button></li>' +
      its.map((it, i) => { const R = q.results[k + ":" + i], now = k === q.r && i === q.i && q.stage !== "intro" && q.stage !== "done"; return '<li><button data-q="goto" data-r="' + k + '" data-i="' + i + '" class="' + (now ? 'now' : '') + '"><b>' + (i + 1) + '</b><span>' + esc3(x.type === "elf" ? "how many times did you spot the elf?" : itemLabel(x, it)) + '</span>' + (R && R.scored ? '<em class="tick">✓</em>' : '') + '</button></li>'; }).join("") + '</ol>';
    h += '</li>';
  });
  return h + '</ol><label class="switch" title="flip every phone round to pen and paper"><input type="checkbox" id="qdown"' + (q.phonesDown ? ' checked' : '') + '><i></i>phones down: run phone rounds on paper</label>' +
    '<details class="tieset"><summary>tie-breaker question</summary><p class="sub">only used if teams finish level at the top. you get a button for it after the last round.</p>' + tieFields() + '</details>' +
    '<div class="row"><button class="btn sm" data-q="results">save the results (spreadsheet)</button></div>' +
    '<div class="row"><button class="btn sm warn" data-q="zero">reset all scores</button><button class="btn sm warn" data-q="fresh" title="after a rehearsal: clears scores, answers, the elf count and the show clock. your rounds and questions stay.">reset the show</button></div>';
}
function html() {
  const q = Q(), r = round();
  if (!q.rounds.length) return '<section class="panel lead"><h2>run show</h2><p class="sub">no rounds yet. build them in the quiz builder tab, then come back here to run them.</p></section>';
  if (r) return '<section class="show"><div class="shownow panel lead">' + nowHTML(q, r) + '</div><aside class="showsheet panel">' + sheetHTML(q) + '</aside></section>';
  return '';
}
function nowHTML(q, r) {
  const it = item(), R = res(), n = items(r).length;
  let h = '<div class="qnow">' + (S.phase !== "quiz" ? '<div class="banner info">the tv is not showing the quiz yet.<button class="btn sm main" data-q="tvquiz">put the quiz on the tv</button></div>' : '') +
    '<div class="nowhead"><div><p class="sub">round ' + (q.r + 1) + ' of ' + q.rounds.length + ' · ' + TYPES[r.type].how + '</p><h2>' + esc3(r.title) + '</h2></div><span class="grow"></span><span class="stagepill s-' + q.stage + '">' + (q.review ? 'looking back' : STAGE[q.stage] || q.stage) + '</span><span class="chip big">' + (q.i >= 0 ? Math.min(q.i + 1, n) + ' of ' + n : 'not started') + '</span></div>';
  if (q.brk && q.brk.on) h += '<div class="banner info">a break is on the tv. timers are paused.<button class="btn sm main" data-x="brkend">end the break</button></div>';
  if (q.prac && q.prac.on) h += '<div class="banner info">the practice question is on the tv and the phones.<button class="btn sm main" data-x="pracend">end practice</button></div>';
  if (q.stage === "done" && q.r === q.rounds.length - 1 && tiedTop().length) { const ks = tiedTop(); h += '<div class="tiebox"><b>' + ks.map(k => esc3(tname(k))).join(" and ") + ' are level on ' + (q.scores[ks[0]] || 0) + '.</b><span class="sub">run one closest-wins question just for them. the winner gets 1 point. everyone else can play along but cannot score.</span>' + tieFields() + '<div class="row"><button class="btn main" data-q="tie">run the tie-breaker →</button><span class="sub" id="tiemsg"></span></div></div>'; }
  if (q.ex && q.stage !== "intro") h += '<div class="banner info">practice question: it shows everyone how this round works. no points are added.</div>';
  if (q.review) h += '<p class="sub">this one is already scored. the tv shows its answer again. nothing changes unless you ask it again.</p>';
  h += jokHTML(q, r);
  if (q.stage === "intro") h += '<p class="sub">the tv shows the round title and rules. ' + (hasEx(r) ? 'next comes a practice question (no points), so everyone sees how the round works.' : 'start when everyone is ready.') + (r.type === "elf" ? ' the elf has appeared <b>' + q.elf.shown + '</b> times.' : '') + '</p>';
  if (q.stage === "done") h += '<p class="sub">round finished. the tv shows the scores.</p>';
  if (q.stage === "mark") { const m = r.items[q.mi]; h += m ? qitem("answer " + (q.mi + 1) + " on the tv", r.type === "tune" ? m.a : m.a, r.type === "tune" ? "" : m.q) : '<p class="sub">the tv says "swap sheets for marking". reveal the answers one by one.</p>'; }
  if (q.stage === "score") h += gridHTML(r);
  if (it && (q.stage === "ask" || q.stage === "closed" || q.stage === "vote" || q.stage === "reveal")) {
    if (r.type === "map") h += qitem("where is", it.q, it.map + " map · answer " + it.lat.toFixed(3) + ", " + it.lon.toFixed(3));
    if (r.type === "unique") h += qitem("prompt", it.q, "");
    if (r.type === "bluff") h += qitem("fact", it.q, "real answer: " + it.a);
    if (r.type === "price") h += qitem("item", it.q, "price: £" + it.price.toFixed(2));
    if (r.type === "first") h += qitem("which came first?", it.a + " or " + it.b, "answer: " + [it.a, it.b][firstIdx(it)] + " · " + it.a + " " + yr(it.ya) + ", " + it.b + " " + yr(it.yb));
    if (r.type === "closest") h += qitem("question", it.q, "answer: " + fmtN(r, it, it.a));
    if (r.type === "elf") h += qitem("spot the elf", "how many times?", "the real answer: " + q.elf.shown);
    if (r.type === "clue") h += qitem("answer", it.a, "clue " + ((q.clue || 0) + 1) + " of " + it.clues.length + ": " + it.clues[q.clue || 0]);
    if (r.type === "pixel") h += qitem("answer", it.a, "");
    if (r.type === "paper") h += qitem(q.ex ? "practice question" : "question " + (q.i + 1), it.q, "answer: " + it.a + (it.note ? " · " + it.note : ""));
    if (r.type === "tune") h += qitem(q.ex ? "practice song (hum it or play it now)" : "song " + (q.i + 1) + " (play it now)", it.a, it.note || "");
    if (q.elf.now) { const n = elfNote(); h += '<div class="elfwarn ' + n.cls + '" id="elfwarn" role="status">' + elfHTML() + '</div>'; }
    if ((q.stage === "ask" || q.stage === "vote") && (!PAPER(r.type) || askDur(r))) h += '<p class="qtime"><b id="qleft"></b> <span id="qgot"></span></p>';
    if ((q.stage === "ask" || q.stage === "vote") && !BUZZ(r.type) && !PAPER(r.type) && !(phonesDown() && PHONE(r.type))) h += '<div class="plist" id="qlive"></div>';
    if (BUZZ(r.type) && q.stage === "ask") {
      const b = firstBuzz(), lk = q.locked || [];
      h += b != null ? '<div class="qjudge"><b>' + esc3(tname(b)) + '</b> buzzed. worth ' + pointsNow() + '.<span class="grow"></span><button class="btn main" data-q="right">right</button><button class="btn" data-q="half" title="close enough: half the points">\u00bd close enough</button><button class="btn warn" data-q="wrong">wrong, lock out</button></div>' : '<p class="sub">waiting for a buzz…</p>';
      h += '<div class="row"><span class="sub">hands up instead?</span>' + (S.teams || []).map((t, k) => '<button class="btn sm" data-q="mbuzz" data-k="' + k + '"' + (lk.includes(k) ? ' disabled' : '') + '>' + esc3(t.name) + '</button>').join("") + '</div>';
    }
    if (R) h += resultHTML(r, R, q);
    if (q.stage === "reveal" && R && R.scored && !q.ex && r.type !== "elf") h += amendHTML(r, R);
  }
  const label = primaryLabel();
  const nx = q.stage !== "done" && (q.stage === "intro" && hasEx(r) ? EXQ[r.type] : items(r)[q.ex ? 0 : q.i + 1]), canBack = !(q.stage === "intro" && q.r === 0);
  h += '<div class="nowctl"><button class="btn" data-q="back"' + (canBack ? '' : ' disabled') + '>← back</button>' + (label ? '<button class="btn main big" data-q="primary">' + label + '</button>' : '<span class="sub grow">that was the last round. the tv shows the final scores.</span><button class="btn" data-q="winpic">save the results picture</button>') +
    ((q.stage === "vote" || (q.stage === "ask" && askDur(r))) && !(BUZZ(r.type) && firstBuzz() != null) ? '<button class="btn" data-q="hold">' + (q.pause ? '▶ resume timer' : '❚❚ pause timer') + '</button>' : '') +
    ((q.stage === "vote" || (q.stage === "ask" && askDur(r))) && r.type !== "pixel" ? '<button class="btn" data-q="more">+10 seconds</button>' : '') +
    (q.stage === "reveal" && !q.review && !PAPER(r.type) && r.type !== "elf" && R && R.scored ? '<button class="btn warn" data-q="unjudge">↶ undo this result</button>' : '') +
    (q.review ? '<button class="btn warn" data-q="reask">ask it again (takes its points back)</button>' : '') + '</div>' +
    (nx && r.type !== "elf" ? '<p class="sub nextup">next: ' + esc3(itemLabel(r, nx)) + '</p>' : '') +
    '<p class="sub">space or → does the main button. ← goes back. tap any question on the run sheet to jump to it.</p>' + extrasHTML(q, r) + '</div>';
  return h;
}
const half = d => '<button class="btn sm" data-q="%" data-k="#" data-d="' + d + '">' + fmtP(d).replace("+1", "+1").replace("\u22121", "\u22121") + '</button>';
const sh = n => fmtP(n).replace(/^[+]/, "");
const steps = (a, k) => [-1, -.5, .5, 1].map(d => half(d).replace("%", a).replace("#", k)).join("");
function jokHTML(q, r) {
  if (!jokersOn() || r.tb || !(q.stage === "intro" || (q.ex && q.i < 0)) || !teamsN()) return "";
  const J = q.jokers || {};
  return '<div class="jok"><span class="sub">jokers: a team can double its points on this round (once a night). teams tap it on their phone, or tap it here for them:</span><div class="row">' + (S.teams || []).map((t, k) => { const on = J[k] === q.r, used = J[k] != null && !on; return '<button class="btn sm' + (on ? ' main' : '') + '" data-q="jok" data-k="' + k + '"' + (used ? ' disabled title="joker already used in round ' + (J[k] + 1) + '"' : '') + '>' + (on ? '\ud83c\udccf ' : '') + esc3(t.name) + (used ? ' (used)' : '') + '</button>'; }).join("") + '</div></div>';
}
function amendHTML(r, R) {
  return '<details class="amend"' + (amendOpen ? ' open' : '') + '><summary>re-mark an answer (marked right but it was wrong, or the other way)</summary><p class="sub">change a team\u2019s points for this question. scores and phones update.</p>' +
    (S.teams || []).map((t, k) => '<div class="pitem"><b>' + esc3(t.name) + '</b><span class="chip">' + sh(+(R.pts || {})[k] || 0) + '</span><span class="grow"></span>' + steps("amend", k) + '</div>').join("") + '</details>';
}
const MSGS = ["food\u2019s here!", "5-minute break", "last orders at the bar", "phones down, please", "next round in 2 minutes", "quiet please: question coming"];
let extrasOpen = false, amendOpen = false, xTeam = 0, xMsg = "";
function extrasHTML(q, r) {
  const T = S.teams || [], pr = (S.live && S.live.prompt) || {}, m = S.msg && S.msg.until > Date.now() ? S.msg.text : "";
  return '<details class="qextra"' + (extrasOpen ? ' open' : '') + '><summary>score fixes, bonuses and messages</summary>' +
    '<h4>add or take points</h4>' + T.map((t, k) => '<div class="pitem"><b>' + esc3(t.name) + '</b><span class="chip">' + sh(q.scores[k] || 0) + '</span><span class="grow"></span>' + steps("adj", k) + '</div>').join("") +
    '<h4>bonus or penalty</h4><div class="row"><select id="qxteam" aria-label="which team">' + T.map((t, k) => '<option value="' + k + '"' + (k === xTeam ? ' selected' : '') + '>' + esc3(t.name) + '</option>').join("") + '</select>' + REASONS.map(([id, l, d], i) => '<button class="btn sm' + (d < 0 ? ' warn' : '') + '" data-q="adjr" data-i="' + i + '">' + fmtP(d) + ' ' + l + '</button>').join("") + '</div>' +
    '<h4>tell everyone</h4><p class="sub">shows on the TV and every phone for a minute.' + (m ? ' now showing: <b>' + esc3(m) + '</b> <button class="linkbtn" data-q="msgx">clear it</button>' : '') + '</p><div class="row">' + MSGS.map(t => '<button class="btn sm" data-q="msg" data-t="' + esc3(t) + '">' + esc3(t) + '</button>').join("") + '</div><div class="row"><input id="qmsg" maxlength="120" placeholder="or type your own message" value="' + esc3(xMsg) + '"><button class="btn sm main" data-q="msgc">send</button></div>' +
    (pr.open && q.stage === "ask" ? '<div class="row"><button class="btn sm" data-q="lastcall">last call: tell phones 10 seconds left</button></div>' : '') +
    '<h4>jokers</h4><label class="switch"><input type="checkbox" id="qjoks"' + (jokersOn() ? ' checked' : '') + '><i></i>each team can play one joker for double points on a round</label>' +
    '</details>';
}
function gridHTML(r) {
  const each = +sc(r).each || 1;
  return '<div class="qgrid"><p class="sub">' + (PAPER(r.type) ? 'type how many ' + (r.type === "tune" ? 'ticks (songs + artists)' : 'right answers') + ' each team got' + (each !== 1 ? ': each is worth ' + each + ', worked out for you' : '') : 'type each team\'s points') + ', then save.</p>' + (S.teams || []).map((t, k) => '<label class="qg"><span>' + esc3(t.name) + '</span><input type="number" inputmode="decimal" id="qg-' + k + '" min="-20" max="100" step="1" placeholder="0"></label>').join("") + '</div>';
}
const qitem = (l, v, s) => '<div class="qitem"><span class="sub">' + l + '</span><b>' + esc3(v) + '</b>' + (s ? '<span class="sub">' + esc3(s) + '</span>' : '') + '</div>';
function resultHTML(r, R, q) {
  const row = (k, mid, pts, extra) => '<div class="pitem"><b>' + esc3(tname(k)) + '</b><span>' + mid + '</span><span class="grow"></span>' + (extra || '') + (pts ? '<span class="chip">+' + pts + '</span>' : '') + '</div>';
  if (r.type === "map" && R.order) return '<div class="plist">' + (R.order.length ? R.order.map(k => row(k, Math.round(R.dist[k]) + ' mi', R.pts[k])).join("") : '<p class="sub">no pins came in.</p>') + '</div>';
  if (NUMQ(r.type) && R.answers) return '<div class="plist">' + (Object.keys(R.answers).length ? R.order.concat(R.bust || []).map(k => row(k, esc3(fmtN(r, item(), R.answers[k])) + ((R.bust || []).includes(k) ? ' · bust' : ''), R.pts[k])).join("") : '<p class="sub">no answers came in.</p>') + '</div>' + (R.rescued ? '<p class="sub">everyone went over, so the closest gets 1.</p>' : '');
  if (r.type === "first" && R.votes) { const ks = Object.keys(R.votes), it = item(); return '<div class="plist">' + (ks.length ? ks.map(k => row(k, esc3(R.votes[k] ? it.b : it.a) + (R.votes[k] === R.right ? ' · right' : ' · wrong'), R.pts[k])).join("") : '<p class="sub">no answers came in.</p>') + '</div>'; }
  if (r.type === "unique" && R.answers) {
    const ks = Object.keys(R.answers);
    const sel = window._qsel != null && R.answers[window._qsel] != null ? window._qsel : null;
    const tip = q.stage !== "closed" ? '' : sel != null ? '<p class="sub mergetip">now tap <b>same as this</b> on the answer that matches “' + esc3(R.answers[sel]) + '”, or <b>cancel</b>.</p>' : '<p class="sub">same answer spelt differently (Posh / Victoria Beckham)? tap <b>merge</b> on one, then <b>same as this</b> on the other. mark nonsense as wrong.</p>';
    return tip + '<div class="plist">' + (ks.length ? ks.map(k => {
      const g = R.merge[k] || norm(R.answers[k]), clash = R.groups[g] && R.groups[g].length > 1;
      const twin = R.merge[k] ? ks.find(x => x !== k && (R.merge[x] || norm(R.answers[x])) === g && !R.merge[x]) : null;
      const btn = sel == null ? '<button class="btn sm" data-q="sel" data-k="' + k + '">merge</button>' : sel === k ? '<button class="btn sm on" data-q="sel" data-k="' + k + '">cancel</button>' : '<button class="btn sm main" data-q="sel" data-k="' + k + '">same as this</button>';
      return row(k, '“' + esc3(R.answers[k]) + '”' + (R.bad[k] ? ' · wrong' : R.merge[k] ? ' · merged' + (twin != null ? ' with “' + esc3(R.answers[twin]) + '”' : '') : clash ? ' · clash' : ''), R.pts[k],
        (q.stage === "closed" ? (R.merge[k] && sel == null ? '<button class="btn sm" data-q="unmerge" data-k="' + k + '">unmerge</button>' : btn) + '<button class="btn sm warn" data-q="bad" data-k="' + k + '">' + (R.bad[k] ? 'undo' : 'wrong') + '</button>' : ''));
    }).join("") : '<p class="sub">no answers came in.</p>') + '</div>';
  }
  if (r.type === "bluff" && R.options) return '<div class="plist">' + R.options.map((o, i) => '<div class="pitem' + (o.truth ? ' on' : '') + '"><b>' + String.fromCharCode(65 + i) + '</b><span>' + esc3(o.text) + (o.truth ? ' · real' : ' · by ' + o.teams.map(t => esc3(tname(t))).join(", ")) + '</span><span class="grow"></span><span class="sub">' + Object.values(R.votes || {}).filter(v => v === i).length + ' votes</span></div>').join("") +
    ((R.found || []).length ? '<p class="sub">wrote the real answer: ' + R.found.map(t => esc3(tname(t))).join(", ") + ' (+' + (sc(r).find != null ? sc(r).find : 3) + ' each)</p>' : '') + '</div>' +
    (q.stage === "reveal" ? '<div class="plist">' + Object.entries(R.pts).map(([k, p]) => row(k, '', p)).join("") + '</div>' : '');
  if (BUZZ(r.type) && q.stage === "reveal") return '<p class="sub">' + (R.winner != null ? esc3(tname(R.winner)) + ' got it (+' + R.pts[R.winner] + ')' : 'nobody got it') + '</p>';
  return "";
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-q]"); if (!b || view !== "host") return;
  const a = b.dataset.q, q = Q(), R = res();
  if (a === "primary") primary();
  else if (a === "more") { q.t0 += 10000; P2().patchPrompt({ last: null }); save(); }
  else if (a === "hold") { if (q.pause) { q.t0 += Date.now() - q.pause; q.pause = 0; } else q.pause = Date.now(); save(); renderHost(); }
  else if (a === "unjudge") unjudge();
  else if (a === "go") { leave(); startRound(+b.dataset.r); }
  else if (a === "goto") { openR = null; goto(+b.dataset.r, +b.dataset.i); }
  else if (a === "open") { const k = +b.dataset.r; openR = (openR == null ? q.r : openR) === k ? -1 : k; renderHost(); }
  else if (a === "back") back();
  else if (a === "reask") reask();
  else if (a === "tvquiz") { ensureTv(); save(); renderHost(); }
  else if (a === "restart") { if (b.dataset.arm) startRound(q.r); else { b.dataset.arm = 1; b.textContent = "tap again (keeps scores)"; } }
  else if (a === "zero") { if (b.dataset.arm) { q.scores = {}; q.log = []; Object.values(q.results).forEach(x => x.scored = false); save(); renderHost(); } else { b.dataset.arm = 1; b.textContent = "tap again to reset"; } }
  else if (a === "fresh") { if (b.dataset.arm) { leave(); q.rounds = q.rounds.filter(x => !x.tb); Object.assign(q, { scores: {}, log: [], results: {}, seen: {}, started: 0, r: 0, i: -1, stage: "intro", mi: -1, review: false, locked: [], pause: 0, brk: null, prac: null }); q.elf.shown = 0; q.elf.now = null; P2().setPrompt("idle"); save(); renderHost(); } else { b.dataset.arm = 1; b.textContent = "tap again: clears scores, answers, elf, clock"; } }
  else if (a === "undo") undo();
  else if (a === "tie") { if (!runTie()) { const m = document.getElementById("tiemsg"); if (m) m.textContent = "type a question and a number answer first."; } }
  else if (a === "results") saveResults();
  else if (a === "ty") { const i = document.querySelector('#qlive input[data-ty="' + b.dataset.k + '"]'), raw = i ? i.value.trim() : "", pk = ((S.live || {}).prompt || {}).kind, v = pk === "number" ? num(raw) : raw; if (v != null && v !== "") { i.value = ""; P2().hostAnswer(+b.dataset.k, v); liveSig = ""; } }
  else if (a === "tyc") { P2().hostAnswer(+b.dataset.k, b.dataset.v); liveSig = ""; }
  else if (a === "adj") adjust(+b.dataset.k, +b.dataset.d);
  else if (a === "adjr") { const t = document.getElementById("qxteam"), x = REASONS[+b.dataset.i]; if (t && x) adjust(+t.value, x[2], x[1]); }
  else if (a === "amend") { amendOpen = true; amend(+b.dataset.k, +b.dataset.d); }
  else if (a === "half") judge(true, true);
  else if (a === "jok") { const k = +b.dataset.k; if (!playJoker(k, true)) playJoker(k); }
  else if (a === "msg") { P2().msg && P2().msg(b.dataset.t); renderHost(); }
  else if (a === "msgc") { const i = document.getElementById("qmsg"); if (i && i.value.trim()) { P2().msg && P2().msg(i.value); xMsg = ""; renderHost(); } }
  else if (a === "msgx") { P2().msg && P2().msg(""); renderHost(); }
  else if (a === "lastcall") act("lastcall");
  else if (a === "winpic") import("./winners.js").then(m => m.saveWinners(window.quizTitle ? quizTitle() : "quiz night", (S.teams || []).map((t, k) => ({ name: t.name, score: q.scores[k] || 0, color: TEAM_COLS[k % TEAM_COLS.length] })))).catch(() => {});
  else if (a === "sendback") { P2().sendBack(+b.dataset.k); liveSig = ""; }
  else if (a === "right") judge(true);
  else if (a === "wrong") judge(false);
  else if (a === "mbuzz") { q.manualBuzz = +b.dataset.k; if (!q.pause) q.pause = Date.now(); save(); renderHost(); }
  else if (a === "unmerge" && R) { delete R.merge[b.dataset.k]; uniqueScore(R); save(); renderHost(); }
  else if (a === "bad" && R) { R.bad[b.dataset.k] = !R.bad[b.dataset.k]; uniqueScore(R); save(); renderHost(); }
  else if (a === "sel" && R) {
    const k = b.dataset.k;
    if (window._qsel == null) window._qsel = k;
    else { if (window._qsel !== k) { const g = R.merge[window._qsel] || norm(R.answers[window._qsel]); const old = R.merge[k] || norm(R.answers[k]); Object.keys(R.answers).forEach(x => { if ((R.merge[x] || norm(R.answers[x])) === old) R.merge[x] = g; }); uniqueScore(R); save(); } window._qsel = null; }
    renderHost();
  }
});
document.addEventListener("change", e => {
  if (e.target.id === "qdown") { Q().phonesDown = e.target.checked; save(); renderHost(); }
  if (e.target.id === "qxteam") xTeam = +e.target.value;
  if (e.target.id === "qjoks") { Q().noJokers = !e.target.checked; save(); renderHost(); }
  if (e.target.dataset.tie && view === "host") { const q = Q(); q.tieq = Object.assign({}, tieQ()); q.tieq[e.target.dataset.tie] = e.target.value; save(); document.querySelectorAll('[data-tie="' + e.target.dataset.tie + '"]').forEach(i => { if (i !== e.target) i.value = e.target.value; }); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.ty != null) { const b = document.querySelector('#qlive [data-q="ty"][data-k="' + e.target.dataset.ty + '"]'); if (b) b.click(); } });
/* ---------- what the host reads out, and the phone remote ---------- */
// one short line for the host to say at each moment, in plain words
function sayLine() {
  const q = Q(), r = round(); if (!r) return "";
  const it = item(), n = q.r + 1;
  if (q.brk && q.brk.on) return "Time for a break. Back in a few minutes.";
  if (q.stage === "intro") return "Round " + n + ": " + r.title + ". " + rulesText(r).replace(/^./, c => c.toUpperCase()) + (hasEx(r) ? " First, a practice one so you can see how it works." : "");
  if (q.stage === "ask" && it) {
    const pre = q.ex ? "Practice question, no points. " : "";
    if (r.type === "paper") return pre + it.q;
    if (r.type === "tune") return pre + "Here's " + (q.ex ? "the practice song" : "song " + (q.i + 1)) + ". Write down the song and who sings it.";
    if (r.type === "map") return pre + "Where is " + it.q + "? Drop a pin on your phone.";
    if (r.type === "first") return pre + "Which came first: " + it.a + ", or " + it.b + "? Tap it on your phone.";
    if (r.type === "price") return pre + "How much is " + it.q.replace(/^an? /i, "the ").replace(/^./, c => c.toLowerCase()) + "? Don't go over.";
    if (r.type === "clue") return pre + "Who or what am I? " + it.clues[q.clue || 0];
    if (r.type === "pixel") return pre + "What's in the picture? Buzz as soon as you know.";
    if (r.type === "bluff") return pre + it.q.replace("____", "blank") + ". Write a fake answer that sounds real.";
    if (r.type === "elf") return "How many times did you spot the elf tonight? Put your count in your phone.";
    return pre + (it.q || "");
  }
  if (q.stage === "vote") return "Now pick which answer is the real one.";
  if (q.stage === "closed") return "Answers are in. Here comes the answer...";
  if (q.stage === "reveal") { const a = remoteAnswer(r, it); return a ? "The answer is " + a + "." : "Here's how everyone did."; }
  if (q.stage === "mark") { const m = r.items[q.mi]; return m ? "Answer " + (q.mi + 1) + ": " + m.a + "." : "Swap answer sheets with the team next to you, and mark them as I read out the answers."; }
  if (q.stage === "score") return "Hand the marked sheets back to me.";
  if (q.stage === "done") return q.r < q.rounds.length - 1 ? "Here are the scores after round " + n + "." : "And the winners are...";
  return "";
}
function remoteAnswer(r, it) {
  if (!it) return "";
  if (r.type === "map") return it.q;
  if (r.type === "unique") return "";
  if (r.type === "price") return "£" + (+it.price).toFixed(2);
  if (r.type === "elf") return Q().elf.shown + " elves";
  if (r.type === "closest") return fmtN(r, it, it.a);
  if (r.type === "first") return [it.a, it.b][firstIdx(it)] + " (" + yr([it.ya, it.yb][firstIdx(it)]) + ")";
  return String(it.a == null ? "" : it.a);
}
function remoteTitle(r, it) {
  const q = Q(); if (!it) return "";
  if (r.type === "map") return "where is " + it.q + "?";
  if (r.type === "first") return it.a + " or " + it.b + ": which came first?";
  if (r.type === "tune") return q.ex ? "practice song" : "song " + (q.i + 1) + ": play it now";
  if (r.type === "clue") return "clue " + ((q.clue || 0) + 1) + " of " + it.clues.length + ": " + it.clues[q.clue || 0];
  if (r.type === "pixel") return "what's in the picture?";
  if (r.type === "elf") return "how many times did you spot the elf?";
  if (r.type === "price") return "how much is: " + it.q;
  return it.q || "";
}
function remoteView() {
  const q = Q(), r = round(), on = (S.live && S.live.online) || {};
  const v = { phase: S.phase === "quiz" ? "quiz" : "setup", quiz: window.quizTitle ? quizTitle() : "quiz night", teams: (S.teams || []).map((t, k) => ({ k, name: t.name, score: q.scores[k] || 0, on: !!on[k], color: TEAM_COLS[k % TEAM_COLS.length] })), brk: !!(q.brk && q.brk.on), round: "", stage: "", title: "", answer: "", note: "", say: "", primary: "", canBack: false, left: null, paused: !!q.pause, hold: false, more: false, buzz: null, grid: null, gridHint: "" };
  if (!r) { v.stage = "no quiz loaded yet"; return v; }
  const it = item();
  v.round = "round " + (q.r + 1) + " of " + q.rounds.length + " · " + r.title;
  v.stage = q.ex && q.stage !== "intro" ? "practice question" : q.review ? "looking back" : STAGE[q.stage] || q.stage;
  if (it && ["ask", "closed", "vote", "reveal"].includes(q.stage)) { v.title = remoteTitle(r, it); v.answer = remoteAnswer(r, it); v.note = it.note || ""; }
  if (q.stage === "mark") { const m = r.items[q.mi]; if (m) { v.title = "answer " + (q.mi + 1) + (r.type === "tune" ? "" : ": " + m.q); v.answer = m.a; } }
  v.say = sayLine(); v.primary = primaryLabel(); v.canBack = !(q.stage === "intro" && q.r === 0);
  const dur = q.stage === "vote" ? voteDur(r) : q.stage === "ask" ? askDur(r) : 0;
  if (dur && r.type !== "pixel" && !(q.brk && q.brk.on)) v.left = Math.max(0, Math.ceil((q.t0 + dur * 1000 - (q.pause || Date.now())) / 1000));
  const b = BUZZ(r.type) && q.stage === "ask" ? firstBuzz() : null;
  v.hold = (q.stage === "vote" || (q.stage === "ask" && !!askDur(r))) && b == null;
  v.more = (q.stage === "vote" || (q.stage === "ask" && !!askDur(r))) && r.type !== "pixel";
  if (b != null) v.buzz = { team: tname(b), worth: pointsNow() };
  if ((q.stage === "ask" || q.stage === "vote") && !PAPER(r.type) && !BUZZ(r.type) && r.type !== "elf") v.got = phonesDown() ? "phones off: paper answers" : Object.keys(liveAns()).length + " of " + teamsN() + " answers in";
  const R = res();
  if (q.stage === "reveal" && R && it) {
    const d = detail(r, it, R), pts = R.pts || {};
    v.lines = (S.teams || []).map((t, k) => ({ name: t.name, text: d[k] || "", pts: +pts[k] || 0 })).filter(x => x.text || x.pts);
  }
  v.undo = q.stage === "reveal" && !q.ex && !q.review && !PAPER(r.type) && r.type !== "elf" && !!(R && R.scored);
  if (q.stage === "done" && q.r === q.rounds.length - 1) { const ks = tiedTop(); if (ks.length) v.tie = ks.map(k => tname(k)).join(" and ") + " are level on " + (q.scores[ks[0]] || 0); }
  v.join = !!(S.live && S.live.showJoin);
  v.half = b != null;
  if (q.stage === "reveal" && R && R.scored && !q.ex && r.type !== "elf") v.amend = (S.teams || []).map((t, k) => ({ k, name: t.name, pts: +(R.pts || {})[k] || 0 }));
  if (jokersOn() && !r.tb && (q.stage === "intro" || (q.ex && q.i < 0))) { const J = q.jokers || {}; v.jokers = (S.teams || []).map((t, k) => ({ k, name: t.name, on: J[k] === q.r, used: J[k] != null && J[k] !== q.r })); }
  const pr = (S.live && S.live.prompt) || {};
  v.lastcall = !!(pr.open && q.stage === "ask" && !pr.last && !BUZZ(r.type) && !PAPER(r.type));
  v.msg = S.msg && S.msg.until > Date.now() ? S.msg.text : "";
  v.msgs = MSGS; v.reasons = REASONS.map(x => [x[1], x[2]]);
  v.final = q.stage === "done" && q.r === q.rounds.length - 1 && !tiedTop().length;
  if (q.stage === "score") { v.grid = (S.teams || []).map((t, k) => ({ k, name: t.name })); v.gridHint = PAPER(r.type) ? "type how many " + (r.type === "tune" ? "ticks (songs and singers)" : "right answers") + " each team got" : "type each team's points"; }
  return v;
}
document.addEventListener("input", e => { if (e.target && e.target.id === "qmsg") xMsg = e.target.value; });
document.addEventListener("toggle", e => { const d = e.target; if (!d.classList) return; if (d.classList.contains("qextra")) extrasOpen = d.open; if (d.classList.contains("amend")) amendOpen = d.open; }, true);
// the same actions as the run show buttons, for the phone remote and the presenting keyboard
function act(a, v) {
  const q = Q(); if (!round() && a !== "brkend") return;
  if (a === "primary") primary();
  else if (a === "back") back();
  else if (a === "right") judge(true);
  else if (a === "wrong") judge(false);
  else if (a === "more") { q.t0 += 10000; P2().patchPrompt({ last: null }); save(); renderHost(); }
  else if (a === "hold") { if (q.pause) { q.t0 += Date.now() - q.pause; q.pause = 0; } else q.pause = Date.now(); save(); renderHost(); }
  else if (a === "grid" && q.stage === "score") saveGrid(v || {});
  else if (a === "break") setBreak(true, +v || 10);
  else if (a === "brkend") setBreak(false);
  else if (a === "unjudge") unjudge();
  else if (a === "tie") runTie();
  else if (a === "half") judge(true, true);
  else if (a === "amend" && v) amend(+v.k, +v.d);
  else if (a === "adj" && v) adjust(+v.k, +v.d, v.why ? String(v.why).slice(0, 40) : "");
  else if (a === "jok" && v != null) { if (!playJoker(+v, true)) playJoker(+v); }
  else if (a === "msg") { P2().msg && P2().msg(v ? String(v) : ""); renderHost(); }
  else if (a === "lastcall") { const pr = (S.live && S.live.prompt) || {}; if (pr.open) { P2().patchPrompt({ last: Date.now() + 10000 }); flash("last call: 10 seconds!", true); save(); renderHost(); } }
}
window.QuizHost = {
  html, playJoker, adjust, fmtP, jokerNames, swapOf, halfway, clock, Q, elfNote, act, remoteView, sayLine, estAll: () => Q().rounds.filter(r => !r.tb).reduce((s, x) => s + estMin(x), 0), setBreak, addBreak, setPractice, tiedTop, resultsCSV, current: () => ({ r: round(), it: item(), stage: Q().stage }),
  startRound, goto, back, key(e) { if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); primary(); } else if (e.key === "ArrowLeft") { e.preventDefault(); back(); } }
};
if (view === "host") { Q(); renderHost(); }
