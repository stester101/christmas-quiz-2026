// uploaded pictures. a question keeps a short reference ("pic:abc123") in place of a link; the picture itself lives
// in this browser (IndexedDB, shared by the host and tv windows) and, when signed in with Google, in the same
// private area as the quiz library (hosts/<uid>/pics) so another device can show it too. never in the public repo.
import { H, set, get, onUser } from "./quiz-link.js";

const mem = {}, pending = {}, missing = {};
let user = null, dbp = null;
const isPic = r => typeof r === "string" && r.startsWith("pic:");
const idb = () => dbp || (dbp = new Promise((res, rej) => { const o = indexedDB.open("quiznight-pics", 1); o.onupgradeneeded = () => o.result.createObjectStore("pics"); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); }));
const tx = (mode, fn) => idb().then(d => new Promise((res, rej) => { const t = d.transaction("pics", mode), r = fn(t.objectStore("pics")); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
const put = (id, rec) => tx("readwrite", s => s.put(rec, id));
const load = id => tx("readonly", s => s.get(id));
const redraw = () => { try { if (view === "tv") renderTv(); else renderHost(); } catch (e) {} };

// shrink to at most 1600px on the long side and save as a jpeg: a phone photo of 5 MB comes out around 300 KB
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("that file is not a picture this browser can read")); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    let d = c.toDataURL("image/jpeg", .86); if (d.length > 1200000) d = c.toDataURL("image/jpeg", .7);
    return d;
  } finally { URL.revokeObjectURL(url); }
}
function cloud(id) {
  if (!user || !mem[id]) return Promise.resolve(false);
  return set(H("pics/" + id.slice(4)), mem[id]).then(() => put(id, { data: mem[id], up: true })).then(() => true).catch(() => false);
}
async function add(file) {
  if (!file || !/^image\//.test(file.type || "")) throw new Error("choose a picture file (jpg, png, webp or gif)");
  const data = await shrink(file), id = "pic:" + Math.random().toString(36).slice(2, 12);
  mem[id] = data; await put(id, { data, up: false }); cloud(id);
  return id;
}
function fetchPic(ref) {
  if (pending[ref] || missing[ref]) return; pending[ref] = 1;
  load(ref).catch(() => null)
    .then(rec => rec && rec.data ? rec.data : user ? get(H("pics/" + ref.slice(4))).then(s => { const v = s.val(); if (v) put(ref, { data: v, up: true }).catch(() => {}); return v; }) : null)
    .then(d => { delete pending[ref]; if (d) { mem[ref] = d; redraw(); } else { missing[ref] = 1; redraw(); } })
    .catch(() => { delete pending[ref]; missing[ref] = 1; });
}
// what to put in an <img src>: links pass straight through, uploads come back once loaded ("" until then)
function src(ref) { if (!isPic(ref)) return ref || ""; if (mem[ref]) return mem[ref]; fetchPic(ref); return ""; }
const state = ref => !isPic(ref) ? "link" : mem[ref] ? "ready" : missing[ref] ? "missing" : "loading";
// every uploaded picture the quiz uses: load them ahead of time, and copy any that are only on this device to the account
function refs() { const o = []; ((S.quiz || {}).rounds || []).forEach(r => (r.items || []).forEach(it => { if (isPic(it.img)) o.push(it.img); })); return o; }
function warm() { refs().forEach(r => { if (src(r) && user) load(r).then(rec => { if (rec && !rec.up) cloud(r); }).catch(() => {}); }); }

onUser(u => { user = u && !u.isAnonymous ? u : null; for (const k in missing) delete missing[k]; warm(); redraw(); });
setInterval(warm, 15000); warm();
window.Pics = { add, src, state, isPic, signedIn: () => !!user };
