// shared live link between the host, the TV and captains' phones (Firebase Realtime Database).
// everything for one night lives under rooms/<CODE>/: teams (names + colours only), prompt (what phones show),
// buzz/<promptId>/<team> (server time of each team's buzz), answers/<promptId>/<team>, presence/<team>/<device>.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase, ref, set, update, onValue, onDisconnect, serverTimestamp, remove, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let signing = null;
export function ready() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!signing) signing = signInAnonymously(auth).then(c => c.user).catch(e => { signing = null; throw e; });
  return signing;
}
// host only: sign in with Google so the quiz library lives in a private area (hosts/<uid>) on any device
export function signInGoogle() { return signInWithPopup(auth, new GoogleAuthProvider()).then(c => c.user); }
export function signOutUser() { return signOut(auth).then(() => { signing = null; }); }
export function onUser(fn) { return onAuthStateChanged(auth, fn); }
export const H = path => ref(db, "hosts/" + (auth.currentUser ? auth.currentUser.uid : "_") + (path ? "/" + path : ""));
export const R = (code, path) => ref(db, "rooms/" + code + (path ? "/" + path : ""));
export function onConnected(fn) { return onValue(ref(db, ".info/connected"), s => fn(!!s.val())); }
export { set, update, onValue, onDisconnect, serverTimestamp, remove, get };
export const TEAM_COLS = ["#D4FF52", "#F0787D", "#8FD3FF", "#F5C451", "#C59BFF", "#7DE0B5", "#FF9F6B", "#F3F3F1", "#9FB4FF", "#FFC6E0"];
export const MAPS = {
  uk: { label: "UK", box: [[-8.7, 49.8], [1.9, 60.9]] },
  europe: { label: "Europe", box: [[-25, 34], [45, 71]] },
  world: { label: "World", box: null }
};
