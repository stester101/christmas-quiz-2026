// the final results as a picture to share in the group chat: the podium, then everyone else.
// used by the laptop (save) and the phone remote (share). draws on a canvas, no outside images.
const W = 1080, H = 1350;

function fit(ctx, text, max, size, weight) {
  let s = size;
  do { ctx.font = weight + " " + s + "px 'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif"; s -= 2; } while (ctx.measureText(text).width > max && s > 16);
  return text;
}
const half = n => { const a = Math.abs(n), w = Math.floor(a), h = a - w >= .5 ? "½" : ""; return (n < 0 ? "−" : "") + (w || !h ? w : "") + h; };

export function drawWinners(title, teams) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(W / 2, 0, 50, W / 2, 200, H);
  g.addColorStop(0, "#2E3A3A"); g.addColorStop(1, "#232825");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const rows = teams.slice().sort((a, b) => b.score - a.score);
  // places, with ties sharing a place
  let place = 0; rows.forEach((r, i) => { if (i === 0 || r.score !== rows[i - 1].score) place = i + 1; r.place = place; });
  x.textAlign = "center"; x.fillStyle = "#A9ABA4";
  x.font = "600 34px 'Segoe UI', system-ui, sans-serif";
  x.fillText(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }), W / 2, 92);
  x.fillStyle = "#F3F3F1"; fit(x, title, W - 140, 76, "700"); x.fillText(title, W / 2, 180);
  // podium: 2nd, 1st, 3rd
  const pod = [rows[1], rows[0], rows[2]], hs = [230, 320, 170], cx = [W / 2 - 300, W / 2, W / 2 + 300], base = 760;
  pod.forEach((r, i) => {
    if (!r) return;
    const h = hs[i], left = cx[i] - 140;
    x.fillStyle = r.color || "#D4FF52"; x.globalAlpha = .92;
    x.beginPath(); if (x.roundRect) x.roundRect(left, base - h, 280, h, [28, 8, 0, 0]); else x.rect(left, base - h, 280, h); x.fill();
    x.globalAlpha = 1; x.fillStyle = "#1f231f";
    x.font = "800 96px 'Segoe UI', system-ui, sans-serif"; x.fillText(String(r.place), cx[i], base - h + 110);
    x.font = "700 40px 'Segoe UI', system-ui, sans-serif"; x.fillText(half(r.score), cx[i], base - h + 165);
    x.fillStyle = "#F3F3F1"; fit(x, r.name, 270, 40, "700"); x.fillText(r.name, cx[i], base - h - 24);
    if (r.place === 1) { x.font = "72px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif"; x.fillText("🏆", cx[i], base - h - 84); }
  });
  // everyone else
  x.textAlign = "left"; let y = base + 80;
  rows.slice(3).slice(0, 8).forEach(r => {
    x.fillStyle = "#A9ABA4"; x.font = "600 36px 'Segoe UI', system-ui, sans-serif"; x.fillText(String(r.place), 150, y);
    x.fillStyle = r.color || "#F3F3F1"; x.beginPath(); x.arc(225, y - 12, 10, 0, 7); x.fill();
    x.fillStyle = "#F3F3F1"; fit(x, r.name, 560, 36, "600"); x.fillText(r.name, 255, y);
    x.textAlign = "right"; x.font = "600 36px 'Segoe UI', system-ui, sans-serif"; x.fillText(half(r.score), W - 150, y); x.textAlign = "left";
    y += 58;
  });
  x.textAlign = "center"; x.fillStyle = "#5d625c"; x.font = "500 26px 'Segoe UI', system-ui, sans-serif";
  x.fillText("quiz night", W / 2, H - 50);
  return c;
}
export function winnersBlob(title, teams) {
  return new Promise((ok, bad) => drawWinners(title, teams).toBlob(b => b ? ok(b) : bad(new Error("no picture")), "image/png"));
}
export async function saveWinners(title, teams) {
  const b = await winnersBlob(title, teams), a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = (title || "quiz").replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() + "-results.png";
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
