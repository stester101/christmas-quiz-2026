// host side of the phone link. runs only in the host window (not the TV): it owns the room, publishes team
// names and the current prompt, and collects buzzes, answers and who is connected into S.live, which the
// TV window receives through the normal same-browser sync.
import { ready, R, set, update, onValue, serverTimestamp, remove, onConnected, get, TEAM_COLS, MAPS } from "./quiz-link.js";

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ";
let code = null, linked = false, online = false, err = "", snap = { buzz: {}, answers: {}, presence: {} }, teamSig = "";

function live() {
  if (!S.live) S.live = { prompt: { kind: "idle", id: 0 }, buzz: [], answers: {}, online: {}, showJoin: false };
  const L = S.live; if (!L.prompt) L.prompt = { kind: "idle", id: 0 }; if (!L.buzz) L.buzz = []; if (!L.answers) L.answers = {}; if (!L.online) L.online = {};
  return L;
}
function roomCode() {
  if (!S.room) { S.room = Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(""); save(); }
  return S.room;
}
function joinURL() { return location.origin + location.pathname.replace(/[^/]*.html$/, "") + "play.html?r=" + code; }
window.joinURL = c => location.origin + location.pathname.replace(/[^/]*.html$/, "") + "play.html?r=" + c;

// rebuild S.live from the latest snapshots for the prompt that is open now
function derive() {
  const L = live(), pid = String(L.prompt.id || 0);
  const b = snap.buzz[pid] || {};
  L.buzz = Object.entries(b).map(([team, t]) => ({ team: +team, t })).sort((a, z) => a.t - z.t);
  L.answers = snap.answers[pid] || {};
  const on = {};
  Object.entries(snap.presence || {}).forEach(([team, devs]) => { if (devs && Object.keys(devs).length) on[team] = Object.keys(devs).length; });
  L.online = on;
}
function commit() { derive(); save(); renderPhones(); if (window.renderRail) renderRail(); if (window.renderTop && view === "host") renderTop(); }

async function start() {
  if (view !== "host" || linked) return;
  linked = true;
  try {
    await ready();
    code = roomCode();
    onConnected(c => { online = c; renderPhones(); });
    onValue(R(code, "buzz"), s => { snap.buzz = s.val() || {}; commit(); });
    onValue(R(code, "answers"), s => { snap.answers = s.val() || {}; commit(); });
    onValue(R(code, "presence"), s => { snap.presence = s.val() || {}; commit(); });
    // a team plays its joker (double points) on the round that is starting
    onValue(R(code, "joker"), s => {
      const v = s.val(); if (!v) return;
      Object.entries(v).forEach(([k, r]) => { if (window.QuizHost) QuizHost.playJoker(+k, false, +r); });
      remove(R(code, "joker")).catch(() => {});
    });
    // a team's phone picked its own name on first join
    onValue(R(code, "rename"), s => {
      const v = s.val(); if (!v) return;
      let ch = false;
      Object.entries(v).forEach(([k, x]) => {
        const t = (S.teams || [])[+k], n = x && typeof x.name === "string" ? x.name.replace(/\s+/g, " ").trim().slice(0, 30) : "";
        if (t && n && !t.named) { t.name = n; t.named = true; ch = true; if (Array.isArray(S.qtDraft) && S.qtDraft[+k] != null) S.qtDraft[+k] = n; }
      });
      remove(R(code, "rename")).catch(() => {});
      if (ch) { save(); if (window.renderHost) renderHost(); }
    });
    // make sure the room's prompt matches what the host thinks is open (e.g. after a reload)
    if (!(S.quiz && S.quiz.started) && live().prompt && live().prompt.kind !== "idle") live().prompt = { id: Date.now(), kind: "idle", open: false, locked: [] };
    await set(R(code, "prompt"), live().prompt);
    pushTeams(true);
    err = "";
  } catch (e) { err = "couldn't connect to the phone link: " + (e && e.code || e); linked = false; }
  renderPhones();
}

// publish team names + colours (only), whenever the teams change
function pushTeams(force) {
  if (!code) return;
  const J = (S.quiz && S.quiz.jokers) || {};
  const t = (S.teams || []).map((x, k) => ({ name: x.name, color: TEAM_COLS[k % TEAM_COLS.length], named: !!x.named, joker: J[k] != null ? J[k] : -1 }));
  const sig = JSON.stringify(t);
  if (!force && sig === teamSig) return;
  teamSig = sig;
  set(R(code, "teams"), t.length ? t : null).catch(() => {});
}
// the quiz name shown at the top of the phone page
let titleSig = null;
function pushTitle() { if (!code) return; const t = window.quizTitle ? quizTitle() : "quiz night"; if (t === titleSig) return; titleSig = t; set(R(code, "title"), t).catch(() => { titleSig = null; }); }
setInterval(pushTitle, 3000);
const baseSave = window.save;
window.save = function () {
  if (code && !S.room) S.room = code; // a restart or new night keeps the same room, so phones stay connected
  baseSave(); try { pushTeams(false); renderPhones(); } catch (e) {}
};

function setPrompt(kind, extra) {
  const p = Object.assign({ id: Date.now(), kind, open: kind !== "idle", locked: [] }, extra || {});
  const bk = S.quiz && S.quiz.brk; if (bk && bk.on) p.brk = bk.until;
  live().prompt = p;
  if (code) set(R(code, "prompt"), p).catch(e => { err = "couldn't send to phones: " + (e.code || e); renderPhones(); });
  commit(); botsFor(p);
}
/* rehearsal bots: answer and buzz for any team without a phone connected (setup tab switch) */
let botTimers = [];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
function botsFor(p) {
  botTimers.forEach(clearTimeout); botTimers = [];
  if (!S.bots || !code || !p || !p.open || p.kind === "idle") return;
  const cur = window.QuizHost && QuizHost.current(), it = cur && cur.it;
  (S.teams || []).forEach((t, k) => {
    if ((live().online || {})[k]) return;
    if (p.kind === "buzzer" && (p.locked || []).includes(k)) return;
    const wait = 1500 + Math.random() * (p.kind === "buzzer" ? 9000 : 12000);
    botTimers.push(setTimeout(() => {
      const P = live().prompt; if (!P || P.id !== p.id || !P.open) return;
      if (p.kind === "buzzer") { if (Math.random() < .6) set(R(code, "buzz/" + p.id + "/" + k), serverTimestamp()); return; }
      let v = null;
      if (p.kind === "map") { const b = it && it.lat != null ? it : { lat: 52, lon: -1 }, s = p.map === "world" ? 25 : p.map === "europe" ? 8 : 2; v = { lat: +(b.lat + (Math.random() - .5) * s).toFixed(4), lon: +(b.lon + (Math.random() - .5) * s * 1.5).toFixed(4) }; }
      else if (p.kind === "number") { const t = it && it.price ? it.price : it && typeof it.a === "number" ? it.a : (window.QuizHost ? QuizHost.Q().elf.shown : 5) || 5; v = Math.round(t * (0.6 + Math.random() * .7) * 100) / 100; if (!(it && it.price)) v = Math.max(0, Math.round(v)); }
      else if (p.kind === "text") v = pickOne(["banana", "a sock", "purple", "the moon", "Kevin", "a teapot", "42", "a goose", "cheese", "Dave", "France", "pizza"]);
      else if (p.kind === "choice") v = "ABCDEFGHIJ"[Math.floor(Math.random() * Math.max(1, (p.options || []).length || 4))];
      if (v != null) set(R(code, "answers/" + p.id + "/" + k), { v, t: serverTimestamp(), bot: true });
    }, wait));
  });
}
window.PhonesStatus = () => ({
  online, code,
  async ping() { if (!code) return null; const t0 = performance.now(); await set(R(code, "ping"), serverTimestamp()); await get(R(code, "ping")); return Math.round(performance.now() - t0); }
});
function closePrompt() {
  const p = live().prompt; if (!p || p.kind === "idle") return;
  p.open = false; if (code) update(R(code, "prompt"), { open: false });
  commit();
}
function lockTeam(team) {
  const p = live().prompt; if (!p) return;
  p.locked = Array.from(new Set([...(p.locked || []), team]));
  if (code) update(R(code, "prompt"), { locked: p.locked });
  commit();
}
function clearBuzz(keepLocked) { // keepLocked: a new clue wipes the buzz queue but wrong teams stay out
  const p = live().prompt; if (!p || !code) return;
  const lk = keepLocked ? (p.locked || []) : [];
  remove(R(code, "buzz/" + p.id)); update(R(code, "prompt"), { locked: lk, open: true });
  p.locked = lk; p.open = true; commit(); botsFor(p); // bots get another go too
}

function patchPrompt(extra) {
  const p = live().prompt; if (!p) return;
  Object.assign(p, extra); if (code) update(R(code, "prompt"), extra);
  commit();
}
// send one team's answer back: it's deleted and their phone asks them to answer again
function sendBack(team) {
  const p = live().prompt; if (!p || !code) return;
  remove(R(code, "answers/" + p.id + "/" + team));
  const back = Object.assign({}, p.back || {}); back[team] = (back[team] || 0) + 1;
  p.back = back; update(R(code, "prompt"), { back });
  delete (snap.answers[String(p.id)] || {})[team];
  commit();
}
// the host enters an answer for a team whose phone has died. it is stored exactly like a phone's answer
function hostAnswer(team, v) {
  const p = live().prompt; if (!p || !p.open || p.kind === "idle") return;
  const pid = String(p.id); (snap.answers[pid] = snap.answers[pid] || {})[team] = { v, t: Date.now(), host: true };
  if (code) set(R(code, "answers/" + p.id + "/" + team), { v, t: serverTimestamp(), host: true }).catch(() => {});
  commit();
}
// a message from the host to every phone and the TV ("food's here")
function msg(text, secs) {
  const t = String(text || "").trim().slice(0, 120);
  S.msg = t ? { id: Date.now(), text: t, until: Date.now() + (secs || 60) * 1000 } : null;
  if (code) set(R(code, "msg"), S.msg).catch(() => {});
  save();
}
window.Phones = { setPrompt, closePrompt, patchPrompt, lockTeam, clearBuzz, sendBack, hostAnswer, msg };

/* ---------- host panel ---------- */
const esc2 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function teamName(k) { return (S.teams && S.teams[k] && S.teams[k].name) || ("team " + (+k + 1)); }
function fmtAns(a) {
  if (!a) return "";
  const v = a.v;
  if (v && typeof v === "object" && "lat" in v) return v.lat.toFixed(2) + ", " + v.lon.toFixed(2);
  return String(v);
}
function qrImg(url, cell) {
  try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createDataURL(cell || 4, 2); } catch (e) { return ""; }
}
window.qrImg = qrImg;

function renderPhones() {
  const el = document.getElementById("phonesPanel"); if (!el) return;
  const L = live(), p = L.prompt || { kind: "idle" }, teams = S.teams || [];
  const nTeams = teams.length;
  const status = err ? '<span class="pdot bad"></span>' + esc2(err) : online ? '<span class="pdot ok"></span>connected' : '<span class="pdot"></span>connecting…';
  let h = '<div class="row"><span class="sub">' + status + '</span>' + (code ? '<span class="grow"></span><span class="chip">room ' + esc2(code) + '</span>' : '') + '</div>';
  if (code) {
    const url = joinURL();
    h += '<div class="prow"><img class="pqr" alt="join QR code" src="' + qrImg(url, 4) + '"><div class="pcol"><p class="sub">captains scan this, or open<br><code>' + esc2(url) + '</code></p>' +
      '<div class="row"><button class="btn sm" data-ph="join">' + (L.showJoin ? 'hide join screen on tv' : 'show join screen on tv') + '</button></div></div></div>';
  }
  if (!nTeams) h += '<p class="sub">phones can join once teams are drawn (team names go to the phones, nothing else).</p>';
  else h += '<div class="pteams">' + teams.map((t, k) => '<span class="pteam' + (L.online[k] ? ' on' : '') + '" style="--c:' + TEAM_COLS[k % TEAM_COLS.length] + '"><i></i>' + esc2(t.name) + (L.online[k] > 1 ? ' ×' + L.online[k] : '') + '</span>').join("") + '</div>';
  h += '<div class="row"><span class="sub">test:</span>' +
    [["buzzer", "buzzer"], ["choice", "a-d"], ["number", "number"], ["text", "text"], ["map:uk", "map uk"], ["map:europe", "map europe"], ["map:world", "map world"]]
      .map(([k, l]) => '<button class="btn sm' + ((p.kind + (p.map ? ":" + p.map : "")) === k ? ' on' : '') + '" data-ph="open" data-k="' + k + '">' + l + '</button>').join("") +
    (p.kind !== "idle" ? '<button class="btn sm" data-ph="close"' + (p.open ? '' : ' disabled') + '>close</button><button class="btn sm" data-ph="idle">clear phones</button>' : '') + '</div>';
  if (p.kind === "buzzer") {
    const t0 = L.buzz.length ? L.buzz[0].t : 0;
    h += '<div class="plist">' + (L.buzz.length ? L.buzz.map((b, i) => '<div class="pitem' + ((p.locked || []).includes(b.team) ? ' out' : '') + '"><b>' + (i + 1) + '</b> ' + esc2(teamName(b.team)) + ' <span class="sub">' + (i ? '+' + ((b.t - t0) / 1000).toFixed(2) + 's' : 'first') + '</span><span class="grow"></span>' +
      ((p.locked || []).includes(b.team) ? '<span class="chip">locked out</span>' : '<button class="btn sm" data-ph="lock" data-t="' + b.team + '">wrong, lock out</button>') + '</div>').join("") : '<p class="sub">waiting for a buzz…</p>') + '</div>' +
      '<div class="row"><button class="btn sm" data-ph="rebuzz">reset buzzers</button></div>';
  } else if (p.kind !== "idle") {
    const got = Object.keys(L.answers).length;
    h += '<p class="sub">' + got + ' of ' + nTeams + ' answered' + (p.open ? '' : ' · closed') + '</p><div class="plist">' +
      Object.entries(L.answers).map(([k, a]) => '<div class="pitem"><b>' + esc2(teamName(k)) + '</b><span class="grow"></span>' + esc2(fmtAns(a)) + (p.open ? '<button class="btn sm" data-ph="back" data-t="' + k + '">send back</button>' : '') + '</div>').join("") + '</div>';
  }
  el.innerHTML = h;
}
window.renderPhones = renderPhones;

document.addEventListener("click", e => {
  const b = e.target.closest("[data-ph]"); if (!b || !document.getElementById("phonesPanel").contains(b)) return;
  const a = b.dataset.ph;
  if (a === "join") { live().showJoin = !live().showJoin; commit(); }
  else if (a === "open") {
    const k = b.dataset.k;
    if (k.startsWith("map:")) setPrompt("map", { map: k.slice(4), title: "pin it on the map" });
    else if (k === "choice") setPrompt("choice", { options: ["A", "B", "C", "D"], title: "pick an answer" });
    else if (k === "number") setPrompt("number", { title: "enter a number" });
    else if (k === "text") setPrompt("text", { title: "type your answer" });
    else setPrompt("buzzer", { title: "buzz in!" });
  }
  else if (a === "close") closePrompt();
  else if (a === "idle") setPrompt("idle");
  else if (a === "lock") lockTeam(+b.dataset.t);
  else if (a === "rebuzz") clearBuzz();
  else if (a === "back") sendBack(+b.dataset.t);
});

window.addEventListener("hashchange", () => { if (view === "host") start(); });
if (view === "host") start(); else if (typeof tvLive === "function") tvLive();
