// the quiz library and show backup, saved to a private area of Firebase that only your Google account can read.
// - library: the rounds you've built (so you can edit on your PC and run on the Chromebook)
// - show: a snapshot of tonight's show (people, teams, scores, where you are) so another device can take over
// host only. phones never see any of this.
import { signInGoogle, signOutUser, onUser, H, set, get, onValue } from "./quiz-link.js";

let user = null, ready = false, libSig = "", showSig = "", lastLib = 0, lastShow = 0, msg = "";
const esc4 = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isGoogle = u => u && !u.isAnonymous;

onUser(async u => {
  user = isGoogle(u) ? u : null; ready = !!user;
  if (user && view === "host") await pullLibrary();
  window.renderTop && renderTop(); window.Setup && hostTab === "setup" && Setup.render();
});

// library: newest wins. if this browser has no rounds yet, take the saved ones.
async function pullLibrary() {
  try {
    const s = await get(H("library")); const lib = s.val();
    if (!lib || !Array.isArray(lib.rounds)) { msg = "library is empty. your rounds will save here."; saveLibrary(true); return; }
    const q = window.QuizHost ? QuizHost.Q() : (S.quiz || (S.quiz = { rounds: [] }));
    const localTime = q.libUpdated || 0;
    const libRounds = lib.rounds.filter(r => !r.tb), same = JSON.stringify(libRounds) === JSON.stringify((q.rounds || []).filter(r => !r.tb));
    if (q.rounds.length && !same) {
      // local work wins over a saved library: keep a copy of the library's rounds so nothing is lost, then push local up
      q.roundsBackup = lib.rounds; q.libUpdated = Date.now(); libSig = "";
      save(); msg = "this browser already has rounds that differ from your library, so they were kept (the library copy is kept as a backup) and saved up.";
      saveLibrary(true);
    }
    else if (!q.rounds.length || (lib.updated > localTime && !same)) { q.rounds = lib.rounds; q.libUpdated = lib.updated; if (q.r >= q.rounds.length) q.r = 0; libSig = JSON.stringify(libRounds); save(); window.renderHost && renderHost(); msg = "loaded " + lib.rounds.length + " rounds from your library."; }
    else { msg = "this browser has newer rounds, saving them."; saveLibrary(true); }
  } catch (e) { msg = "couldn't read the library: " + (e.code || e.message); }
}
function saveLibrary(force) {
  if (!user) return;
  const q = S.quiz; if (!q) return;
  const sig = JSON.stringify((q.rounds || []).filter(r => !r.tb));
  if (!force && sig === libSig) return;
  libSig = sig; q.libUpdated = Date.now();
  set(H("library"), { rounds: (q.rounds || []).filter(r => !r.tb), updated: q.libUpdated }).then(() => { lastLib = Date.now(); window.renderTop && renderTop(); }).catch(e => { msg = "library save failed: " + (e.code || e.message); });
}
// show backup: everything except the live phone feed, at most every 5 seconds
function saveShow() {
  if (!user) return;
  const snap = Object.assign({}, S); delete snap.live;
  const sig = JSON.stringify(snap); if (sig === showSig) return;
  showSig = sig;
  set(H("show"), { state: sig, updated: Date.now(), device: navigator.userAgent.slice(0, 80) }).then(() => { lastShow = Date.now(); }).catch(() => {});
}
setInterval(() => { if (view === "host" && user) { saveLibrary(false); saveShow(); } }, 5000);

async function takeOver() {
  const s = await get(H("show")); const v = s.val();
  if (!v || !v.state) { msg = "no saved show to take over yet."; return false; }
  const st = JSON.parse(v.state); const room = S.room;
  S = Object.assign(st, { live: S.live, room: st.room || room });
  save(); renderHost(); msg = "took over the show saved " + Math.round((Date.now() - v.updated) / 1000) + "s ago.";
  return true;
}
function status() {
  if (!user) return '<button class="btn sm" data-top="signin" title="save your quiz to your Google account">sign in to save</button>';
  const ago = lastLib ? Math.round((Date.now() - lastLib) / 1000) : null;
  return '<i class="pdot ok"></i>library ' + (ago == null ? 'synced' : 'saved ' + (ago < 60 ? ago + 's' : Math.round(ago / 60) + 'm') + ' ago');
}
window.TopActions = Object.assign(window.TopActions || {}, {
  signin() { signInGoogle().then(() => { msg = "signed in. your rounds now save to your library."; }).catch(e => { msg = "sign-in didn't work: " + (e.code || e.message); alertMsg(); }); },
});
function alertMsg() { window.Setup && hostTab === "setup" && Setup.render(); }
window.Library = {
  status, takeOver, signOut: () => signOutUser().then(() => { user = null; renderTop(); }), signIn: () => window.TopActions.signin(),
  user: () => user, message: () => msg,
  info: () => user ? { email: user.email, lastLib, lastShow } : null
};
