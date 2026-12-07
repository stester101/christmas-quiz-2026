// tv side of the quiz: draws whatever the host is running (from S.quiz + S.live). never writes anything.
// looks live in tv-rounds.css. every reveal is built in its final state first; animations only decorate it,
// so with reduced motion (or a pulled-back review question) the final state shows straight away.
import { play } from "./sounds.js";
import { Q as Q0, TYPES, norm, PAPER, rulesText, sc, ladderOf, worthAt, EXQ, askDur, voteDur } from "./quiz-host.js";
// during a practice question the tv draws it as question 1 of a one-question round, with its own result
const Q = () => { const q = Q0(); if (!q || !q.ex || !q.rounds || !q.rounds[q.r] || !EXQ[q.rounds[q.r].type]) return q; const v = Object.assign({}, q, { i: 0, results: Object.assign({}, q.results, { [q.r + ":0"]: q.results[q.r + ":ex"] }) }); v.rounds = q.rounds.slice(); v.rounds[q.r] = Object.assign({}, q.rounds[q.r], { items: [EXQ[q.rounds[q.r].type]] }); v.exReal = q; return v; };
export const ELF_SVG = '<svg viewBox="0 0 100 124" aria-hidden="true"><path d="M22 50 L52 2 L80 50Z" fill="#2E9E5E"/><circle cx="52" cy="4" r="6" fill="#F5C451"/><rect x="16" y="45" width="68" height="11" rx="5.5" fill="#F3F3F1"/><path d="M26 68 L8 56 L28 82Z" fill="#E8B88C"/><path d="M74 68 L92 56 L72 82Z" fill="#E8B88C"/><ellipse cx="50" cy="74" rx="26" ry="24" fill="#F2C9A0"/><circle class="eye" cx="41" cy="70" r="3.2" fill="#262A26"/><circle class="eye" cx="59" cy="70" r="3.2" fill="#262A26"/><circle cx="35" cy="80" r="4" fill="#F0787D" opacity=".45"/><circle cx="65" cy="80" r="4" fill="#F0787D" opacity=".45"/><path d="M42 84 Q50 91 58 84" stroke="#262A26" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M26 96 L50 108 L74 96 L76 124 L24 124Z" fill="#D94B4B"/><circle cx="50" cy="110" r="3" fill="#F5C451"/></svg>';

const e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const col = k => TEAM_COLS[(+k || 0) % TEAM_COLS.length];
const tn = k => (S.teams && S.teams[k] && S.teams[k].name) || "team " + (+k + 1);
const rm = () => typeof reduceMotion === "function" && reduceMotion();
const yr = v => +v < 0 ? (-v).toLocaleString("en-GB") + " BC" : String(v);
const ps = u => window.Pics ? Pics.src(u) : /^pic:/.test(u || "") ? "" : (u || "");
const pic = it => ps(it.img) ? '<img class="qboxpic" alt="" src="' + e(ps(it.img)) + '" onerror="this.remove()">' : '';
const isNum = v => v != null && v !== "" && isFinite(+v);
const OUT = "cubic-bezier(.2,.8,.2,1)", SPR = "cubic-bezier(.3,1.3,.5,1)";
let sig = "", raf = 0, geo = null, img = null, imgSrc = "", gen = 0, still = false;

/* one-off motion helper: does nothing when still (reduced motion or a review), so the final state just shows */
const A = (n, kf, o) => { if (n && !still && n.animate) n.animate(kf, Object.assign({ duration: 500, easing: OUT, fill: "backwards" }, o)); };
const later = (ms, fn) => { if (still) return; const g = gen; setTimeout(() => { if (g === gen) fn(); }, ms); };
function countUp(node, to, fmt, dur, delay) {
  if (!node) return;
  node.textContent = fmt(to);
  if (still || !isNum(to)) return;
  const g = gen, t0 = performance.now() + delay, dec = (String(to).split(".")[1] || "").length;
  node.textContent = fmt(0);
  const step = now => {
    if (g !== gen || !node.isConnected) return;
    const p = Math.min(1, Math.max(0, (now - t0) / dur));
    node.textContent = fmt(p >= 1 ? +to : +(to * (1 - Math.pow(1 - p, 3))).toFixed(dec));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function loadGeo() {
  if (geo) return geo;
  const [d3, topo, world] = await Promise.all([
    import("https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm"),
    import("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm"),
    fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json").then(r => r.json())
  ]);
  geo = { d3, land: topo.feature(world, world.objects.countries) };
  return geo;
}
const BOX = { uk: [[-8.7, 49.8], [1.9, 60.9]], europe: [[-25, 34], [45, 71]], world: null };

/* ---------- per-type look: accent colour and a simple icon ---------- */
const ACC = { paper: "#D4FF52", tune: "#C59BFF", unique: "#7DE0B5", map: "#8FD3FF", price: "#F5C451", closest: "#FF9F6B", first: "#9FB4FF", bluff: "#F0787D", clue: "#FFC6E0", pixel: "#6FE3E3", elf: "#5FD08A" };
const svg = d => '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICON = {
  paper: svg('<path d="M12 52l4-14L42 12l10 10-26 26z"/><path d="M36 18l10 10"/><path d="M12 52l14-4"/>'),
  tune: svg('<path d="M26 46V14l24-6v32"/><circle cx="19" cy="47" r="7"/><circle cx="43" cy="41" r="7"/>'),
  unique: svg('<circle cx="32" cy="32" r="8"/><path d="M32 6v10M32 48v10M6 32h10M48 32h10M14 14l7 7M43 43l7 7M50 14l-7 7M21 43l-7 7"/>'),
  map: svg('<path d="M32 58C18 42 14 34 14 26a18 18 0 0 1 36 0c0 8-4 16-18 32z"/><circle cx="32" cy="26" r="6"/>'),
  price: svg('<path d="M8 32L32 8h20a4 4 0 0 1 4 4v20L32 56a4 4 0 0 1-6 0L8 38a4 4 0 0 1 0-6z"/><circle cx="44" cy="20" r="4"/>'),
  closest: svg('<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="14"/><circle cx="32" cy="32" r="4"/>'),
  first: svg('<rect x="6" y="14" width="22" height="36" rx="4"/><rect x="36" y="14" width="22" height="36" rx="4"/><path d="M14 32h6M44 32h6"/>'),
  bluff: svg('<path d="M8 12h48v32H30L18 56V44H8z"/><path d="M26 23a6 6 0 1 1 8 5c-2 1-2 3-2 4"/><path d="M32 38v1"/>'),
  clue: svg('<path d="M20 6v52M44 6v52M20 16h24M20 28h24M20 40h24M20 52h24"/>'),
  pixel: svg('<rect x="8" y="8" width="48" height="48" rx="4"/><path d="M8 24h48M8 40h48M24 8v48M40 8v48"/>'),
  elf: ELF_SVG
};
const PEN_IC = svg('<path d="M12 52l4-14L42 12l10 10-26 26z"/><path d="M36 18l10 10"/>');
const PHONE_IC = svg('<rect x="18" y="6" width="28" height="52" rx="6"/><path d="M28 50h8"/>');
const CROWN = '<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M6 40L2 10l16 14L32 4l14 20L62 10l-4 30z" fill="#D4FF52" stroke="#1f231f" stroke-width="3" stroke-linejoin="round"/></svg>';

/* ---------- render ---------- */
function render(el) {
  const q = Q(), r = q.rounds && q.rounds[q.r];
  if (!r) { if (sig !== "none") { sig = "none"; el.innerHTML = '<div class="qcenter"><div class="tvbox"><h1 class="tvh">quiz <em>time</em></h1><p class="tvp">grab a pen. captains, keep your phone handy.</p></div></div>'; } return; }
  const items = r.items || [];
  const it = r.type === "elf" ? { elf: 1 } : items[q.i];
  const s = [q.ex ? "ex" : "", q.r, q.i, q.stage, r.type, innerWidth, innerHeight, r.type === "clue" ? q.clue : "", items.length, q.mi, q.review ? 1 : 0, (S.teams || []).length, q.stage === "done" ? JSON.stringify(q.scores || {}) + (q.log || []).length : "", it && it.img && window.Pics ? Pics.state(it.img) : ""].join("|");
  if (s !== sig) { sig = s; build(el, q, r, it); }
  update(el, q, r, it);
}
function head(q, r) {
  const n = r.type === "elf" ? 1 : (r.items || []).length;
  const showCount = q.i >= 0 && q.stage !== "done" && q.stage !== "intro" && !((PAPER(r.type)) && (q.stage === "ask" || q.stage === "closed")) && q.stage !== "mark" && q.stage !== "score";
  return '<div class="qhead"><span class="qround">round ' + (q.r + 1) + ' · ' + e(r.title) + '</span>' + (q.ex && q.stage !== "intro" ? '<span class="qcount qprac">practice · no points</span>' : showCount ? '<span class="qcount">' + (q.i + 1) + ' / ' + n + '</span>' : '') + '<span class="qgrow"></span><span class="qtimer" id="qt" hidden><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="qtr" cx="20" cy="20" r="17"/></svg><b></b></span></div>';
}
const chips = () => '<div class="qchips" id="qchips">' + (S.teams || []).map((t, k) => '<span data-k="' + k + '" style="--c:' + col(k) + '"><i></i>' + e(t && t.name) + '</span>').join("") + '</div>';
const blankify = s => e(s).replace("____", '<span class="qblank">?</span>');
const tchip = (k, extra) => '<span class="tc" style="--c:' + col(k) + '"><i></i>' + e(tn(k)) + (extra ? ' <b>' + extra + '</b>' : '') + '</span>';
const pips = (n, cur) => '<span class="tvpips" aria-hidden="true">' + Array.from({ length: n }, (_, i) => '<i class="' + (i < cur ? 'done' : i === cur ? 'now' : '') + '"></i>').join("") + '</span>';
const qsize = s => { const n = String(s || "").length; return n > 110 ? " l3" : n > 60 ? " l2" : ""; };
const wait = (q, askText) => q.stage === "ask" ? askText : q.stage === "vote" ? "votes are in motion on the phones" : "answers are in. eyes up for the reveal.";

function build(el, q, r, it) {
  cancelAnimationFrame(raf); gen++; still = rm() || !!q.review;
  let h = head(q, r), extra = "";
  const R = (it && q.results && q.results[q.r + ":" + q.i]) || {};
  const st = q.stage;
  if (st === "intro") h += introHTML(q, r);
  else if (st === "done") h += doneHTML(q, r);
  else if (st === "mark") h += markHTML(q, r);
  else if (st === "score") h += '<div class="qcenter"><div class="tvbox"><p class="qkick">marking</p><h1 class="qtitle sm">scores coming up</h1><p class="qrules">hand your marked sheet to the host.</p></div></div>';
  else if (!it) h += '<div class="qcenter"><div class="tvbox"><p class="qrules">next question coming up</p></div></div>';
  else { const a = askHTML(q, r, it, R); h += a; }
  if (it && !["intro", "done", "mark", "score"].includes(st) && (r.type === "clue" || r.type === "pixel") && st === "ask") extra = '<div class="qban" id="qban" hidden></div>';
  el.innerHTML = '<div class="qstage q-' + r.type + ' s-' + st + '" style="--acc:' + (ACC[r.type] || "#D4FF52") + '">' + h + extra + '</div>';
  const stg = el.firstChild;
  if (!rm()) stg.animate([{ opacity: 0, transform: q.review ? "none" : "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: q.review ? 250 : 500, easing: OUT });
  if (st === "intro") return introAnim(el);
  if (st === "done") return doneAnim(el, q, r);
  if (st === "mark") { A(el.querySelector(".tvnow"), [{ opacity: 0, transform: "translateY(14px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 600 }); return; }
  if (st === "score" || !it) return;
  const rev = st === "reveal";
  if (r.type === "map") drawMap(q, it, R);
  if (r.type === "unique" && rev) uniqueReveal(q, r, it, R);
  if (r.type === "bluff" && (st === "vote" || rev)) bluffOptions(q, r, it, R);
  if (r.type === "clue") { A(el.querySelector(".tvcur"), [{ opacity: 0, transform: "translateX(-20px)" }, { opacity: 1, transform: "none" }]); if (rev) answerBox(q, it, R); }
  if (r.type === "pixel") pixel(q, r, it, R);
  if (rev && r.type === "price") priceReveal(q, r, it, R);
  if (rev && r.type === "closest") closestReveal(q, r, it, R);
  if (rev && r.type === "elf") elfReveal(q, r, it, R);
  if (rev && r.type === "first") firstReveal(q, r, it, R);
}

/* ---------- screens: intro, ask ---------- */
function introHTML(q, r) {
  let rules = ""; try { rules = rulesText(r) || ""; } catch (x) { }
  const pen = PAPER(r.type);
  return '<div class="qcenter"><div class="tvi"><div class="tvi-ic">' + (ICON[r.type] || ICON.paper) + '</div><div class="tvi-tx"><p class="qkick">round ' + (q.r + 1) + ' of ' + q.rounds.length + '</p><h1 class="qtitle">' + e(r.title) + '</h1><p class="qrules">' + e(rules) + '</p><span class="tvbadge">' + (pen ? PEN_IC + 'pens ready' : PHONE_IC + 'phones out') + '</span></div></div></div>';
}
function introAnim(el) {
  A(el.querySelector(".tvi-ic"), [{ transform: "scale(.3) rotate(-14deg)", opacity: 0 }, { transform: "scale(1.12) rotate(3deg)", opacity: 1, offset: .65 }, { transform: "none", opacity: 1 }], { duration: 800, easing: SPR });
  A(el.querySelector(".qtitle"), [{ opacity: 0, transform: "translateX(-40px)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: 250 });
  A(el.querySelector(".qrules"), [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 600 });
  A(el.querySelector(".tvbadge"), [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.1)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 700, delay: 1000, easing: SPR });
}
function askHTML(q, r, it, R) {
  const st = q.stage, rev = st === "reveal", n = (r.items || []).length, t = r.type;
  if (PAPER(t) && q.ex) return '<div class="qcenter"><div class="tvbox"><p class="qkick">practice ' + (t === "tune" ? 'song' : 'question') + '</p>' + (t === "tune" ? '<h1 class="qq big">' + (rev ? e(it.a) : 'listen…') + '</h1>' : '<h1 class="qq big">' + e(it.q) + '</h1>' + (rev ? '<p class="qexans">' + e(it.a) + '</p>' : '')) + '<p class="qsub">' + (rev ? 'that’s how it works. the real questions are next.' : t === "tune" ? 'write the song and the artist on your sheet.' : 'write your answer on your team’s sheet.') + '</p></div></div>';
  if (PAPER(t)) {
    const prev = !rev && t === "paper" && q.i > 0 && r.items[q.i - 1] ? r.items[q.i - 1].q : "";
    if (t === "tune") return '<div class="qcenter"><div class="tvbox"><p class="qkick">song ' + (q.i + 1) + ' of ' + n + pips(n, q.i) + '</p><div class="qeq' + (rm() ? ' still' : '') + '">' + Array.from({ length: 9 }, (_, i) => '<i style="--d:' + (.5 + (i * 37 % 9) / 12).toFixed(2) + 's"></i>').join("") + '</div><p class="qrules">write the song and the artist on your sheet.</p></div></div>';
    return '<div class="qcenter"><div class="tvbox"><p class="qkick">question ' + (q.i + 1) + ' of ' + n + pips(n, q.i) + '</p>' + pic(it) + '<h1 class="qq big' + qsize(it.q) + '">' + e(it.q) + '</h1><p class="qsub">write your answer on your team\'s sheet.</p></div>' + (prev ? '<p class="tvprev">previous: ' + e(prev) + '</p>' : '') + '</div>';
  }
  const sub = txt => '<p class="qsub">' + e(wait(q, txt)) + '</p>';
  const rvq = rev ? " rv" : "";
  if (t === "price") return '<div class="qpricewrap">' + (ps(it.img) ? '<div class="qpimg"><img alt="" src="' + e(ps(it.img)) + '" onerror="this.parentNode.style.display=\'none\'"></div>' : '') + '<div class="qpinfo"><div class="tvbox"><p class="qkick">how much?</p><h1 class="qq' + rvq + '">' + e(it.q) + '</h1>' + (rev ? '' : sub("enter a price on the captain's phone. go over and you're bust.")) + '</div>' + (rev ? '<div id="qpr"></div>' : '') + '</div></div>' + chips();
  if (t === "closest") return '<div class="qpricewrap">' + (ps(it.img) ? '<div class="qpimg"><img alt="" src="' + e(ps(it.img)) + '" onerror="this.parentNode.style.display=\'none\'"></div>' : '') + '<div class="qpinfo"><div class="tvbox"><p class="qkick">closest wins</p><h1 class="qq' + rvq + '">' + e(it.q) + '</h1>' + (rev ? '' : sub("enter a number on the captain's phone" + (it.u ? " (in " + e(it.u) + ")" : "") + ". closest wins.")) + '</div>' + (rev ? '<div id="qpr"></div>' : '') + '</div></div>' + chips();
  if (t === "elf") return '<div class="qcenter qelfq"><div class="tvbox"><div class="qelfbig">' + ELF_SVG + '</div><h1 class="qq' + rvq + '">how many times did you <em>spot the elf</em>?</h1>' + (rev ? '' : sub("enter your count on the captain's phone.")) + '</div>' + (rev ? '<div id="qelfr"></div>' : '') + '</div>' + chips();
  if (t === "first") {
    const w = firstWinner(it, R);
    return '<div class="qcenter qfirst"><div class="tvbox"><p class="qkick">which came first?</p></div><div class="qab">' + [[it.a, it.ya], [it.b, it.yb]].map((x, i) => '<div class="qabcol"><div class="qabc' + (rev && w >= 0 ? (i === w ? ' win' : ' lose') : '') + '"><b>' + "AB"[i] + '</b><span>' + e(x[0]) + '</span><em>' + (rev ? e(yr(x[1])) : '') + '</em></div><div class="qvotes" data-i="' + i + '"></div></div>').join('<i class="qor">or</i>') + '</div>' + (rev ? '' : '<div class="tvbox"><p class="qsub">' + e(wait(q, "tap A or B on the captain's phone.")) + '</p></div>') + '</div>' + chips();
  }
  if (t === "map") return '<div class="tvbox"><h1 class="qq' + rvq + '"><span>where is</span> ' + e(it.q) + '?</h1></div><div class="qmapwrap"><div class="qmap" id="qmap"></div><div class="qrank" id="qrank"></div></div>' + chips();
  if (t === "unique") return '<div class="tvbox"><p class="qkick">be unique</p>' + (rev ? '' : pic(it)) + '<h1 class="qq big' + (rev ? " rv" : "") + qsize(it.q) + '">' + e(it.q) + '</h1>' + (rev ? '' : sub("type an answer no other team will think of, on the captain's phone")) + '</div>' + (rev ? '<div class="qcards" id="qcards"></div>' : '') + chips();
  if (t === "bluff") return '<div class="tvbox"><p class="qkick">' + (st === "ask" ? 'write a believable fake' : st === "vote" ? 'which one is real?' : 'the real answer was...') + '</p>' + (st === "ask" ? pic(it) : '') + '<h1 class="qq fact' + rvq + '">' + blankify(it.q) + '</h1>' + (st === "ask" || st === "closed" && !R.options ? sub("write a believable fake answer on the captain's phone") : '') + '</div>' + (st === "ask" ? '' : '<div class="qopts" id="qopts"></div>') + chips();
  if (t === "clue") return clueHTML(q, r, it, R);
  if (t === "pixel") return '<div class="qpixwrap"><canvas id="qpix"></canvas>' + (rev ? '<div class="qanswer over" id="qans"></div>' : '<div class="qworth" id="qworth"></div>') + '</div>';
  return '';
}
function clueHTML(q, r, it, R) {
  const rev = q.stage === "reveal", clues = it.clues || [], n = clues.length;
  const shown = rev ? n - 1 : Math.min(q.clue || 0, Math.max(0, n - 1));
  const worth = worthAt(q.rounds[q.r], shown);
  const rungs = clues.map((c, i) => '<div class="tvrung' + (i < shown || rev ? ' past' : '') + (i === shown && !rev ? ' now' : '') + '"><b>' + worthAt(q.rounds[q.r], i) + '</b></div>').join("");
  const old = clues.slice(0, rev ? n : shown).map((c, i) => '<li><b>' + worthAt(q.rounds[q.r], i) + '</b><span>' + e(c) + '</span></li>').join("");
  const cur = rev ? '<div class="qanswer tvbox" id="qans"></div>'
    : '<div class="tvbox tvcur"><p class="qkick">who or what am I? · clue ' + (shown + 1) + ' of ' + n + ' · worth ' + worth + (worth === 1 ? ' point' : ' points') + '</p><p class="tvclue' + qsize(clues[shown]) + '">' + (clues[shown] ? e(clues[shown]) : 'no clues yet') + '</p></div>';
  return '<div class="tvladder"><div class="tvrungs"><small>points</small>' + rungs + '</div><div class="tvlcol">' + cur + (old ? '<ol class="tvold">' + old + '</ol>' : '') + '</div></div>';
}

/* ---------- live bits: chips, timer, buzz banner ---------- */
function buzzBanner() {
  const b = document.getElementById("qban"); if (!b) return;
  const lk = (S.live && S.live.prompt && S.live.prompt.locked) || [], mq = Q(), z = mq.manualBuzz != null ? { team: mq.manualBuzz } : ((S.live && S.live.buzz) || []).find(x => !lk.includes(x.team));
  const k = z ? String(z.team) : "";
  if (b.dataset.k === k) return;
  b.dataset.k = k; b.hidden = !z;
  if (!z) { b.innerHTML = ""; return; }
  b.style.setProperty("--c", col(z.team));
  b.innerHTML = '<b>' + e(tn(z.team)) + ' buzzed!</b><span>answer out loud</span>';
  A(b, [{ transform: "translateY(-30px) scaleY(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 450, easing: SPR });
}
function update(el, q, r, it) {
  const ch = document.getElementById("qchips");
  if (ch) { const a = (S.live && S.live.answers) || {}, R = (q.results && q.results[q.r + ":" + q.i]) || {};
    ch.querySelectorAll("span").forEach(s => { const k = s.dataset.k; const on = (q.stage === "ask" || q.stage === "vote") ? !!a[k] : q.stage === "closed" ? !!((R.answers || R.fakes || R.votes || {})[k] != null) : false; s.classList.toggle("on", on); });
    ch.hidden = !(q.stage === "ask" || q.stage === "vote" || q.stage === "closed"); }
  const t = document.getElementById("qt");
  const timed = (q.stage === "ask" && askDur(r) && r.type !== "pixel") || q.stage === "vote";
  if (t) t.hidden = !timed;
  if (timed && t) { cancelAnimationFrame(raf); const dur = (q.stage === "vote" ? voteDur(r) : askDur(r)) * 1000; const tick = () => { const lq = Q() || q, left = Math.max(0, lq.t0 + dur - (lq.pause || Date.now())); t.classList.toggle("paused", !!lq.pause); t.querySelector("b").textContent = Math.ceil(left / 1000); t.querySelector(".qtr").style.strokeDashoffset = (106.8 * (1 - left / dur)).toFixed(1); t.classList.toggle("low", left < 5000); if (left > 0) raf = requestAnimationFrame(tick); }; tick(); }
  buzzBanner();
}

/* ---------- pin the map ---------- */
// timeline: truth drops (0.3s), pins land furthest first (from 1.1s), rank rows fill in the same order, points pop
const MAP_T0 = 2000;
function drawMap(q, it, R) {
  const box = document.getElementById("qmap"); if (!box) return;
  const rev = q.stage === "reveal", ans = R.answers || {}, dist = R.dist || {}, pts = R.pts || {};
  const order = (R.order && R.order.length ? R.order : Object.keys(ans)).filter(k => ans[k]);
  const nn = order.length, step = Math.max(500, Math.min(1300, 5200 / Math.max(1, nn)));
  const landAt = i => MAP_T0 + (nn - 1 - i) * step;           // closest is order[0] and lands last
  const rank = document.getElementById("qrank");
  if (rank && rev) {
    rank.innerHTML = '<h3>closest pins</h3>' + (nn ? order.map((k, i) => '<div class="qr" style="--c:' + col(k) + '"><em class="rn">' + (i + 1) + '</em><i></i><span>' + e(tn(k)) + '</span>' + (isNum(dist[k]) ? '<em>' + Math.round(dist[k]).toLocaleString("en-GB") + ' mi</em>' : '') + (pts[k] ? '<b>+' + pts[k] + '</b>' : '') + '</div>').join("") : '<p class="tvp">no pins this time</p>');
    rank.querySelectorAll(".qr").forEach((x, i) => { A(x, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: landAt(i) + 450 }); A(x.querySelector("b"), [{ transform: "scale(0)" }, { transform: "scale(1.5)", offset: .6 }, { transform: "none" }], { duration: 600, delay: landAt(i) + 1000, easing: SPR }); });
  }
  loadGeo().then(({ d3, land }) => {
    if (!box.isConnected) return;
    const W = box.clientWidth || 800, H = box.clientHeight || 500, b = BOX[it.map];
    const proj = b ? d3.geoMercator().fitExtent([[10, 10], [W - 10, H - 10]], { type: "MultiPoint", coordinates: b }) : d3.geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]], { type: "Sphere" });
    const projR = proj;
    let zoom = null;
    if (rev) { // fit to the real spot plus every pin, at least ~150 miles across
      const pts_ = order.map(k => ans[k]).filter(a => a && isNum(a.lat) && isNum(a.lon)).map(a => [+a.lon, +a.lat]);
      if (isNum(it.lon) && isNum(it.lat)) pts_.push([+it.lon, +it.lat]);
      if (pts_.length) {
        let x0 = Math.min(...pts_.map(p => p[0])), x1 = Math.max(...pts_.map(p => p[0])), y0 = Math.min(...pts_.map(p => p[1])), y1 = Math.max(...pts_.map(p => p[1]));
        const my = (y0 + y1) / 2, minY = 2.2, minX = 2.2 / Math.max(.2, Math.cos(my * Math.PI / 180));
        if (y1 - y0 < minY) { y0 = my - minY / 2; y1 = my + minY / 2; }
        if (x1 - x0 < minX) { const mx = (x0 + x1) / 2; x0 = mx - minX / 2; x1 = mx + minX / 2; }
        const px = (x1 - x0) * .18, py = (y1 - y0) * .22; x0 -= px; x1 += px; y0 = Math.max(-80, y0 - py); y1 = Math.min(80, y1 + py);
        const ext = [[40, 60], [W - 40, H - 40]], cc = { type: "MultiPoint", coordinates: [[x0, y0], [x1, y1], [x0, y1], [x1, y0]] };
        const pf = b ? d3.geoMercator().fitExtent(ext, cc) : d3.geoNaturalEarth1().fitExtent(ext, cc);
        const k = pf.scale() / projR.scale(), tr = projR.translate(), tf = pf.translate();
        zoom = { pf, tx: tr[0] - tf[0] / k, ty: tr[1] - tf[1] / k, k };
      }
    }
    const proj_ = zoom ? zoom.pf : projR, path = d3.geoPath(proj_);
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '"><g id="qzoom"><path class="land" d="' + (path(land) || "") + '"/></g><g id="qlines"></g><g id="qpins"></g></svg>';
    if (!rev) return;
    if (zoom) A(box.querySelector("#qzoom"), [{ transform: "translate(" + zoom.tx + "px," + zoom.ty + "px) scale(" + 1 / zoom.k + ")" }, { transform: "none" }], { duration: 1200, delay: 250, easing: "cubic-bezier(.65,0,.35,1)" });
    const ns = "http://www.w3.org/2000/svg", pins = box.querySelector("#qpins"), lines = box.querySelector("#qlines");
    const truth = isNum(it.lon) && isNum(it.lat) ? proj_([+it.lon, +it.lat]) : null;
    const add = (tag, attrs, parent) => { const n = document.createElementNS(ns, tag); Object.entries(attrs || {}).forEach(([a, v]) => n.setAttribute(a, v)); (parent || pins).append(n); return n; };
    if (truth) {
      const g = add("g", { transform: "translate(" + truth[0] + " " + truth[1] + ")" });
      const ig = add("g", { transform: "scale(1.5)" }, g);
      ig.innerHTML = '<circle class="qtruthring" r="10"/><path class="qstar" d="M0 -15L4.4 -6.1 14.3 -4.6 7.1 2.3 8.8 12.1 0 7.5 -8.8 12.1 -7.1 2.3 -14.3 -4.6 -4.4 -6.1Z"/>';
      const left = truth[0] > W * .65, tx = add("text", { class: "qtname", x: left ? -26 : 26, y: 8, "text-anchor": left ? "end" : "start" }, g); tx.textContent = it.q || "";
      A(ig, [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(2.2)", opacity: 1, offset: .6 }, { transform: "scale(1.5)", opacity: 1 }], { duration: 700, delay: 1300, easing: SPR });
      A(tx, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1700 });
    }
    order.forEach((k, i) => {
      const a = ans[k]; if (!isNum(a.lat) || !isNum(a.lon)) return;
      const p = proj_([+a.lon, +a.lat]); if (!p) return;
      const d = landAt(i);
      if (truth) {
        const ln = add("line", { x1: p[0], y1: p[1], x2: truth[0], y2: truth[1], stroke: col(k), class: "qline" }, lines), len = Math.hypot(truth[0] - p[0], truth[1] - p[1]);
        ln.style.strokeDasharray = len; ln.style.strokeDashoffset = 0;
        A(ln, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 600, delay: d + 350 });
      }
      const g = add("g", { transform: "translate(" + p[0] + " " + p[1] + ")" }), sg = add("g", { transform: "scale(1.5)" }, g);
      sg.innerHTML = '<g class="qpin"><path d="M0 0c-9-12-14-19-14-26a14 14 0 0 1 28 0c0 7-5 14-14 26z" fill="' + col(k) + '" stroke="#1f231f" stroke-width="2"/><circle cy="-26" r="9" fill="#1f231f"/><text y="-21.5" text-anchor="middle" class="qpl" fill="' + col(k) + '">' + e(String(tn(k)).charAt(0).toUpperCase()) + '</text></g>';
      A(sg.firstChild, [{ transform: "translateY(-80px)", opacity: 0 }, { transform: "translateY(4px)", opacity: 1, offset: .7 }, { transform: "none", opacity: 1 }], { duration: 600, delay: d, easing: "cubic-bezier(.3,.9,.4,1)" });
      if (isNum(dist[k])) {
        const left = p[0] > W - 200 ? true : p[0] < 200 ? false : i % 2 === 1, tx = add("text", { class: "qdist", x: left ? -26 : 26, y: -22 - (i % 3) * 30, "text-anchor": left ? "end" : "start" }, g); tx.textContent = Math.round(dist[k]).toLocaleString("en-GB") + " mi";
        A(tx, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: d + 450 });
      }
    });
  }).catch(() => { box.innerHTML = '<p class="tvp">map didn\'t load</p>'; });
}

/* ---------- be unique ---------- */
// one face-down card per team. they flip one at a time; when an answer matches one already showing, every card
// with it gets stamped CLASH. once all are up, the answers nobody else said light up one by one with their points.
// the static html is the finished state, so a review or reduced motion just shows the result.
const usnd = (ms, n) => later(ms, () => { if (!S.soundOff) play(n); });
function uniqueReveal(q, r, it, R) {
  const box = document.getElementById("qcards"); if (!box) return;
  const ans = R.answers || {}, bad = R.bad || {}, pts = R.pts || {}, merge = R.merge || {};
  const ks = Object.keys(ans);
  if (!ks.length) { box.innerHTML = '<div class="tvbox"><p class="qsub">no answers this time</p></div>'; return; }
  const grp = k => bad[k] ? "!" + k : merge[k] || norm(ans[k]);
  // a steady shuffle (same order if the tv reloads)
  let seed = (q.r + 1) * 97 + (q.i + 1) * 31;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const order = ks.slice().sort((a, b) => a - b).map(k => [rnd(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const n = order.length, step = n <= 4 ? 1500 : n <= 6 ? 1150 : 900, t0 = 900;
  const flipAt = {}, stampAt = {};
  order.forEach((k, i) => {
    flipAt[k] = t0 + i * step;
    if (bad[k]) { stampAt[k] = flipAt[k] + 450; return; }
    const before = order.slice(0, i).filter(x => !bad[x] && grp(x) === grp(k));
    if (before.length) [k].concat(before).forEach(x => { if (stampAt[x] == null) stampAt[x] = flipAt[k] + 450; });
  });
  const uniq = order.filter(k => stampAt[k] == null), done = t0 + n * step + 300;
  const verdictAt = {}; uniq.forEach((k, i) => { verdictAt[k] = done + i * 900; });
  const cols = n <= 4 ? Math.max(1, n) : n <= 6 ? 3 : 4;
  box.innerHTML = '<div class="uqflip" style="--cols:' + cols + '">' + order.map(k => {
    const u = stampAt[k] == null, tag = bad[k] ? 'not valid' : u ? (pts[k] ? '+' + pts[k] + ' unique!' : 'unique!') : 'clash';
    return '<div class="uqc' + (u ? ' good' : ' gone') + '" data-k="' + k + '" style="--c:' + col(k) + '">' +
      '<div class="uqf"><small><i></i>' + e(tn(k)) + '</small><b>' + e(ans[k]) + '</b><span class="uqv">' + tag + '</span>' + (u ? '' : '<div class="uqgrey"></div><em class="uqstamp">' + (bad[k] ? 'not valid' : 'clash!') + '</em>') + '</div>' +
      '<div class="uqb"><small>' + e(tn(k)) + '</small><b>?</b></div></div>';
  }).join("") + '</div>' + (uniq.length ? '' : '<p class="uqnone">nobody was unique. no points!</p>');
  if (still) return;
  usnd(150, "drumroll");
  box.querySelectorAll(".uqc").forEach((c, i) => {
    const k = c.dataset.k, f = flipAt[k];
    A(c, [{ opacity: 0, transform: "translateY(30px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: 100 + i * 90, easing: SPR });
    const back = c.querySelector(".uqb"), front = c.querySelector(".uqf");
    back.animate([{ opacity: 1, transform: "rotateY(0)" }, { opacity: 1, transform: "rotateY(0)", offset: f / (f + 260) }, { opacity: 0, transform: "rotateY(90deg)" }], { duration: f + 260, easing: "linear" });
    A(front, [{ opacity: 0, transform: "rotateY(-90deg)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: f + 240, easing: OUT });
    usnd(f + 240, "pop");
    if (stampAt[k] != null) {
      const t = stampAt[k];
      A(c.querySelector(".uqgrey"), [{ opacity: 0 }, { opacity: 1 }], { duration: 350, delay: t });
      A(c.querySelector(".uqstamp"), [{ opacity: 0, transform: "rotate(-14deg) scale(2.4)" }, { opacity: 1, transform: "rotate(-14deg) scale(.92)", offset: .7 }, { opacity: 1, transform: "rotate(-14deg) scale(1)" }], { duration: 420, delay: t, easing: OUT });
      A(c.querySelector(".uqv"), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: t + 200 });
      A(c, [{ transform: "none" }, { transform: "translateX(-10px)" }, { transform: "translateX(9px)" }, { transform: "translateX(-5px)" }, { transform: "none" }], { duration: 420, delay: t, fill: "none" });
    } else {
      const t = verdictAt[k];
      A(c.querySelector(".uqv"), [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1.6)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 550, delay: t, easing: SPR });
      A(c, [{ transform: "none", boxShadow: "0 0 0 0 transparent" }, { transform: "scale(1.08)", boxShadow: "0 0 60px 10px var(--c)", offset: .5 }, { transform: "none" }], { duration: 900, delay: t, fill: "none" });
      A(front, [{ filter: "saturate(.35) brightness(.8)" }, { filter: "none" }], { duration: 400, delay: t, fill: "backwards" });
    }
  });
  new Set(Object.values(stampAt)).forEach(t => usnd(t, "wrong"));
  uniq.forEach(k => usnd(verdictAt[k], "right"));
  const end = uniq.length ? done + (uniq.length - 1) * 900 + 300 : done;
  if (uniq.length) later(end, () => confetti());
  else { A(box.querySelector(".uqnone"), [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: end, easing: SPR }); usnd(end, "wrong"); }
}

/* ---------- bluffage ---------- */
function bluffOptions(q, r, it, R) {
  const box = document.getElementById("qopts"); if (!box) return;
  const opts = R.options || [];
  if (!opts.length) { box.innerHTML = '<div class="tvbox"><p class="qsub">fakes are in. the options are on their way.</p></div>'; return; }
  const rev = q.stage === "reveal", votes = R.votes || {}, pts = R.pts || {}, s = sc(r), found = R.found || [];
  const vot = i => Object.keys(votes).filter(k => +votes[k] === i);
  const ti = opts.findIndex(o => o && o.truth);
  const rows = opts.map((o, i) => {
    o = o || {};
    let det = "";
    if (rev) {
      const v = vot(i);
      if (o.truth) { const f = Array.from(new Set(found.map(String).concat(v.map(String)))); det = '<div class="qod">' + (f.length ? '<span class="fl">found by</span> ' + f.map(k => tchip(k, s.find ? '+' + s.find : '')).join("") : '<span class="fl">nobody found it</span>') + '</div>'; }
      else { const w = o.teams || [], fp = Math.min(v.length, s.cap || v.length) * (+s.fool || 1);
        det = '<div class="qod">' + (v.length ? '<span class="fl">fooled</span> ' + v.map(k => tchip(k)).join("") : '<span class="fl">fooled nobody</span>') + ' <span class="fl">· written by</span> ' + (w.length ? w.map(k => tchip(k, fp ? '+' + fp : '')).join("") : '<span class="fl">?</span>') + '</div>'; }
    }
    return '<div class="qopt' + (rev ? (still ? (o.truth ? ' truth' : ' fake') : ' pend') : '') + '" data-i="' + i + '"><b>' + String.fromCharCode(65 + i) + '</b><div class="qot"><span class="t">' + e(o.text) + '</span>' + det + '</div>' + (rev && !o.truth ? '<em class="qfk">fake</em>' : '') + '</div>';
  }).join("");
  box.className = "qopts";
  box.innerHTML = '<div class="qog' + (opts.length >= 4 ? ' two' : '') + '">' + rows + '</div>' + (rev ? '<div class="qchips qpts">' + Object.entries(pts).filter(([, p]) => p).sort((a, b) => b[1] - a[1]).map(([k, p]) => '<span class="on" style="--c:' + col(k) + '"><i></i>' + e(tn(k)) + ' +' + p + '</span>').join("") + '</div>' : '');
  if (!rev) { box.querySelectorAll(".qopt").forEach((c, i) => A(c, [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: 150 + i * 120 })); return; }
  // fakes one at a time, fewest votes first, then the truth
  const seq = opts.map((o, i) => i).filter(i => i !== ti).sort((a, b) => vot(a).length - vot(b).length || a - b); if (ti >= 0) seq.push(ti);
  const step = 2200, at = n => 900 + n * step + (seq[n] === ti ? 1200 : 0), end = at(seq.length - 1) + 1400;
  seq.forEach((i, n) => later(at(n), () => {
    const row = box.querySelector('.qopt[data-i="' + i + '"]'); if (!row) return;
    row.classList.remove("pend"); row.classList.add(i === ti ? "truth" : "fake");
    A(row.querySelector(".qod"), [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 450 });
    A(row.querySelector(".qfk"), [{ opacity: 0, transform: "rotate(-10deg) scale(2.4)" }, { opacity: 1, transform: "rotate(-10deg) scale(.92)", offset: .7 }, { opacity: 1, transform: "rotate(-10deg)" }], { duration: 420 });
    A(row, i === ti ? [{ transform: "scale(1)" }, { transform: "scale(1.07)", offset: .4 }, { transform: "none" }] : [{ transform: "none" }, { transform: "translateX(-10px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: i === ti ? 900 : 420, easing: i === ti ? SPR : OUT });
  }));
  A(box.querySelector(".qpts"), [{ opacity: 0 }, { opacity: 1 }], { delay: end });
  const bl = document.querySelector(".qblank"), ans = ti >= 0 ? opts[ti].text : it.a, fillBlank = () => { if (bl) { bl.textContent = ans; bl.classList.add("filled"); } };
  if (still) fillBlank(); else { const tt = ti >= 0 ? at(seq.length - 1) : end; later(tt, fillBlank); A(bl, [{ transform: "scale(1)" }, { transform: "scale(1.15)", offset: .5 }, { transform: "none" }], { duration: 600, delay: tt, easing: SPR }); }
}

/* ---------- pixel reveal ---------- */
// reveal: the picture sharpens from wherever it stopped, a flash, then the answer drops in
let pixLast = 40, pixRev = 0, pixFrom = 40, pixFreeze = 0;
function pixel(q, r, it, R) {
  const c = document.getElementById("qpix"); if (!c) return;
  if (q.stage === "reveal") { pixRev = performance.now(); pixFrom = Math.max(2, pixLast); } else pixRev = 0;
  const draw = () => {
    if (!c.isConnected) return;
    const lq = Q() || q; // live state: the host pauses the picture when someone buzzes
    // freeze the moment the tv sees a buzz (does not wait for the host window to pause the clock)
    const lk = (S.live && S.live.prompt && S.live.prompt.locked) || [], buzzed = lq.manualBuzz != null || ((S.live && S.live.buzz) || []).some(x => !lk.includes(x.team));
    if (lq.stage === "ask" && buzzed) { if (!pixFreeze) pixFreeze = Date.now(); } else pixFreeze = 0;
    const now = lq.pause || pixFreeze || Date.now();
    const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext("2d"); ctx.imageSmoothingEnabled = false;
    const wv = document.getElementById("qworth");
    if (wv && lq.stage === "ask") {
      const lad = ladderOf(r), step = Math.min(lad.length - 1, Math.floor(((now - lq.t0) / 1000) / ((r.dur || 30) / lad.length))), pts = lad[step], h = 'worth <b>' + pts + '</b><span class="tvpips">' + lad.map((n, k) => '<i class="' + (k >= step ? 'on' : 'off') + '"></i>').join("") + '</span>';
      if (wv.dataset.h !== h) { wv.dataset.h = h; wv.innerHTML = h; }
      buzzBanner();
    }
    if (img && img.complete && img.naturalWidth) {
      const s = Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s, x = (c.width - w) / 2, y = (c.height - h) / 2;
      let p = 1;
      if (lq.stage === "ask") { const el = (now - lq.t0) / 1000; p = Math.min(1, el / (r.dur || 30)); }
      let block = Math.max(1, Math.round(70 * Math.pow(1 - p, 2.2) + 1));
      if (lq.stage === "ask") pixLast = block;
      if (lq.stage === "reveal") { const t = still || !pixRev ? 1 : (performance.now() - pixRev) / PIX_SHARP; block = t >= 1 ? 1 : Math.max(1, Math.round(1 + (pixFrom - 1) * Math.pow(1 - t, 1.8))); if (t < 1) raf = requestAnimationFrame(draw); }
      const sw = Math.max(1, Math.round(w / block)), sh = Math.max(1, Math.round(h / block));
      const off = draw.off || (draw.off = document.createElement("canvas")); off.width = sw; off.height = sh;
      const o = off.getContext("2d"); o.imageSmoothingEnabled = true; o.drawImage(img, 0, 0, sw, sh);
      ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(off, 0, 0, sw, sh, x, y, w, h);
    }
    if (lq.stage === "ask") raf = requestAnimationFrame(draw);
  };
  const src = ps(it.img); if (src && imgSrc !== src) { imgSrc = src; img = new Image(); img.onload = () => { cancelAnimationFrame(raf); draw(); }; img.src = src; }
  draw();
  if (q.stage === "reveal") {
    if (!still) {
      const wrap = c.parentElement, fl = document.createElement("div"); fl.className = "qpixflash"; wrap.append(fl);
      fl.animate([{ opacity: 0 }, { opacity: 0, offset: .01 }, { opacity: .85, offset: .08 }, { opacity: 0 }], { duration: 900, delay: PIX_SHARP - 60, fill: "both" });
      A(c, [{ transform: "scale(1.08)" }, { transform: "none" }], { duration: PIX_SHARP + 300, easing: "cubic-bezier(.2,.7,.2,1)" });
    }
    answerBox(q, it, R, still ? 0 : PIX_SHARP + 400);
  }
}
const PIX_SHARP = 2600;
// clue ladder + pixel reveal: the answer and who got it
function answerBox(q, it, R, wait) {
  wait = wait || 0;
  const A_ = document.getElementById("qans"); if (!A_) return;
  const w = R.winner, p = R.pts && R.pts[w];
  A_.innerHTML = '<small>the answer</small><b>' + e(it.a) + '</b>' + (w != null ? '<span style="--c:' + col(w) + '"><i></i>' + e(tn(w)) + ' got it' + (p ? ' +' + p : '') + '</span>' : '<span class="none">nobody got it</span>');
  A(A_, [{ opacity: 0, transform: "translateY(30px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 650, delay: wait, easing: SPR });
  A(A_.querySelector("b"), [{ opacity: 0, letterSpacing: ".3em" }, { opacity: 1, letterSpacing: "normal" }], { duration: 700, delay: wait + 150, easing: OUT });
  A(A_.querySelector("span"), [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1.15)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 600, delay: wait + 800, easing: SPR });
}

/* ---------- end of round ---------- */
function roundPts(q, r) {
  const rp = {}; let n = 0; const t = String(r.title || "");
  (q.log || []).forEach(l => { if (t && String(l.label || "").indexOf(t) === 0) { n++; Object.entries(l.pts || {}).forEach(([k, p]) => { rp[k] = (rp[k] || 0) + (+p || 0); }); } });
  if (!n) Object.entries(q.results || {}).forEach(([key, R]) => { if (key.split(":")[0] !== String(q.r)) return; Object.entries((R && R.pts) || {}).forEach(([k, p]) => { rp[k] = (rp[k] || 0) + (+p || 0); }); });
  return rp;
}
const hp = n => { n = +n || 0; const a = Math.abs(n), w = Math.floor(a), h = a - w >= .5 ? "½" : ""; return (n < 0 ? "−" : "") + (w || !h ? w : "") + h; };
// the scoreboard after the middle round gets the big last-to-first reveal too
const isHalfway = q => { const n = (q.rounds || []).filter(x => !x.tb).length; return n >= 4 && q.r === Math.ceil(n / 2) - 1; };
function doneHTML(q, r) {
  const last = q.r >= q.rounds.length - 1, rp = roundPts(q, r), sc_ = q.scores || {};
  const rows = (S.teams || []).map((t, k) => ({ k, n: tn(k), rp: rp[k] || 0, tot: sc_[k] || 0, before: (sc_[k] || 0) - (rp[k] || 0) }));
  const after = rows.slice().sort((a, b) => b.tot - a.tot || b.rp - a.rp || a.k - b.k);
  const bef = rows.slice().sort((a, b) => b.before - a.before || a.k - b.k);
  const hasBefore = rows.some(x => x.before !== 0);
  after.forEach((x, i) => { x.rank = i + 1; x.was = bef.findIndex(y => y.k === x.k) + 1; });
  const max = Math.max(1, ...rows.map(x => x.tot)), top = after.length ? after[0].tot : 0;
  const win = last && after.length ? after.filter(x => x.tot === top) : [];
  const halfw = !last && isHalfway(q);
  return '<div class="qdone' + (last || halfw ? ' final' : '') + '"><h1 class="qtitle sm">' + (last ? 'final scores' : halfw ? 'halfway scores' : 'after round ' + (q.r + 1)) + '</h1>' +
    (win.length ? '<div class="tvwin">' + CROWN + '<span>winners: ' + win.map(x => e(x.n)).join(" & ") + '</span></div>' : '') +
    (after.length ? '<div class="qrows">' + after.map(x => { const d = x.was - x.rank, mt = !hasBefore ? '' : d > 0 ? '▲ ' + d : d < 0 ? '▼ ' + -d : '–', mc = !hasBefore ? '' : d > 0 ? 'up' : d < 0 ? 'dn' : '';
      return '<div class="sb' + (win.includes(x) ? ' champ' : '') + '" data-rank="' + x.rank + '" data-was="' + x.was + '" data-before="' + x.before + '" data-tot="' + x.tot + '" style="--c:' + col(x.k) + '"><span class="sbk">' + x.rank + '</span><span class="sbn"><i></i><b>' + e(x.n) + '</b></span><span class="sbp">' + (x.rp > 0 ? '+' + hp(x.rp) : x.rp < 0 ? hp(x.rp) : '') + '</span><span class="sbm ' + mc + '">' + mt + '</span><span class="sbt">' + hp(x.tot) + '</span>' + (!last && x.rank === 1 && x.tot > 0 ? '<em class="sblead">in the lead</em>' : '') + '</div>'; }).join("") + '</div>' : '<p class="qrules">no teams yet</p>') + '</div>';
}
function doneAnim(el, q, r) {
  const last = q.r >= q.rounds.length - 1, rows = Array.from(el.querySelectorAll(".sb")), n = rows.length;
  if (!last && !isHalfway(q)) return roundBoard(el, rows);
  // final: last place first, winner last
  const step = Math.max(350, Math.min(800, 5200 / Math.max(1, n)));
  rows.slice().reverse().forEach((b, i) => { const d = 400 + i * step, w = b.classList.contains("champ");
    A(b, [{ opacity: 0, transform: "translateY(30px) scale(.96)" }, { opacity: 1, transform: w ? "scale(1.05)" : "none", offset: .7 }, { opacity: 1, transform: "none" }], { duration: 650, delay: d, easing: SPR });
    A(b.querySelector(".track b"), [{ width: "0%" }, {}], { duration: 800, delay: d + 150 }); });
  const end = 400 + n * step;
  A(el.querySelector(".tvwin"), [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1.12)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 800, delay: end, easing: SPR });
  if (last) later(end, () => confetti());
}
// between rounds: teams start in their old order with their old totals, this round's points land one by one,
// the totals count up, then everyone slides into the new order and the arrows show who moved.
function countFrom(node, from, to, dur, delay) {
  if (!node) return; node.textContent = hp(to); if (still || from === to) return;
  node.textContent = hp(from);
  later(delay, () => { const t0 = performance.now(), g = gen; const step = now => { if (g !== gen || !node.isConnected) return; const p = Math.min(1, (now - t0) / dur); node.textContent = p < 1 ? String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)))) : hp(to); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
function roundBoard(el, rows) {
  if (!rows.length) return;
  const gap = rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top : 0;
  const byOld = rows.slice().sort((a, b) => a.dataset.was - b.dataset.was);
  const t1 = 900, ps = 650, t2 = t1 + byOld.length * ps + 500, move = 1000, t3 = t2 + move;
  if (!still) el.querySelector(".qrows").classList.add("anim");
  rows.forEach((b, i) => {
    const was = +b.dataset.was, rank = +b.dataset.rank, dy = (was - rank) * gap, tot = +b.dataset.tot, bef = +b.dataset.before;
    const n = byOld.indexOf(b), at = t1 + n * ps;
    A(b, [{ opacity: 0, transform: "translate(-30px," + dy + "px)" }, { opacity: 1, transform: "translate(0," + dy + "px)", offset: 300 / t3 }, { opacity: 1, transform: "translate(0," + dy + "px)", offset: t2 / t3, easing: "cubic-bezier(.5,0,.2,1)" }, { opacity: 1, transform: "none" }], { duration: t3, delay: 100 + was * 60, easing: "linear" });
    const k = b.querySelector(".sbk"); if (k && !still) { k.textContent = was; later(t2 + move / 2, () => { k.textContent = rank; }); }
    A(b.querySelector(".sbp"), [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1.7)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 600, delay: at, easing: SPR });
    if (tot !== bef) A(b, [{ boxShadow: "0 0 0 0 transparent" }, { boxShadow: "0 0 0 2px var(--c), 0 0 34px var(--c)", offset: .3 }, { boxShadow: "0 0 0 0 transparent" }], { duration: 900, delay: at, fill: "none" });
    countFrom(b.querySelector(".sbt"), bef, tot, 700, at + 150);
    A(b.querySelector(".sbm"), [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: t3 + 100 });
  });
  const lead = el.querySelector('.sb[data-rank="1"]'); if (lead) { lead.classList.add("lead"); A(lead, [{ transform: "scale(1)" }, { transform: "scale(1.04)", offset: .5 }, { transform: "none" }], { duration: 700, delay: t3 + 200, easing: SPR, fill: "none" }); A(lead.querySelector(".sblead"), [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: t3 + 300, easing: SPR }); }
}
function confetti() {
  const box = document.createElement("div"); box.className = "tvconf"; document.body.append(box);
  const cs = (typeof TEAM_COLS !== "undefined" ? TEAM_COLS : ["#D4FF52"]);
  for (let i = 0; i < 44; i++) {
    const p = document.createElement("i"); p.style.cssText = "left:" + (Math.random() * 100).toFixed(1) + "%;background:" + cs[i % cs.length] + ";width:" + (8 + Math.random() * 10).toFixed(0) + "px;height:" + (12 + Math.random() * 14).toFixed(0) + "px";
    box.append(p);
    p.animate([{ transform: "translate(0,-10vh) rotate(0deg)", opacity: 1 }, { transform: "translate(" + ((Math.random() - .5) * 18).toFixed(1) + "vw,112vh) rotate(" + (360 + Math.random() * 540).toFixed(0) + "deg)", opacity: 1 }], { duration: 2600 + Math.random() * 2200, delay: Math.random() * 900, easing: "cubic-bezier(.3,.2,.6,1)", fill: "both" });
  }
  setTimeout(() => box.remove(), 6500);
}

/* ---------- paper rounds: marking ---------- */
// each team hands its sheet to the next team along
function swapHTML() {
  const T = S.teams || [], n = T.length; if (n < 2) return "";
  return '<div class="tvswap">' + T.map((t, k) => '<span style="--c:' + col(k) + '"><i></i><b>' + e(tn(k)) + '</b> marks <b>' + e(tn((k + 1) % n)) + '</b></span>').join("") + '</div>';
}
function markHTML(q, r) {
  const tune = r.type === "tune", items = r.items || [];
  if (!(q.mi >= 0)) return '<div class="qcenter"><div class="tvbox"><p class="qkick">marking time</p><h1 class="qtitle sm">swap sheets</h1><p class="qrules">pass your sheet to the team next to you. the answers come up one by one. ' + (tune ? 'a tick for the song, a tick for the artist' : 'a tick for each right answer') + ((+sc(r).each || 1) !== 1 ? ' (each tick is worth ' + sc(r).each + ')' : '') + '.</p>' + swapHTML() + '</div></div>';
  const n = items.length, mi = Math.min(q.mi, n - 1), it = items[mi] || {}, earlier = items.slice(0, mi);
  return '<div class="tvmark"><div class="tvbox tvnow"><p class="qkick">' + (tune ? 'song ' : 'question ') + (mi + 1) + ' of ' + n + '</p>' + (!tune && it.q ? '<p class="tvnq">' + e(it.q) + '</p>' : '') + '<p class="tvna">' + e(it.a) + '</p></div>' +
    (earlier.length ? '<ol class="qmark' + (earlier.length > 5 ? ' two' : '') + '">' + earlier.map((x, i) => '<li><b>' + (i + 1) + '</b>' + (tune ? '' : '<small>' + e(x.q) + '</small>') + '<em>' + e(x.a) + '</em></li>').join("") + '</ol>' : '') + '</div>';
}

/* ---------- number reveals: price is right, closest wins, spot the elf ---------- */
const gRow = (k, val, cls, badge) => '<div class="tvg' + (cls ? ' ' + cls : '') + '" data-k="' + k + '" style="--c:' + col(k) + '"><i></i><span>' + e(tn(k)) + '</span><em>' + e(val) + '</em>' + (badge || '') + '</div>';
const NORMAL = { background: "rgba(20,24,22,.84)", borderColor: "rgba(243,243,241,.18)" };
function priceReveal(q, r, it, R) {
  const box = document.getElementById("qpr"); if (!box) return;
  const ans = R.answers || {}, bust = R.bust || [], pts = R.pts || {}, truth = +it.price, f = v => isNum(v) ? "£" + (+v).toFixed(2) : "?";
  const ks = (R.order || []).concat(bust).filter((k, i, a) => a.indexOf(k) === i && isNum(ans[k])).sort((a, b) => ans[a] - ans[b]);
  const winners = R.rescued ? ks.filter(k => pts[k] > 0) : (R.order || []).slice(0, 1).filter(k => ks.includes(k));
  let li = isNum(truth) ? ks.findIndex(k => ans[k] > truth) : -1; if (li < 0) li = ks.length;
  const row = k => gRow(k, f(ans[k]), (bust.includes(k) ? 'bust' : '') + (winners.includes(k) ? ' win' : ''), bust.includes(k) ? (winners.includes(k) ? '<b class="pt">closest +' + pts[k] + '</b>' : '<b class="x">bust</b>') : (pts[k] ? '<b class="pt">+' + pts[k] + '</b>' : ''));
  const parts = ks.map(row); parts.splice(li, 0, '<div class="tvline" id="qline"><span>real price</span><b>' + f(truth) + '</b></div>');
  box.innerHTML = '<div class="tvcol">' + parts.join("") + '</div>' + (R.rescued ? '<p class="tvnote">everyone went over. the closest still gets 1.</p>' : (ks.length ? '' : '<p class="tvnote">no guesses this time</p>'));
  const st = Math.min(350, 2400 / Math.max(1, ks.length)), t1 = 200 + ks.length * st + 400;
  box.querySelectorAll(".tvg").forEach((g, i) => A(g, [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }], { delay: 200 + i * st }));
  A(box.querySelector("#qline"), [{ opacity: 0, transform: "scaleX(0)" }, { opacity: 1, transform: "none" }], { duration: 700, delay: t1 });
  box.querySelectorAll(".tvg.bust").forEach(g => { A(g, [Object.assign({ opacity: 1 }, NORMAL), {}], { duration: 500, delay: t1 + 800, fill: "backwards" }); A(g.querySelector("b"), [{ transform: "scale(0)" }, { transform: "scale(1.4)", offset: .6 }, { transform: "none" }], { duration: 500, delay: t1 + 900, easing: SPR }); });
  box.querySelectorAll(".tvg.win").forEach(g => A(g, [{ transform: "scale(1)" }, { transform: "scale(1.05)", offset: .5 }, { transform: "none" }], { duration: 700, delay: t1 + 1700, easing: SPR }));
  A(box.querySelector(".tvnote"), [{ opacity: 0 }, { opacity: 1 }], { delay: t1 + 1600 });
}
function closestReveal(q, r, it, R) {
  const box = document.getElementById("qpr"); if (!box) return;
  const ans = R.answers || {}, pts = R.pts || {}, truth = +it.a, dec = (String(it.a).split(".")[1] || "").length;
  const fmt = v => (isNum(v) ? (+v).toLocaleString("en-GB", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : "?") + (it.u ? " " + it.u : "");
  const ks = (R.order || []).concat(R.bust || []).filter((k, i, a) => a.indexOf(k) === i && isNum(ans[k])).sort((a, b) => ans[a] - ans[b]);
  const near = (R.order || [])[0], exact = ks.filter(k => isNum(truth) && +ans[k] === truth);
  box.innerHTML = '<div class="tvnum"><div class="tvbign"><small>the answer is</small><b id="qcu">' + fmt(truth) + '</b></div><div class="tvcol">' + (ks.length ? ks.map(k => gRow(k, (+ans[k]).toLocaleString("en-GB") + (it.u ? " " + it.u : ""), (k == near ? 'win' : '') + (exact.includes(k) ? ' exact' : ''), exact.includes(k) ? '<b class="pt">spot on!' + (pts[k] ? ' +' + pts[k] : '') + '</b>' : (pts[k] ? '<b class="pt">+' + pts[k] + '</b>' : ''))).join("") : '<p class="tvnote">no guesses this time</p>') + '</div></div>';
  const st = Math.min(800, 4000 / Math.max(1, ks.length)), t1 = 300 + ks.length * st + 1200;
  box.querySelectorAll(".tvg").forEach((g, i) => A(g, [{ opacity: 0, transform: "translateX(24px)" }, { opacity: 1, transform: "none" }], { delay: 200 + i * st }));
  A(box.querySelector(".tvbign"), [{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "none" }], { delay: t1 - 200 });
  countUp(box.querySelector("#qcu"), truth, fmt, 2800, t1);
  const hi = t1 + 3100;
  box.querySelectorAll(".tvg.win").forEach(g => { A(g, [{ background: NORMAL.background, borderColor: NORMAL.borderColor, transform: "scale(1)" }, { transform: "scale(1.05)", offset: .5 }, {}], { duration: 800, delay: hi, easing: SPR }); });
  box.querySelectorAll(".tvg b.pt").forEach(b => A(b, [{ transform: "scale(0)" }, { transform: "scale(1.4)", offset: .6 }, { transform: "none" }], { duration: 600, delay: hi + 200, easing: SPR }));
  if (exact.length && !still) later(hi, () => { const fl = document.createElement("div"); fl.className = "tvflash"; fl.innerHTML = '<b>spot on!</b>'; document.body.append(fl); fl.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 1500 }).finished.then(() => fl.remove(), () => fl.remove()); });
}
function elfReveal(q, r, it, R) {
  const box = document.getElementById("qelfr"); if (!box) return;
  const ans = R.answers || {}, pts = R.pts || {}, truth = R.truth, fmt = v => isNum(v) ? (+v).toLocaleString("en-GB") : "?";
  const ks = (R.order || []).concat(R.bust || []).filter((k, i, a) => a.indexOf(k) === i && isNum(ans[k]));
  box.innerHTML = '<div class="tvbign"><small>the elf appeared</small><b id="qcu">' + fmt(truth) + '</b><small>times</small></div><div class="tvcol">' + (ks.length ? ks.map((k, i) => gRow(k, fmt(ans[k]), i === 0 && pts[k] ? 'win' : '', pts[k] ? '<b class="pt">+' + pts[k] + '</b>' : '')).join("") : '<p class="tvnote">no guesses this time</p>') + '</div>';
  const st = Math.min(800, 4000 / Math.max(1, ks.length)), t1 = 300 + ks.length * st + 1000;
  box.querySelectorAll(".tvg").forEach((g, i) => A(g, [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }], { delay: 300 + i * st }));
  A(box.querySelector(".tvbign"), [{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "none" }], { delay: t1 - 300 });
  countUp(box.querySelector("#qcu"), truth, fmt, 2600, t1);
  box.querySelectorAll(".tvg.win").forEach(g => A(g, [{ background: NORMAL.background, borderColor: NORMAL.borderColor, transform: "scale(1)" }, { transform: "scale(1.05)", offset: .5 }, {}], { duration: 800, delay: t1 + 2800, easing: SPR }));
  box.querySelectorAll(".tvg b.pt").forEach(b => A(b, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1.4)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 600, delay: t1 + 3000, easing: SPR }));
}

/* ---------- which came first ---------- */
function firstWinner(it, R) {
  if (isNum(it.ya) && isNum(it.yb) && +it.ya !== +it.yb) return +it.ya < +it.yb ? 0 : 1;
  return R && (R.right === 0 || R.right === 1) ? R.right : -1;
}
function firstReveal(q, r, it, R) {
  const votes = R.votes || {}, pts = R.pts || {}, w = firstWinner(it, R);
  const ks = Object.keys(votes).filter(k => votes[k] === 0 || votes[k] === 1).sort((a, b) => (pts[b] || 0) - (pts[a] || 0) || a - b);
  const cols = document.querySelectorAll(".qabcol");
  cols.forEach((c, i) => { const v = c.querySelector(".qvotes"); v.innerHTML = ks.filter(k => votes[k] === i).map(k => '<span class="tc' + (pts[k] && still ? ' ok' : '') + '" data-ok="' + (pts[k] ? 1 : "") + '" style="--c:' + col(k) + '"><i></i>' + e(tn(k)) + (pts[k] ? ' <b>+' + pts[k] + '</b>' : '') + '</span>').join(""); });
  const yrs = document.querySelectorAll(".qabc em"), cards = document.querySelectorAll(".qabc");
  if (!still) cards.forEach(c => { c.dataset.cls = c.className; c.classList.remove("win", "lose"); });
  const st = Math.min(700, 3500 / Math.max(1, ks.length)), tv = 600 + ks.length * st + 1400;
  document.querySelectorAll(".qvotes .tc").forEach((c, i) => A(c, [{ opacity: 0, transform: "translateY(-50px)" }, { opacity: 1, transform: "translateY(6px)", offset: .7 }, { opacity: 1, transform: "none" }], { duration: 600, delay: 400 + i * st, easing: SPR }));
  yrs.forEach(y => A(y, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1.2)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 700, delay: tv, easing: SPR }));
  later(tv + 900, () => { cards.forEach(c => { if (c.dataset.cls) c.className = c.dataset.cls; }); document.querySelectorAll('.qvotes .tc[data-ok="1"]').forEach(c => c.classList.add("ok")); });
  if (w >= 0) { const wc = cards[w]; if (wc) A(wc, [{ boxShadow: "0 0 0 rgba(212,255,82,0)", transform: "scale(1)" }, { boxShadow: "0 0 90px rgba(212,255,82,.85)", transform: "scale(1.04)", offset: .5 }, {}], { duration: 1000, delay: tv + 900, fill: "none" }); }
  document.querySelectorAll(".qvotes .tc b").forEach(b => A(b, [{ opacity: 0, transform: "scale(0)" }, { opacity: 1, transform: "scale(1.5)", offset: .6 }, { opacity: 1, transform: "none" }], { duration: 600, delay: tv + 1300, easing: SPR }));
}
window.QuizTV = { render, reset() { sig = ""; } };
if (view === "tv" && S.phase === "quiz") renderTv();
