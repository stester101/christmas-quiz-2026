// host side of the phone link. runs only in the host window (not the TV): it owns the room, publishes team
// names and the current prompt, and collects buzzes, answers and who is connected into S.live, which the
// TV window receives through the normal same-browser sync.
import { ready, R, set, update, onValue, serverTimestamp, remove, onConnected, TEAM_COLS, MAPS } from "./quiz-link.js";

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ";
let code = null, linked = false, online = false, err = "", snap = { buzz: {}, answers: {}, presence: {} }, teamSig = "";

function live() {
  if (!S.live) S.live = { prompt: { kind: "idle", id: 0 }, buzz: [], answers: {}, online: {}, showJoin: false };
  return S.live;
}
function roomCode() {
  if (!S.room) { S.room = Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(""); save(); }
  return S.room;
}
function joinURL() { return location.origin + location.pathname.replace(/index\.html$/, "") + "play.html?r=" + code; }
window.joinURL = c => location.origin + location.pathname.replace(/index\.html$/, "") + "play.html?r=" + c;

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
function commit() { derive(); save(); renderPhones(); }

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
    // make sure the room's prompt matches what the host thinks is open (e.g. after a reload)
    await set(R(code, "prompt"), live().prompt);
    pushTeams(true);
    err = "";
  } catch (e) { err = "couldn't connect to the phone link: " + (e && e.code || e); linked = false; }
  renderPhones();
}

// publish team names + colours (only), whenever the teams change
function pushTeams(force) {
  if (!code) return;
  const t = (S.teams || []).map((x, k) => ({ name: x.name, color: TEAM_COLS[k % TEAM_COLS.length] }));
  const sig = JSON.stringify(t);
  if (!force && sig === teamSig) return;
  teamSig = sig;
  set(R(code, "teams"), t.length ? t : null).catch(() => {});
}
const baseSave = window.save;
window.save = function () {
  if (code && !S.room) S.room = code; // a restart or new night keeps the same room, so phones stay connected
  baseSave(); try { pushTeams(false); renderPhones(); } catch (e) {}
};

function setPrompt(kind, extra) {
  const p = Object.assign({ id: Date.now(), kind, open: kind !== "idle", locked: [] }, extra || {});
  live().prompt = p;
  if (code) set(R(code, "prompt"), p).catch(e => { err = "couldn't send to phones: " + (e.code || e); renderPhones(); });
  commit();
}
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
function clearBuzz() {
  const p = live().prompt; if (!p || !code) return;
  remove(R(code, "buzz/" + p.id)); update(R(code, "prompt"), { locked: [], open: true });
  p.locked = []; p.open = true; commit();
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
window.Phones = { setPrompt, closePrompt, patchPrompt, lockTeam, clearBuzz, sendBack };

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
