/* ==========================================================================
   Plume: the burning plume at the top of both pages.

   The artwork is a small temperature map. Every cell gets a value from
   0 (cold) to 1 (hot), and the value picks a colour from a ramp, the same
   way a contour plot does. A dither pattern mixes neighbouring colours.
   It is artwork, not simulation output.

   Moving the pointer over the hero adds heat, which spreads out and cools.
   Motion stops when the hero is off screen, when the visitor presses
   "Pause motion", and for visitors who ask for reduced motion.
   ========================================================================== */
(function () {
  "use strict";

  var canvas = document.querySelector("canvas[data-heat]");
  if (!canvas) return;
  var host = canvas.closest(".hero");
  var ctx = canvas.getContext("2d");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var small = window.matchMedia("(max-width: 700px)").matches;

  // ---- Settings you can change ---------------------------------------------
  var FPS = 14;                       // low on purpose: pixel art looks better
  // cell: pixel size on screen. ramp: colours from cold to hot ("" = see-through).
  var SETTINGS = { cell: 3, ramp: ["", "#2a0505", "#6a0a08", "#b01505", "#e8380a", "#ff7a12", "#ffb62e", "#ffe27a", "#fff8dc"] };
  // --------------------------------------------------------------------------

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (n) { return (n + 0.5) / 16; });
  var colours = SETTINGS.ramp.map(function (hex) {
    if (!hex) return [0, 0, 0, 0];
    var n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255, 255];
  });

  // Smooth noise
  var table = new Float32Array(65536), seed = 11;
  for (var k = 0; k < table.length; k++) {
    seed = (seed * 16807) % 2147483647;
    table[k] = seed / 2147483647;
  }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, l = xi & 255, r = (xi + 1) & 255;
    var top = table[a + l] + (table[a + r] - table[a + l]) * fx;
    var low = table[b + l] + (table[b + r] - table[b + l]) * fx;
    return top + (low - top) * fy;
  }
  function cloud(x, y) { return noise(x, y) * 0.62 + noise(x * 2.3 + 9, y * 2.3 + 4) * 0.38; }

  var cols = 0, rows = 0, image = null, heat = null, spare = null, box = null;
  var time = 40, textEnd = 0;

  // ---- The picture: returns the temperature of one cell ---------------------
  // A tall burning plume behind the hills, shaped like a coal jet: narrow at
  // the inlet, hottest in a long core, fading at the top.
  function plume(x, y) {
    var cx = small ? cols * 0.72 : cols / 2 + 84, base = rows - 80, v = (base - y) / (base * 1.02);
    if (v < -0.12) return 0;
    if (v < 0) v = 0;
    var sway = (noise(v * 2.2 - time * 0.35, 3) - 0.5) * 34 * v;
    var width = (small ? 9 : 11) + (small ? 38 : 66) * Math.pow(v, 0.8);
    var u = (x - cx - sway) / width;
    if (u > 2.6 || u < -2.6) return 0;
    var body = Math.exp(-u * u * 1.5) * (1.12 - 0.72 * v);
    var n = cloud(x * 0.055, y * 0.04 + time * 0.95);
    var t = body * 1.12 + (n - 0.56) * (0.5 + v * 0.75) * Math.exp(-u * u * 0.5);
    // Keep the top dark red so the menu and the name stay easy to read.
    var below = (y - textEnd + (n - 0.5) * 44) / 34;
    var most = 0.3 + 0.9 * (below < 0 ? 0 : below > 1 ? 1 : below);
    return t < most ? t : most;
  }

  function build() {
    box = canvas.getBoundingClientRect();
    cols = Math.max(8, Math.ceil(box.width / SETTINGS.cell));
    rows = Math.max(8, Math.ceil(box.height / SETTINGS.cell));
    canvas.width = cols; canvas.height = rows;
    image = ctx.createImageData(cols, rows);
    heat = new Float32Array(cols * rows);
    spare = new Float32Array(cols * rows);
    var words = document.querySelector(small ? ".hero__row, .hero__words" : ".pixel-name") || document.querySelector(".nav");
    if (words) textEnd = (words.getBoundingClientRect().bottom - box.top) / SETTINGS.cell;
    paint();
  }

  // Pointer heat spreads to the neighbours and cools a little every frame.
  function spread() {
    for (var y = 1; y < rows - 1; y++) {
      for (var x = 1; x < cols - 1; x++) {
        var i = y * cols + x;
        spare[i] = (heat[i] * 0.4 + (heat[i - 1] + heat[i + 1] + heat[i - cols] * 0.8 + heat[i + cols] * 1.2) * 0.15) * 0.955;
      }
    }
    var swap = heat; heat = spare; spare = swap;
  }

  function paint() {
    var data = image.data, top = colours.length - 1;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var i = y * cols + x, t = plume(x, y);
        if (heat[i] > 0.01) t = (t > 0 ? t : 0) + heat[i] * 0.8;
        var level = Math.floor(t * top + BAYER[(y & 3) * 4 + (x & 3)] * 0.999);
        var c = colours[level < 0 ? 0 : level > top ? top : level], p = i * 4;
        data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = c[3];
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  var visible = true, paused = calm, last = 0, queued = false;
  function frame(now) {
    queued = false;
    if (!visible || paused || document.hidden) return;
    if (now - last >= 1000 / FPS - 2) {
      last = now; time += 1 / FPS; spread(); paint();
      document.dispatchEvent(new CustomEvent("heat:frame", { detail: time }));
    }
    run();
  }
  function run() { if (!queued) { queued = true; window.requestAnimationFrame(frame); } }

  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    host.addEventListener("pointermove", function (event) {
      if (paused) return;
      var r = canvas.getBoundingClientRect();
      var cx = Math.round((event.clientX - r.left) / SETTINGS.cell), cy = Math.round((event.clientY - r.top) / SETTINGS.cell);
      for (var y = -5; y <= 5; y++) for (var x = -5; x <= 5; x++) {
        var px = cx + x, py = cy + y;
        if (px < 1 || py < 1 || px >= cols - 1 || py >= rows - 1) continue;
        var i = py * cols + px;
        heat[i] = Math.min(1, heat[i] + 0.3 * Math.exp(-(x * x + y * y) / 8));
      }
    });
  }

  // Every "Pause motion" button on the page controls all the moving artwork.
  var buttons = document.querySelectorAll("[data-pause]");
  buttons.forEach(function (button) {
    if (calm) button.hidden = true;
    button.addEventListener("click", function () {
      paused = !paused;
      buttons.forEach(function (b) { b.textContent = paused ? "Play motion" : "Pause motion"; });
      document.dispatchEvent(new CustomEvent("heat:pause", { detail: paused }));
      if (!paused) run();
    });
  });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) run(); }).observe(canvas);
  document.addEventListener("visibilitychange", run);

  var width = 0, height = 0;
  new ResizeObserver(function () {
    var r = canvas.getBoundingClientRect();
    if (Math.abs(r.width - width) < 1 && Math.abs(r.height - height) < 1) return;
    width = r.width; height = r.height;
    small = window.matchMedia("(max-width: 700px)").matches;
    build();
  }).observe(canvas);
  build();
  run();
})();
