/* ==========================================================================
   Flow: the drawing at the back of the hero on both pages.

   A 1-bit engineering plate in grey dither dots. Air streams left to right
   along a dashed ground line. On the home page Aziz stands in the stream:
   the lines crowd and lift over his head, and behind him they break up into
   a turbulent wake that swirls and fades downstream. The lines are brightest
   around the figure and fade toward the edges, so the eye lands on him.
   It is artwork, not simulation output.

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

  var cols = 0, rows = 0, image = null, time = 0;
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
  }

  function paint() {
    var data = image.data, top = greys.length, mid = head + bh * 0.5;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var p = (y * cols + x) * 4, c = null, grain = BAYER[(y & 3) * 4 + (x & 3)];

        if (y === floor) {                                    // ground line, dashed
          if ((x >> 1) % 3 !== 2) c = greys[2];
        } else if (y > floor) {                               // ground hatching
          var g = y - floor;
          if (g < 7 && (x + g) % 7 === 0) c = greys[1];
        } else {
          var dx = (x - bx) / bh, dy = (y - mid) / bh;
          // Lines lift and crowd over the head.
          var over = y < head + bh * 0.1 ? Math.exp(-dx * dx * 5) * Math.exp(-(head - y) / (bh * 0.55)) : 0;
          var lift = over * bh * 0.16;
          // The wake: grows just behind the body, swirls, then fades downstream.
          var warp = 0, broken = 1, wake = 0;
          if (dx > 0) {
            var grow = dx < 0.5 ? dx / 0.5 : 1;
            var band = y > head - bh * 0.15 ? 1 : Math.exp(-(head - bh * 0.15 - y) / (bh * 0.2));
            wake = grow * Math.exp(-dx / 3.2) * band;
            var swirl = (noise(x * 0.035 - time * 0.9, y * 0.05) - 0.5) * 1.5 + Math.sin(dx * 9 - time * 2.2 + y * 0.04) * 0.35;
            warp = wake * swirl * bh * WAKE;
            var cut = noise(x * 0.09 - time * 1.3, y * 0.11 + 7);
            broken = 1 - wake * (cut < 0.42 ? 1 : 0);          // lines tear into streaks
          }
          var s = (y + lift + warp) / sp, line = Math.abs(s - Math.round(s));
          var on = line < 0.13 ? (1 - line / 0.13) * broken : 0;
          if (on > 0) {
            var lane = Math.round(s);
            var pulse = 0.5 + 0.5 * Math.sin(x * 0.1 - time * SPEED * 2 + lane * 1.7);
            var near = Math.exp(-(dx * dx) / 1.6 - (dy * dy) / 0.9);   // bright around the figure
            var focus = Math.max(near, wake * 0.85, over);
            var level = on * (0.22 + 0.78 * focus) * (0.4 + 0.6 * pulse * pulse * pulse);
            if (y < quiet) level *= 0.5;                      // calmer behind the words
            var edge = Math.min(x, cols - x) / (cols * 0.1);
            if (edge < 1) level *= edge;
            var pick = Math.floor(level * top + grain * 0.999) - 1;
            if (pick >= 0) c = greys[pick > top - 1 ? top - 1 : pick];
          }
        }
        if (c) { data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = 255; }
        else data[p + 3] = 0;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  var visible = true, paused = calm, last = 0, queued = false;
  function frame(now) {
    queued = false;
    if (!visible || paused || document.hidden) return;
    if (now - last >= 1000 / FPS - 2) {
      last = now; time += 1 / FPS; paint();
      document.dispatchEvent(new CustomEvent("heat:frame", { detail: time }));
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
      buttons.forEach(function (b) { b.textContent = paused ? "Play motion" : "Pause motion"; });
      document.documentElement.classList.toggle("is-paused", paused);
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
    layout(); paint();
  }).observe(canvas);
  layout(); paint();
  run();
})();
