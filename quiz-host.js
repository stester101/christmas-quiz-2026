// host side of the quiz itself: run sheet, each question's stages, the timer and scores.
// round content is pasted in on the night and kept in this browser only (never in the repo).
// round types: map (pin the map), unique (be unique), bluff (bluffage), clue (clue ladder buzzer), pixel (pixel reveal buzzer).

const esc3 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const norm = s => String(s || "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
export function Q() {
  if (!S.quiz) S.quiz = { rounds: [], r: 0, i: -1, stage: "intro", t0: 0, pause: 0, results: {}, scores: {} };
  return S.quiz;
}
export function miles(a, b) {
  const R = 3958.8, rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
const shuffle2 = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- round types: how to read pasted lines, defaults, and how each question runs ---------- */
export const TYPES = {
  map: {
    rules: "drop a pin. closest pin gets 3 points, then 2, then 1.",
    title: "pin the map", unit: "places", dur: 25, help: "place | map | lat, long   (map is uk, europe or world)",
    example: "Cardiff | uk | 51.48, -3.18\nParis | europe | 48.86, 2.35",
    parse(c) { const ll = (c[2] || "").split(/[,\s]+/).filter(Boolean).map(Number), map = (c[1] || "").toLowerCase(); if (!c[0] || ll.length < 2 || !ll.every(isFinite) || !["uk", "europe", "world"].includes(map)) return null; return { q: c[0], map, lat: ll[0], lon: ll[1] }; }
  },
  unique: {
    rules: "type an answer no other team will think of. unique answers score 2.",
    title: "be unique", unit: "prompts", dur: 30, help: "one prompt per line",
    example: "Name a planet\nName a type of cheese",
    parse(c) { return c[0] ? { q: c[0] } : null; }
  },
  bluff: {
    rules: "write a believable fake answer, then spot the real one. 2 for finding it, 1 for every team you fool.",
    title: "bluffage", unit: "facts", dur: 60, help: "fact with ____ for the blank | the real answer",
    example: "A group of owls is called a ____ | parliament",
    parse(c) { return c[0] && c[1] && c[0].includes("_") ? { q: c[0].replace(/_{2,}/, "____"), a: c[1] } : null; }
  },
  clue: {
    rules: "the clues get easier. buzz early for more points: 5 down to 1. wrong answers lock you out.",
    title: "clue ladder", unit: "ladders", dur: 0, help: "answer | clue 1 (hardest) | clue 2 | clue 3 | clue 4 | clue 5 (easiest)",
    example: "the Moon | I have almost no atmosphere | I control the tides | 12 people have walked on me | I orbit the Earth | I'm full once a month",
    parse(c) { const clues = c.slice(1).filter(Boolean); return c[0] && clues.length >= 2 ? { a: c[0], clues: clues.slice(0, 5) } : null; }
  },
  pixel: {
    rules: "the picture sharpens on the TV. buzz early for more points: 5 down to 1.",
    title: "pixel reveal", unit: "pictures", dur: 25, help: "answer | picture web address (https://...)",
    example: "the answer | https://example.com/picture.jpg",
    parse(c) { return c[0] && /^https:\/\//.test(c[1] || "") ? { a: c[0], img: c[1] } : null; }
  }
};
const round = () => Q().rounds[Q().r];
const item = () => { const r = round(); return r && r.items[Q().i]; };
const key = () => Q().r + ":" + Q().i;
const res = () => Q().results[key()];
const teamsN = () => (S.teams || []).length;
const tname = k => (S.teams && S.teams[k] && S.teams[k].name) || "team " + (+k + 1);
const P2 = () => window.Phones || { setPrompt() {}, closePrompt() {}, patchPrompt() {}, lockTeam() {}, clearBuzz() {} };
const liveAns = () => (S.live && S.live.answers) || {};
const ansText = a => a && typeof a.v === "string" ? a.v.trim().replace(/\s+/g, " ") : null;
const pointsNow = () => { // buzzer rounds: what a correct answer is worth right now
  const q = Q(), r = round(), it = item(); if (!r || !it) return 0;
  if (r.type === "clue") return Math.max(1, 5 - (q.clue || 0));
  const el = ((q.pause || Date.now()) - q.t0) / 1000;
  return Math.max(1, 5 - Math.floor(el / (r.dur / 5)));
};

/* ---------- stages ---------- */
function ask() {
  const q = Q(), r = round(); if (!r) return;
  if (q.i + 1 >= r.items.length) return finish();
  q.i++; q.stage = "ask"; q.t0 = Date.now(); q.pause = 0; q.clue = 0;
  const it = item();
  const m = meta();
  if (r.type === "map") P2().setPrompt("map", Object.assign(m, { map: it.map, title: "where is " + it.q + "?" }));
  else if (r.type === "unique") P2().setPrompt("text", Object.assign(m, { title: it.q, sub: "only answers no other team gives will score" }));
  else if (r.type === "bluff") P2().setPrompt("text", Object.assign(m, { title: "write a fake answer", sub: it.q, keep: true }));
  else if (r.type === "clue") P2().setPrompt("buzzer", Object.assign(m, { title: "who or what am I?", clues: it.clues.slice(0, 1), worth: 5 }));
  else P2().setPrompt("buzzer", Object.assign(m, { title: "what's in the picture?", sub: "watch the TV: it gets sharper. buzz early for more points." }));
  q.results[key()] = { scored: false, pts: {} };
  save(); renderHost();
}
function closeAsk() {
  const q = Q(), r = round(), it = item(), R = res(); if (!it || q.stage !== "ask") return;
  if (r.type === "map") {
    P2().closePrompt(); q.stage = "closed";
    const ans = {}, dist = {};
    Object.entries(liveAns()).forEach(([k, a]) => { const v = a && a.v; if (v && isFinite(v.lat) && isFinite(v.lon)) { ans[k] = { lat: v.lat, lon: v.lon }; dist[k] = miles(v, it); } });
    const order = Object.keys(dist).sort((a, b) => dist[a] - dist[b]); let place = 0, prev = null;
    order.forEach((k, idx) => { const d = Math.round(dist[k]); if (d !== prev) place = idx; prev = d; R.pts[k] = Math.max(0, 3 - place); });
    Object.assign(R, { answers: ans, dist, order });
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
      if (n === norm(it.a)) { R.found = R.found || []; R.found.push(+k); return; } // a team wrote the real answer: it's not a fake
      if (seen.has(n)) opts[seen.get(n)].teams.push(+k); else { seen.set(n, opts.length); opts.push({ text: t, teams: [+k], truth: false }); }
    });
    R.options = shuffle2(opts); R.votes = {};
    q.stage = "vote"; q.t0 = Date.now();
    P2().setPrompt("choice", Object.assign(meta(), { title: "which one is real?", sub: it.q, options: R.options.map(o => o.text), noSelf: true }));
  }
  save(); renderHost();
}
function uniqueScore(R) {
  // group answers (same wording, or merged by the host); an answer scores 2 if no other team gave it
  const groups = {};
  Object.entries(R.answers).forEach(([k, t]) => { if (R.bad[k]) return; const g = R.merge[k] || norm(t); (groups[g] = groups[g] || []).push(+k); });
  R.groups = groups; R.pts = {};
  Object.values(groups).forEach(ks => { if (ks.length === 1) R.pts[ks[0]] = 2; });
}
function reveal() {
  const q = Q(), r = round(), it = item(), R = res(); if (!it || !R) return;
  if (r.type === "bluff" && q.stage === "vote") {
    P2().closePrompt();
    R.votes = {}; Object.entries(liveAns()).forEach(([k, a]) => { const L = a && a.v; const idx = typeof L === "string" ? L.charCodeAt(0) - 65 : -1; if (R.options[idx]) R.votes[k] = idx; });
    R.pts = {};
    (R.found || []).forEach(k => { R.pts[k] = (R.pts[k] || 0) + 2; });
    Object.entries(R.votes).forEach(([k, idx]) => { const o = R.options[idx]; if (o.truth) R.pts[k] = (R.pts[k] || 0) + 2; else o.teams.forEach(t => { if (String(t) !== k) R.pts[t] = (R.pts[t] || 0) + 1; }); });
  }
  if (r.type === "clue" || r.type === "pixel") P2().closePrompt();
  q.stage = "reveal";
  if (!R.scored) { Object.entries(R.pts).forEach(([k, p]) => { q.scores[k] = (q.scores[k] || 0) + p; }); R.scored = true; }
  // phones show the answer and what their team scored
  const answer = r.type === "map" ? it.q : r.type === "unique" ? null : it.a;
  P2().patchPrompt(Object.assign({ pts: R.pts || {}, answer, open: false }, r.type === "map" ? { reveal: { lat: it.lat, lon: it.lon, name: it.q } } : {}));
  save(); renderHost();
}
function judge(ok) { // buzzer rounds: the first team still in the race got it right or wrong
  const q = Q(), R = res(), b = firstBuzz(); if (b == null || q.stage !== "ask") return;
  if (ok) { R.winner = b; R.pts = { [b]: pointsNow() }; reveal(); }
  else { P2().lockTeam(b); if (q.pause) { q.t0 += Date.now() - q.pause; q.pause = 0; } save(); renderHost(); }
}
function firstBuzz() { const L = S.live || {}, lk = (L.prompt && L.prompt.locked) || []; const b = (L.buzz || []).find(x => !lk.includes(x.team)); return b ? b.team : null; }
function finish() { const q = Q(), r = round(); q.stage = "done"; P2().setPrompt("idle", { round: "round " + (q.r + 1) + " · " + r.title, rules: "round over. check the TV for the scores." }); save(); renderHost(); }
function startRound(k) { const q = Q(); q.r = k; q.i = -1; q.stage = "intro"; const r = round(); P2().setPrompt("idle", { round: "round " + (k + 1) + " · " + r.title, rules: TYPES[r.type].rules }); save(); renderHost(); }
function meta() { const q = Q(), r = round(); return { round: "round " + (q.r + 1) + " · " + r.title, n: (q.i + 1) + " / " + r.items.length }; }
function primary() {
  const q = Q(), r = round(); if (!r) return;
  if (q.stage === "intro" || q.stage === "reveal") ask();
  else if (q.stage === "ask") { if (r.type === "clue") { if ((q.clue || 0) < item().clues.length - 1) { q.clue = (q.clue || 0) + 1; P2().patchPrompt({ clues: item().clues.slice(0, q.clue + 1), worth: Math.max(1, 5 - q.clue) }); save(); renderHost(); } else reveal(); } else if (r.type === "pixel") reveal(); else closeAsk(); }
  else if (q.stage === "closed" || q.stage === "vote") reveal();
}
function primaryLabel() {
  const q = Q(), r = round(); if (!r) return "";
  const last = q.i >= r.items.length - 1;
  if (q.stage === "intro") return "ask the first one →";
  if (q.stage === "reveal") return last ? "finish the round →" : "next one →";
  if (q.stage === "ask") {
    if (r.type === "clue") return (q.clue || 0) < item().clues.length - 1 ? "next clue (now worth " + Math.max(1, 4 - (q.clue || 0)) + ") →" : "nobody got it: reveal →";
    if (r.type === "pixel") return "nobody got it: reveal →";
    if (r.type === "bluff") return "close writing, start voting →";
    return "close answers now";
  }
  if (q.stage === "closed" || q.stage === "vote") return "reveal on the tv →";
  return "";
}

// timer + buzz watching runs on the host (it owns the phones); the tv only draws
setInterval(() => {
  if (view !== "host" || S.phase !== "quiz") return;
  const q = Q(), r = round(); if (!r || !(q.stage === "ask" || q.stage === "vote")) return;
  const dur = q.stage === "vote" ? 30 : r.dur;
  if ((r.type === "clue" || r.type === "pixel") && q.stage === "ask") {
    const b = firstBuzz();
    if (b != null && !q.pause) { q.pause = Date.now(); save(); renderHost(); }
    if (r.type === "pixel" && !q.pause && Date.now() - q.t0 > r.dur * 1000 + 8000) reveal();
    const e = document.getElementById("qleft"); if (e) e.textContent = "worth " + pointsNow();
    return;
  }
  liveList(q, r);
  if (!dur) return;
  const left = Math.ceil((q.t0 + dur * 1000 - Date.now()) / 1000);
  const el = document.getElementById("qleft"); if (el) el.textContent = Math.max(0, left) + "s left";
  const got = Object.keys(liveAns()).length, ga = document.getElementById("qgot"); if (ga) ga.textContent = got + " of " + teamsN() + " in";
  if (left <= 0) { if (q.stage === "vote") reveal(); else closeAsk(); }
}, 250);

// answers as they arrive, each with "send back" so a team can answer again (typo, nonsense, fake = the truth...)
let liveSig = "";
function liveList(q, r) {
  const box = document.getElementById("qlive"); if (!box) return;
  const it = item(), R = res(), A = liveAns();
  const sig = q.stage + JSON.stringify(A); if (sig === liveSig && box.childElementCount) return; liveSig = sig;
  const show = a => {
    const v = a && a.v; if (v == null) return "";
    if (typeof v === "object" && "lat" in v) return Math.round(miles(v, it)).toLocaleString() + " mi away";
    if (q.stage === "vote" && R && R.options) { const o = R.options[String(v).charCodeAt(0) - 65]; return v + ": " + (o ? o.text : ""); }
    const t = String(v), clash = r.type === "bluff" && norm(t) === norm(it.a);
    return "“" + t + "”" + (clash ? " · that's the real answer!" : "");
  };
  const ks = Object.keys(A);
  box.innerHTML = ks.length ? ks.map(k => '<div class="pitem"><b>' + esc3(tname(k)) + '</b><span>' + esc3(show(A[k])) + '</span><span class="grow"></span><button class="btn sm" data-q="back" data-k="' + k + '">send back</button></div>').join("") : '<p class="sub">answers appear here as they come in.</p>';
}

/* ---------- host screen ---------- */
function html() {
  const q = Q(), r = round();
  let h = '<section class="panel lead"><div class="ph"><h2>quiz</h2></div>';
  if (q.rounds.length) {
    const mins = q.rounds.reduce((s, x) => s + estMin(x), 0);
    h += '<div class="qsheet">' + q.rounds.map((x, k) => '<div class="qrow' + (k === q.r ? ' on' : '') + '"><b>' + (k + 1) + '</b><span>' + esc3(x.title) + '</span><span class="sub">' + x.items.length + ' ' + TYPES[x.type].unit + ' · ~' + Math.round(estMin(x)) + ' min</span><span class="grow"></span>' +
      (k > 0 ? '<button class="btn sm" data-q="up" data-r="' + k + '" aria-label="move up">↑</button>' : '') +
      (k === q.r ? '<span class="chip">now</span>' : '<button class="btn sm" data-q="go" data-r="' + k + '">run this</button>') + '<button class="btn sm warn" data-q="del" data-r="' + k + '">remove</button></div>').join("") +
      '<p class="sub">about ' + Math.round(mins) + ' of 60 minutes planned.</p></div>';
  }
  if (r) h += nowHTML(q, r);
  if (teamsN()) {
    const tot = S.teams.map((t, k) => ({ n: t.name, s: q.scores[k] || 0 })).sort((a, b) => b.s - a.s);
    h += '<div class="qscores"><span class="sub">scores</span>' + tot.map(x => '<span class="chip">' + esc3(x.n) + ' · ' + x.s + '</span>').join("") + '<span class="grow"></span><button class="btn sm warn" data-q="zero">reset scores</button></div>';
  }
  h += '<details class="qload"' + (q.rounds.length ? '' : ' open') + '><summary>add a round</summary>' +
    '<div class="row">' + Object.entries(TYPES).map(([k, t]) => '<label class="qtype"><input type="radio" name="qtype" value="' + k + '"' + (k === (window._qtype || "map") ? ' checked' : '') + '>' + t.title + '</label>').join("") + '</div>' +
    '<p class="sub" id="qhelp">one per line: <code>' + esc3(TYPES[window._qtype || "map"].help) + '</code>. kept in this browser only.</p>' +
    '<textarea id="qtext" aria-label="round content" placeholder="' + esc3(TYPES[window._qtype || "map"].example) + '"></textarea>' +
    '<div class="row"><button class="btn" data-q="load">add round</button><label class="btn sm">load a file<input type="file" id="qfile" accept=".txt,.md,.csv" hidden></label><span class="sub" id="qmsg"></span></div></details>';
  return h + '</section>';
}
const estMin = x => x.items.length * ((x.dur || 25) + (x.type === "bluff" ? 60 : x.type === "clue" ? 40 : 20)) / 60;
function nowHTML(q, r) {
  const it = item(), R = res();
  let h = '<div class="qnow"><div class="row"><h3>' + esc3(r.title) + '</h3><span class="grow"></span><span class="chip">' + (q.i >= 0 ? (q.i + 1) + ' of ' + r.items.length : 'not started') + '</span></div>';
  if (q.stage === "intro") h += '<p class="sub">the tv shows the round title and rules. start when everyone is ready.</p>';
  if (q.stage === "done") h += '<p class="sub">round finished. the tv shows the scores. run the next round from the list.</p>';
  if (it && q.stage !== "intro" && q.stage !== "done") {
    if (r.type === "map") h += qitem("where is", it.q, it.map + " map · answer " + it.lat.toFixed(3) + ", " + it.lon.toFixed(3));
    if (r.type === "unique") h += qitem("prompt", it.q, "");
    if (r.type === "bluff") h += qitem("fact", it.q, "real answer: " + it.a);
    if (r.type === "clue") h += qitem("answer", it.a, "clue " + ((q.clue || 0) + 1) + " of " + it.clues.length + ": " + it.clues[q.clue || 0]);
    if (r.type === "pixel") h += qitem("answer", it.a, "");
    if (q.stage === "ask" || q.stage === "vote") h += '<p class="sub"><span id="qleft"></span> <span id="qgot"></span></p>';
    if ((q.stage === "ask" || q.stage === "vote") && r.type !== "clue" && r.type !== "pixel") h += '<div class="plist" id="qlive"></div>';
    // buzzer rounds: judge the first team in
    if ((r.type === "clue" || r.type === "pixel") && q.stage === "ask") {
      const b = firstBuzz();
      h += b != null ? '<div class="qjudge"><b>' + esc3(tname(b)) + '</b> buzzed. worth ' + pointsNow() + '.<span class="grow"></span><button class="btn main" data-q="right">right</button><button class="btn warn" data-q="wrong">wrong, lock out</button></div>' : '<p class="sub">waiting for a buzz…</p>';
    }
    if (R) h += resultHTML(r, R, q);
  }
  const label = primaryLabel();
  h += '<div class="row">' + (label ? '<button class="btn main" data-q="primary">' + label + '</button>' : '') +
    ((q.stage === "ask" || q.stage === "vote") && r.type !== "clue" && r.dur ? '<button class="btn" data-q="more">+10 seconds</button>' : '') +
    '<span class="grow"></span>' + (r.type !== "clue" ? '<label class="sub"><input type="number" id="qdur" min="5" max="180" value="' + r.dur + '" style="width:64px"> seconds</label>' : '') + '</div>' +
    '<p class="sub">space or → does the main button.</p></div>';
  return h;
}
const qitem = (l, v, s) => '<div class="qitem"><span class="sub">' + l + '</span><b>' + esc3(v) + '</b>' + (s ? '<span class="sub">' + esc3(s) + '</span>' : '') + '</div>';
function resultHTML(r, R, q) {
  const row = (k, mid, pts, extra) => '<div class="pitem"><b>' + esc3(tname(k)) + '</b><span>' + mid + '</span><span class="grow"></span>' + (extra || '') + (pts ? '<span class="chip">+' + pts + '</span>' : '') + '</div>';
  if (r.type === "map" && R.order) return '<div class="plist">' + (R.order.length ? R.order.map(k => row(k, Math.round(R.dist[k]) + ' mi', R.pts[k])).join("") : '<p class="sub">no pins came in.</p>') + '</div>';
  if (r.type === "unique" && R.answers) {
    const ks = Object.keys(R.answers);
    return '<p class="sub">tap two answers to merge them (same answer, different spelling). mark nonsense as wrong.</p><div class="plist">' + (ks.length ? ks.map(k => {
      const g = R.merge[k] || norm(R.answers[k]), clash = R.groups[g] && R.groups[g].length > 1;
      return row(k, '“' + esc3(R.answers[k]) + '”' + (R.bad[k] ? ' · wrong' : clash ? ' · clash' : ''), R.pts[k],
        (q.stage === "closed" ? '<button class="btn sm' + (window._qsel === k ? ' on' : '') + '" data-q="sel" data-k="' + k + '">merge</button><button class="btn sm warn" data-q="bad" data-k="' + k + '">' + (R.bad[k] ? 'undo' : 'wrong') + '</button>' : ''));
    }).join("") : '<p class="sub">no answers came in.</p>') + '</div>';
  }
  if (r.type === "bluff" && R.options) return '<div class="plist">' + R.options.map((o, i) => '<div class="pitem' + (o.truth ? ' on' : '') + '"><b>' + String.fromCharCode(65 + i) + '</b><span>' + esc3(o.text) + (o.truth ? ' · real' : ' · by ' + o.teams.map(t => esc3(tname(t))).join(", ")) + '</span><span class="grow"></span><span class="sub">' + Object.values(R.votes || {}).filter(v => v === i).length + ' votes</span></div>').join("") +
    ((R.found || []).length ? '<p class="sub">wrote the real answer: ' + R.found.map(t => esc3(tname(t))).join(", ") + ' (+2 each)</p>' : '') + '</div>' +
    (q.stage === "reveal" ? '<div class="plist">' + Object.entries(R.pts).map(([k, p]) => row(k, '', p)).join("") + '</div>' : '');
  if ((r.type === "clue" || r.type === "pixel") && q.stage === "reveal") return '<p class="sub">' + (R.winner != null ? esc3(tname(R.winner)) + ' got it (+' + R.pts[R.winner] + ')' : 'nobody got it') + '</p>';
  return "";
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-q]"); if (!b || S.phase !== "quiz" || view !== "host") return;
  const a = b.dataset.q, q = Q(), R = res();
  if (a === "primary") primary();
  else if (a === "more") { q.t0 += 10000; save(); }
  else if (a === "go") startRound(+b.dataset.r);
  else if (a === "up") { const k = +b.dataset.r; [q.rounds[k - 1], q.rounds[k]] = [q.rounds[k], q.rounds[k - 1]]; if (q.r === k) q.r--; else if (q.r === k - 1) q.r++; save(); renderHost(); }
  else if (a === "del") { if (b.dataset.arm) { q.rounds.splice(+b.dataset.r, 1); if (q.r >= q.rounds.length) q.r = 0; q.i = -1; q.stage = "intro"; save(); renderHost(); } else { b.dataset.arm = 1; b.textContent = "tap again"; } }
  else if (a === "zero") { if (b.dataset.arm) { q.scores = {}; Object.values(q.results).forEach(x => x.scored = false); save(); renderHost(); } else { b.dataset.arm = 1; b.textContent = "tap again to reset"; } }
  else if (a === "load") addRound(document.getElementById("qtext").value);
  else if (a === "back") { P2().sendBack && P2().sendBack(+b.dataset.k); liveSig = ""; }
  else if (a === "right") judge(true);
  else if (a === "wrong") judge(false);
  else if (a === "bad" && R) { R.bad[b.dataset.k] = !R.bad[b.dataset.k]; uniqueScore(R); save(); renderHost(); }
  else if (a === "sel" && R) {
    const k = b.dataset.k;
    if (window._qsel == null) window._qsel = k;
    else { if (window._qsel !== k) { const g = R.merge[window._qsel] || norm(R.answers[window._qsel]); const old = R.merge[k] || norm(R.answers[k]); Object.keys(R.answers).forEach(x => { if ((R.merge[x] || norm(R.answers[x])) === old) R.merge[x] = g; }); uniqueScore(R); save(); } window._qsel = null; }
    renderHost();
  }
});
document.addEventListener("change", e => {
  if (e.target.name === "qtype") { window._qtype = e.target.value; const t = TYPES[e.target.value]; const hp = document.getElementById("qhelp"); if (hp) hp.innerHTML = 'one per line: <code>' + esc3(t.help) + '</code>. kept in this browser only.'; const ta = document.getElementById("qtext"); if (ta) ta.placeholder = t.example; }
  if (e.target.id === "qdur") { const r = round(); if (r) { r.dur = Math.max(5, Math.min(180, +e.target.value || 25)); save(); } }
  if (e.target.id === "qfile" && e.target.files[0]) e.target.files[0].text().then(t => { document.getElementById("qtext").value = t; addRound(t); });
});
function addRound(txt) {
  const type = window._qtype || "map", T = TYPES[type], items = [], bad = [];
  (txt || "").split(/\r?\n/).forEach((l, n) => { if (!l.trim() || l.trim().startsWith("#")) return; const it = T.parse(l.split("|").map(s => s.trim())); if (it) items.push(it); else bad.push(n + 1); });
  const msg = document.getElementById("qmsg");
  if (!items.length) { if (msg) msg.textContent = "nothing found. use: " + T.help; return; }
  const q = Q(); q.rounds.push({ type, title: T.title, dur: T.dur, items });
  if (q.rounds.length === 1) { q.r = 0; q.i = -1; q.stage = "intro"; }
  save(); renderHost();
  const m = document.getElementById("qmsg"); if (m) m.textContent = "added " + items.length + " " + T.unit + (bad.length ? ". skipped line " + bad.join(", ") : "") + ".";
}
window.QuizHost = { html, key(e) { if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); primary(); } } };
if (view === "host" && S.phase === "quiz") renderHost();
