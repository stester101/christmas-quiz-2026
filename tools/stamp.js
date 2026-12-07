// run before each push: node tools/stamp.js
// github pages lets browsers keep files for 10 minutes, so a plain reload can run old code. this stamps every
// local script and stylesheet with a fresh ?v= so a reload always picks up the newest version. an import map
// makes the imports inside modules use the same stamped addresses (one copy of each module).
const fs = require("fs"), path = require("path");
// safety: refuse to stamp if any page script has a syntax error (a broken page would show blank)
for (const f of ["host.html", "play.html"]) { const src = fs.readFileSync(path.join(__dirname, "..", f), "utf8"); for (const m of src.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(m[1]); } catch (e) { console.error(f + ": " + e.message); process.exit(1); } } }
// and every module: checked as an ES module by node, so a quoting slip is caught here, not on the night
{ const os = require("os"), { execFileSync } = require("child_process"), d = path.join(__dirname, ".."), tmp = path.join(os.tmpdir(), "stamp-check.mjs");
  for (const f of fs.readdirSync(d).filter(f => f.endsWith(".js"))) { fs.copyFileSync(path.join(d, f), tmp); try { execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" }); } catch (e) { console.error(f + ": " + String(e.stderr).split(/\r?\n/).slice(1, 4).join(" | ")); process.exit(1); } } }
const dir = path.join(__dirname, ".."), v = Date.now().toString(36);
const mods = fs.readdirSync(dir).filter(f => f.endsWith(".js"));
const map = '<script type="importmap" id="vmap">' + JSON.stringify({ imports: Object.fromEntries(mods.map(m => ["./" + m, "./" + m + "?v=" + v])) }) + '</script>';
for (const f of ["host.html", "play.html"]) {
  const p = path.join(dir, f); let h = fs.readFileSync(p, "utf8");
  h = h.replace(/<script type="importmap" id="vmap">.*?<\/script>\r?\n?/s, "");
  h = h.replace(/(src|href)="\.\/([a-z0-9-]+\.(?:js|css))(?:\?v=[a-z0-9]+)?"/g, (m, a, n) => a + '="./' + n + "?v=" + v + '"');
  h = h.replace(/<\/head>/, map + "\n</head>");
  fs.writeFileSync(p, h);
}
console.log("stamped " + v);
