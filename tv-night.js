// tv overlays for things that happen around the questions: a short notice when the host changes a score,
// the host's message to the room ("food's here"), and which teams have a joker on this round.
const isTv = () => view === "tv";
let lastFlash = 0, flashT = 0;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function box(id, cls) {
  let b = document.getElementById(id);
  if (!b) { b = document.createElement("div"); b.id = id; b.className = cls; b.setAttribute("role", "status"); document.body.append(b); }
  return b;
}
function paint() {
  if (!isTv()) return;
  const q = S.quiz || {}, quiz = S.phase === "quiz";
  // score change notice
  const f = q.flash;
  if (f && f.id !== lastFlash && Date.now() - f.id < 8000) {
    lastFlash = f.id;
    const b = box("tvnote", "tvnote");
    b.textContent = f.text; b.classList.toggle("bad", f.good === false); b.classList.add("on");
    clearTimeout(flashT); flashT = setTimeout(() => b.classList.remove("on"), 5000);
  }
  // the host's message
  const m = S.msg, mOn = !!(m && m.text && m.until > Date.now()), mb = box("tvmsg", "tvmsg");
  mb.classList.toggle("on", mOn); if (mOn && mb.dataset.id !== String(m.id)) { mb.dataset.id = String(m.id); mb.innerHTML = '<span aria-hidden="true">📣</span> ' + esc(m.text); }
  // jokers on this round
  const J = q.jokers || {}, r = (q.rounds || [])[q.r], ks = Object.keys(J).filter(k => J[k] === q.r && (S.teams || [])[k]);
  const jb = box("tvjok", "tvjok"), jOn = quiz && r && !r.tb && ks.length > 0 && q.stage !== "done";
  jb.classList.toggle("on", !!jOn);
  if (jOn) { const h = '<span aria-hidden="true">🃏</span> double points: ' + ks.map(k => '<b style="--c:' + TEAM_COLS[k % TEAM_COLS.length] + '">' + esc(S.teams[k].name) + '</b>').join(""); if (jb.innerHTML !== h) jb.innerHTML = h; }
}
if (typeof renderTv === "function") { const base = renderTv; renderTv = function () { base(); try { paint(); } catch (e) {} }; }
setInterval(() => { try { paint(); } catch (e) {} }, 1000);
