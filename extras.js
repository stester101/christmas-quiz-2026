// break screen and practice question. both sit over whatever the tv is showing and are started from the
// right-hand rail on any host tab. the host side lives in quiz-host.js (setBreak, setPractice); this file draws
// the tv overlay and the rail controls.
const x9 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const clockAt = t => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const col9 = k => TEAM_COLS[k % TEAM_COLS.length];
const brkOf = () => { const b = (S.quiz || {}).brk; return b && b.on ? b : null; };
const pracOf = () => { const p = (S.quiz || {}).prac; return p && p.on ? p : null; };

/* ---------- tv overlay ---------- */
function tvOverlay() {
  if (view !== "tv") return;
  const b = brkOf(), p = b ? null : pracOf();
  let el = document.getElementById("tvover");
  if (!b && !p) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "tvover"; document.getElementById("tv").append(el); }
  const mode = b ? "brk" : "prac" + p.id, teams = S.teams || [];
  if (el.dataset.mode !== mode) {
    el.dataset.mode = mode; el.className = "tvover " + (b ? "brk" : "prac");
    el.innerHTML = b
      ? '<div class="tvo-box"><p class="tvo-k">break time</p><h1 class="tvo-t" id="tvo-t"></h1><p class="tvo-s" id="tvo-s"></p></div><ol class="tvo-sc" id="tvo-sc"></ol>'
      : '<div class="tvo-box"><p class="tvo-k">practice question · no points</p><h1 class="tvo-h">captains: tap an answer on your phone</h1><p class="tvo-s" id="tvo-s"></p></div><div class="tvo-chips" id="tvo-ch"></div>';
  }
  const set = (id, h) => { const n = document.getElementById(id); if (n && n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } };
  if (b) {
    const left = b.until - Date.now();
    set("tvo-t", left > 0 ? mmss(left) : "back any moment");
    set("tvo-s", left > 0 ? "back at " + clockAt(b.until) : "find your seats");
    const sc = (S.quiz || {}).scores || {}, order = teams.map((t, k) => k).sort((a, z) => (sc[z] || 0) - (sc[a] || 0));
    set("tvo-sc", teams.length && Object.keys(sc).length ? order.map(k => '<li style="--c:' + col9(k) + '"><i></i><span>' + x9(teams[k].name) + '</span><b>' + (sc[k] || 0) + '</b></li>').join("") : "");
  } else {
    const A = (S.live || {}).answers || {}, n = teams.filter((t, k) => A[k]).length;
    set("tvo-s", n >= teams.length && teams.length ? "every phone is working. good to go." : n + " of " + teams.length + " phones in");
    set("tvo-ch", teams.map((t, k) => '<span class="' + (A[k] ? "on" : "") + '" style="--c:' + col9(k) + '"><i></i>' + x9(t.name) + (A[k] ? " ✓" : "") + '</span>').join(""));
  }
}
setInterval(tvOverlay, 250);

/* ---------- host: the rail card ---------- */
function railHTML() {
  const b = brkOf(), p = pracOf(), q = S.quiz || {}, teams = S.teams || [];
  let h = '<section class="rcard"><div class="rhead"><h3>break</h3>' + (b ? '<span class="chip ok">on the tv</span>' : '') + '</div>';
  if (b) h += '<p class="rbrk"><b id="rbrkt"></b><span class="sub">timers are paused</span></p><div class="row"><button class="btn sm" data-x="brkadd">+1 min</button><button class="btn sm main" data-x="brkend">end the break</button></div>';
  else h += '<div class="row">' + [5, 10, 15].map(m => '<button class="btn sm" data-x="brk" data-m="' + m + '">' + m + ' min</button>').join("") + '</div><p class="sub">puts a countdown and the scores on the tv. works any time, even mid-question: the timer pauses.</p>';
  h += '</section>';
  const busy = S.phase === "quiz" && ["ask", "closed", "vote", "mark", "score"].includes(q.stage);
  h += '<section class="rcard"><div class="rhead"><h3>practice question</h3>' + (p ? '<span class="chip ok">on the tv</span>' : '') + '</div>';
  if (p) { const A = (S.live || {}).answers || {}; h += '<p class="sub">' + teams.filter((t, k) => A[k]).length + ' of ' + teams.length + ' phones have answered.</p><div class="row"><button class="btn sm main" data-x="pracend">end practice</button></div>'; }
  else h += '<div class="row"><button class="btn sm" data-x="prac"' + (busy || !teams.length || b ? ' disabled' : '') + '>try the phones</button></div><p class="sub">' + (!teams.length ? 'needs teams first.' : busy ? 'finish this question first.' : 'no points: captains tap an answer so you can see every phone works.') + '</p>';
  return h + '</section>';
}
setInterval(() => { const n = document.getElementById("rbrkt"), b = brkOf(); if (n && b) { const left = b.until - Date.now(), t = left > 0 ? mmss(left) + " left" : "time is up"; if (n.textContent !== t) n.textContent = t; } }, 250);
document.addEventListener("click", e => {
  const b = e.target.closest("[data-x]"); if (!b || view !== "host" || !window.QuizHost) return;
  const a = b.dataset.x;
  if (a === "brk") QuizHost.setBreak(true, +b.dataset.m);
  else if (a === "brkend") QuizHost.setBreak(false);
  else if (a === "brkadd") QuizHost.addBreak(1);
  else if (a === "prac") QuizHost.setPractice(true);
  else if (a === "pracend") QuizHost.setPractice(false);
  if (window.renderRail) renderRail(true);
});
window.Extras = { railHTML, text: () => brkOf() ? "break countdown and scores" : pracOf() ? "practice question" : "" };
