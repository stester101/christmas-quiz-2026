// tv window extras: sound effects (from sounds.js), the elf that peeks out for "spot the elf", keep-awake, and
// status reports to the host's pre-flight checklist. the tv only listens; it never changes the show.
import { unlock, play, setMuted } from "./sounds.js";
import { ELF_SVG } from "./quiz-tv.js";

const ch = (() => { try { return new BroadcastChannel("quiztv"); } catch (e) { return null; } })();
let unlocked = false, wake = null, prev = null, lastTick = -1;
const isTv = () => view === "tv";

// browsers only allow sound after a click or key press on the page
function arm() {
  if (unlocked) return; unlock(); unlocked = true;
  const n = document.getElementById("soundnote"); if (n) n.remove();
  keepAwake(); status();
}
addEventListener("pointerdown", () => { if (isTv()) arm(); });
addEventListener("keydown", () => { if (isTv()) arm(); });
async function keepAwake() { try { if (navigator.wakeLock && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; status(); }); } } catch (e) { wake = null; } }
document.addEventListener("visibilitychange", () => { if (isTv() && unlocked && document.visibilityState === "visible") keepAwake(); });
document.addEventListener("fullscreenchange", () => status());
addEventListener("resize", () => status());
// the chromebook full-screen key fills the screen without the page api, so also count a window that fills the screen
const isFull = () => !!document.fullscreenElement || (innerWidth >= screen.width - 4 && innerHeight >= screen.height - 4);
function status() { if (ch && isTv()) ch.postMessage({ type: "tv-status", sound: unlocked, full: isFull(), wake: !!wake }); }
if (ch) ch.onmessage = e => { const m = e.data || {}; if (!isTv()) return; if (m.type === "tv-ping") status(); if (m.type === "tv-sound") snd(m.name); };
function snd(name) { if (!isTv() || S.soundOff) return; setMuted(false); play(name); }

function soundNote() {
  return; // no sounds, so no "click for sound" note
  if (!isTv() || unlocked || document.getElementById("soundnote")) return;
  const n = document.createElement("div"); n.id = "soundnote"; n.textContent = "click anywhere for sound"; document.getElementById("tv").append(n);
}

// watch the shared state for moments worth a sound (runs after every tv redraw)
let elfT = 0;
function onRender() {
  if (!isTv()) return;
  soundNote();
  const q = S.quiz || {}, r = (q.rounds || [])[q.r] || {}, L = S.live || {}, lk = (L.prompt && L.prompt.locked) || [];
  const cur = {
    phase: S.phase, here: (S.people || []).filter(p => p.arrived).length, draw: (S.draw || {}).id, drawMode: (S.draw || {}).mode,
    stage: q.stage, qi: q.i, qr: q.r, mi: q.mi, clue: q.clue, buzz: (L.buzz || []).filter(b => !lk.includes(b.team)).length, locked: lk.length + ((q.locked || []).length),
    scored: (q.log || []).length, elf: q.elf && q.elf.now && q.elf.now.id, caps: (S.captains || []).length
  };
  const p = prev; prev = cur; if (!p) return;
  if (cur.phase === "register" && cur.here > p.here) snd("chime");
  if (cur.phase === "captains" && cur.caps > p.caps) snd("pop");
  if (cur.drawMode === "play" && cur.draw !== p.draw) snd("drumroll");
  if (cur.phase !== "quiz") return;
  if (cur.stage !== p.stage || cur.qi !== p.qi || cur.qr !== p.qr) {
    if (cur.stage === "intro") snd("chime");
    else if (cur.stage === "ask") snd("pop");
    else if (cur.stage === "reveal") snd(BUZZish(r) && cur.scored > p.scored ? "right" : "reveal");
    else if (cur.stage === "done") snd("fanfare");
    else if (cur.stage === "vote") snd("pop");
  }
  if (cur.stage === "mark" && cur.mi !== p.mi && cur.mi >= 0) snd("reveal");
  if (cur.stage === "ask" && cur.clue !== p.clue) snd("pop");
  if (cur.buzz > p.buzz && cur.stage === "ask") snd("buzz");
  if (cur.locked > p.locked) snd("wrong");
  // the elf waits for its moment (the host sees a countdown first). if the host moves on before then, it stays hidden
  if (cur.elf !== p.elf) { clearTimeout(elfT); const n = q.elf && q.elf.now; if (n) elfT = setTimeout(() => { const e = (S.quiz || {}).elf; if (e && e.now && e.now.id === n.id) showElf(n); }, Math.max(0, (n.at || 0) - Date.now())); }
}
const BUZZish = r => r.type === "clue" || r.type === "pixel";

// countdown ticks for the last 5 seconds
setInterval(() => {
  if (!isTv() || S.phase !== "quiz") return;
  if (S.quiz && S.quiz.brk && S.quiz.brk.on) return;
  const q = S.quiz || {}, r = (q.rounds || [])[q.r]; if (!r || !(q.stage === "ask" || q.stage === "vote")) return;
  if (r.type === "paper" || r.type === "tune" || r.type === "clue" || r.type === "pixel") return;
  const dur = (q.stage === "vote" ? 30 : r.dur) * 1000; if (!dur) return;
  const left = Math.ceil((q.t0 + dur - Date.now()) / 1000);
  if (left !== lastTick && left >= 1 && left <= 5) snd(left <= 3 ? "tickLast" : "tick");
  lastTick = left;
}, 200);

// spot the elf: peeks out from one of eight places around the screen edge for a few seconds
const SPOTS = [["left", "28%"], ["left", "62%"], ["right", "30%"], ["right", "66%"], ["bottom", "18%"], ["bottom", "78%"], ["top", "70%"], ["top", "40%"]];
function showElf(now) {
  if (!now) return;
  const [side, pos] = SPOTS[now.spot % SPOTS.length], el = document.createElement("div");
  el.className = "elfpeek " + side; el.innerHTML = ELF_SVG;
  el.style[side === "left" || side === "right" ? "top" : "left"] = pos;
  document.getElementById("tv").append(el); snd("pop");
  const out = { left: "translateX(-105%) rotate(25deg)", right: "translateX(105%) rotate(-25deg)", bottom: "translateY(105%)", top: "translateY(-105%) rotate(180deg)" }[side];
  const inn = { left: "translateX(-28%) rotate(18deg)", right: "translateX(28%) rotate(-18deg)", bottom: "translateY(30%)", top: "translateY(-30%) rotate(180deg)" }[side];
  const a = el.animate([{ transform: out }, { transform: inn, offset: .12 }, { transform: inn.replace(/rotate\(([-\d]+)deg\)/, (m, d) => "rotate(" + (+d + 6) + "deg)"), offset: .4 }, { transform: inn, offset: .75 }, { transform: out }], { duration: 5200, easing: "cubic-bezier(.3,1.2,.5,1)" });
  a.finished.then(() => el.remove()).catch(() => el.remove());
}

// hook into the tv redraw
if (typeof renderTv === "function") { const base = renderTv; renderTv = function () { base(); try { onRender(); } catch (e) {} }; }
if (isTv()) { soundNote(); status(); }
