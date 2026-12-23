/* ==========================================================================
   Figure: draws Aziz on the home page in grey dither dots, like the rest of
   the hero plate. Soft patches of light inside the body, an edge that thins
   into fine specks, and one light scan line that passes over once when the
   page opens.

   The plain silhouette comes from js/figure-data.js, so the page also
   works when opened as a file. js/plume.js sends a "heat:frame" signal for each
   new frame, so this stops and starts with the plume and "Pause motion".
   ========================================================================== */
(function () {
  "use strict";

  var canvas = document.querySelector("canvas[data-burst]"), shape = window.AZIZ_FIGURE;
  if (!canvas || !shape) return;

  // ---- Settings you can change ---------------------------------------------
  var LOOSE = 0;           // how many loose pixels
  var REACH = 78;         // how far they fly, in dots
  var SPEED = 0.07;       // how fast they fly
  var PATCHES = 0.5;      // how patchy the heat is (0 = even)
  var GAPS = 0.34;        // brightness between the dots (0 = black, 1 = no dither)
  var DUST = 0.22;        // how much dust hangs around the edge (0 = none)
  var SPREAD = 2.5;       // how far the dust reaches, in dots
  var BREAK = 0;          // how much of the right side breaks up (0 = none)
  var RAMP = ["#2b2833", "#3a3742", "#4c4855", "#5f5a68", "#736e7c", "#8a8593", "#a29dab", "#bdb8c5"];
  var SCAN = [238, 234, 242]; // the scan line colour
  var SCAN_TIME = 1.8;         // seconds it takes to pass over
  var CARRY = 150;             // how far the wind carries him as you scroll away, in dots
  // --------------------------------------------------------------------------

  var SIZE = canvas.width / 2, AHEAD = CARRY + 40, ABOVE = 50;   // extra room for the dust, in dots
  canvas.width = (SIZE + AHEAD) * 2; canvas.height = (SIZE + ABOVE) * 2;
  canvas.style.cssText = "position:absolute;inset:auto auto 0 0;max-width:none;width:" + (SIZE + AHEAD) / SIZE * 100 + "%;height:" + (SIZE + ABOVE) / SIZE * 100 + "%";
  var ctx = canvas.getContext("2d"), W = canvas.width / 2, H = canvas.height / 2;   // one dot = 2 x 2 pixels, one speck of dust = 1 pixel
  var fw = shape.width, fh = shape.height, left = Math.round(SIZE * 0.36 - fw / 2), top = H - fh;
  var raw = window.atob(shape.data);
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (n) { return (n + 0.5) / 16; });
  // Blend the ramp into many small steps, so colours flow into each other.
  var STEPS = 48, stops = RAMP.map(function (hex) {
    var n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }), colours = [];
  for (var q = 0; q < STEPS; q++) {
    var place = q / (STEPS - 1) * (stops.length - 1), from = Math.min(stops.length - 2, Math.floor(place)), mix = place - from;
    colours.push(stops[from].map(function (v, ch) { return v + (stops[from + 1][ch] - v) * mix; }));
  }

  var seed = 7;
  function random() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var table = new Float32Array(4096);
  for (var k = 0; k < 4096; k++) table[k] = random();
  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    function at(a, b) { return table[((b & 63) << 6) + (a & 63)]; }
    var t = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx, l = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return t + (l - t) * fy;
  }

  // Loose pixels start on the figure, mostly on the side that breaks up.
  var loose = [];
  while (loose.length < LOOSE) {
    var x = Math.floor(random() * fw), y = Math.floor(random() * fh);
    if (!raw.charCodeAt(y * fw + x)) continue;
    var side = x / fw;
    if (random() > 0.12 + side * side) continue;
    if (y < fh * 0.17 && random() > 0.25) continue;        // go easy on the face
    var angle = (side > 0.42 ? -0.5 : -2.5) + (random() - 0.5) * 1.7;
    loose.push({
      x: x, y: y, dx: Math.cos(angle), dy: Math.sin(angle) * 0.85,
      far: (0.15 + 0.85 * random() * random()) * REACH * (side > 0.42 ? 1 : 0.42),
      start: random(), rate: 0.7 + random() * 0.6, size: random() < 0.3 ? 2 : 1
    });
  }

  function dot(data, x, y, c, shade, alpha) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    for (var s = 0; s < 4; s++) speck(data, x * 2 + (s & 1), y * 2 + (s >> 1), c, shade, alpha);
  }
  function speck(data, x, y, c, shade, alpha) {
    if (x < 0 || y < 0 || x >= W * 2 || y >= H * 2) return;
    var p = (y * W * 2 + x) * 4;
    data[p] = c[0] * shade; data[p + 1] = c[1] * shade; data[p + 2] = c[2] * shade; data[p + 3] = alpha;
  }
  function pick(t, x, y) {
    var level = Math.floor(t * (colours.length - 1) + BAYER[(y & 3) * 4 + (x & 3)]);
    return colours[level < 0 ? 0 : level >= colours.length ? colours.length - 1 : level];
  }

  // How deep each dot lies inside the body: the edge is cool, the middle is hot.
  var depth = new Float32Array(fw * fh);
  function filled(x, y) { return x >= 0 && y >= 0 && x < fw && y < fh && raw.charCodeAt(y * fw + x) > 0; }
  for (var v = 0; v < fh; v++) for (var u = 0; u < fw; u++) {
    if (!filled(u, v)) continue;
    var near = 9;
    for (var j = -9; j <= 9; j++) for (var h = -9; h <= 9; h++) {
      if (!filled(u + h, v + j) && v + j < fh) near = Math.min(near, Math.sqrt(h * h + j * j));
    }
    depth[v * fw + u] = near;
  }

  // Places around the body where dust can hang: how far out, and a fixed chance each.
  var dust = [], OUT = 10;
  for (v = -OUT; v < fh * 0.97; v++) for (u = -OUT; u < fw + OUT; u++) {
    if (filled(u, v)) continue;
    var gap = 99;
    for (j = -OUT; j <= OUT; j++) for (h = -OUT; h <= OUT; h++) {
      if (filled(u + h, v + j)) gap = Math.min(gap, Math.sqrt(h * h + j * j));
    }
    if (gap > OUT) continue;
    var around = 0;                                        // closed-in spots (neck, between the legs) get less
    for (j = -4; j <= 4; j++) for (h = -4; h <= 4; h++) if (filled(u + h, v + j)) around++;
    if (around > 34 && random() < 0.6) continue;
    for (var s = 0; s < 4; s++) dust.push({ x: (left + u) * 2 + (s & 1), y: (top + v) * 2 + (s >> 1), u: u, v: v, gap: gap, chance: random() });
  }

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, born = performance.now();
  function paint(time) {
    var since = (performance.now() - born) / 1000 - 0.4;
    var scanRow = calm || since < 0 || since > SCAN_TIME ? -1 : Math.round(since / SCAN_TIME * fh);
    var blown = window.heroBlown || 0;                      // 0 whole, 1 blown away (js/flow.js)
    var image = ctx.createImageData(W * 2, H * 2), data = image.data, body = new Uint8Array(W * H);
    for (var y = 0; y < fh; y++) {
      for (var x = 0; x < fw; x++) {
        if (!filled(x, y)) continue;
        var px = left + x, py = top + y, d = depth[y * fw + x], grain = BAYER[(py & 3) * 4 + (px & 3)];
        var edge = (x / fw - 0.5) * 2;                      // 0 in the middle, 1 at the right edge
        var n = noise(x * 0.12 + 5, y * 0.09 + time * 0.22);
        if (y > fh * 0.17 && y < fh * 0.93 && edge > 0 && n + edge * BREAK + (grain - 0.5) * 0.16 > 1.02) continue;
        if (blown > 0) {                                     // downstream side and loose patches go first
          var chance = table[(x * 53 + y * 131) & 4095];
          var hangOn = (1 - x / fw) * 0.34 + noise(x * 0.16 + 9, y * 0.12 + 4) * 0.34 + chance * 0.12;
          var gone = (blown - hangOn * 0.8) / 0.36;
          if (gone >= 1) continue;
          if (gone > 0) {
            var away = gone * (0.35 + 0.65 * gone) * CARRY * (0.25 + chance * 0.75);
            var wave = (noise(x * 0.1 + away * 0.05, y * 0.11 + time * 0.4) - 0.5) * 44 * gone - 7 * gone * gone;
            var fx2 = Math.round((px + away) * 2), fy2 = Math.round((py + wave) * 2), bits = gone < 0.25 ? 3 : gone < 0.55 ? 2 : 1;
            for (var f = 0; f < bits; f++) speck(data, fx2 + (f & 1), fy2 + (f >> 1), pick(0.8 - gone * 0.4, px, py), 1, 255 * (1 - gone * gone));
            continue;
          }
        }
        body[py * W + px] = 1;

        var big = noise(x * 0.13 + 20, y * 0.1 - time * 0.1), fine = noise(x * 0.34 + 3, y * 0.3 + time * 0.12);
        var legs = Math.max(0, y / fh - 0.5) * 0.75;
        var heat = 0.1 + 0.78 * (1 - Math.exp(-d / 3.4)) - legs + (big * 0.68 + fine * 0.32 - 0.5) * PATCHES;
        var full = Math.max(0.3, Math.min(0.8, 0.28 + heat * 0.55));      // hotter = more dots
        if (d < 2.3) {                                       // the edge: dots thin out into specks
          for (var q4 = 0; q4 < 4; q4++) {
            var sx = px * 2 + (q4 & 1), sy = py * 2 + (q4 >> 1);
            var keep = table[(sx * 37 + sy * 101) & 4095] + (noise(x * 0.5, y * 0.5 + time * 0.3) - 0.5) * 0.3;
            if (keep < 0.6 + d * 0.15) speck(data, sx, sy, pick(heat + 0.04, px, py), full > grain ? 1.1 : 0.72, 255);
          }
          continue;
        }
        if (scanRow >= 0 && Math.abs(y - scanRow) < 1) { dot(data, px, py, SCAN, 1, 255); continue; }
        dot(data, px, py, pick(heat, px, py), full > grain ? 1 : GAPS, 255);
      }
    }
    for (var m = 0; m < dust.length; m++) {
      var g = dust[m], drift = noise(g.u * 0.22 + 40, g.v * 0.22 + time * 0.35);
      if (g.chance > DUST * Math.exp(-(g.gap - 1) / SPREAD) * (0.35 + drift * 1.1)) continue;
      var cool = 0.36 - g.gap * 0.03 - Math.max(0, g.v / fh - 0.5) * 0.3 + (drift - 0.5) * 0.3;
      speck(data, g.x, g.y, pick(cool, g.x, g.y), 1, 255 * (1 - g.gap / (OUT + 3)) * Math.max(0, 1 - blown * 2.5));
    }
    for (var i = 0; i < loose.length; i++) {
      var o = loose[i], life = (o.start + time * SPEED * o.rate) % 1;
      var go = 1 - (1 - life) * (1 - life);                 // quick at first, then slowing
      var sway = (noise(i * 0.7, time * 0.5) - 0.5) * 9 * life;
      var lx = Math.round(left + o.x + o.dx * o.far * go + sway), ly = Math.round(top + o.y + o.dy * o.far * go - 12 * life * life);
      var size = Math.max(1, Math.round(o.size * (1.15 - life)));
      if (lx >= 0 && ly >= 0 && lx + size < W && ly + size < H && (body[ly * W + lx] || body[(ly + size) * W + lx + size])) continue;   // stay off the figure
      var c = pick(1.04 - life * 1.05, lx, ly);
      if (o.size === 1 && life > 0.3) { speck(data, lx * 2 + (i & 1), ly * 2, c, 1, 255 * (1 - life * life)); continue; }   // turns to dust
      for (var b = 0; b < size; b++) for (var a = 0; a < size; a++) dot(data, lx + a, ly + b, c, 1, 255 * (1 - life * life));
    }
    ctx.putImageData(image, 0, 0);
  }

  document.addEventListener("heat:frame", function (event) { paint(event.detail); });
  paint(40);
})();
