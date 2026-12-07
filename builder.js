// quiz builder: create, reorder and edit rounds and their questions inside the host.
// edits save straight away (this browser + your private library when signed in).
import { TYPES, Q, estMin, SCORE, sc, rulesText, maxPts, ladderOf, parseItem, dropLog, EXQ, hasEx } from "./quiz-host.js";
// plain-English description of every round type, for the "add a round" picker
const DESC = {
  paper: "Classic quiz questions. Teams write their answers on paper, and you read out the answers at the end of the round.",
  tune: "You play a few seconds of a song. Teams write down the song and the singer.",
  unique: "A question with lots of right answers. Teams type one on the phone, but it only scores if no other team said it too.",
  map: "Name a place. Teams drop a pin on a map on their phone, and the closest pin wins.",
  price: "Show something you can buy. Teams guess the price without going over.",
  first: "Two things, such as two inventions. Teams tap the one that came first.",
  closest: "A number question nobody really knows, like the height of a mountain. The closest guess wins.",
  bluff: "Teams make up a fake answer, then try to spot the real one among everyone's fakes.",
  clue: "Clues appear one at a time, getting easier. Buzz in early for more points.",
  pixel: "A blurry picture slowly sharpens on the TV. Buzz in as soon as you know what it is.",
  elf: "An elf hides on the TV all night. At the end, teams guess how many times they spotted it."
};
const exText = t => { const x = EXQ[t]; if (!x) return ""; return t === "first" ? x.a + " or " + x.b + "?" : t === "tune" ? "hum " + x.a : t === "pixel" ? "a picture of " + x.a : t === "map" ? "where is " + x.q + "?" : t === "clue" ? x.clues[0] + "…" : x.q; };
// fields tucked behind "more options" on each question, so a question starts as one or two boxes
const MORE = { paper: ["note", "img"], tune: ["note"], unique: ["img"], map: ["lat", "lon"], price: ["img"], closest: ["u", "img"], bluff: ["img"] };
const LBL = { "map.q": "place name", "map.map": "which map", "map.lat": "latitude (filled in for you)", "map.lon": "longitude (filled in for you)", "closest.u": "unit, e.g. miles (optional)", "paper.img": "picture on the TV (optional)", "unique.img": "picture on the TV (optional)", "price.img": "picture of the item (optional)", "closest.img": "picture on the TV (optional)", "bluff.img": "picture on the TV (optional)" };
const MORE_NAME = { note: "host note", img: "picture", lat: "map position", lon: "", u: "unit" };
let picking = false; const moreOpen = new Set();
// results and "seen" marks are keyed "round:item" (or "round:grid"). when rounds or questions move or are deleted,
// move the keys with them so a rehearsal's (or tonight's) answers stay on the right question. a deleted question's
// points come off the scores. fn(r, i) returns the new [r, i], or null when that question is gone.
function remap(fn) {
  const q = Q();
  ["results", "seen"].forEach(f => {
    const out = {};
    Object.entries(q[f] || {}).forEach(([k, v]) => {
      const [r, i] = k.split(":"), n = fn(+r, i === "grid" ? i : +i);
      if (n) out[n[0] + ":" + n[1]] = v; else if (f === "results" && v && v.scored && v.logId) dropLog(v.logId);
    });
    q[f] = out;
  });
  if (q.i >= 0 || q.stage !== "intro") { const n = fn(q.r, q.i < 0 ? 0 : q.i); if (n) { q.r = n[0]; if (q.i >= 0) q.i = n[1]; } else { q.i = -1; q.stage = "intro"; q.r = Math.min(q.r, Math.max(0, q.rounds.length - 1)); } }
  else { const n = fn(q.r, "grid"); if (n) q.r = n[0]; else q.r = Math.min(q.r, Math.max(0, q.rounds.length - 1)); }
}

const e5 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let sel = 0, saveT = 0;
const later = () => { clearTimeout(saveT); saveT = setTimeout(() => { save(); renderTop && renderTop(); }, 400); };
const rounds = () => Q().rounds;

function pickerHTML(have) {
  return '<div class="panel"><div class="ph"><h2>' + (have ? 'add a round' : 'start your quiz: add the first round') + '</h2><span class="grow"></span>' + (have ? '<button class="btn sm" data-b="pickclose">cancel</button>' : '') + '</div>' +
    '<p class="sub">Choose what kind of round it is. You type the questions in next. A quiz usually has 5 to 10 rounds.</p><div class="bpickgrid">' +
    Object.entries(TYPES).filter(([k]) => k !== "elf" || (typeof S !== "undefined" && S.theme !== "plain")).map(([k, t]) => '<button class="bpcard" data-b="add" data-t="' + k + '"><b>' + e5(t.title) + '</b><small>' + e5(t.how) + '</small><span>' + e5(DESC[k] || "") + '</span>' + (EXQ[k] ? '<em>e.g. ' + e5(exText(k)) + '</em>' : '') + '</button>').join("") + '</div></div>';
}
function html() {
  const q = Q(), rs = rounds(); if (sel >= rs.length) sel = Math.max(0, rs.length - 1);
  const mins = rs.reduce((s, x) => s + estMin(x), 0);
  let h = '<section class="builder"><div class="bcol"><div class="panel"><div class="ph"><h2>rounds</h2><span class="chip' + (mins > 120 ? ' over' : '') + '">~' + Math.round(mins) + ' min</span></div>';
  h += rs.length ? '<ol class="blist">' + rs.map((r, k) => '<li class="' + (k === sel ? 'on' : '') + '"><button class="bpick" data-b="pick" data-r="' + k + '"><b>' + (k + 1) + '</b><span>' + e5(r.title) + '<small>' + TYPES[r.type].how + ' · ' + (r.type === "elf" ? "running game" : r.items.length + ' ' + TYPES[r.type].unit) + ' · ~' + Math.round(estMin(r)) + ' min · up to ' + maxPts(r) + ' pts</small></span></button>' +
    '<span class="bmove"><button data-b="up" data-r="' + k + '" aria-label="move up"' + (k ? '' : ' disabled') + '>↑</button><button data-b="down" data-r="' + k + '" aria-label="move down"' + (k < rs.length - 1 ? '' : ' disabled') + '>↓</button></span></li>').join("") + '</ol>' : '<p class="sub">no rounds yet. add one below.</p>';
  h += '<div class="row"><button class="btn main" data-b="pickopen">+ add a round</button></div>' +
    '<details class="bpaste"><summary>load or save the whole quiz</summary><p class="sub">one text file for every round: a line like <code>## map | pin the map</code> starts a round, then one question per line in the usual format for that round. <a href="./guide.html#types" target="_blank" rel="noopener">format guide</a> · <a href="./quizzes/starter.txt" download>starter quiz file</a></p>' +
    '<div class="row"><label class="btn sm">load a quiz file<input type="file" id="bqfile" accept=".txt,.md" hidden></label><button class="btn sm" data-b="qsave">save this quiz to a file</button></div>' +
    '<label class="switch"><input type="checkbox" id="bqrep" checked><i></i>replace the rounds here (off = add to the end)</label>' +
    '<p class="sub" id="bqmsg">' + (Q().roundsBackup ? 'the rounds from before the last load are kept. <button class="linkbtn" data-b="qundo">put them back</button>' : '') + '</p></details></div></div>';
  h += '<div class="bmain">' + (picking || !rs.length ? pickerHTML(rs.length) : editor(rs[sel], sel)) + '</div></section>';
  return h;
}
// every round has its own clock. 0 = no timer (you move on when you're ready)
function timerFields(r, T) {
  const f = (k, label, v, min, hint) => '<label class="bf"><span>' + label + '</span><input type="number" inputmode="numeric" data-bf="' + k + '" min="' + min + '" max="600" value="' + v + '" title="' + hint + '"></label>';
  if (r.type === "paper" || r.type === "tune") return f("pdur", "timer per " + (r.type === "tune" ? "song" : "question") + " (seconds, 0 = none)", +r.pdur || 0, 0, "a countdown on the TV. it never moves on by itself.");
  if (r.type === "clue") return f("cdur", "seconds per clue (0 = you move on)", +r.cdur || 0, 0, "when the time runs out the next clue appears by itself");
  if (r.type === "pixel") return f("dur", "seconds to fully sharpen", r.dur || T.dur, 5, "how long the picture takes to come into focus");
  return f("dur", "timer per question (seconds, 0 = none)", r.dur != null ? r.dur : T.dur, 0, "answers close by themselves when it runs out") + (r.type === "bluff" ? f("vdur", "voting time (seconds)", +r.vdur || 30, 5, "how long teams get to pick the real answer") : "");
}
function editor(r, k) {
  const T = TYPES[r.type], q = Q();
  let h = '<div class="panel"><div class="ph"><h2>round ' + (k + 1) + '</h2><span class="sub">' + T.how + '</span><span class="grow"></span>' +
    '<button class="btn sm" data-b="dup">duplicate</button><button class="btn sm warn" data-b="del">delete round</button></div>' +
    '<div class="row"><label class="bf grow"><span>round name (shown on the TV)</span><input data-bf="title" value="' + e5(r.title) + '" maxlength="40"></label>' +
    timerFields(r, T) + '</div>' +
    '<p class="sub">' + e5(DESC[r.type] || "") + '</p>' +
    (hasEx(r) ? '<p class="bex">Starts with a practice question so everyone learns the rules (no points): <i>' + e5(exText(r.type)) + '</i></p>' : '') +
    '<details class="bptsd"><summary>points: up to <b>' + maxPts(r) + '</b> per team in this round · change</summary><p class="sub">' + e5(rulesText(r)) + '</p>' + pointsHTML(r) + '</details>';
  if (r.type === "elf") {
    const E = q.elf;
    return h + '<div class="bgrid"><label class="switch"><input type="checkbox" data-elf="on"' + (E.on ? ' checked' : '') + '><i></i>elf hides on the tv during the quiz</label>' +
      '<label class="bf"><span>times the elf appears</span><input type="number" min="1" max="20" data-elf="target" value="' + E.target + '"></label></div>' +
      '<p class="sub">the elf peeks out on random question screens until it has appeared that many times (it has appeared <b>' + E.shown + '</b> so far). run this round last: phones enter their count, closest gets 5.</p>' +
      '<div class="row"><button class="btn sm" data-elf="reset">reset the count to 0</button></div></div>';
  }
  h += '<h3 class="bqh">' + (T.unit ? T.unit.charAt(0).toUpperCase() + T.unit.slice(1) : "Questions") + ' (' + r.items.length + ')</h3><ol class="bitems">' + r.items.map((it, i) => '<li><b>' + (i + 1) + '</b><div class="bfields">' + itemFields(r, T, it, i) + '</div><span class="bmove"><button data-b="iup" data-i="' + i + '" aria-label="move up"' + (i ? '' : ' disabled') + '>↑</button><button data-b="idown" data-i="' + i + '" aria-label="move down"' + (i < r.items.length - 1 ? '' : ' disabled') + '>↓</button><button data-b="ishow" data-i="' + i + '" aria-label="show on the tv" title="show this one on the tv">tv</button><button data-b="idel" data-i="' + i + '" aria-label="delete">✕</button></span></li>').join("") + '</ol>';
  h += '<div class="row"><button class="btn" data-b="iadd">+ add ' + (T.unit.replace(/s$/, "") || "item") + '</button></div>' +
    '<details class="bpaste"><summary>paste lots at once</summary><p class="sub">one per line: <code>' + e5(T.help) + '</code></p><textarea id="bpaste" placeholder="' + e5(T.example) + '"></textarea><div class="row"><button class="btn sm" data-b="paste">add these</button><label class="btn sm">load a file<input type="file" id="bfile" accept=".txt,.md,.csv" hidden></label><span class="sub" id="bmsg"></span></div></details></div>';
  return h;
}
const SC_LABEL = { each: "points per right answer", places: "points for 1st, 2nd, 3rd…", bonus: "extra for spot on", rescue: "everyone over: closest still gets 1", ladder: "points step by step, earliest buzz first", find: "points for finding the real one", fool: "points per team fooled", cap: "most teams that count per fake" };
function pointsHTML(r) {
  const D = SCORE[r.type] || {}, s = sc(r), keys = Object.keys(D);
  if (!keys.length) return '<p class="sub">points: 5 for the fastest right answer, dropping to 1. most a team can win here: <b>' + maxPts(r) + '</b>.</p>';
  return '<div class="bpts"><span class="sub">points</span>' + keys.map(k => k === "rescue"
    ? '<label class="switch"><input type="checkbox" data-sc="rescue"' + (s.rescue ? ' checked' : '') + '><i></i>' + SC_LABEL.rescue + '</label>'
    : '<label class="bf"><span>' + (r.type === "tune" && k === "each" ? "points per song or artist" : SC_LABEL[k]) + '</span><input data-sc="' + k + '"' + (k === "places" || k === "ladder" ? ' placeholder="' + D[k] + '"' : ' type="number" min="0" max="20" placeholder="' + D[k] + '"') + ' value="' + e5(r.score && r.score[k] != null ? r.score[k] : "") + '"></label>').join("") +
    '<span class="sub">most a team can win here: <b>' + maxPts(r) + '</b>' + (r.score && Object.keys(r.score).length ? ' · <button class="linkbtn" data-b="screset">back to the suggested points</button>' : '') + '</span></div>';
}
function itemFields(r, T, it, i) {
  const more = MORE[r.type] || [], main = T.fields.filter(f => !more.includes(f.k)), extra = T.fields.filter(f => more.includes(f.k));
  let h = main.map(f => field(f, it, i)).join("");
  if (r.type === "map") h += '<div class="bf wide bgeo"><span class="sub" id="bgeo-' + i + '">' + (it.lat || it.lon ? 'on the map at ' + (+it.lat).toFixed(3) + ', ' + (+it.lon).toFixed(3) + ' · <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' + it.lat + '&mlon=' + it.lon + '#map=8/' + it.lat + '/' + it.lon + '">check it</a>' : 'type a place name and it is found on the map for you') + '</span><button class="btn sm" data-b="geo" data-i="' + i + '">' + (it.lat || it.lon ? 'find it again' : 'find it on the map') + '</button></div>';
  if (!extra.length) return h;
  const k = sel + ":" + i, open = moreOpen.has(k), filled = extra.filter(f => it[f.k] && f.k !== "lon" && f.k !== "lat").map(f => MORE_NAME[f.k] || f.k);
  h += '<button class="linkbtn bmore" data-b="imore" data-i="' + i + '" aria-expanded="' + open + '">' + (open ? 'fewer options' : 'more options: ' + extra.map(f => MORE_NAME[f.k]).filter(Boolean).join(", ")) + (filled.length && !open ? ' <span class="bset">(' + filled.join(", ") + ' added)</span>' : '') + '</button>';
  if (open) h += '<div class="bmorebox">' + extra.map(f => field(f, it, i)).join("") + '</div>';
  return h;
}
function field(f, it, i) {
  const v = it[f.k], cls = 'bf' + (f.wide ? ' wide' : ''), cur = rounds()[sel];
  f = Object.assign({}, f, { label: (cur && LBL[cur.type + "." + f.k]) || f.label });
  if (f.kind === "select") return '<label class="' + cls + '"><span>' + f.label + '</span><select data-i="' + i + '" data-k="' + f.k + '">' + f.opts.map(o => '<option' + (o === v ? ' selected' : '') + '>' + o + '</option>').join("") + '</select></label>';
  if (f.kind === "clues") return '<div class="bf wide"><span>' + f.label + '</span>' + [0, 1, 2, 3, 4].map(c => '<input data-i="' + i + '" data-k="clues" data-c="' + c + '" placeholder="clue ' + (c + 1) + ' (worth ' + (ladderOf(rounds()[sel])[c] || 1) + ')" value="' + e5((v || [])[c] || "") + '">').join("") + '</div>';
  let extra = "";
  if (f.k === "lat") extra = '<a class="blink" target="_blank" rel="noopener" href="https://www.google.com/maps/search/' + encodeURIComponent(it.q || "") + '">find on google maps</a>';
  if (f.kind === "url") {
    const up = window.Pics && Pics.isPic(v), st = up ? Pics.state(v) : "", src = window.Pics ? Pics.src(v) : /^pic:/.test(v || "") ? "" : v;
    return '<div class="' + cls + ' bpic"><span>' + f.label + '</span><div class="bpicrow">' +
      '<input data-i="' + i + '" data-k="' + f.k + '" aria-label="picture link" placeholder="' + (up ? 'uploaded picture (paste a link here to swap it)' : 'https://…') + '" value="' + e5(up ? "" : v || "") + '">' +
      '<label class="btn sm">' + (v ? 'upload another' : 'upload a picture') + '<input type="file" accept="image/*" data-pic="' + i + '" data-k="' + f.k + '" hidden></label>' +
      (v ? '<button class="btn sm" data-b="picdel" data-i="' + i + '" data-k="' + f.k + '">remove</button>' : '') + '</div>' +
      (src ? '<img class="bthumb" alt="" src="' + e5(src) + '">' : '') +
      (up ? '<span class="sub">' + (st === "missing" ? 'this uploaded picture is not on this device' + (Pics.signedIn() ? '. upload it again.' : '. sign in with Google to fetch it, or upload it again.') : st === "loading" ? 'loading the picture…' : Pics.signedIn() ? 'uploaded. saved to your Google account, so it works on your other devices too.' : 'uploaded. saved on this device only: sign in with Google (top right) to use it on another device.') + '</span>' : '') +
      '<span class="sub" id="bpicmsg-' + i + '">' + (v ? '' : 'or paste a copied picture here, or drag one in.') + '</span></div>';
  }
  return '<label class="' + cls + '"><span>' + f.label + '</span><input data-i="' + i + '" data-k="' + f.k + '"' + (f.kind === "num" ? ' type="number" step="any"' : '') + ' value="' + e5(v == null ? "" : v) + '">' + extra + '</label>';
}
function blank(type) { const o = {}; TYPES[type].fields.forEach(f => { o[f.k] = f.kind === "clues" ? ["", "", "", "", ""] : f.kind === "select" ? f.opts[0] : f.kind === "num" ? 0 : ""; }); return o; }
function rerender() { save(); renderHost(); }

document.addEventListener("click", e => {
  const b = e.target.closest("[data-b]"); if (!b || view !== "host" || hostTab !== "builder") return;
  const a = b.dataset.b, rs = rounds(), r = rs[sel];
  if (a === "pick") { sel = +b.dataset.r; picking = false; return renderHost(); }
  if (a === "pickopen") { picking = true; renderHost(); scrollTo(0, 0); return; }
  if (a === "pickclose") { picking = false; return renderHost(); }
  if (a === "imore") { const k = sel + ":" + b.dataset.i; moreOpen.has(k) ? moreOpen.delete(k) : moreOpen.add(k); return renderHost(); }
  if (a === "geo") return geo(+b.dataset.i, true);
  if (a === "add") { picking = false; const t = b.dataset.t, T = TYPES[t]; rs.push({ type: t, title: T.title, dur: T.dur, items: t === "elf" ? [] : [blank(t)] }); sel = rs.length - 1; if (t === "elf") Q().elf.on = true; return rerender(); }
  if (a === "up" || a === "down") { const k = +b.dataset.r, j = a === "up" ? k - 1 : k + 1; [rs[k], rs[j]] = [rs[j], rs[k]]; if (sel === k) sel = j; else if (sel === j) sel = k; remap((x, i) => [x === k ? j : x === j ? k : x, i]); return rerender(); }
  if (a === "qsave") return saveQuiz();
  if (a === "picdel") { if (r && r.items[+b.dataset.i]) r.items[+b.dataset.i][b.dataset.k] = ""; return rerender(); }
  if (a === "qundo") { const q = Q(); if (q.roundsBackup) { q.rounds = q.roundsBackup; delete q.roundsBackup; q.r = 0; q.i = -1; q.stage = "intro"; sel = 0; } return rerender(); }
  if (!r) return;
  if (a === "dup") { rs.splice(sel + 1, 0, JSON.parse(JSON.stringify(Object.assign({}, r, { title: r.title + " (copy)" })))); const at = sel; remap((x, i) => [x > at ? x + 1 : x, i]); sel++; return rerender(); }
  if (a === "del") { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = "tap again to delete"; return; } rs.splice(sel, 1); const at = sel; remap((x, i) => x === at ? null : [x > at ? x - 1 : x, i]); sel = Math.min(sel, Math.max(0, rs.length - 1)); return rerender(); }
  if (a === "iadd") { r.items.push(blank(r.type)); rerender(); const ins = document.querySelectorAll(".bitems li:last-child input"); if (ins[0]) ins[0].focus(); return; }
  if (a === "ishow") { save(); hostTab = "show"; try { localStorage.setItem("cq_tab", "show"); } catch (_) {} return QuizHost.goto(sel, +b.dataset.i); }
  if (a === "idel") { const d = +b.dataset.i, at = sel; r.items.splice(d, 1); remap((x, i) => x !== at || i === "grid" ? [x, i] : i === d ? null : [x, i > d ? i - 1 : i]); return rerender(); }
  if (a === "iup" || a === "idown") { const i = +b.dataset.i, j = a === "iup" ? i - 1 : i + 1; [r.items[i], r.items[j]] = [r.items[j], r.items[i]]; const at = sel; remap((x, n) => [x, x === at && n === i ? j : x === at && n === j ? i : n]); return rerender(); }
  if (a === "paste") return paste(document.getElementById("bpaste").value);
  if (a === "screset") { delete r.score; return rerender(); }
});
document.addEventListener("input", e => {
  const t = e.target; if (view !== "host" || hostTab !== "builder") return;
  const r = rounds()[sel]; if (!r) return;
  if (t.dataset.bf === "title") { r.title = t.value || TYPES[r.type].title; return later(); }
  if (t.dataset.sc && t.type !== "checkbox") { r.score = r.score || {}; const k = t.dataset.sc; if (t.value === "") delete r.score[k]; else r.score[k] = k === "places" || k === "ladder" ? t.value : Math.max(0, +t.value || 0); clearTimeout(saveT); saveT = setTimeout(() => { save(); renderHost(); }, 900); return; }
  if (["dur", "pdur", "cdur", "vdur"].includes(t.dataset.bf)) { const k = t.dataset.bf, min = k === "vdur" || (k === "dur" && r.type === "pixel") ? 5 : 0, v = t.value === "" || !isFinite(+t.value) ? (k === "dur" ? TYPES[r.type].dur : k === "vdur" ? 30 : 0) : +t.value; r[k] = Math.max(min, Math.min(600, Math.round(v))); return later(); }
  if (t.dataset.i != null && t.dataset.k) {
    const it = r.items[+t.dataset.i]; if (!it) return;
    if (t.dataset.k === "clues") { it.clues = it.clues || ["", "", "", "", ""]; it.clues[+t.dataset.c] = t.value; }
    else if (t.type === "number") it[t.dataset.k] = parseFloat(t.value) || 0;
    else it[t.dataset.k] = t.value;
    later();
  }
});
document.addEventListener("change", e => {
  const t = e.target; if (view !== "host" || hostTab !== "builder") return;
  const q = Q();
  if (t.dataset.sc === "rescue") { const r = rounds()[sel]; r.score = r.score || {}; r.score.rescue = t.checked ? 1 : 0; save(); renderHost(); }
  if (t.dataset.elf === "on") { q.elf.on = t.checked; save(); }
  if (t.dataset.elf === "target") { q.elf.target = Math.max(1, Math.min(20, +t.value || 6)); save(); }
  if (t.dataset.k === "q" && t.dataset.i != null && rounds()[sel] && rounds()[sel].type === "map") { const it = rounds()[sel].items[+t.dataset.i]; if (it && t.value.trim()) geo(+t.dataset.i, false); }
  if (t.tagName === "SELECT" && t.dataset.k) { const r = rounds()[sel]; r.items[+t.dataset.i][t.dataset.k] = t.value; save(); }
  if (t.id === "bfile" && t.files[0]) t.files[0].text().then(paste);
  if (t.id === "bqfile" && t.files[0]) { const rep = document.getElementById("bqrep").checked; t.files[0].text().then(x => loadQuiz(x, rep)); }
  if (t.dataset.pic != null && t.files[0] && window.Pics) {
    const i = +t.dataset.pic, k = t.dataset.k, r = rounds()[sel], m = document.getElementById("bpicmsg-" + i); if (m) m.textContent = "adding the picture…";
    Pics.add(t.files[0]).then(id => { if (r.items[i]) r.items[i][k] = id; rerender(); }).catch(err => { if (m) m.textContent = err.message || "that picture could not be added"; });
    return;
  }
  if (t.dataset.k === "img") renderHost();
});
// pictures: paste one from the clipboard into a picture box, or drop a file (or a picture from a web page) on it
function picInto(box, file) {
  const inp = box.querySelector("input[data-pic]"); if (!inp || !window.Pics) return;
  const i = +inp.dataset.pic, k = inp.dataset.k, r = rounds()[sel], m = document.getElementById("bpicmsg-" + i); if (m) m.textContent = "adding the picture…";
  Pics.add(file).then(id => { if (r && r.items[i]) r.items[i][k] = id; rerender(); }).catch(err => { if (m) m.textContent = err.message || "that picture could not be added"; });
}
const picFile = dt => dt ? Array.from(dt.files || []).find(f => /^image\//.test(f.type)) : null;
document.addEventListener("paste", e => {
  if (view !== "host" || hostTab !== "builder") return;
  const box = e.target.closest && e.target.closest(".bpic"), f = picFile(e.clipboardData); if (!box || !f) return;
  e.preventDefault(); picInto(box, f);
});
document.addEventListener("dragover", e => { const box = view === "host" && hostTab === "builder" && e.target.closest && e.target.closest(".bpic"); if (box) { e.preventDefault(); box.classList.add("drop"); } });
document.addEventListener("dragleave", e => { const box = e.target.closest && e.target.closest(".bpic"); if (box && !box.contains(e.relatedTarget)) box.classList.remove("drop"); });
document.addEventListener("drop", e => {
  const box = view === "host" && hostTab === "builder" && e.target.closest && e.target.closest(".bpic"); if (!box) return;
  e.preventDefault(); box.classList.remove("drop");
  const f = picFile(e.dataTransfer); if (f) return picInto(box, f);
  const url = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "").split(/\r?\n/)[0].trim(), inp = box.querySelector("input[data-pic]");
  if (/^https:\/\//.test(url) && inp) { const r = rounds()[sel]; if (r && r.items[+inp.dataset.pic]) { r.items[+inp.dataset.pic][inp.dataset.k] = url; rerender(); } }
});
document.addEventListener("click", e => { const b = e.target.closest('[data-elf="reset"]'); if (b && view === "host") { Q().elf.shown = 0; save(); renderHost(); } });
// map rounds: look the place up on OpenStreetMap so nobody has to type coordinates
const REGION = (lat, lon) => lat > 49.8 && lat < 60.9 && lon > -8.7 && lon < 1.9 ? "uk" : lat > 34 && lat < 72 && lon > -25 && lon < 45 ? "europe" : "world";
function geo(i, force) {
  const r = rounds()[sel], it = r && r.items[i]; if (!it || !(it.q || "").trim()) return;
  const m = () => document.getElementById("bgeo-" + i), say2 = t => { const el = m(); if (el) el.textContent = t; };
  say2("looking up " + it.q + "…");
  fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=en&q=" + encodeURIComponent(it.q), { headers: { Accept: "application/json" } })
    .then(x => x.ok ? x.json() : Promise.reject()).then(d => {
      if (!d || !d[0]) return say2("couldn't find \u201c" + it.q + "\u201d. try adding the country, e.g. " + it.q + ", France.");
      const lat = +(+d[0].lat).toFixed(4), lon = +(+d[0].lon).toFixed(4), was = it.map;
      const W = ["uk", "europe", "world"]; it.lat = lat; it.lon = lon; it.map = W[Math.max(W.indexOf(was), W.indexOf(REGION(lat, lon)))]; // the smallest map that still shows it
      rerender(); say2("found: " + String(d[0].display_name || "").split(",").slice(0, 3).join(",") + (it.map !== was ? " (map switched to " + it.map + ")" : ""));
    }).catch(() => say2("couldn't look that up. check the internet connection, or open more options and type the position."));
}
function paste(txt) {
  const r = rounds()[sel]; if (!r) return; const T = TYPES[r.type], add = [], bad = [];
  (txt || "").split(/\r?\n/).forEach((l, n) => { if (!l.trim() || l.trim().startsWith("#")) return; const it = parseItem(r.type, l.split("|").map(s => s.trim())); if (it) add.push(it); else bad.push(n + 1); });
  // drop the empty starter item if it was never filled in
  if (r.items.length === 1 && T.fields.every(f => { const v = r.items[0][f.k]; return f.kind === "select" || !v || (Array.isArray(v) && !v.some(Boolean)); })) r.items = [];
  r.items.push(...add); rerender();
  const m = document.getElementById("bmsg"); if (m) m.textContent = add.length ? "added " + add.length + (bad.length ? ". skipped line " + bad.join(", ") + " (check the format)" : "") + "." : "nothing found. use: " + T.help;
}
// the whole quiz as one text file: "## type | title" starts a round, then one item per line
const NL = String.fromCharCode(10);
const LINE = {
  paper: it => [it.q, it.a, it.note, it.img], tune: it => [it.a, it.note], unique: it => [it.q, it.img], map: it => [it.q, it.map, it.lat + ", " + it.lon],
  price: it => [it.q, it.price, it.img], first: it => [it.a, it.ya, it.b, it.yb], closest: it => [it.q, it.a, it.u, it.img], bluff: it => [it.q, it.a, it.img],
  clue: it => [it.a].concat((it.clues || []).filter(Boolean)), pixel: it => [it.a, it.img]
};
const timerOut = r => r.type === "paper" || r.type === "tune" ? +r.pdur || 0 : r.type === "clue" ? +r.cdur || 0 : r.dur != null && r.dur !== TYPES[r.type].dur ? (r.dur || "0") : 0;
function quizText() {
  return rounds().filter(r => !r.tb).map(r => "## " + r.type + " | " + r.title + (timerOut(r) ? " | " + timerOut(r) + " sec" : "") + (r.type === "elf" ? "" : NL + r.items.map(it => { const c = (LINE[r.type] || (() => []))(it).map(v => v == null ? "" : String(v)); while (c.length > 1 && !c[c.length - 1]) c.pop(); return c.filter((v, j) => v || j < 2).join(" | "); }).join(NL))).join(NL + NL) + NL;
}
function saveQuiz() {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([quizText()], { type: "text/plain" })); a.download = (window.quizTitle ? quizTitle() : "quiz").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".txt"; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function loadQuiz(txt, replace) {
  const out = [], bad = []; let cur = null;
  String(txt || "").split(NL).forEach((l, n) => {
    const s = l.trim(); if (!s) return;
    if (s.startsWith("##")) { const c = s.replace(/^#+/, "").split("|").map(x => x.trim()), t = (c[0] || "").toLowerCase(); if (!TYPES[t]) { cur = null; bad.push(n + 1); return; } cur = { type: t, title: c[1] || TYPES[t].title, dur: TYPES[t].dur, items: [] }; const tm = /^(\d+)\s*s/i.exec(c[2] || ""); if (tm) { const v = +tm[1]; if (t === "paper" || t === "tune") cur.pdur = v; else if (t === "clue") cur.cdur = v; else cur.dur = t === "pixel" ? Math.max(5, v) : v; } out.push(cur); return; }
    if (s.startsWith("#")) return;
    if (!cur || cur.type === "elf") { bad.push(n + 1); return; }
    const it = parseItem(cur.type, s.split("|").map(x => x.trim())); if (it) cur.items.push(it); else bad.push(n + 1);
  });
  const q = Q();
  if (out.length) {
    if (replace) { if (q.rounds.filter(r => !r.tb).length) q.roundsBackup = q.rounds.filter(r => !r.tb); else delete q.roundsBackup; q.rounds = out; Object.assign(q, { r: 0, i: -1, stage: "intro", results: {}, seen: {}, scores: {}, log: [], started: 0, mi: -1, review: false, locked: [], pause: 0, brk: null, prac: null }); q.elf.shown = 0; q.elf.now = null; if (window.Phones) Phones.setPrompt("idle"); sel = 0; } else q.rounds.push(...out);
    if (out.some(r => r.type === "elf")) q.elf.on = true;
  }
  rerender();
  const m = document.getElementById("bqmsg"); if (m) m.textContent = out.length ? "loaded " + out.length + " rounds, " + out.reduce((s, r) => s + r.items.length, 0) + " questions" + (bad.length ? ". skipped line " + bad.slice(0, 12).join(", ") + " (check the format)" : "") + "." : "no rounds found. each round starts with a line like: ## paper | general knowledge";
}
window.Builder = { html, bind() {}, loadQuiz, quizText };
// one-tap ready-made quiz: host.html?quiz=<name> loads quizzes/<name>.txt (a show already running is never replaced)
(function readyMade() {
  const u = new URLSearchParams(location.search), name = u.get("quiz"), demo = u.has("demo"); if (!name || !/^[a-z0-9-]+$/.test(name) || view !== "host") return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (!demo && S.example) clearExamples(); // leaving the demo: pretend guests, bots and the practice show go
  const q = Q(); if (q.started && q.stage !== "done") { note("A quiz is already running on this laptop, so the new one wasn't loaded. To swap, open <b>run show</b> and reset the show first."); return; }
  fetch("./quizzes/" + name + ".txt").then(r => r.ok ? r.text() : Promise.reject()).then(t => {
    if (name === "christmas") S.theme = "christmas"; else if (!S.theme || S.theme === "christmas") S.theme = "plain";
    loadQuiz(t, true);
    if (demo) { if (!S.example) clearExamples(); quickTeams(teamNames().slice(0, 4)); S.example = true; S.bots = true; }
    save(); if (window.applyTheme) applyTheme();
    const tab = "home";
    try { localStorage.setItem("cq_tab", tab); } catch (_) {}
    hostTab = tab; renderHost();
    if (demo) demoNote();
    const m = document.getElementById("bqmsg"); if (m) m.textContent = "loaded the ready-made quiz." + (Q().roundsBackup ? " your previous rounds are kept as a backup." : "");
  }).catch(() => note("Couldn't load that quiz. Check the internet connection and try again."));
})();
// demo note: what to press next, dismissable
function note(h) {
  const d = document.createElement("div"); d.className = "demonote"; d.setAttribute("role", "status");
  d.innerHTML = h + ' <button type="button" aria-label="close">✕</button>';
  d.querySelector("button").onclick = () => d.remove(); document.body.appendChild(d);
}
function demoNote() { note('<b class="tag">practice run</b> 4 pretend teams are set up, and robots answer for them, so you can try the whole night on your own. Press <b>start presenting</b> below, then the space bar to move on. Choosing a real quiz from the front page clears the pretend teams.'); }
if (view === "host" && hostTab === "builder") renderHost();
