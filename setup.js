// setup tab: pre-flight checklist, sound test, printing (answer sheets + table cards), rehearsal bots, hand-over.
// the tv window reports its status (sound, full screen, keep-awake) over a same-browser channel.
import { TYPES, Q, estMin, PAPER } from "./quiz-host.js";

const e6 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ch = (() => { try { return new BroadcastChannel("quiztv"); } catch (e) { return null; } })();
let tv = { at: 0 }, ping = null, wake = null;

// keep this window awake while it's open
async function keepAwake() { try { if (navigator.wakeLock && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } } catch (e) { wake = null; } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });
keepAwake();

if (ch) ch.onmessage = e => { const m = e.data || {}; if (m.type === "tv-status") { tv = Object.assign(m, { at: Date.now() }); if (view === "host" && hostTab === "setup") render(); } };
setInterval(() => { if (view === "host" && ch) ch.postMessage({ type: "tv-ping" }); if (view === "host" && hostTab === "setup") render(); }, 3000);

function checks() {
  const q = Q(), teams = S.teams || [], on = Object.keys((S.live && S.live.online) || {}).length, link = window.PhonesStatus ? PhonesStatus() : {};
  const tvOpen = Date.now() - tv.at < 7000, mins = q.rounds.reduce((s, x) => s + estMin(x), 0);
  const issues = [];
  q.rounds.forEach((r, k) => {
    if (r.type !== "elf" && !r.items.length) issues.push("round " + (k + 1) + " has no questions");
    r.items.forEach((it, i) => {
      const at = "round " + (k + 1) + " #" + (i + 1);
      if (r.type === "map" && (!it.q || it.lat == null || it.lat === "" || it.lon == null || it.lon === "")) issues.push(at + ": place or coordinates missing");
      if (r.type === "pixel" && !/^(https:\/\/|pic:)/.test(it.img || "")) issues.push(at + ": picture missing");
      if (window.Pics && Pics.state(it.img) === "missing") issues.push(at + ": the uploaded picture is not on this device" + (Pics.signedIn() ? "" : " (sign in with Google to fetch it)"));
      if (r.type === "price" && !(it.price > 0)) issues.push(at + ": price missing");
      if (r.type === "clue" && (!it.a || (it.clues || []).filter(Boolean).length < 2)) issues.push(at + ": needs an answer and 2+ clues");
      if ((r.type === "paper" || r.type === "bluff") && (!it.q || !it.a)) issues.push(at + ": question or answer missing");
      if (r.type === "bluff" && it.q && !it.q.includes("____")) issues.push(at + ": fact needs ____ for the blank");
      if (r.type === "first" && (!it.a || !it.b || it.ya == null || it.ya === "" || it.yb == null || it.yb === "" || +it.ya === +it.yb)) issues.push(at + ": needs two things with different years");
      if (r.type === "closest" && (!it.q || it.a == null || it.a === "")) issues.push(at + ": question or answer missing");
    });
  });
  const elfR = q.rounds.find(r => r.type === "elf");
  return [
    ["phone link", link.online, link.online ? "connected" + (ping != null ? " · " + ping + " ms round trip" : "") : "not connected: check the wifi"],
    ["signed in to your library", !!(window.Library && Library.user()), window.Library && Library.user() ? "saving to " + e6(Library.user().email) : "sign in so the quiz is saved and another device can take over"],
    ["the tv", tvOpen, tvOpen ? "the quiz is showing" : "plug the laptop into the tv, then press \"start presenting\" on your night"],
    ["keep-awake", !!wake && (!tvOpen || tv.wake), (wake ? "this window stays awake" : "this window can't stay awake (plug in the charger)") + (tvOpen ? (tv.wake ? " · tv stays awake" : " · tv window can't stay awake") : "")],
    ["teams", teams.length > 0, teams.length ? teams.length + " teams" : "set up the teams on your night"],
    ["team phones", teams.length && on >= teams.length, on + " of " + teams.length + " teams connected"],
    ["rounds ready", q.rounds.length && !issues.length, q.rounds.length + " rounds · about " + Math.round(mins) + " min" + (issues.length ? " · " + issues.length + " to fix" : "")],
    ["fresh show", !q.started || q.stage === "intro" && !Object.keys(q.results || {}).length, !q.started ? "no scores yet" : "scores and answers from a rehearsal are still saved: press \"reset the show\" on the run the show tab"],
    ["rehearsal bots off", !S.bots, S.bots ? "bots are on and will answer for any team whose phone drops: turn them off below" : "off"],
    ["spot the elf", !elfR || (q.elf.on && S.theme !== "plain"), elfR && S.theme === "plain" ? "the plain look has no elf: delete the spot the elf round in the quiz builder" : elfR ? (q.elf.on ? "on: " + q.elf.target + " appearances planned, " + q.elf.shown + " so far" : "the elf round exists but the elf is switched off (quiz builder)") : "no elf round (optional)"],
  ].map(([name, ok, note]) => ({ name, ok: !!ok, note }))
    .concat({ list: issues });
}
function render() {
  const el = document.getElementById("preflight"); if (!el) return;
  if (document.activeElement && document.activeElement.id === "qtitle") return; // don't redraw under the cursor while the name is typed
  const c = checks(), issues = c.pop().list, done = c.filter(x => x.ok).length, man = S.manual || {};
  const L = window.Library, info = L && L.info && L.info();
  const th = S.theme === "plain" ? "plain" : "christmas";
  el.innerHTML = '<div class="ph"><h2>your quiz</h2></div>' +
    '<div class="row" style="flex-wrap:wrap;gap:10px;align-items:end"><label class="bf" style="flex:1;min-width:200px"><span>quiz name (on the tv, phones and printouts)</span><input id="qtitle" maxlength="40" placeholder="' + e6(th === "plain" ? "quiz night" : "christmas quiz") + '" value="' + e6(S.title || "") + '"></label>' +
    '<div class="seg" role="group" aria-label="look"><button class="btn sm' + (th === "christmas" ? ' main' : '') + '" data-s="theme" data-v="christmas">christmas look</button><button class="btn sm' + (th === "plain" ? ' main' : '') + '" data-s="theme" data-v="plain">plain look</button></div></div>' +
    '<p class="sub">' + (th === "christmas" ? 'snowy village on the tv, festive team names, and the spot the elf round is available.' : 'a clean tv with no snow, everyday team names, no elf round.') + '</p>' +
    '<div class="ph" style="margin-top:12px"><h2>pre-flight</h2><span class="chip">' + done + ' of ' + c.length + ' ready</span></div>' +
    '<ul class="checks">' + c.map(x => '<li class="' + (x.ok ? 'ok' : '') + '"><i></i><b>' + x.name + '</b><span>' + x.note + '</span></li>').join("") +
    [((S.quiz || {}).rounds || []).some(r => r.type === "tune") ? ["spotify", "spotify ready on the speaker for guess that tune"] : null, ((S.quiz || {}).rounds || []).some(r => r.type === "paper") ? ["pens", "pens and answer sheets on every table"] : null, ["charge", "laptop plugged in, captains' phones charged"], ["hotspot", "phone hotspot ready in case the wifi drops"]].filter(Boolean)
      .map(([k, t]) => '<li class="' + (man[k] ? 'ok' : '') + '"><label><input type="checkbox" data-man="' + k + '"' + (man[k] ? ' checked' : '') + '> ' + t + '</label></li>').join("") + '</ul>' +
    (issues.length ? '<details class="issues"><summary>' + issues.length + ' things to fix in the rounds</summary><ul>' + issues.slice(0, 30).map(i => '<li>' + e6(i) + '</li>').join("") + '</ul></details>' : '') +
    '<div class="row"><button class="btn sm" data-s="ping">test the wifi</button>' +
    '<button class="btn sm" data-s="bots">' + (S.bots ? 'rehearsal bots: on' : 'rehearsal bots: off') + '</button></div>' +
    '<p class="sub">rehearsal bots answer and buzz for any team without a phone connected, so you can run the whole show on your own. turn them off before guests arrive.</p>' +
    '<div class="ph" style="margin-top:12px"><h2>print</h2></div><div class="row"><button class="btn sm" data-s="sheets">answer sheets for paper rounds</button><button class="btn sm" data-s="cards">table cards with the join qr</button><button class="btn sm" data-s="hostsheet">host sheet: every question and answer</button></div>' +
    '<div class="ph" style="margin-top:12px"><h2>library + hand-over</h2></div>' +
    (info ? '<p class="sub">signed in as ' + e6(info.email) + '. rounds save to your library; the live show saves every few seconds so another device can take over.</p><div class="row"><button class="btn sm" data-s="takeover">take over the saved show on this device</button><button class="btn sm" data-s="signout">sign out</button></div>'
      : '<p class="sub">sign in with Google to save your rounds and let a backup device take over mid-show.</p><div class="row"><button class="btn sm main" data-s="signin">sign in with google</button></div>') +
    (L && L.message() ? '<p class="sub">' + e6(L.message()) + '</p>' : '');
}
async function wifiTest() {
  if (!window.PhonesStatus || !PhonesStatus().ping) return;
  const t = await PhonesStatus().ping(); ping = t; render();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-s]"); if (!b || view !== "host") return; const a = b.dataset.s;
  if (a === "sound" && ch) ch.postMessage({ type: "tv-sound", name: "fanfare" });
  else if (a === "ping") wifiTest();
  else if (a === "theme") { S.theme = b.dataset.v; { const q = Q(); q.elf.on = S.theme !== "plain" && q.rounds.some(r => r.type === "elf"); } save(); if (window.applyTheme) applyTheme(); render(); }
  else if (a === "hostsheet") hostSheet();
  else if (a === "bots") { S.bots = !S.bots; save(); render(); }
  else if (a === "signin") window.Library && Library.signIn();
  else if (a === "signout") window.Library && Library.signOut().then(render);
  else if (a === "takeover") { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = "tap again: replaces this device's show"; return; } Library.takeOver().then(render); }
  else if (a === "sheets") {
    const rounds = Q().rounds.filter(r => PAPER(r.type)).map(r => ({ title: r.title, count: r.items.length, max: r.type === "tune" ? r.items.length * 2 : r.items.length, note: "a tick per right answer" + (r.type === "tune" ? " (song + artist)" : "") }));
    try { localStorage.setItem("cq_print", JSON.stringify({ title: window.quizTitle ? quizTitle() : "quiz night", teams: (S.teams || []).map(t => t.name), rounds: rounds.length ? rounds : [{ title: "answers", count: 10 }] })); } catch (_) {}
    window.open("print.html", "_blank");
  } else if (a === "cards") {
    try { localStorage.setItem("cq_cards", JSON.stringify({ title: window.quizTitle ? quizTitle() : "quiz night", room: S.room, url: window.joinURL ? joinURL(S.room) : "", teams: (S.teams || []).map((t, k) => ({ name: t.name, color: TEAM_COLS[k % TEAM_COLS.length] })) })); } catch (_) {}
    window.open("cards.html", "_blank");
  }
});
document.addEventListener("input", e => { if (e.target.id === "qtitle" && view === "host") { S.title = e.target.value; save(); if (window.applyTheme) applyTheme(); } });
// a printable sheet for the host: every round, question and answer, the tie-breaker and a running-order checklist
function hostSheet() {
  const q = Q(), rs = q.rounds.filter(r => !r.tb), yr = y => (+y < 0 ? -y + " BC" : y);
  const row = (r, it) => {
    switch (r.type) {
      case "paper": case "bluff": return [it.q, it.a + (it.note ? " (" + it.note + ")" : "")];
      case "tune": return ["song " , it.a + (it.note ? " (" + it.note + ")" : "")];
      case "unique": return [it.q, "any answer no other team gives"];
      case "map": return [it.q + " (" + (it.map || "") + " map)", it.lat + ", " + it.lon];
      case "price": return [it.q, "£" + it.price];
      case "first": return [it.a + " or " + it.b + "?", (+it.ya < +it.yb ? it.a : it.b) + " (" + yr(it.ya) + " vs " + yr(it.yb) + ")"];
      case "closest": return [it.q, it.a + (it.u ? " " + it.u : "")];
      case "clue": return [(it.clues || []).filter(Boolean).map((c, k) => (k + 1) + ". " + c).join("<br>"), it.a];
      case "pixel": return ["picture", it.a];
      default: return [it.q || "", it.a || ""];
    }
  };
  const body = rs.map((r, k) => '<h2>' + (k + 1) + '. ' + e6(r.title) + ' <small>' + e6((TYPES[r.type] || {}).title || r.type) + '</small></h2>' +
    (r.type === "elf" ? '<p>the elf appears ' + q.elf.target + ' times during the quiz. answer: the number of times it actually appeared (shown on the run the show tab).</p>'
      : '<table>' + r.items.map((it, i) => { const [a, b] = row(r, it); return '<tr><td class="n">' + (i + 1) + '</td><td>' + (r.type === "clue" ? a.split("<br>").map(e6).join("<br>") : e6(a)) + '</td><td class="a">' + e6(b) + '</td></tr>'; }).join("") + '</table>')).join("");
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + e6(window.quizTitle ? quizTitle() : "quiz") + ' host sheet</title><style>body{font:13px/1.45 system-ui,sans-serif;margin:24px;color:#111}h1{font-size:22px;margin:0}h2{font-size:16px;margin:22px 0 6px;break-after:avoid}h2 small{font-weight:400;color:#666}table{width:100%;border-collapse:collapse;break-inside:auto}td{border-top:1px solid #ccc;padding:4px 6px;vertical-align:top}td.n{width:22px;color:#666}td.a{width:38%;font-weight:600}ul{padding-left:18px}.tip{color:#555}@media print{button{display:none}}</style></head><body>' +
    '<button onclick="print()" style="float:right">print</button><h1>' + e6(window.quizTitle ? quizTitle() : "quiz") + ': host sheet</h1><p class="tip">keep this away from the teams. ' + rs.length + ' rounds, about ' + Math.round(rs.reduce((s, x) => s + estMin(x), 0)) + ' minutes.</p>' +
    '<h2>on the night</h2><ul><li>plug the laptop into the tv (hdmi) so the tv shows the same picture</li><li>set up the teams on <b>your night</b>, then scan the remote code with your own phone</li><li>press start presenting: each team scans the code on the tv with one phone</li><li>turn rehearsal bots off; reset the show if you rehearsed</li><li>pens and answer sheets on the tables</li><li>tell teams about jokers (double points on one round, played on their phone at the start of a round)</li><li>if a team shouts a challenge, use <b>re-mark an answer</b> after the answer shows</li></ul>' + body +
    '<h2>tie-breaker</h2><p>if teams finish level, the app adds a closest-wins tie-breaker question for just those teams.</p></body></html>';
  const w = window.open(URL.createObjectURL(new Blob([html], { type: "text/html" })), "_blank");
  if (!w && window.say) say("allow pop-ups for this site to open the host sheet");
}
document.addEventListener("change", e => { const t = e.target; if (t.dataset.man && view === "host") { S.manual = Object.assign({}, S.manual, { [t.dataset.man]: t.checked }); save(); render(); } });
window.Setup = { render };
if (view === "host" && hostTab === "setup") render();
