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
      if (r.type === "map" && (!it.q || !it.lat || !it.lon)) issues.push(at + ": place or coordinates missing");
      if (r.type === "pixel" && !/^(https:\/\/|pic:)/.test(it.img || "")) issues.push(at + ": picture missing");
      if (window.Pics && Pics.state(it.img) === "missing") issues.push(at + ": the uploaded picture is not on this device" + (Pics.signedIn() ? "" : " (sign in with Google to fetch it)"));
      if (r.type === "price" && !(it.price > 0)) issues.push(at + ": price missing");
      if (r.type === "clue" && (!it.a || (it.clues || []).filter(Boolean).length < 2)) issues.push(at + ": needs an answer and 2+ clues");
      if ((r.type === "paper" || r.type === "bluff") && (!it.q || !it.a)) issues.push(at + ": question or answer missing");
      if (r.type === "bluff" && it.q && !it.q.includes("____")) issues.push(at + ": fact needs ____ for the blank");
      if (r.type === "first" && (!it.a || !it.b || !it.ya || !it.yb || +it.ya === +it.yb)) issues.push(at + ": needs two things with different years");
      if (r.type === "closest" && (!it.q || it.a == null || it.a === "")) issues.push(at + ": question or answer missing");
    });
  });
  const elfR = q.rounds.find(r => r.type === "elf");
  return [
    ["phone link", link.online, link.online ? "connected" + (ping != null ? " · " + ping + " ms round trip" : "") : "not connected: check the wifi"],
    ["signed in to your library", !!(window.Library && Library.user()), window.Library && Library.user() ? "saving to " + e6(Library.user().email) : "sign in so the quiz is saved and another device can take over"],
    ["tv window open", tvOpen, tvOpen ? "the tv window is answering" : "press \"open tv window\", drag it to the tv"],
    ["tv in full screen", tvOpen && tv.full, tvOpen && tv.full ? "full screen" : "click the tv window and press f"],
    ["tv sound on", tvOpen && tv.sound, tvOpen && tv.sound ? (S.soundOff ? "unlocked, but sound is switched off in the top bar" : "sound unlocked") : "click once anywhere on the tv window to allow sound"],
    ["keep-awake", !!wake && (!tvOpen || tv.wake), (wake ? "this window stays awake" : "this window can't stay awake (plug in the charger)") + (tvOpen ? (tv.wake ? " · tv stays awake" : " · tv window can't stay awake") : "")],
    ["teams drawn", teams.length > 0, teams.length ? teams.length + " teams" : "draw the teams first"],
    ["captains' phones", teams.length && on >= teams.length, on + " of " + teams.length + " teams connected"],
    ["rounds ready", q.rounds.length && !issues.length, q.rounds.length + " rounds · ~" + Math.round(mins) + " of 60 min" + (issues.length ? " · " + issues.length + " to fix" : "")],
    ["spot the elf", !elfR || q.elf.on, elfR ? (q.elf.on ? "on: " + q.elf.target + " appearances planned, " + q.elf.shown + " so far" : "the elf round exists but the elf is switched off (quiz builder)") : "no elf round (optional)"],
  ].map(([name, ok, note]) => ({ name, ok: !!ok, note }))
    .concat({ list: issues });
}
function render() {
  const el = document.getElementById("preflight"); if (!el) return;
  const c = checks(), issues = c.pop().list, done = c.filter(x => x.ok).length, man = S.manual || {};
  const L = window.Library, info = L && L.info && L.info();
  el.innerHTML = '<div class="ph"><h2>pre-flight</h2><span class="chip">' + done + ' of ' + c.length + ' ready</span></div>' +
    '<ul class="checks">' + c.map(x => '<li class="' + (x.ok ? 'ok' : '') + '"><i></i><b>' + x.name + '</b><span>' + x.note + '</span></li>').join("") +
    [["spotify", "spotify ready on the speaker for guess that tune"], ["pens", "pens and answer sheets on every table"], ["charge", "chromebook plugged in, captains' phones charged"], ["hotspot", "phone hotspot ready in case the wifi drops"]]
      .map(([k, t]) => '<li class="' + (man[k] ? 'ok' : '') + '"><label><input type="checkbox" data-man="' + k + '"' + (man[k] ? ' checked' : '') + '> ' + t + '</label></li>').join("") + '</ul>' +
    (issues.length ? '<details class="issues"><summary>' + issues.length + ' things to fix in the rounds</summary><ul>' + issues.slice(0, 30).map(i => '<li>' + e6(i) + '</li>').join("") + '</ul></details>' : '') +
    '<div class="row"><button class="btn sm" data-s="sound">play a test sound on the tv</button><button class="btn sm" data-s="ping">test the wifi</button>' +
    '<button class="btn sm" data-s="bots">' + (S.bots ? 'rehearsal bots: on' : 'rehearsal bots: off') + '</button></div>' +
    '<p class="sub">rehearsal bots answer and buzz for any team without a phone connected, so you can run the whole show on your own. turn them off before guests arrive.</p>' +
    '<div class="ph" style="margin-top:12px"><h2>print</h2></div><div class="row"><button class="btn sm" data-s="sheets">answer sheets for paper rounds</button><button class="btn sm" data-s="cards">table cards with the join qr</button></div>' +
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
  else if (a === "bots") { S.bots = !S.bots; save(); render(); }
  else if (a === "signin") window.Library && Library.signIn();
  else if (a === "signout") window.Library && Library.signOut().then(render);
  else if (a === "takeover") { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = "tap again: replaces this device's show"; return; } Library.takeOver().then(render); }
  else if (a === "sheets") {
    const rounds = Q().rounds.filter(r => PAPER(r.type)).map(r => ({ title: r.title, count: r.items.length, max: r.type === "tune" ? r.items.length * 2 : r.items.length, note: "a tick per right answer" + (r.type === "tune" ? " (song + artist)" : "") }));
    try { localStorage.setItem("cq_print", JSON.stringify({ title: "christmas quiz 2026", teams: (S.teams || []).map(t => t.name), rounds: rounds.length ? rounds : [{ title: "answers", count: 10 }] })); } catch (_) {}
    window.open("print.html", "_blank");
  } else if (a === "cards") {
    try { localStorage.setItem("cq_cards", JSON.stringify({ title: "christmas quiz 2026", room: S.room, url: window.joinURL ? joinURL(S.room) : "", teams: (S.teams || []).map((t, k) => ({ name: t.name, color: TEAM_COLS[k % TEAM_COLS.length] })) })); } catch (_) {}
    window.open("cards.html", "_blank");
  }
});
document.addEventListener("change", e => { const t = e.target; if (t.dataset.man && view === "host") { S.manual = Object.assign({}, S.manual, { [t.dataset.man]: t.checked }); save(); render(); } });
window.Setup = { render };
if (view === "host" && hostTab === "setup") render();
