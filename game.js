// Space Break: a small game for quiet moments, made from the app's own pixel art (offered by index.html, see "Space Break" there).
// An astronaut blasts falling space rocks: the blaster fires by itself, and every click, tap or Space fires an extra shot.
// Nothing here touches tasks, XP or rewards: only the best score is saved, on this device.
// Easy on the battery: a still picture until someone presses Play, and it stops when it's over, paused or in the background.
const ROCK = ["..oooo..", ".ohhooo.", "ohhooogo", "ooooogoo", "oogooooo", "ooooohoo", ".ogoooo.", "..oooo.."];
// The shield takes 3 hits, and each one turns another third of its ring red, clockwise from the top.
const ring = red => Array.from({ length: 18 }, (_, j) => Array.from({ length: 18 }, (_, i) => {
  const d = Math.hypot(i - 8.5, j - 8.5), turn = (Math.atan2(i - 8.5, 8.5 - j) / Math.PI / 2 + 1) % 1; // 0 = top, .5 = bottom
  return d > 7.6 && d < 8.8 ? turn * 3 < red ? "X" : "l" : ".";
}).join(""));
const BLUE = { Y: "#74c0fc", D: "#1c7ed6", r: "#ffffff" }; // a blue gift holds a shield, a gold one the triple blaster
const SKIES = ["#0b1026", "#241038", "#06262b", "#33121f", "#101a4a"]; // a new sky every 50 points
const BEST = "tq.spaceBreak";
const CSS = `.game .gbox{position:relative;width:min(340px,100%);height:min(430px,100%);overflow:hidden;border-radius:14px;background:#0b1026;color:#fff}
.game.on .gbox{width:min(460px,100%);height:min(680px,100%)}
@media (max-width:640px){.game.on{padding:0}.game.on .gbox{width:100%;height:100%;border-radius:0}}
.game{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.game canvas{display:block;width:100%;height:100%;touch-action:none}
.gpanel{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:20px;text-align:center;background:rgba(11,16,38,.72)}
.gpanel h2{margin:0;font-size:26px;font-weight:800;color:#ffd43b}.gpanel p{margin:0;max-width:270px;font-size:15px;white-space:pre-line}
.gquiet{display:flex}.gpanel button{height:44px;padding:0 20px;font-size:15px}.gpanel button.link,.gpanel button.link:hover{height:36px;color:#c5d0e6;background:transparent}.gpanel button.link:hover{text-decoration:underline}
.game .gx{position:absolute;right:8px;top:calc(8px + env(safe-area-inset-top,0px));width:44px;height:44px;padding:0;font-size:22px;background:transparent;color:#c5d0e6}`;

// art: { el, pix, ASTRO, CRATE, OUTLINE, trim } from the app. idle: offered by itself (adds "Not today"). onClose(notToday)
export function open(art, idle, onClose) {
  if (document.querySelector(".game")) return;
  const { el } = art, phone = matchMedia("(pointer:coarse)").matches;
  if (!document.getElementById("gameCss")) { const s = el("style", CSS); s.id = "gameCss"; document.head.append(s); }
  const m = el("div", "", "modal game"), box = el("div", "", "gbox"), cv = el("canvas"), x = el("button", "×", "gx");
  m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Space Break game");
  x.setAttribute("aria-label", "Close the game"); x.onclick = () => close();
  box.append(cv, x); m.append(box); document.body.append(m);
  const ctx = cv.getContext("2d");
  // Each sprite is drawn once and then copied, which is much lighter than redrawing every pixel.
  const sprite = (rows, S, outline, colors) => {
    const c = el("canvas"), d = 2; c.width = (rows[0].length * S + 2) * d; c.height = (rows.length * S + 2) * d;
    const k = c.getContext("2d"); k.scale(d, d); art.pix(k, rows, 1, 1, S, outline, colors);
    return { c, w: c.width / d, h: c.height / d };
  };
  const HERO = sprite(art.ASTRO, 4, art.OUTLINE, art.trim), BIG = sprite(ROCK, 6), SMALL = sprite(ROCK, 4), GIFT = sprite(art.CRATE, 4), GIFT2 = sprite(art.CRATE, 4, "", BLUE), SHIELD = [3, 2, 1, 0].map(red => sprite(ring(red), 4, "", { X: "#ff3b3b" })); // by hits left
  const put = (s, X, Y) => ctx.drawImage(s.c, Math.round(X - s.w / 2), Math.round(Y - s.h / 2), s.w, s.h); // X, Y = its middle
  const low = phone ? 130 : 70; // on phones, room for a thumb below the astronaut
  let W, H, top, state = "ready", raf = 0, last = 0, endedAt = 0, best = 0;
  try { best = +localStorage.getItem(BEST) || 0; } catch {}
  let hero, want, keys, shots, rocks, gifts, bits, stars, score, time, nextRock, nextShot, nextGift, tripleTill, shield, safeTill, boomTill, cheer;

  function reset() {
    hero = { x: W / 2, y: H - low }; want = null; keys = { l: false, r: false };
    shots = []; rocks = []; gifts = []; bits = [];
    score = time = nextShot = tripleTill = safeTill = boomTill = 0; nextRock = .6; nextGift = 8 + Math.random() * 6; shield = 0; cheer = null;
  }
  function size() {
    const d = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight;
    cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    stars = Array.from({ length: 50 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() < .2 ? 3 : 2 }));
    top = x.offsetTop + 12; // level with the ×, below a phone's camera notch
    if (hero) { hero.y = H - low; hero.x = Math.min(W - 20, hero.x); }
  }
  const hits = (a, aw, ah, b, bw, bh) => Math.abs(a.x - b.x) < (aw + bw) / 2 && Math.abs(a.y - b.y) < (ah + bh) / 2;

  const burst = (o, n, power, secs, c) => { for (let i = 0; i < n; i++) bits.push({ x: o.x, y: o.y, vx: (Math.random() - .5) * power, vy: (Math.random() - .5) * power, till: time + secs, c }); };
  // A click, a tap or Space: one more shot at once, bright and with a flash, so it always visibly does something.
  function blast() {
    if (state !== "playing" || boomTill) return;
    shots.push({ x: hero.x, y: hero.y - 40, vx: 0, c: "#ffffff" }); burst({ x: hero.x, y: hero.y - 40 }, 7, 260, .18, "#ff922b");
  }
  function point() {
    score++;
    const text = score % 50 === 0 ? score + "!" : best && score === best + 1 ? "New best!" : "";
    if (text) cheer = { text, till: time + 1.3 };
  }
  function step(dt) {
    time += dt;
    for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const s of stars) { s.y += 14 * s.s * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
    bits = bits.filter(p => p.till > time);
    if (boomTill) { if (time > boomTill) over(); return; } // the astronaut's explosion plays out first
    const speed = 110 + time * 2.6, dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    if (dir) { hero.x += dir * 360 * dt; want = null; }
    else if (want !== null) { const go = want - hero.x, most = 900 * dt; hero.x += Math.max(-most, Math.min(most, go)); }
    hero.x = Math.max(20, Math.min(W - 20, hero.x));
    if ((nextShot -= dt) <= 0) { nextShot = .24; for (const vx of time < tripleTill ? [-110, 0, 110] : [0]) shots.push({ x: hero.x, y: hero.y - 40, vx }); }
    if ((nextRock -= dt) <= 0) {
      nextRock = Math.max(.24, .85 - time * .011); const s = Math.random() < .3 ? BIG : SMALL;
      const X = s.w / 2 + Math.random() * (W - s.w), v = speed * (.8 + Math.random() * .5);
      // Most drift a little. More and more of them (up to 4 in 10) head for where the astronaut is, so standing still doesn't work.
      rocks.push({ s, x: X, y: -s.h / 2, v, vx: Math.random() < Math.min(.4, time * .01) ? (hero.x - X) * v / hero.y : (Math.random() - .5) * 70 });
    }
    if ((nextGift -= dt) <= 0) { nextGift = 10 + Math.random() * 12; gifts.push({ x: 30 + Math.random() * (W - 60), y: -20, blue: !shield && Math.random() < .5 }); }
    for (const b of shots) { b.y -= 560 * dt; b.x += b.vx * dt; }
    for (const g of gifts) { g.y += 110 * dt; if (hits(g, GIFT.w, GIFT.h, hero, HERO.w, HERO.h)) { g.y = 1e4; if (g.blue) shield = 3; else tripleTill = time + 7; } }
    for (const r of rocks) {
      r.y += r.v * dt; r.x += r.vx * dt;
      if (r.x < 20) r.vx = Math.abs(r.vx); else if (r.x > W - 20) r.vx = -Math.abs(r.vx); // bounces off the sides
      for (const b of shots) if (b.y > -10 && hits(r, r.s.w, r.s.h, b, 4, 12)) {
        b.y = -99;
        point(); burst(r, 8, 220, .4, "#ffa94d");
        if (r.s === BIG) { r.s = SMALL; continue; } // a big one breaks into a small one
        r.y = 1e4; break;
      }
      const up = shield || time < safeTill; // whatever touches the ring hits it; without one only the middle counts: exactly as wide as the blaster reaches
      if (up ? Math.hypot(r.x - hero.x, r.y - hero.y + 6) < 32 + r.s.w / 2 : hits(r, r.s.w - 10, r.s.h - 10, hero, HERO.w - 20, HERO.h - 8)) {
        if (!up) { burst(hero, 24, 420, .9, "#ffffff"); burst(hero, 24, 300, .9, "#ff922b"); boomTill = time + .9; return; }
        if (shield && !--shield) safeTill = time + .8; // the last hit: all red for a moment to get clear, then gone
        burst(r, 24, 380, .5, "#74c0fc"); r.y = 1e4;
      }
    }
    shots = shots.filter(b => b.y > -20); rocks = rocks.filter(r => r.y < H + 40); gifts = gifts.filter(g => g.y < H + 40);
  }
  function draw() {
    const rect = (c, X, Y, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), w, h); };
    rect(SKIES[Math.floor(score / 50) % SKIES.length], 0, 0, W, H);
    stars.forEach(s => rect("#5c6b94", s.x, s.y, s.s, s.s));
    shots.forEach(b => b.c ? rect(b.c, b.x - 3, b.y - 9, 6, 18) : rect("#ffd43b", b.x - 2, b.y - 6, 4, 12));
    gifts.forEach(g => put(g.blue ? GIFT2 : GIFT, g.x, g.y));
    rocks.forEach(r => put(r.s, r.x, r.y));
    bits.forEach(p => rect(p.c, p.x - 2, p.y - 2, 4, 4));
    if (!boomTill) {
      put(HERO, hero.x, hero.y); if (shield || time < safeTill) put(SHIELD[shield], hero.x, hero.y - 6);
      rect("#ced4da", hero.x - 4, hero.y - 33, 8, 12); rect(time < tripleTill ? "#ffd43b" : "#ff6b6b", hero.x - 4, hero.y - 37, 8, 4); // the blaster, in the middle so whatever is above can be hit
    }
    if (state === "ready") return;
    const say = (t, c, px, X, Y, align) => { ctx.fillStyle = c; ctx.font = "800 " + px + "px Inter,sans-serif"; ctx.textBaseline = "top"; ctx.textAlign = align; ctx.fillText(t, X, Y); };
    say(String(score), "#fff", 20, 16, top, "left");
    if (best) say(score > best ? "New best!" : "Best " + best, score > best ? "#ffd43b" : "#c5d0e6", 13, 16, top + 24, "left");
    if (cheer && time < cheer.till) say(cheer.text, "#ffd43b", 40, W / 2, H * .28, "center");
  }
  function frame(now) {
    if (state !== "playing") return;
    if (document.querySelector(".modal:not(.game), .blast")) return pause(); // a reminder or a level-up came in: it goes first
    raf = requestAnimationFrame(frame);
    if (now - last < 12) return; // at most about 60 pictures a second, also on faster screens
    const dt = Math.min(.034, (now - last) / 1000); last = now;
    step(dt); if (state === "playing") draw();
  }

  function panel(title, text, buttons) {
    box.querySelector(".gpanel")?.remove();
    if (!title) return;
    const p = el("div", "", "gpanel"); p.append(el("h2", title)); if (text) p.append(el("p", text));
    const quiet = el("div", "", "gquiet"); // the text-only choices share one row
    buttons.forEach(([label, cls, fn]) => { const b = el("button", label, cls); b.onclick = fn; (cls === "link" ? quiet : p).append(b); });
    p.append(quiet); box.append(p); box.append(x); // the × stays on top
  }
  const back = ["Back to tasks", "link", () => close()];
  function run() { state = "playing"; panel(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  function play() { m.classList.add("on"); size(); reset(); run(); }
  function pause() { if (state !== "playing") return; state = "paused"; keys.l = keys.r = false; panel("Paused", "Your score so far: " + score, [["Keep playing", "ok", run], back]); }
  function over() {
    state = "over"; endedAt = Date.now(); draw();
    const away = best - score, close = away >= 0 && away <= Math.max(3, best * .1);
    panel(away < 0 ? "New best!" : close ? "So close!" : "Game over", "Score: " + score + (away < 0 ? "" : !away ? "\nThe same as your best!" : close ? "\nOnly " + away + " away from your best!" : "\nBest: " + best), [["Play again", "ok", play], back]);
    if (away < 0) { best = score; try { localStorage.setItem(BEST, best); } catch {} }
  }
  function close(notToday) {
    state = "closed"; cancelAnimationFrame(raf); m.remove();
    removeEventListener("keydown", onKey, true); removeEventListener("keyup", onKey, true); removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onHide);
    onClose(!!notToday);
  }

  const onHide = () => { if (document.hidden) pause(); };
  const onResize = () => { size(); if (state !== "playing") draw(); };
  function onKey(e) {
    if (document.querySelector(".modal:not(.game)") || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, down = e.type === "keydown", side = k === "ArrowLeft" || k === "a" ? "l" : k === "ArrowRight" || k === "d" ? "r" : null;
    if (state === "playing" && (k.length === 1 || k.startsWith("Arrow"))) { if (side) keys[side] = down; else if (k === " " && down && !e.repeat) blast(); e.preventDefault(); return e.stopPropagation(); } // nothing typed or scrolled behind the game
    if (!down) return;
    if (k === "Escape") { e.stopPropagation(); return state === "playing" ? pause() : close(); }
    if (k === " " || k === "Enter") {
      if (state !== "playing" && m.contains(document.activeElement) && document.activeElement.tagName === "BUTTON") return; // a button was picked with Tab
      e.preventDefault(); e.stopPropagation();
      if (state === "ready") play(); else if (state === "paused") run(); else if (state === "over" && Date.now() - endedAt > 600) play();
    } else if (state === "ready" && k.length === 1) close(); // someone started typing: back to work, and the letter goes where they were typing
  }
  const aim = e => { if (state === "playing" && e.isPrimary) want = e.clientX - cv.getBoundingClientRect().left; }; // a second finger only fires
  cv.addEventListener("pointermove", aim); cv.addEventListener("pointerdown", e => { aim(e); blast(); });
  m.addEventListener("click", e => { if (e.target === m && state !== "playing") close(); }); // a tap beside the card
  addEventListener("keydown", onKey, true); addEventListener("keyup", onKey, true); addEventListener("resize", onResize); document.addEventListener("visibilitychange", onHide);

  // The waiting picture: a few rocks above an astronaut, standing still.
  size(); reset(); hero.y = H - 40;
  rocks = [[.18, .14, BIG], [.8, .1, SMALL], [.62, .24, SMALL], [.88, .3, BIG]].map(([a, b, s]) => ({ s, x: a * W, y: b * H })); draw();
  panel("Space Break", "", [["Play", "ok", play], back, ...(idle ? [["Not today", "link", () => close(true)]] : [])]);
}
