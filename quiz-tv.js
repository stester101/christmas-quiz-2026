// tv side of the quiz: draws whatever the host is running (from S.quiz + S.live). never writes anything.
import { Q, TYPES, norm, PAPER, rulesText, sc } from "./quiz-host.js";
export const ELF_SVG = '<svg viewBox="0 0 100 124" aria-hidden="true"><path d="M22 50 L52 2 L80 50Z" fill="#2E9E5E"/><circle cx="52" cy="4" r="6" fill="#F5C451"/><rect x="16" y="45" width="68" height="11" rx="5.5" fill="#F3F3F1"/><path d="M26 68 L8 56 L28 82Z" fill="#E8B88C"/><path d="M74 68 L92 56 L72 82Z" fill="#E8B88C"/><ellipse cx="50" cy="74" rx="26" ry="24" fill="#F2C9A0"/><circle class="eye" cx="41" cy="70" r="3.2" fill="#262A26"/><circle class="eye" cx="59" cy="70" r="3.2" fill="#262A26"/><circle cx="35" cy="80" r="4" fill="#F0787D" opacity=".45"/><circle cx="65" cy="80" r="4" fill="#F0787D" opacity=".45"/><path d="M42 84 Q50 91 58 84" stroke="#262A26" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M26 96 L50 108 L74 96 L76 124 L24 124Z" fill="#D94B4B"/><circle cx="50" cy="110" r="3" fill="#F5C451"/></svg>';

const RULES = {
  map: "drop a pin on your phone. closest pin gets 3 points, then 2, then 1.",
  unique: "type an answer no other team will think of. unique answers score 2. clashes score nothing.",
  bluff: "write a believable fake answer. then spot the real one: 2 points for finding it, 1 for every team your fake fools.",
  clue: "the clues get easier. buzz early for more points: 5 on the first clue, down to 1. a wrong answer locks you out.",
  pixel: "the picture slowly sharpens. buzz early for more points: 5 down to 1. a wrong answer locks you out."
};
const e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const col = k => TEAM_COLS[k % TEAM_COLS.length];
const tn = k => (S.teams && S.teams[k] && S.teams[k].name) || "team " + (+k + 1);
const rm = () => typeof reduceMotion === "function" && reduceMotion();
let sig = "", raf = 0, geo = null, img = null, imgSrc = "";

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

function render(el) {
  const q = Q(), r = q.rounds[q.r];
  if (!r) { if (sig !== "none") { sig = "none"; el.innerHTML = '<div class="qcenter"><h1 class="tvh">quiz <em>time</em></h1><p class="tvp">grab a pen. captains, keep your phone handy.</p></div>'; } return; }
  const it = r.type === "elf" ? { elf: 1 } : r.items[q.i];
  const s = [q.r, q.i, q.stage, r.type, innerWidth, innerHeight, r.type === "clue" ? q.clue : "", r.items.length, q.mi].join("|");
  if (s !== sig) { sig = s; build(el, q, r, it); }
  update(el, q, r, it);
}
function head(q, r) {
  return '<div class="qhead"><span class="qround">round ' + (q.r + 1) + ' · ' + e(r.title) + '</span>' + (q.i >= 0 && q.stage !== "done" ? '<span class="qcount">' + (q.stage === "mark" || q.stage === "score" ? "marking" : (q.i + 1) + ' / ' + (r.type === "elf" ? 1 : r.items.length)) + '</span>' : '') + '<span class="qgrow"></span><span class="qtimer" id="qt" hidden><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="qtr" cx="20" cy="20" r="17"/></svg><b></b></span></div>';
}
const chips = () => '<div class="qchips" id="qchips">' + (S.teams || []).map((t, k) => '<span data-k="' + k + '" style="--c:' + col(k) + '"><i></i>' + e(t.name) + '</span>').join("") + '</div>';
const blankify = s => e(s).replace("____", '<span class="qblank">?</span>');

function build(el, q, r, it) {
  cancelAnimationFrame(raf);
  let h = head(q, r);
  if (q.stage === "intro") h += '<div class="qcenter"><p class="qkick">round ' + (q.r + 1) + '</p><h1 class="qtitle">' + e(r.title) + '</h1><p class="qrules">' + rulesText(r) + '</p></div>';
  else if (q.stage === "done") h += doneHTML(q, r);
  else if (q.stage === "mark") h += markHTML(q, r);
  else if (q.stage === "score") h += '<div class="qcenter"><p class="qkick">marking</p><h1 class="qtitle sm">scores coming up</h1><p class="qrules">hand your marked sheet to the host.</p></div>';
  else if (r.type === "paper") h += '<div class="qcenter"><p class="qkick">question ' + (q.i + 1) + '</p><h1 class="qq big">' + e(it.q) + '</h1><p class="tvp">write your answer on your team\'s sheet.</p></div>';
  else if (r.type === "tune") h += '<div class="qcenter"><p class="qkick">song ' + (q.i + 1) + '</p><div class="qeq">' + Array.from({ length: 9 }, (_, i) => '<i style="--d:' + (.5 + (i * 37 % 9) / 12).toFixed(2) + 's"></i>').join("") + '</div><p class="qrules">write the song and the artist on your sheet.</p></div>';
  else if (r.type === "price") h += '<div class="qpricewrap">' + (it.img ? '<div class="qpimg"><img alt="" src="' + e(it.img) + '"></div>' : '') + '<div class="qpinfo"><p class="qkick">how much?</p><h1 class="qq">' + e(it.q) + '</h1>' + (q.stage === "reveal" ? '<div id="qpr"></div>' : '<p class="tvp">enter a price on the captain\'s phone. go over and you\'re bust.</p>') + '</div></div>' + chips();
  else if (r.type === "first") { const rv = q.stage === "reveal", w = +it.ya < +it.yb ? 0 : 1; h += '<div class="qcenter qfirst"><p class="qkick">which came first?</p><div class="qab">' + [[it.a, it.ya], [it.b, it.yb]].map((x, i) => '<div class="qabc' + (rv ? (i === w ? ' win' : ' lose') : '') + '"><b>' + "AB"[i] + '</b><span>' + e(x[0]) + '</span><em>' + (rv ? e(x[1]) : '') + '</em></div>').join('<i class="qor">or</i>') + '</div>' + (rv ? '<div class="qguess" id="qfr"></div>' : '<p class="tvp">tap A or B on the captain\'s phone.</p>') + '</div>' + chips(); }
  else if (r.type === "closest") h += '<div class="qpricewrap"><div class="qpinfo"><p class="qkick">closest wins</p><h1 class="qq">' + e(it.q) + '</h1>' + (q.stage === "reveal" ? '<div id="qpr"></div>' : '<p class="tvp">enter a number on the captain\'s phone' + (it.u ? ' (in ' + e(it.u) + ')' : '') + '. closest wins.</p>') + '</div></div>' + chips();
  else if (r.type === "elf") h += '<div class="qcenter qelfq"><div class="qelfbig">' + ELF_SVG + '</div><h1 class="qq">how many times did you <em>spot the elf</em>?</h1>' + (q.stage === "reveal" ? '<div id="qelfr"></div>' : '<p class="tvp">enter your count on the captain\'s phone.</p>') + '</div>' + chips();
  else if (r.type === "map") h += '<h1 class="qq"><span>where is</span> ' + e(it.q) + '?</h1><div class="qmapwrap"><div class="qmap" id="qmap"></div><div class="qrank" id="qrank"></div></div>' + chips();
  else if (r.type === "unique") h += '<h1 class="qq big">' + e(it.q) + '</h1>' + (q.stage === "reveal" ? '<div class="qcards" id="qcards"></div>' : '<p class="tvp qsub">' + (q.stage === "ask" ? "type your answer on the captain's phone" : "answers are in") + '</p>') + chips();
  else if (r.type === "bluff") h += '<h1 class="qq fact">' + blankify(it.q) + '</h1>' + (q.stage === "ask" ? '<p class="tvp qsub">write a believable fake answer on the captain\'s phone</p>' : '<div class="qopts" id="qopts"></div>') + chips();
  else if (r.type === "clue") h += '<h1 class="qq"><span>who or what</span> am I?</h1><div class="qladder" id="qladder"></div>' + (q.stage === "reveal" ? '<div class="qanswer" id="qans"></div>' : '<div class="qworth" id="qworth"></div>');
  else if (r.type === "pixel") h += '<div class="qpixwrap"><canvas id="qpix"></canvas>' + (q.stage === "reveal" ? '<div class="qanswer over" id="qans"></div>' : '<div class="qworth" id="qworth"></div>') + '</div>';
  el.innerHTML = '<div class="qstage q-' + r.type + ' s-' + q.stage + '">' + h + '</div>';
  const st = el.firstChild; if (!rm()) st.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.2,.8,.2,1)" });
  if (r.type === "map" && it && q.stage !== "intro" && q.stage !== "done") drawMap(q, it);
  if (r.type === "unique" && q.stage === "reveal") uniqueReveal(q, r, it);
  if (r.type === "bluff" && (q.stage === "vote" || q.stage === "reveal")) bluffOptions(q, r, it);
  if (r.type === "clue" && it) clueLadder(q, it);
  if (r.type === "pixel" && it) pixel(q, r, it);
  if (q.stage === "reveal" && (r.type === "price" || r.type === "elf" || r.type === "closest")) numReveal(q, r, it);
  if (q.stage === "reveal" && r.type === "first") firstReveal(q, r, it);
  if (q.stage === "mark" && !rm()) { const last = el.querySelector(".qmark li.now"); if (last) last.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" }); }
  if (q.stage === "done" && !rm()) document.querySelectorAll(".qbar b").forEach((b, i) => b.animate([{ width: "0%" }, { width: b.style.width }], { duration: 900, delay: 200 + i * 120, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}
function update(el, q, r, it) {
  // answered / voted chips
  const ch = document.getElementById("qchips");
  if (ch) { const a = (S.live && S.live.answers) || {}, R = q.results[q.r + ":" + q.i] || {};
    ch.querySelectorAll("span").forEach(s => { const k = s.dataset.k; const on = (q.stage === "ask" || q.stage === "vote") ? !!a[k] : q.stage === "closed" ? !!((R.answers || R.fakes || R.votes || {})[k] != null) : false; s.classList.toggle("on", on); });
    ch.hidden = !(q.stage === "ask" || q.stage === "vote" || q.stage === "closed"); }
  // countdown ring
  const t = document.getElementById("qt");
  const timed = (q.stage === "ask" && r.dur && r.type !== "clue" && r.type !== "pixel" && !PAPER(r.type)) || q.stage === "vote";
  if (t) t.hidden = !timed;
  if (timed && t) { cancelAnimationFrame(raf); const dur = (q.stage === "vote" ? 30 : r.dur) * 1000; const tick = () => { const left = Math.max(0, q.t0 + dur - Date.now()); t.querySelector("b").textContent = Math.ceil(left / 1000); t.querySelector(".qtr").style.strokeDashoffset = (106.8 * (1 - left / dur)).toFixed(1); t.classList.toggle("low", left < 5000); if (left > 0) raf = requestAnimationFrame(tick); }; tick(); }
  // buzzer worth
  const w = document.getElementById("qworth");
  if (w && q.stage === "ask") {
    const lk = (S.live && S.live.prompt && S.live.prompt.locked) || [], b = ((S.live && S.live.buzz) || []).find(x => !lk.includes(x.team));
    if (r.type === "clue") w.innerHTML = b ? '<span style="--c:' + col(b.team) + '"><i></i>' + e(tn(b.team)) + ' buzzed!</span>' : 'worth <b>' + Math.max(1, 5 - (q.clue || 0)) + '</b> point' + (5 - (q.clue || 0) === 1 ? '' : 's');
  }
}

/* ---------- pin the map ---------- */
function drawMap(q, it) {
  const box = document.getElementById("qmap"); if (!box) return;
  loadGeo().then(({ d3, land }) => {
    if (!box.isConnected) return;
    const W = box.clientWidth, H = box.clientHeight, b = BOX[it.map];
    const proj = b ? d3.geoMercator().fitExtent([[10, 10], [W - 10, H - 10]], { type: "MultiPoint", coordinates: b }) : d3.geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 10]], { type: "Sphere" });
    const path = d3.geoPath(proj);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '"><path class="land" d="' + (path(land) || "") + '"/><g id="qlines"></g><g id="qpins"></g></svg>';
    box.innerHTML = s;
    if (q.stage !== "reveal") return;
    const R = q.results[q.r + ":" + q.i] || {}, ans = R.answers || {}, ns = "http://www.w3.org/2000/svg";
    const truth = proj([it.lon, it.lat]), pins = box.querySelector("#qpins"), lines = box.querySelector("#qlines");
    const order = R.order || Object.keys(ans);
    order.forEach((k, i) => {
      const p = proj([ans[k].lon, ans[k].lat]); if (!p) return;
      const g = document.createElementNS(ns, "g"); g.setAttribute("transform", "translate(" + p[0] + " " + p[1] + ")");
      g.innerHTML = '<g class="qpin" style="--c:' + col(k) + '"><path d="M0 0c-9-12-14-19-14-26a14 14 0 0 1 28 0c0 7-5 14-14 26z" fill="' + col(k) + '" stroke="#1f231f" stroke-width="2"/><circle cy="-26" r="5" fill="#1f231f"/></g>';
      pins.append(g);
      if (!rm()) g.firstChild.animate([{ transform: "translateY(-60px)", opacity: 0 }, { transform: "translateY(4px)", opacity: 1, offset: .7 }, { transform: "none", opacity: 1 }], { duration: 600, delay: 200 + i * 220, easing: "cubic-bezier(.3,.9,.4,1)", fill: "backwards" });
      if (truth) {
        const ln = document.createElementNS(ns, "line"); ln.setAttribute("x1", p[0]); ln.setAttribute("y1", p[1]); ln.setAttribute("x2", truth[0]); ln.setAttribute("y2", truth[1]); ln.setAttribute("stroke", col(k)); ln.setAttribute("class", "qline"); lines.append(ln);
        const len = Math.hypot(truth[0] - p[0], truth[1] - p[1]); ln.style.strokeDasharray = len; ln.style.strokeDashoffset = len;
        if (!rm()) ln.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 700, delay: 400 + order.length * 220 + 500 + i * 120, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }); else ln.style.strokeDashoffset = 0;
      }
    });
    if (truth) {
      const g = document.createElementNS(ns, "g"); g.setAttribute("transform", "translate(" + truth[0] + " " + truth[1] + ")");
      g.innerHTML = '<circle class="qtruthring" r="10"/><path class="qstar" d="M0 -15L4.4 -6.1 14.3 -4.6 7.1 2.3 8.8 12.1 0 7.5 -8.8 12.1 -7.1 2.3 -14.3 -4.6 -4.4 -6.1Z"/>';
      pins.append(g);
      if (!rm()) g.animate([{ transform: "translate(" + truth[0] + "px," + truth[1] + "px) scale(0)", opacity: 0 }, { transform: "translate(" + truth[0] + "px," + truth[1] + "px) scale(1.4)", opacity: 1, offset: .6 }, { transform: "translate(" + truth[0] + "px," + truth[1] + "px) scale(1)", opacity: 1 }], { duration: 700, delay: 300 + order.length * 220, easing: "cubic-bezier(.3,1.3,.5,1)", fill: "backwards" });
    }
    const rank = document.getElementById("qrank");
    if (rank) { rank.innerHTML = '<h3>' + e(it.q) + '</h3>' + (order.length ? order.map((k, i) => '<div class="qr" style="--c:' + col(k) + '"><i></i><span>' + e(tn(k)) + '</span><em>' + Math.round(R.dist[k]).toLocaleString() + ' mi</em>' + (R.pts[k] ? '<b>+' + R.pts[k] + '</b>' : '') + '</div>').join("") : '<p class="tvp">no pins this time</p>');
      if (!rm()) rank.querySelectorAll(".qr").forEach((x, i) => x.animate([{ opacity: 0, transform: "translateX(20px)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: 900 + order.length * 220 + 600 + i * 150, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })); }
  }).catch(() => { box.innerHTML = '<p class="tvp">map didn\'t load</p>'; });
}

/* ---------- be unique ---------- */
function uniqueReveal(q, r, it) {
  const R = q.results[q.r + ":" + q.i] || {}, box = document.getElementById("qcards"); if (!box) return;
  const ks = Object.keys(R.answers || {});
  const order = ks.sort((a, b) => (R.pts[b] || 0) - (R.pts[a] || 0) || norm(R.answers[a]).localeCompare(norm(R.answers[b])));
  box.innerHTML = order.length ? order.map(k => { const g = R.merge[k] || norm(R.answers[k]), clash = !R.bad[k] && R.groups[g] && R.groups[g].length > 1;
    return '<div class="qcard ' + (R.bad[k] ? 'bad' : clash ? 'clash' : 'good') + '" style="--c:' + col(k) + '"><small><i></i>' + e(tn(k)) + '</small><b>' + e(R.answers[k]) + '</b><span>' + (R.bad[k] ? 'not valid' : clash ? 'clash!' : '+2 unique') + '</span></div>'; }).join("") : '<p class="tvp">no answers</p>';
  if (!rm()) box.querySelectorAll(".qcard").forEach((c, i) => c.animate([{ opacity: 0, transform: "translateY(20px) rotateX(60deg)" }, { opacity: 1, transform: "none" }], { duration: 550, delay: i * 180, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}

/* ---------- bluffage ---------- */
function bluffOptions(q, r, it) {
  const R = q.results[q.r + ":" + q.i] || {}, box = document.getElementById("qopts"); if (!box || !R.options) return;
  const rev = q.stage === "reveal";
  box.innerHTML = R.options.map((o, i) => {
    const voters = Object.entries(R.votes || {}).filter(([, v]) => v === i).map(([k]) => k);
    return '<div class="qopt' + (rev ? (o.truth ? ' truth' : ' fake') : '') + '"><b>' + String.fromCharCode(65 + i) + '</b><span class="t">' + e(o.text) + '</span>' +
      (rev ? '<span class="who">' + (o.truth ? 'the truth!' : 'fake by ' + o.teams.map(t => e(tn(t))).join(", ")) + '</span><span class="dots">' + voters.map(k => '<i style="--c:' + col(k) + '" title="' + e(tn(k)) + '"></i>').join("") + '</span>' : '') + '</div>';
  }).join("") + (rev && (R.found || []).length ? '<p class="tvp">' + R.found.map(t => e(tn(t))).join(", ") + ' wrote the real answer: +2</p>' : '') +
    (rev ? '<div class="qchips qpts">' + Object.entries(R.pts || {}).sort((a, b) => b[1] - a[1]).map(([k, p]) => '<span class="on" style="--c:' + col(k) + '"><i></i>' + e(tn(k)) + ' +' + p + '</span>').join("") + '</div>' : '');
  if (!rm()) box.querySelectorAll(".qopt").forEach((c, i) => c.animate([{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: (rev ? 0 : 150) + i * (rev ? 0 : 120), easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
  if (rev && !rm()) { const t = box.querySelector(".truth"); if (t) t.animate([{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 700, delay: 500, easing: "cubic-bezier(.3,1.3,.5,1)" }); }
}

/* ---------- clue ladder ---------- */
function clueLadder(q, it) {
  const L = document.getElementById("qladder"); if (!L) return;
  const shown = q.stage === "reveal" ? it.clues.length - 1 : (q.clue || 0);
  L.innerHTML = it.clues.map((c, i) => '<div class="qclue' + (i <= shown ? ' on' : '') + (i === shown && q.stage === "ask" ? ' now' : '') + '"><b>' + (5 - i) + '</b><span>' + (i <= shown ? e(c) : '') + '</span></div>').join("");
  const now = L.querySelector(".now"); if (now && !rm()) now.animate([{ opacity: 0, transform: "translateX(-20px)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.2,.8,.2,1)" });
  if (q.stage === "reveal") answerBox(q, it);
}
function answerBox(q, it) {
  const A = document.getElementById("qans"); if (!A) return; const R = q.results[q.r + ":" + q.i] || {};
  A.innerHTML = '<small>the answer</small><b>' + e(it.a) + '</b>' + (R.winner != null ? '<span style="--c:' + col(R.winner) + '"><i></i>' + e(tn(R.winner)) + ' +' + R.pts[R.winner] + '</span>' : '<span class="none">nobody got it</span>');
  if (!rm()) A.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: "cubic-bezier(.3,1.3,.5,1)" });
}

/* ---------- pixel reveal ---------- */
function pixel(q, r, it) {
  const c = document.getElementById("qpix"); if (!c) return;
  const draw = () => {
    if (!c.isConnected) return;
    const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext("2d"); ctx.imageSmoothingEnabled = false;
    if (!img || !img.complete || !img.naturalWidth) return;
    const s = Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s, x = (c.width - w) / 2, y = (c.height - h) / 2;
    let p = 1;
    if (q.stage === "ask") { const el = ((q.pause || Date.now()) - q.t0) / 1000; p = Math.min(1, el / r.dur); }
    const block = q.stage === "reveal" ? 1 : Math.max(1, Math.round(70 * Math.pow(1 - p, 2.2) + 1));
    const sw = Math.max(1, Math.round(w / block)), sh = Math.max(1, Math.round(h / block));
    const off = draw.off || (draw.off = document.createElement("canvas")); off.width = sw; off.height = sh;
    const o = off.getContext("2d"); o.imageSmoothingEnabled = true; o.drawImage(img, 0, 0, sw, sh);
    ctx.clearRect(0, 0, c.width, c.height); ctx.drawImage(off, 0, 0, sw, sh, x, y, w, h);
    const wv = document.getElementById("qworth");
    if (wv && q.stage === "ask") { const lk = (S.live && S.live.prompt && S.live.prompt.locked) || [], b = ((S.live && S.live.buzz) || []).find(z => !lk.includes(z.team)); const pts = Math.max(1, 5 - Math.floor((((q.pause || Date.now()) - q.t0) / 1000) / (r.dur / 5)));
      wv.innerHTML = b ? '<span style="--c:' + col(b.team) + '"><i></i>' + e(tn(b.team)) + ' buzzed!</span>' : 'worth <b>' + pts + '</b>'; }
    if (q.stage === "ask") raf = requestAnimationFrame(draw);
  };
  if (imgSrc !== it.img) { imgSrc = it.img; img = new Image(); img.onload = () => { cancelAnimationFrame(raf); draw(); }; img.src = it.img; }
  draw();
  if (q.stage === "reveal") answerBox(q, it);
}

/* ---------- end of round ---------- */
function doneHTML(q, r) {
  const keys = new Set(); const rp = {};
  Object.entries(q.results).forEach(([k, R]) => { if (k.split(":")[0] !== String(q.r)) return; Object.entries(R.pts || {}).forEach(([t, p]) => { rp[t] = (rp[t] || 0) + p; }); });
  const rows = (S.teams || []).map((t, k) => ({ k, n: t.name, rp: rp[k] || 0, tot: q.scores[k] || 0 })).sort((a, b) => b.tot - a.tot || b.rp - a.rp);
  const max = Math.max(1, ...rows.map(x => x.tot));
  return '<div class="qdone"><h1 class="qtitle sm">' + (q.r >= q.rounds.length - 1 ? 'final scores' : 'after round ' + (q.r + 1)) + '</h1>' + rows.map((x, i) => '<div class="qbar" style="--c:' + col(x.k) + '"><span class="n"><i></i>' + e(x.n) + '</span><span class="track"><b style="width:' + (x.tot / max * 100).toFixed(1) + '%"></b></span><span class="tot">' + x.tot + '</span><span class="rp">+' + x.rp + '</span></div>').join("") + '</div>';
}

/* ---------- paper rounds: marking ---------- */
function markHTML(q, r) {
  if (q.mi < 0) return '<div class="qcenter"><p class="qkick">marking time</p><h1 class="qtitle sm">swap sheets with the team next to you</h1><p class="qrules">the answers come up one by one. ' + (r.type === "tune" ? 'a tick for the song, a tick for the artist' : 'a tick for each right answer') + ((+sc(r).each || 1) !== 1 ? ' (each tick is worth ' + sc(r).each + ')' : '') + '.</p></div>';
  const shown = r.items.slice(0, q.mi + 1);
  return '<ol class="qmark' + (r.items.length > 6 ? ' two' : '') + '">' + shown.map((it, i) => '<li class="' + (i === q.mi ? 'now' : '') + '"><b>' + (i + 1) + '</b><span>' + (r.type === "tune" ? '' : '<small>' + e(it.q) + '</small>') + '<em>' + e(it.a) + '</em></span></li>').join("") + '</ol>';
}
/* ---------- price is right + spot the elf reveals ---------- */
function numReveal(q, r, it) {
  const R = q.results[q.r + ":" + q.i] || {}, box = document.getElementById(r.type === "elf" ? "qelfr" : "qpr"); if (!box) return;
  const truth = r.type === "price" ? it.price : r.type === "closest" ? it.a : R.truth, fmt = v => r.type === "price" ? "£" + (+v).toFixed(2) : (+v).toLocaleString("en-GB") + (r.type === "closest" && it.u ? " " + it.u : "");
  const all = (R.order || []).concat(R.bust || []);
  box.innerHTML = '<div class="qbig">' + (r.type === "price" ? "it's" : r.type === "closest" ? "the answer is" : "the elf appeared") + ' <b>' + fmt(truth) + (r.type === "elf" ? " times" : "") + '</b></div>' +
    '<div class="qguess">' + (all.length ? all.map(k => '<div class="qg ' + ((R.bust || []).includes(k) ? 'bust' : '') + '" style="--c:' + col(k) + '"><i></i><span>' + e(tn(k)) + '</span><em>' + fmt(R.answers[k]) + '</em>' + ((R.bust || []).includes(k) ? '<b class="x">bust</b>' : R.pts[k] ? '<b>+' + R.pts[k] + '</b>' : '') + '</div>').join("") : '<p class="tvp">no guesses this time</p>') + '</div>';
  if (!rm()) { const big = box.querySelector(".qbig b"); big.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: .7 }, { transform: "none" }], { duration: 800, easing: "cubic-bezier(.3,1.3,.5,1)" });
    box.querySelectorAll(".qg").forEach((g, i) => g.animate([{ opacity: 0, transform: "translateX(-20px)" }, { opacity: 1, transform: "none" }], { duration: 450, delay: 700 + i * 150, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })); }
}
/* ---------- which came first: who got it ---------- */
function firstReveal(q, r, it) {
  const R = q.results[q.r + ":" + q.i] || {}, box = document.getElementById("qfr"); if (!box) return;
  const ks = Object.keys(R.votes || {}).sort((a, b) => (R.pts[b] || 0) - (R.pts[a] || 0));
  box.innerHTML = ks.length ? ks.map(k => '<div class="qg' + (R.pts[k] ? '' : ' bust') + '" style="--c:' + col(k) + '"><i></i><span>' + e(tn(k)) + '</span><em>' + "AB"[R.votes[k]] + '</em>' + (R.pts[k] ? '<b>+1</b>' : '<b class="x">no</b>') + '</div>').join("") : '<p class="tvp">no answers this time</p>';
  if (!rm()) { const w = document.querySelector(".qabc.win"); if (w) w.animate([{ transform: "scale(.94)" }, { transform: "scale(1.05)", offset: .6 }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.3,1.3,.5,1)" });
    box.querySelectorAll(".qg").forEach((g, i) => g.animate([{ opacity: 0, transform: "translateX(-20px)" }, { opacity: 1, transform: "none" }], { duration: 400, delay: 500 + i * 120, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })); }
}
window.QuizTV = { render, reset() { sig = ""; } };
if (view === "tv" && S.phase === "quiz") renderTv();
