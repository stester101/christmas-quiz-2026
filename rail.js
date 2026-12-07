// the right-hand rail on every host tab: what the tv is showing, every team's phone, answer and score,
// and the join code until all captains are connected. redraws when phones, answers or scores change.
const e7 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let last = "";

function tvText() {
  const L = S.live || {};
  if (window.Extras && Extras.text()) return Extras.text();
  if (L.showJoin) return "join screen (QR code) over the top";
  if (S.phase === "register") return "welcome board: " + here().length + " checked in";
  if (S.phase === "captains") return "captains";
  if (S.phase === "teams") return "the team draw (" + ((S.draw || {}).mode === "play" ? "playing" : (S.draw || {}).mode === "shown" ? "finished" : "cards face down") + ")";
  if (S.phase === "reveal") return "the teams";
  if (S.phase === "quiz" && window.QuizHost) {
    const q = QuizHost.Q(), r = q.rounds[q.r]; if (!r) return "quiz time";
    const n = r.type === "elf" ? 1 : r.items.length;
    const st = { intro: "round intro and rules", ask: (r.type === "paper" || r.type === "tune" ? "question " : "question ") + (q.i + 1) + " of " + n, closed: "answers are in (" + (q.i + 1) + " of " + n + ")", vote: "voting", reveal: "the answer (" + (q.i + 1) + " of " + n + ")", mark: "marking: answers one by one", score: "\"scores coming up\"", done: "the scoreboard" }[q.stage] || q.stage;
    return "round " + (q.r + 1) + " · " + r.title + ": " + (q.ex && q.stage !== "intro" ? "practice question (no points)" : st);
  }
  return S.phase;
}

// the same elf warning as run show, so it is seen from any tab
function elfLine() {
  const n = S.phase === "quiz" && window.QuizHost && QuizHost.elfNote ? QuizHost.elfNote() : null;
  return n && n.cls !== "gone" ? '<p class="elfwarn sm ' + n.cls + '"><span class="elfico">🧝</span><b>' + e7(n.text) + '</b><span>' + e7(n.sub) + '</span></p>' : '';
}

function status(k) {
  const L = S.live || {}, p = L.prompt || {};
  if (!p.kind || p.kind === "idle") return "";
  const lk = p.locked || [];
  if (lk.includes(k)) return '<em class="rs out">locked out</em>';
  if (p.kind === "buzzer") { const i = (L.buzz || []).findIndex(b => b.team === k); return i >= 0 ? '<em class="rs buzz">buzzed ' + (i + 1) + (i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th') + '</em>' : ''; }
  if ((L.answers || {})[k]) return '<em class="rs in">' + (p.open ? 'answered' : 'in') + '</em>';
  return p.open ? '<em class="rs wait">waiting</em>' : '';
}

function html() {
  const L = S.live || {}, teams = S.teams || [], on = L.online || {}, room = S.room;
  const q = window.QuizHost ? QuizHost.Q() : { scores: {}, log: [] };
  const nOn = teams.filter((t, k) => on[k]).length;
  let h = '<section class="rcard"><div class="rhead"><h3>on the tv</h3><button class="btn sm" data-top="tvwin">open tv window</button></div><p class="rtv">' + e7(tvText()) + '</p>' + elfLine() +
    '<label class="switch"><input type="checkbox" data-rail="join"' + (L.showJoin ? ' checked' : '') + '><i></i>show the join QR on the tv</label></section>';

  h += '<section class="rcard"><div class="rhead"><h3>teams</h3>' + (teams.length ? '<span class="chip' + (nOn === teams.length ? ' ok' : '') + '">' + nOn + ' of ' + teams.length + ' phones on</span>' : '') + '</div>';
  if (!teams.length) h += '<p class="sub">no teams yet. ' + here().length + ' people checked in. teams appear here once they are drawn, with each captain\'s phone.</p>';
  else {
    const order = teams.map((t, k) => k);
    h += '<ol class="rteams">' + order.map(k => {
      const t = teams[k], cap = (S.people || []).find(p => p.id === (S.captains || [])[k]);
      return '<li style="--c:' + TEAM_COLS[k % TEAM_COLS.length] + '"><i class="rc"></i><div class="rn"><b title="' + (cap ? 'captain: ' + e7(cap.name) : '') + '">' + e7(t.name) + '</b><div class="rnt"><span><i class="pdot' + (on[k] ? ' ok' : '') + '"></i>' + (on[k] ? 'phone on' + (on[k] > 1 ? ' ×' + on[k] : '') : 'no phone') + '</span>' + status(k) + '</div></div>' +
        '<div class="rsc"><button data-q="adj" data-k="' + k + '" data-d="-1" aria-label="take a point off ' + e7(t.name) + '">−</button><b>' + (q.scores[k] || 0) + '</b><button data-q="adj" data-k="' + k + '" data-d="1" aria-label="add a point to ' + e7(t.name) + '">+</button></div></li>';
    }).join("") + '</ol>';
    if (q.log && q.log.length) { const l = q.log[q.log.length - 1]; h += '<div class="rlast"><span class="sub">last: ' + e7(l.label) + ' (' + Object.entries(l.pts).map(([k, p]) => e7((teams[k] || {}).name || "team") + ' ' + (p > 0 ? '+' : '') + p).join(", ") + ')</span><button class="btn sm" data-q="undo">undo</button></div>'; }
  }
  h += '</section>';
  if (window.Extras) h += Extras.railHTML();

  if (room && window.joinURL && window.qrImg && (!teams.length || nOn < teams.length)) {
    const url = joinURL(room);
    h += '<section class="rcard rjoin"><img alt="join QR code" src="' + qrImg(url, 3) + '"><div><h3>captains join here</h3><p class="sub">scan, or go to <b>' + e7(url.replace(/^https?:\/\//, "").replace(/\?.*/, "")) + '</b> and enter room</p><span class="rcode">' + e7(room) + '</span></div></section>';
  }
  return h;
}

function renderRail(force) {
  const el = document.getElementById("hrail"); if (!el || view !== "host") return;
  const h = html(); if (!force && h === last) return; last = h;
  el.innerHTML = h;
}
window.renderRail = renderRail;

document.addEventListener("change", ev => {
  const t = ev.target; if (t.dataset.rail === "join") { const L = S.live || (S.live = {}); L.showJoin = t.checked; save(); renderRail(true); }
});
setInterval(() => renderRail(), 800);
renderRail(true);
