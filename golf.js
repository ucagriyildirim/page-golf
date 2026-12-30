/* Page Golf: turns the web page you are on into a mini golf course.
   Text is a wall, pictures are sand, buttons are bumpers, links are holes. */
window.golf = function golf(opts) {
  "use strict";
  if (window.__golf) { window.__golf.quit(); return; }
  opts = opts || {};
  var doc = document, root = doc.documentElement, R = 8, CELL = 6, dpr = Math.min(window.devicePixelRatio || 1, 2);
  var tr = (opts.lang || root.lang || "en").slice(0, 2) === "tr";
  var T = tr ? { hole: "Delik", par: "Par", shots: "Vuruş", quit: "Çık", again: "Yeniden oyna", tip: "Topu geri çek, bırak", total: "Toplam",
      none: "Bu sayfada oynanacak kadar açık link yok.", ace: "Tek vuruş!", under: "Par altı!", even: "Tam par", over: "Girdi" }
    : { hole: "Hole", par: "Par", shots: "Shots", quit: "Quit", again: "Play again", tip: "Pull the ball back, let go", total: "Total",
      none: "This page has no links in the open to play to.", ace: "Hole in one!", under: "Under par!", even: "Par", over: "In" };
  var W, H, walls, sand, holes, hole = 0, ball, state = "aim", shots = 0, card = [], aim = null, trail = [], sink = 0, raf, last = 0, follow = true, tipGone = false, flash = null, dirty = true, lastKey = "";
  var rnd = function (i) { var x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  // ---- Read the page ----
  function shown(el) {
    for (var e = el; e && e !== root; e = e.parentElement) {
      var s = getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || +s.opacity < .05) return false;
      // Menus pinned to the window slide over the course, so they are not part of it.
      if (s.position === "fixed" || s.position === "sticky") return false;
      // Text kept for screen readers only is clipped to nothing: no wall there.
      if (/rect\(/.test(s.clip) && s.position !== "static") return false;
      if (s.overflowX !== "visible" && s.display !== "inline") { var r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return false; }
      if (/^inset\((50|100)%/.test(s.clipPath)) return false;
    }
    return true;
  }
  function survey() {
    W = root.clientWidth; H = Math.max(root.scrollHeight, doc.body.scrollHeight);
    walls = []; sand = []; var links = new Map(), sx = scrollX, sy = scrollY, seen = new Map(), node;
    var visible = function (e) { if (!seen.has(e)) seen.set(e, shown(e)); return seen.get(e); };
    doc.querySelectorAll("img,video,picture>img,svg,canvas,iframe").forEach(function (e) {
      if (e.closest("[data-golf]") || !visible(e)) return; var r = e.getBoundingClientRect();
      if (r.width > 70 && r.height > 50 && r.width * r.height < W * innerHeight * .8) sand.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
    });
    doc.querySelectorAll("button,input:not([type=hidden]),select,textarea,[role=button]").forEach(function (e) {
      if (e.closest("[data-golf]") || !visible(e)) return; var r = e.getBoundingClientRect();
      if (r.width > 12 && r.height > 12 && r.width < W * .8) walls.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height, bump: true });
    });
    // The part of an element that its scrolling or clipping parents leave in view.
    var clips = new Map(), clipOf = function (e) {
      if (!e || e === doc.body || e === root) return null;
      if (clips.has(e)) return clips.get(e);
      var up = clipOf(e.parentElement), s = getComputedStyle(e);
      if (s.display !== "inline" && (s.overflowX !== "visible" || s.overflowY !== "visible")) {
        var b = e.getBoundingClientRect();
        up = up ? { l: Math.max(up.l, b.left), t: Math.max(up.t, b.top), r: Math.min(up.r, b.right), b: Math.min(up.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
      }
      clips.set(e, up); return up;
    };
    var walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), range = doc.createRange();
    while ((node = walk.nextNode())) {
      var p = node.parentElement;
      if (!node.data.trim() || !p || p.closest("[data-golf],script,style,noscript,button,select,textarea,[role=button],svg,iframe") || !visible(p)) continue;
      var a = p.closest("a[href]"), k = clipOf(p), rects; range.selectNodeContents(node); rects = range.getClientRects();
      for (var i = 0; i < rects.length; i++) {
        var q = rects[i]; if (k) q = { left: Math.max(q.left, k.l), top: Math.max(q.top, k.t), right: Math.min(q.right, k.r), bottom: Math.min(q.bottom, k.b) };
        if (k) { q.width = q.right - q.left; q.height = q.bottom - q.top; }
        if (q.width < 4 || q.height < 6 || q.right < 1 || q.left > W - 1) continue;
        var w = { x: q.left + sx - 3, y: q.top + sy, w: q.width + 6, h: q.height, block: p.closest("p,li,h1,h2,h3,h4,td,th,blockquote,pre,dd,dt,figcaption,div") };
        walls.push(w); if (a) { w.a = a; if (!links.has(a)) links.set(a, w); }
      }
    }
    // Close the slits between lines of the same paragraph.
    var by = new Map();
    walls.forEach(function (w) { if (w.block) { if (!by.has(w.block)) by.set(w.block, []); by.get(w.block).push(w); } });
    by.forEach(function (list) {
      list.forEach(function (w) {
        var gap = 1e9; list.forEach(function (o) { var g = o.y - (w.y + w.h); if (o !== w && g > -2 && o.x < w.x + w.w && o.x + o.w > w.x) gap = Math.min(gap, g); });
        if (gap > 0 && gap < R * 2 + 4) w.h += gap;
      });
    });
    return links;
  }
  // Which parts of the page can the ball reach, and how far is it?
  function flood(sx, sy) {
    var cw = Math.ceil(W / CELL), ch = Math.ceil(H / CELL), d = new Int32Array(cw * ch).fill(-1), pad = R + 2, i, x, y;
    var block = function (x0, y0, x1, y1) {
      for (y = Math.max(0, Math.ceil(y0 / CELL)); y <= Math.min(ch - 1, Math.floor(y1 / CELL)); y++)
        for (x = Math.max(0, Math.ceil(x0 / CELL)); x <= Math.min(cw - 1, Math.floor(x1 / CELL)); x++) d[y * cw + x] = -2;
    };
    walls.forEach(function (w) { block(w.x - pad, w.y - pad, w.x + w.w + pad, w.y + w.h + pad); });
    block(0, 0, W, pad); block(0, H - pad, W, H); block(0, 0, pad, H); block(W - pad, 0, W, H);
    var best = -1, bd = 1e18;
    for (i = 0; i < d.length; i++) if (d[i] === -1) { x = (i % cw) * CELL - sx; y = Math.floor(i / cw) * CELL - sy; if (x * x + y * y * 1.5 < bd) { bd = x * x + y * y * 1.5; best = i; } }
    if (best < 0) return null;
    var queue = new Int32Array(d.length), h = 0, t = 0; queue[t++] = best; d[best] = 0;
    while (h < t) {
      i = queue[h++]; x = i % cw;
      [x > 0 ? i - 1 : -1, x < cw - 1 ? i + 1 : -1, i - cw, i + cw].forEach(function (n) { if (n >= 0 && n < d.length && d[n] === -1) { d[n] = d[i] + 1; queue[t++] = n; } });
    }
    return { d: d, cw: cw, ch: ch, x: (best % cw) * CELL, y: Math.floor(best / cw) * CELL, size: t };
  }
  function near(f, w) {
    var m = 1e9, e = R + 2 + CELL, x, y, v;
    for (y = Math.max(0, Math.floor((w.y - e) / CELL)); y <= Math.min(f.ch - 1, Math.ceil((w.y + w.h + e) / CELL)); y++)
      for (x = Math.max(0, Math.floor((w.x - e) / CELL)); x <= Math.min(f.cw - 1, Math.ceil((w.x + w.w + e) / CELL)); x++) { v = f.d[y * f.cw + x]; if (v >= 0 && v < m) m = v; }
    return m === 1e9 ? -1 : m * CELL;
  }
  function plan() {
    var links = survey(), sx = clamp(W * .5, 20, W - 20), sy = scrollY + innerHeight * .42, tries = [[sx, sy], [W * .1, sy], [W * .9, sy], [sx, scrollY + innerHeight * .75]], f = null;
    tries.forEach(function (t) { var g = flood(t[0], t[1]); if (g && (!f || g.size > f.size * 1.5)) f = g; });
    holes = []; if (!f) return false;
    ball = { x: f.x, y: f.y, vx: 0, vy: 0 };
    var used = new Set(), want = [420, 620, 850, 700, 1000];
    for (var n = 0; n < (opts.holes || 5); n++) {
      var pick = null, score = 1e9;
      links.forEach(function (w, a) {
        if (used.has(a) || w.w < 26) return; var d = near(f, w); if (d < 180) return;
        var s = Math.abs(d - want[n % 5]) + rnd(w.x + w.y * 3) * 160; if (s < score) { score = s; pick = { a: a, w: w, d: d }; }
      });
      if (!pick) break;
      used.add(pick.a); pick.par = clamp(2 + Math.floor(pick.d / 700), 2, 6); holes.push(pick);
      f = flood(pick.w.x + pick.w.w / 2, pick.w.y + pick.w.h + 24) || f; pick.tee = { x: f.x, y: f.y };
    }
    return holes.length > 0;
  }

  // ---- Layers over the page ----
  var dark = (function () {
    var e = [doc.body, root], i, m; for (i = 0; i < 2; i++) { m = getComputedStyle(e[i]).backgroundColor.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > .5)) return m[0] * .3 + m[1] * .59 + m[2] * .11 < 90; }
    return false;
  })();
  function layer(css) { var c = doc.createElement("canvas"); c.setAttribute("data-golf", ""); c.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;margin:0;z-index:2147483000;" + css; return c; }
  var turf = layer("pointer-events:none;mix-blend-mode:" + (dark ? "screen" : "multiply")), top = layer("z-index:2147483001;touch-action:none;cursor:grab"), g = turf.getContext("2d"), c = top.getContext("2d");
  var hud = doc.createElement("div"); hud.setAttribute("data-golf", "");
  hud.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483002;";
  var sh = hud.attachShadow({ mode: "open" });
  // Built without innerHTML or <style>, so pages with a strict security policy accept it.
  var css = new CSSStyleSheet();
  css.replaceSync("*{box-sizing:border-box}.b{display:flex;align-items:center;gap:18px;background:#0f3323;color:#f2f8ee;font:600 16px/1 system-ui,sans-serif;padding:9px 9px 9px 20px;border-radius:12px;box-shadow:0 8px 24px rgba(5,30,18,.35);white-space:nowrap}" +
    "button{font:inherit;color:#0f3323;background:#ffd84a;border:0;border-radius:8px;padding:11px 16px;cursor:pointer}button:focus-visible{outline:3px solid #fff}.q{background:#28553f;color:#f2f8ee}span{font-variant-numeric:tabular-nums}@media(max-width:480px){.b{gap:12px;font-size:14px;padding-left:14px}}");
  sh.adoptedStyleSheets = [css];
  var bar = doc.createElement("div"); bar.className = "b"; bar.setAttribute("role", "status"); sh.appendChild(bar);
  function put(tag, text, cls, fn) { var e = doc.createElement(tag); e.textContent = text; if (cls) e.className = cls; if (fn) e.onclick = fn; bar.appendChild(e); }
  function showBar() {
    var sum = 0, par = 0; card.forEach(function (x) { sum += x; }); holes.forEach(function (x) { par += x.par; });
    bar.textContent = "";
    if (state === "end") {
      put("span", T.total + ": " + sum + " (" + T.par + " " + par + ")");
      put("button", T.again, "a", function () { quit(); scrollTo(0, 0); golf(opts); });
    } else {
      put("span", T.hole + " " + (hole + 1) + "/" + holes.length); put("span", T.par + " " + holes[hole].par); put("span", T.shots + " " + shots);
    }
    put("button", T.quit, "q", quit);
  }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    [turf, top].forEach(function (k) { k.width = Math.round(innerWidth * dpr); k.height = Math.round(innerHeight * dpr); }); dirty = true;
  }
  function round(k, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); k.beginPath(); k.roundRect(x, y, w, h, r); }

  function drawTurf() {
    var y0 = scrollY, vw = innerWidth, vh = innerHeight, i, k = "" + y0 + scrollX + hole; if (k === lastKey && !dirty) return; lastKey = k; dirty = false;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = "source-over";
    var A = dark ? "#0d3a22" : "#8fd07c", B = dark ? "#0a301c" : "#82c56f"; g.fillStyle = A; g.fillRect(0, 0, vw, vh); g.fillStyle = B;
    for (i = Math.floor(y0 / 144); i * 144 < y0 + vh; i++) g.fillRect(0, i * 144 - y0, vw, 72);
    var inView = function (w) { return w.y + w.h > y0 - 20 && w.y < y0 + vh + 20; };
    sand.filter(inView).forEach(function (s) {
      var y = s.y - y0; g.fillStyle = dark ? "#4a3d1c" : "#f3dc9c"; round(g, s.x - 5, y - 5, s.w + 10, s.h + 10, 20); g.fill();
      g.fillStyle = dark ? "#5d4e27" : "#dcbf78";
      for (var j = 0, n = Math.min(500, s.w * s.h / 260); j < n; j++) g.fillRect(s.x + rnd(j + s.x) * s.w, y + rnd(j * 7 + 3) * s.h, 1.6, 1.6);
    });
    var solid = walls.filter(function (w) { return inView(w) && w.a !== holes[hole].a; });
    if (!dark) { g.fillStyle = "#4f9446"; solid.forEach(function (w) { round(g, w.x + 1, w.y - y0 + 5, w.w, w.h, 4); g.fill(); }); }
    solid.forEach(function (w) { g.fillStyle = dark ? "#000" : "#fff"; round(g, w.x, w.y - y0, w.w, w.h, 4); g.fill(); });
  }
  function drawHole(t) {
    var h = holes[hole], y0 = scrollY;
    walls.forEach(function (w) {
      if (w.a !== h.a) return; c.save(); round(c, w.x - 3, w.y - y0 - 2, w.w + 6, w.h + 4, 9);
      c.fillStyle = "rgba(9,38,24,.9)"; c.fill(); c.clip(); c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 9; c.beginPath(); c.moveTo(w.x - 6, w.y - y0); c.lineTo(w.x + w.w + 6, w.y - y0); c.stroke(); c.restore();
      c.fillStyle = "#e6f6dc"; var s = getComputedStyle(h.a); c.font = "600 " + Math.min(parseFloat(s.fontSize), 22) + "px " + s.fontFamily; c.textBaseline = "middle";
      if (w === h.w) c.fillText(h.a.textContent.trim().replace(/\s+/g, " "), w.x + 3, w.y - y0 + w.h / 2 + 1, w.w - 6);
    });
    var x = h.w.x + h.w.w - 4, y = h.w.y - y0 + 3, k = Math.sin(t * 3) * 2, P = clamp(h.w.y - 2, 30, 54);
    c.strokeStyle = "rgba(10,40,20,.25)"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 26, y + 9); c.stroke();
    c.strokeStyle = "#fff"; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - P); c.stroke(); c.strokeStyle = "#3c4a42"; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = "#e5352b"; c.beginPath(); c.moveTo(x + 1, y - P); c.quadraticCurveTo(x + 14, y - P + k, x + 32, y - P + 10 + k); c.quadraticCurveTo(x + 14, y - P + 16 - k, x + 1, y - P + 20); c.fill();
    c.fillStyle = "#fff"; c.font = "700 12px system-ui,sans-serif"; c.textBaseline = "middle"; c.fillText(hole + 1, x + 6, y - P + 10 + k * .5);
    // Point the way when the flag is out of sight.
    var hy = h.w.y - y0, up = hy < -10; if (up || hy > innerHeight + 10) {
      var ax = clamp(x, 40, innerWidth - 40), ay = up ? 34 : innerHeight - 96, d = up ? -1 : 1; ay += Math.sin(t * 5) * 4;
      c.fillStyle = "#e5352b"; c.beginPath(); c.arc(ax, ay, 19, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(ax - 7, ay - 3 * d); c.lineTo(ax, ay + 5 * d); c.lineTo(ax + 7, ay - 3 * d); c.stroke();
    }
  }
  function draw(t) {
    drawTurf(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); if (state !== "end") drawHole(t);
    var x = ball.x, y = ball.y - scrollY, i, s = 1 - sink;
    for (i = 0; i < trail.length; i++) { c.fillStyle = "rgba(255,255,255," + (i / trail.length * .4) + ")"; c.beginPath(); c.arc(trail[i].x, trail[i].y - scrollY, R * .7 * i / trail.length, 0, 7); c.fill(); }
    if (state === "aim") {
      if (aim && aim.p > .03) {
        var L = 40 + aim.p * 230; for (i = 1; i <= 12; i++) { c.fillStyle = "rgba(255,255,255," + (1 - i / 14) + ")"; c.strokeStyle = "rgba(15,51,35,.35)"; c.lineWidth = 1; c.beginPath(); c.arc(x + aim.x * (R + L * i / 12), y + aim.y * (R + L * i / 12), 3.4 - i * .13, 0, 7); c.fill(); c.stroke(); }
        c.strokeStyle = "rgba(15,51,35,.25)"; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 24, 0, 7); c.stroke();
        c.strokeStyle = aim.p > .8 ? "#e5352b" : aim.p > .45 ? "#ffb52e" : "#fff"; c.beginPath(); c.arc(x, y, 24, -Math.PI / 2, -Math.PI / 2 + aim.p * Math.PI * 2); c.stroke();
      } else { c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 17 + Math.sin(t * 4) * 3, 0, 7); c.stroke(); }
      if (!tipGone && !aim) label(T.tip, x, y - 42);
    }
    if (s > 0) {
      c.save(); c.translate(x, y); c.fillStyle = "rgba(8,40,20,.35)"; c.beginPath(); c.ellipse(2.5 * s, 4 * s, R * s, R * .85 * s, 0, 0, 7); c.fill(); c.scale(s, s);
      var q = c.createRadialGradient(-3, -3, 1, 0, 0, R); q.addColorStop(0, "#fff"); q.addColorStop(.6, "#f6f6f1"); q.addColorStop(1, "#c3c9c0"); c.fillStyle = q; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
      c.fillStyle = "rgba(90,105,95,.3)"; [[-2, 2], [2, -2], [3, 3], [-4, -1], [0, 0], [1, 5]].forEach(function (d) { c.beginPath(); c.arc(d[0], d[1], .8, 0, 7); c.fill(); }); c.restore();
    }
    if (flash) { var k = (t - flash.t) / 1.5; if (k > 1) flash = null; else { c.globalAlpha = k < .7 ? 1 : (1 - k) / .3; label(flash.s, clamp(flash.x, 90, innerWidth - 90), clamp(flash.y - scrollY - 70 - 14 * Math.min(1, k * 4), 40, innerHeight - 110), 26); c.globalAlpha = 1; } }
  }
  function label(s, x, y, px) {
    px = px || 16; c.font = "700 " + px + "px system-ui,sans-serif"; var w = c.measureText(s).width + px * 1.3, h = px * 1.9; x = clamp(x, w / 2 + 8, innerWidth - w / 2 - 8);
    c.fillStyle = "#0f3323"; round(c, x - w / 2, y - h / 2, w, h, px * .5); c.fill(); c.fillStyle = "#fff"; c.textBaseline = "middle"; c.textAlign = "center"; c.fillText(s, x, y + 1); c.textAlign = "left";
  }

  // ---- Play ----
  function move(dt, t) {
    var v = Math.hypot(ball.vx, ball.vy), n = Math.max(1, Math.ceil(v * dt / 3)), i, j, w, h = holes[hole]; dt /= n;
    for (i = 0; i < n; i++) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx) * .75; } if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx) * .75; }
      if (ball.y < R) { ball.y = R; ball.vy = Math.abs(ball.vy) * .75; } if (ball.y > H - R) { ball.y = H - R; ball.vy = -Math.abs(ball.vy) * .75; }
      for (j = 0; j < walls.length; j++) {
        w = walls[j]; if (ball.y + R < w.y || ball.y - R > w.y + w.h || ball.x + R < w.x || ball.x - R > w.x + w.w) continue;
        var px = clamp(ball.x, w.x, w.x + w.w), py = clamp(ball.y, w.y, w.y + w.h), dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy);
        if (d >= R) continue; v = Math.hypot(ball.vx, ball.vy);
        if (w.a === h.a && v < 950) { state = "sink"; sink = 0; ball.tx = clamp(ball.x, w.x + 8, w.x + w.w - 8); ball.ty = w.y + w.h / 2; return; }
        if (d < .001) { var e = [ball.x - w.x, w.x + w.w - ball.x, ball.y - w.y, w.y + w.h - ball.y], m = e.indexOf(Math.min.apply(0, e)); dx = [-1, 1, 0, 0][m]; dy = [0, 0, -1, 1][m]; ball.x += dx * (e[m] + R); ball.y += dy * (e[m] + R); }
        else { dx /= d; dy /= d; ball.x = px + dx * (R + .01); ball.y = py + dy * (R + .01); }
        var into = ball.vx * dx + ball.vy * dy; if (into < 0) { var b = w.bump ? 2.1 : 1.72; ball.vx -= b * into * dx; ball.vy -= b * into * dy; }
      }
      v = Math.hypot(ball.vx, ball.vy); var slow = sand.some(function (s) { return ball.x > s.x && ball.x < s.x + s.w && ball.y > s.y && ball.y < s.y + s.h; });
      var nv = Math.max(0, v - (v * (slow ? 3.6 : 1.05) + (slow ? 130 : 75)) * dt); if (v > 0) { ball.vx *= nv / v; ball.vy *= nv / v; }
    }
    if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = ball.vy = 0; state = "aim"; }
  }
  function step(dt, t) {
    if (state === "roll") { move(dt, t); trail.push({ x: ball.x, y: ball.y }); if (trail.length > 14) trail.shift(); }
    else if (trail.length) trail.shift();
    if (state === "sink") {
      ball.x += (ball.tx - ball.x) * Math.min(1, dt * 14); ball.y += (ball.ty - ball.y) * Math.min(1, dt * 14); sink = Math.min(1, sink + dt * 2.6);
      if (sink >= 1) {
        var h = holes[hole]; card.push(shots); flash = { s: shots === 1 ? T.ace : shots < h.par ? T.under : shots === h.par ? T.even : T.over + ": " + shots, x: h.w.x + h.w.w / 2, y: h.w.y, t: t };
        state = "wait"; setTimeout(function () {
          if (!window.__golf) return; if (hole + 1 < holes.length) { ball = { x: h.tee.x, y: h.tee.y, vx: 0, vy: 0 }; hole++; shots = 0; sink = 0; state = "aim"; follow = true; } else state = "end"; dirty = true; showBar();
        }, 1100);
      }
    }
    if (follow || state === "roll") {
      var h2 = holes[hole], y = ball.y, want; if (state === "aim") y = Math.abs(h2.w.y - ball.y) < innerHeight * .75 ? (h2.w.y + ball.y) / 2 : ball.y + clamp(h2.w.y - ball.y, -1, 1) * innerHeight * .28;
      want = clamp(y - innerHeight * .46, 0, H - innerHeight); var d = want - scrollY; if (Math.abs(d) > 1) scrollTo({ left: 0, top: scrollY + d * Math.min(1, dt * 5) + (d > 0 ? .5 : -.5), behavior: "instant" });
    }
  }
  function shoot(dx, dy, p) { ball.vx = dx * p * 1500; ball.vy = dy * p * 1500; shots++; tipGone = true; state = "roll"; follow = true; showBar(); }
  function pull(e) { var x = grab.x - e.clientX, y = grab.y - e.clientY, d = Math.hypot(x, y); aim = d < 6 ? null : { x: x / d, y: y / d, p: Math.pow(Math.min(1, d / 170), 1.25) }; }
  var grab = null;
  top.addEventListener("pointerdown", function (e) { if (state !== "aim") return; grab = { x: e.clientX, y: e.clientY }; top.setPointerCapture(e.pointerId); top.style.cursor = "grabbing"; follow = false; });
  top.addEventListener("pointermove", function (e) { if (grab) pull(e); });
  top.addEventListener("pointerup", function (e) { if (!grab) return; pull(e); grab = null; top.style.cursor = "grab"; if (aim && aim.p > .03) shoot(aim.x, aim.y, aim.p); aim = null; });
  top.addEventListener("pointercancel", function () { grab = aim = null; });
  function wheel() { follow = false; } function key(e) { if (e.key === "Escape") quit(); }
  function resize() { size(); if (root.clientWidth !== W) { quit(); golf(opts); } }
  function quit() { cancelAnimationFrame(raf); [turf, top, hud].forEach(function (e) { e.remove(); }); removeEventListener("wheel", wheel); removeEventListener("keydown", key); removeEventListener("resize", resize); window.__golf = null; if (opts.onquit) opts.onquit(); }

  if (!plan()) { alert(T.none); return; }
  function loop(ms) { var t = ms / 1000, dt = clamp(t - last, 0, .033); last = t; step(dt, t); if (window.__golf) { draw(t); raf = requestAnimationFrame(loop); } }
  root.append(turf, top, hud); size(); showBar();
  addEventListener("wheel", wheel, { passive: true }); addEventListener("keydown", key); addEventListener("resize", resize);
  window.__golf = { quit: quit, shoot: shoot, step: step, draw: draw, get: function () { return { ball: ball, state: state, hole: hole, holes: holes, shots: shots, card: card, walls: walls, sand: sand, dark: dark }; } };
  raf = requestAnimationFrame(loop);
};
