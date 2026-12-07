// presenting: one laptop, one picture. the laptop goes full screen on the TV view (the TV plugged in shows the same),
// the host keeps running underneath, and the host's own phone is the remote (remote.html, linked through Firebase).
import { ready, R, set, onValue, remove } from "./quiz-link.js";

/* ---------- full-screen presenting ---------- */
let frame = null, hint = null, hintT = 0, on = false;
function start() {
  if (on || view !== "host") return; on = true;
  frame = document.createElement("iframe");
  frame.className = "present"; frame.title = "the quiz, as the TV shows it";
  frame.src = location.pathname + location.search + "#tv";
  document.body.appendChild(frame);
  hint = document.createElement("div"); hint.className = "presenthint"; hint.setAttribute("role", "status");
  hint.innerHTML = '<b>presenting</b> space or → next · ← back · esc stop <span class="fullask">· click the picture once to fill the screen</span> <button type="button" data-pres="stop">stop presenting</button>';
  document.body.appendChild(hint); showHint();
  document.documentElement.classList.add("presenting");
  if (S.teams && S.teams.length && S.phase !== "quiz" && !S.guestMode && window.go) go("quiz", true);
  const q = S.quiz || {}; if (!q.started && S.teams && S.teams.length) { const L = S.live || (S.live = {}); L.showJoin = true; save(); }
  goFull();
  frame.addEventListener("load", () => { try { frame.contentWindow.focus(); } catch (_) {} });
  push(true);
}
function toggleJoin() { const L = S.live || (S.live = {}); L.showJoin = !L.showJoin; save(); if (window.renderHost) renderHost(); }
function stop() {
  if (!on) return; on = false;
  if (frame) frame.remove(); if (hint) hint.remove(); frame = hint = null;
  document.documentElement.classList.remove("presenting");
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (_) {}
  if (window.renderHost) renderHost(); push(true);
}
// browsers only allow full screen straight after a click or key on the laptop; started from the phone, the first click on the laptop does it
function goFull() {
  if (!on || document.fullscreenElement) return;
  try { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => { if (hint) { hint.classList.add("nofull"); showHint(); } }); } catch (_) {}
}
function showHint() { if (!hint) return; hint.classList.add("on"); clearTimeout(hintT); hintT = setTimeout(() => hint && hint.classList.remove("on"), 5000); }
document.addEventListener("fullscreenchange", () => { if (on && !document.fullscreenElement) stop(); else if (hint) hint.classList.remove("nofull"); });
document.addEventListener("click", e => { if (e.target.closest('[data-pres="stop"]')) stop(); if (e.target.closest('[data-pres="start"]')) start(); });
addEventListener("mousemove", () => { if (on) showHint(); });

// keys while presenting (from this window, or forwarded by the TV frame)
function key(k) {
  if (!on) return false;
  if (k === "Escape") { stop(); return true; }
  if (k === " " || k === "ArrowRight" || k === "Enter" || k === "PageDown") { next(); return true; }
  if (k === "ArrowLeft" || k === "PageUp") { if (S.phase === "quiz" && window.QuizHost) QuizHost.act("back"); return true; }
  if (k === "j") { toggleJoin(); return true; }
  if (k === "p") { window.QuizHost && QuizHost.act("hold"); return true; }
  if (k === "y") { window.QuizHost && QuizHost.act("right"); return true; }
  if (k === "n") { window.QuizHost && QuizHost.act("wrong"); return true; }
  showHint(); return false;
}
// "next" outside the quiz: the draw plays, or the quiz starts once there are teams
function next() {
  if (S.phase === "quiz") {
    const q = S.quiz || {}, L = S.live || {};
    if (!q.started && L.showJoin) { L.showJoin = false; save(); if (window.renderHost) renderHost(); return; } // first press: the join code goes, round 1 comes up
    if (window.QuizHost) QuizHost.act("primary"); return;
  }
  if (S.phase === "reveal" && S.draw && S.draw.mode !== "shown" && window.playDraw) { playDraw(); return; }
  if (S.teams && S.teams.length && window.go) { go("quiz", true); return; }
}
addEventListener("keydown", e => { if (on && key(e.key)) e.preventDefault(); }, true);
addEventListener("message", e => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.presentFull) goFull();
  if (e.data.presentKey) { goFull(); key(e.data.presentKey); }
});

/* ---------- the phone remote ---------- */
const KA = "abcdefghijkmnpqrstuvwxyz23456789";
function rkey() { if (!S.remoteKey) { S.remoteKey = Array.from({ length: 12 }, () => KA[Math.floor(Math.random() * KA.length)]).join(""); save(); } return S.remoteKey; }
const base = () => location.origin + location.pathname.replace(/[^/]*\.html$/, "");
window.remoteURL = () => S.room ? base() + "remote.html?r=" + S.room + "&k=" + rkey() : "";
let code = null, unsub = null, lastSig = "", lastId = "", linking = false;
async function link() {
  if (view !== "host" || linking || !S.room || code === S.room) return;
  linking = true;
  try {
    await ready();
    if (unsub) unsub();
    code = S.room; lastSig = "";
    await set(R(code, "remote/key"), rkey());
    unsub = onValue(R(code, "remote/cmd"), s => {
      const c = s.val(); if (!c || c.k !== S.remoteKey || c.id === lastId) return;
      lastId = c.id; remove(R(code, "remote/cmd")).catch(() => {});
      run(c.a, c.v);
    });
  } catch (_) { code = null; }
  linking = false;
}
function run(a, v) {
  if (a === "present") return start();
  if (a === "unpresent") return stop();
  if (a === "join") return toggleJoin();
  if (a === "primary") return next();
  if (window.QuizHost) QuizHost.act(a, v);
}
function push(force) {
  if (view !== "host" || !code || !window.QuizHost) return;
  const v = JSON.parse(JSON.stringify(QuizHost.remoteView())); v.presenting = on;
  { const q = S.quiz || {}, L = S.live || {}; if (S.phase === "quiz" && !q.started && L.showJoin) { v.primary = "everyone's in: start round 1"; v.say = "Captains, scan the code on the TV with your phone camera to join your team."; } }
  if (S.phase !== "quiz") { v.primary = S.teams && S.teams.length ? (S.phase === "reveal" && S.draw && S.draw.mode !== "shown" ? "play the team draw" : "start the quiz") : ""; }
  const sig = JSON.stringify(v); if (!force && sig === lastSig) return; lastSig = sig;
  set(R(code, "remote/view"), v).catch(() => {});
}
setInterval(() => { link(); push(); }, 700);
window.Present = { start, stop, on: () => on, next, toggleJoin };
