/* ==========================================================================
   Haze: the slow dithered band behind the contact section of both pages.

   The colours run from the near-black of the page into a deep purple. Noise
   travels slowly upward through them, so the edge drifts like warm air and
   soft patches move through the purple below. The purple tones stay close
   together and dark, so the light text stays easy to read.

   Rests when off screen, when "Pause motion" is pressed, and for visitors who
   ask for reduced motion. Without JavaScript the still picture
   a flat purple shows instead.
   ========================================================================== */
(function () {
  "use strict";

  var canvas = document.querySelector("canvas[data-ember]");
  if (!canvas) return;

  // ---- Settings you can change ---------------------------------------------
  var CELL = 4;           // pixel size on screen
  var FPS = 14;
  var SPEED = 0.22;       // how fast the haze rises
  var FLAMES = 290;       // height of the edge in px
  var WILD = 1.0;         // how uneven the edge is (0 = flat gradient)
  var RAMP = ["#0e0c12", "#110e18", "#140f1e", "#171125", "#1b132c", "#1f1533", "#23173a", "#271941", "#2b1b48", "#2f1d4f", "#331f56"];
  // --------------------------------------------------------------------------

  var ctx = canvas.getContext("2d"), cols = 0, rows = 0, image = null, time = 20;
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (n) { return (n + 0.5) / 16; });
  var colours = RAMP.map(function (hex) {
    var n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  });

  var table = new Float32Array(65536), seed = 23;
  for (var k = 0; k < table.length; k++) { seed = (seed * 16807) % 2147483647; table[k] = seed / 2147483647; }
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = (yi & 255) << 8, b = ((yi + 1) & 255) << 8, l = xi & 255, r = (xi + 1) & 255;
    var top = table[a + l] + (table[a + r] - table[a + l]) * fx, low = table[b + l] + (table[b + r] - table[b + l]) * fx;
    return top + (low - top) * fy;
  }

  function paint() {
    var data = image.data, last = colours.length - 1, tall = FLAMES / CELL, rise = time * SPEED;
    for (var y = 0; y < rows; y++) {
      var v = y / tall;
      for (var x = 0; x < cols; x++) {
        // Two sizes of noise; the small one rises faster, which makes tongues
        var n = noise(x * 0.05, y * 0.026 + rise) * 0.6 + noise(x * 0.15 + 7, y * 0.042 + rise * 2.1) * 0.4;
        var t = v * 1.15 - 0.2 + (n - 0.5) * WILD * Math.min(1, v * 2.4);
        var calm = 0.85 + (n - 0.5) * 0.26;                 // the quiet purple further down
        var down = v < 0.75 ? 0 : v > 1.15 ? 1 : (v - 0.75) / 0.4;
        t = t * (1 - down) + (calm < 0.7 ? 0.7 : calm) * down;
        if (t > 1) t = 1;
        var level = Math.floor(t * last + BAYER[(y & 3) * 4 + (x & 3)]);
        var c = colours[level < 0 ? 0 : level > last ? last : level], p = (y * cols + x) * 4;
        data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  function build() {
    cols = Math.max(8, Math.ceil(canvas.clientWidth / CELL));
    rows = Math.max(8, Math.ceil(canvas.clientHeight / CELL));
    canvas.width = cols; canvas.height = rows;
    image = ctx.createImageData(cols, rows);
    paint();
  }

  var paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches, visible = false, before = 0, queued = false;
  function frame(now) {
    queued = false;
    if (paused || !visible || document.hidden) return;
    if (now - before >= 1000 / FPS - 2) { before = now; time += 1 / FPS; paint(); }
    run();
  }
  function run() { if (!queued) { queued = true; window.requestAnimationFrame(frame); } }

  document.addEventListener("heat:pause", function (event) { paused = event.detail; run(); });
  document.addEventListener("visibilitychange", run);
  new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting; run(); }).observe(canvas);
  new ResizeObserver(build).observe(canvas);
  build();
})();
