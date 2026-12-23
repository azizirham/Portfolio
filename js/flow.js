/* ==========================================================================
   Flow: the drawing at the back of the hero on both pages.

   A 1-bit engineering plate in grey dither dots. Air streams left to right
   along a dashed ground line. On the home page Aziz stands in the stream:
   the lines crowd and lift over his head, and behind him they break up into
   a turbulent wake that swirls and fades downstream. The lines are brightest
   around the figure and fade toward the edges, so the eye lands on him.
   It is artwork, not simulation output.

   It answers the visitor. The pointer is a second obstacle: streamlines part
   around it (the textbook flow past a cylinder) and it trails a small wake.
   A click or tap sends one gust downstream. Scrolling away strengthens the
   wind and carries the figure off as dust; scrolling back restores him.

   The picture stops when the hero is off screen, when the visitor presses
   "Pause motion", and for visitors who ask for reduced motion (who see one
   still frame). Each frame sends "heat:frame", which js/figure.js follows.
   ========================================================================== */
(function () {
  "use strict";

  var canvas = document.querySelector("canvas[data-heat]");
  if (!canvas) return;
  var host = canvas.closest(".hero");
  var ctx = canvas.getContext("2d");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Settings you can change ---------------------------------------------
  var FPS = 14;          // low on purpose: dither looks better
  var CELL = 3;          // pixel size on screen
  var GREYS = ["#24212b", "#3a3643", "#585361", "#8d8896", "#bcb7c4"];   // dim to bright
  var SPACING = 0.075;   // streamline spacing, as a share of the figure's height
  var SPEED = 1.6;       // how fast the pulses run along the streamlines
  var WAKE = 0.2;        // how wild the wake is, as a share of the figure's height
  var LIVELY = 28;       // frames per second while the visitor moves, clicks or scrolls
  var REACH = 30;        // size of the obstacle under the pointer, in px (0 = off)
  var GUST = 620;        // how fast a gust travels, in px per second
  var WIND = 2.2;        // how much stronger the wind gets as you scroll away
  var GONE = 0.55;       // the figure has blown away after this share of the hero
  var GRAINS = 420;      // grains of dust he leaves in the stream
  // --------------------------------------------------------------------------

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (n) { return (n + 0.5) / 16; });
  var greys = GREYS.map(function (hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });

  var table = new Float32Array(65536), seed = 11;
  for (var k = 0; k < table.length; k++) { seed = (seed * 16807) % 2147483647; table[k] = seed / 2147483647; }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, l = xi & 255, r = (xi + 1) & 255;
    var top = table[a + l] + (table[a + r] - table[a + l]) * fx, low = table[b + l] + (table[b + r] - table[b + l]) * fx;
    return top + (low - top) * fy;
  }

  var cols = 0, rows = 0, image = null, time = 0, lens = null, mute = null;
  var floor = 0, quiet = 0, bx = -1e6, head = 0, bh = 60, sp = 6;

  // Where an element sits inside the hero, from layout alone: the page entrance moves
  // the figure and the words for a moment, and the drawing must not follow that.
  function place(el) {
    var x = 0, y = 0, e = el;
    while (e && e !== host) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return { left: x, top: y, width: el.offsetWidth, height: el.offsetHeight, bottom: y + el.offsetHeight };
  }

  function layout() {
    var box = canvas.getBoundingClientRect();
    cols = Math.max(8, Math.ceil(box.width / CELL));
    rows = Math.max(8, Math.ceil(box.height / CELL));
    canvas.width = cols; canvas.height = rows;
    image = ctx.createImageData(cols, rows);
    // The figure: js/figure.js draws the body centred at 36% of its canvas,
    // 280 of 440 px tall, standing on the canvas bottom.
    var fig = host.querySelector(".hero__burst");
    if (fig) {
      var f = place(fig);
      floor = Math.round(f.bottom / CELL);
      bx = (f.left + f.width * 0.361) / CELL;
      bh = f.height * 0.636 / CELL;
    } else {
      floor = Math.round(rows * 0.8);
      bx = -1e6; bh = rows * 0.3;
    }
    head = floor - bh;
    sp = Math.max(5, bh * SPACING);
    var words = host.querySelector(".hero__row, .hero__words");
    quiet = words ? place(words).bottom / CELL : 0;
    // The parts of the picture that depend on the column alone, worked out once.
    lens = { over: new Float32Array(cols), wake: new Float32Array(cols), near: new Float32Array(cols), edge: new Float32Array(cols) };
    for (var x = 0; x < cols; x++) {
      var dx = (x - bx) / bh;
      lens.over[x] = Math.exp(-dx * dx * 5);
      lens.wake[x] = dx > 0 ? Math.min(1, dx / 0.5) * Math.exp(-dx / 3.2) : 0;
      lens.near[x] = Math.exp(-(dx * dx) / 1.6);
      lens.edge[x] = Math.min(1, Math.min(x, cols - x) / (cols * 0.1));
    }
    hush();
  }

  // How much of the drawing shows at each cell: nothing behind the words and buttons,
  // fading back in around them, so no line ever runs through the text.
  function hush() {
    mute = new Float32Array(cols * rows).fill(1);
    var FADE = 9, boxes = [].map.call(host.querySelectorAll(".hero__row p, .hero__words h1, .hero__words .lead, .btn"), function (el) {
      var r = place(el), ink = document.createRange();
      ink.selectNodeContents(el);
      if (!el.matches(".btn")) r.width = Math.min(r.width, ink.getBoundingClientRect().width);   // the words, not their column
      return { l: r.left / CELL - 3, r: (r.left + r.width) / CELL + 3, t: r.top / CELL - 2, b: r.bottom / CELL + 2 };
    });
    for (var y = 0; y < rows; y++) {
      var calmer = quiet ? 0.5 + 0.5 * Math.max(0, Math.min(1, (y - quiet) / 14)) : 1;   // softer behind the name
      for (var x = 0; x < cols; x++) {
        var m = Math.min(calmer, Math.max(0, (y * CELL - 56) / (FADE * CELL)));              // clear behind the header links
        for (var i = 0; i < boxes.length; i++) {
          var b = boxes[i], ax = Math.max(b.l - x, 0, x - b.r), ay = Math.max(b.t - y, 0, y - b.b);
          m = Math.min(m, Math.sqrt(ax * ax + ay * ay) / FADE);
        }
        mute[y * cols + x] = m;
      }
    }
  }

  // What the visitor is doing. px, py: the obstacle (in cells); hold: how present it is.
  var air = 0, blown = 0, aim = 0, px = 0, py = 0, tx = 0, ty = 0, hold = 0, want = 0, gusts = [];
  window.heroBlown = 0;                                      // js/figure.js reads this

  var grains = [];
  for (k = 0; k < GRAINS; k++) grains.push({ x: table[k * 5 + 1] - 0.5, y: table[k * 5 + 2], far: table[k * 5 + 3], start: table[k * 5 + 4], sway: table[k * 5 + 5] });

  function paint() {
    var data = image.data, top = greys.length, mid = head + bh * 0.5;
    var R = REACH / CELL * hold, R2 = R * R, reach = R * 7, tail = R * 16, held = R > 0.6;
    var here = 1 - blown, blow = 1 + blown * 0.7, width = 34;
    for (var y = 0; y < rows; y++) {
      var oy = y - py, nearRow = held && Math.abs(oy) < reach;
      var dy = (y - mid) / bh, nearY = Math.exp(-(dy * dy) / 0.9);
      var overY = y < head + bh * 0.1 ? Math.exp(-(head - y) / (bh * 0.55)) * here : 0;
      var band = y > head - bh * 0.15 ? 1 : Math.exp(-(head - bh * 0.15 - y) / (bh * 0.2));
      for (var x = 0; x < cols; x++) {
        var p = (y * cols + x) * 4, c = null, grain = BAYER[(y & 3) * 4 + (x & 3)];

        if (y === floor) {                                    // ground line, dashed
          if ((x >> 1) % 3 !== 2) c = greys[2];
        } else if (y > floor) {                               // ground hatching
          var g = y - floor;
          if (g < 7 && (x + g) % 7 === 0) c = greys[1];
        } else {
          // Lines lift and crowd over the head.
          var over = overY * lens.over[x], lift = over * bh * 0.16;
          // The wake: grows just behind the body, swirls, then fades downstream.
          var warp = 0, wake = lens.wake[x] * band;
          if (wake > 0.015) {
            var swirl = (noise(x * 0.035 - air * 0.9, y * 0.05) - 0.5) * 1.5 + Math.sin((x - bx) / bh * 9 - air * 2.2 + y * 0.04) * 0.35;
            warp = wake * swirl * bh * WAKE * blow;
          }
          // The pointer: flow past a cylinder, then a short wake.
          var shine = 0;
          if (nearRow) {
            var ox = x - px, r2 = ox * ox + oy * oy;
            if (r2 < R2) { data[p + 3] = 0; continue; }       // the obstacle itself stays empty
            if (ox > -reach && ox < tail) {
              warp -= R2 * oy / r2;
              if (r2 < R2 * 28) shine = Math.exp(-(r2 - R2) / (R2 * 7));
              if (ox > 0 && oy * oy < R2 * 9) {
                var trail = Math.exp(-ox / (R * 6) - oy * oy / (R2 * 2.2)) * Math.min(1, ox / R2 * R) * hold;
                warp += trail * R * 0.9 * (Math.sin(ox * 0.16 - air * 5) + (noise(x * 0.09 - air * 1.6, y * 0.12 + 31) - 0.5) * 1.6);
                if (trail > shine) shine = trail;
              }
            }
          }
          for (var g1 = 0; g1 < gusts.length; g1++) {          // gusts passing through
            var gu = gusts[g1], gx = (x - gu.x) / width;
            if (gx > 1.5 || gx < -3) continue;
            var gy = (y - gu.y) / (bh * 0.42), push = Math.exp(-(gx > 0 ? gx * gx * 5 : gx * gx * 0.7) - gy * gy) * gu.power;
            warp += push * Math.sin(x * 0.13 - gu.x * 0.05 + y * 0.06) * sp * 1.1;
            if (push > shine) shine = push;
          }
          var s = (y + lift + warp) / sp, line = Math.abs(s - Math.round(s));
          if (line < 0.13) {
            var on = 1 - line / 0.13;
            if (wake > 0.015 && noise(x * 0.09 - air * 1.3, y * 0.11 + 7) < 0.42) on *= 1 - wake;   // lines tear into streaks
            var lane = Math.round(s);
            var pulse = 0.5 + 0.5 * Math.sin(x * 0.1 - air * SPEED * 2 + lane * 1.7);
            var near = lens.near[x] * nearY;                  // bright around the figure
            var focus = Math.max(near * (0.45 + 0.55 * here), wake * 0.85, over, shine * 0.9, blown * 0.55);
            var level = on * (0.22 + 0.78 * focus) * (0.4 + 0.6 * pulse * pulse * pulse);
            level *= lens.edge[x] * mute[y * cols + x];       // calmer behind the words
            var pick = Math.floor(level * top + grain * 0.999) - 1;
            if (pick >= 0) c = greys[pick > top - 1 ? top - 1 : pick];
          }
        }
        if (c) { data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = 255; }
        else data[p + 3] = 0;
      }
    }
    if (blown > 0 && bx > 0) scatter(data);
    ctx.putImageData(image, 0, 0);
  }

  // Dust from the figure, carried downstream. Where each grain sits depends only on
  // how far you have scrolled (plus a slow drift), so scrolling back gathers it again.
  function scatter(data) {
    for (var i = 0, many = grains.length * Math.min(1, cols / 320); i < many; i++) {   // fewer on small screens
      var g = grains[i], life = (blown * 1.5 - g.start * 0.5);
      if (life <= 0 || life >= 1) continue;
      var x = Math.round(bx + g.x * bh * 0.24 + life * (0.5 + g.far * 2.6) * bh);
      var y = Math.round(head + g.y * bh * 0.94 + (noise(x * 0.03 - air * 0.5, i * 0.37) - 0.5) * bh * 0.5 * life - life * bh * 0.08);
      if (x < 0 || x >= cols || y < 0 || y >= floor || mute[y * cols + x] < g.sway * 0.9 + 0.1) continue;
      var c = greys[Math.max(1, Math.round((1 - life) * 3 + g.sway))], p = (y * cols + x) * 4;
      data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = 255;
    }
  }

  var visible = true, paused = calm, last = 0, told = 0, queued = false;
  function frame(now) {
    queued = false;
    if (!visible || paused || document.hidden) return;
    var lively = hold > 0.02 || want || gusts.length || Math.abs(aim - blown) > 0.002;
    var gap = now - last;
    if (gap >= 1000 / (lively ? LIVELY : FPS) - 2) {
      last = now;
      var dt = Math.min(0.1, gap / 1000), wasBlown = blown;
      time += dt;
      air += dt * (1 + blown * WIND);
      blown += (aim - blown) * (1 - Math.exp(-dt * 12));
      if (Math.abs(aim - blown) < 0.002) blown = aim;
      hold += (want - hold) * (1 - Math.exp(-dt * (want ? 6 : 3)));
      if (!want && hold < 0.02) hold = 0;
      var follow = 1 - Math.exp(-dt * 9);
      px += (tx - px) * follow; py += (ty - py) * follow;
      for (var i = gusts.length - 1; i >= 0; i--) {
        var g = gusts[i];
        g.age += dt; g.x += GUST / CELL * dt;
        g.power = Math.min(1, g.age * 6) * Math.max(0, 1 - g.age / 2.6);
        if (g.power <= 0 || g.x > cols + 110) gusts.splice(i, 1);
      }
      window.heroBlown = blown;
      paint();
      if (now - told >= 1000 / FPS - 2 || blown !== wasBlown) {   // the figure keeps its own slower beat
        told = now;
        document.dispatchEvent(new CustomEvent("heat:frame", { detail: time }));
      }
    }
    run();
  }
  function run() { if (!queued) { queued = true; window.requestAnimationFrame(frame); } }

  // Every "Pause motion" button on the page controls all the moving artwork.
  var buttons = document.querySelectorAll("[data-pause]");
  buttons.forEach(function (button) {
    if (calm) button.hidden = true;
    button.addEventListener("click", function () {
      paused = !paused;
      if (paused) {                                          // rest on the whole picture
        blown = window.heroBlown = hold = 0; gusts = []; paint();
        document.dispatchEvent(new CustomEvent("heat:frame", { detail: time }));
      }
      buttons.forEach(function (b) { b.textContent = paused ? "Play motion" : "Pause motion"; });
      document.documentElement.classList.toggle("is-paused", paused);
      document.dispatchEvent(new CustomEvent("heat:pause", { detail: paused }));
      if (!paused) run();
    });
  });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) run(); }).observe(canvas);
  document.addEventListener("visibilitychange", run);

  // ---- What the visitor does -------------------------------------------------
  if (!calm) {
    var spot = function (e) {
      var box = canvas.getBoundingClientRect();
      tx = (e.clientX - box.left) / CELL;
      ty = Math.min((e.clientY - box.top) / CELL, floor - REACH / CELL - 2);
    };
    host.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch" || !REACH) return;       // a finger is scrolling, not pointing
      spot(e);
      if (hold < 0.05) { px = tx; py = ty; }                 // appear under the pointer, do not fly in
      want = 1;
    }, { passive: true });
    host.addEventListener("pointerleave", function () { want = 0; });
    host.addEventListener("click", function (e) {
      if (paused || e.target.closest("a, button") || !e.clientX) return;
      var box = canvas.getBoundingClientRect();
      if (gusts.length > 2) gusts.shift();
      gusts.push({ x: (e.clientX - box.left) / CELL, y: (e.clientY - box.top) / CELL, age: 0, power: 0 });
    });
    var onScroll = function () { aim = Math.max(0, Math.min(1, (window.scrollY - 30) / (host.offsetHeight * GONE))); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  var width = 0, height = 0;
  new ResizeObserver(function () {
    var r = canvas.getBoundingClientRect();
    if (Math.abs(r.width - width) < 1 && Math.abs(r.height - height) < 1) return;
    width = r.width; height = r.height;
    layout(); paint();
  }).observe(canvas);
  layout(); paint();
  // the words change size when their fonts arrive
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); paint(); });
  run();
})();
