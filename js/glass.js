/* ==========================================================================
   Liquid glass header.

   The header stays on screen while you scroll. Once the page moves, a glass
   pill fades in behind the links and bends what passes under its rim.

   Plain JavaScript version of the "Liquid Glass" component by Manu Arora
   (ui.aceternity.com), which is made for React. Chrome and Edge bend the
   light; Safari and Firefox show frosted glass instead; visitors who ask for
   less transparency get a solid bar.
   ========================================================================== */
(function () {
  "use strict";

  var nav = document.querySelector(".nav"), glass = document.querySelector(".nav__glass");
  if (!nav || !glass) return;

  // ---- Settings you can change ---------------------------------------------
  var BEVEL = 20;        // width of the rim that bends light, in px
  var SCALE = 46;        // how strongly it bends
  var SPLIT = 10;        // colour split at the rim (0 = none)
  var FROST = 2.6;       // blur inside the glass
  var SHOW_AFTER = 24;   // px scrolled before the glass appears
  // --------------------------------------------------------------------------

  var waiting = false;
  function onScroll() {
    waiting = false;
    nav.classList.toggle("is-stuck", window.scrollY > SHOW_AFTER);
  }
  window.addEventListener("scroll", function () {
    if (!waiting) { waiting = true; window.requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  var agent = navigator.userAgent;
  var safari = /Safari/.test(agent) && !/Chrome|Chromium|Edg|OPR/.test(agent);
  var bends = window.CSS && CSS.supports("backdrop-filter", "url(#x)") && !safari && !/Firefox/.test(agent);
  if (!bends || window.matchMedia("(prefers-reduced-transparency: reduce)").matches) return;   // css/style.css has the plain versions

  // Distance to the edge of a rounded box; below 0 is inside.
  function distance(x, y, halfW, halfH, r) {
    var qx = Math.abs(x) - halfW + r, qy = Math.abs(y) - halfH + r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
  }
  // How much a domed glass edge bends light (Snell's law). 0 = rim, 1 = centre.
  function bend(depth) {
    var u = 1 - Math.min(1, Math.max(0, depth)), under = Math.pow(1 - Math.pow(u, 4), 0.75);
    if (under < 1e-6) return 0;
    var angle = Math.atan(Math.min(Math.pow(u, 3) / under, 8));
    return Math.sin(angle - Math.asin(Math.sin(angle) / 1.5));
  }

  // A picture whose red and green say how far to shift each pixel (grey = none).
  function lens(w, h) {
    var r = Math.min(w, h) / 2, bevel = Math.min(BEVEL, r), steps = Math.ceil(bevel), sum = [0];
    for (var d = 1; d <= steps; d++) sum[d] = sum[d - 1] + bend(d / steps);
    var field = new Float32Array(w * h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var deep = Math.min(steps, -distance(x - w / 2 + 0.5, y - h / 2 + 0.5, w / 2, h / 2, r));
      if (deep <= 0) continue;
      var low = Math.floor(deep), high = Math.min(steps, low + 1);
      field[y * w + x] = sum[low] + (sum[high] - sum[low]) * (deep - low);
    }
    var canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    canvas.width = w; canvas.height = h;
    var image = ctx.createImageData(w, h);
    function shift(v) { return 128 + Math.max(-1, Math.min(1, v * 1.35)) * 127; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var x0 = Math.max(0, x - 1), x1 = Math.min(w - 1, x + 1), y0 = Math.max(0, y - 1), y1 = Math.min(h - 1, y + 1), p = (y * w + x) * 4;
      image.data[p] = shift((field[y * w + x1] - field[y * w + x0]) / (x1 - x0 || 1));
      image.data[p + 1] = shift((field[y1 * w + x] - field[y0 * w + x]) / (y1 - y0 || 1));
      image.data[p + 2] = 128; image.data[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }

  var holder = document.createElement("div"), count = 0;
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
  document.body.appendChild(holder);

  function pass(scale, name, row) {
    return '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + scale + '" xChannelSelector="R" yChannelSelector="G" result="' + name + 'd"/>' +
      '<feColorMatrix in="' + name + 'd" values="' + [0, 1, 2].map(function (i) {
        return [0, 1, 2, 3, 4].map(function (j) { return i === row && j === row ? 1 : 0; }).join(" ");
      }).join(" ") + ' 0 0 0 1 0" result="' + name + '"/>';
  }

  function build() {
    var w = Math.round(glass.offsetWidth), h = Math.round(glass.offsetHeight);
    if (w < 2 || h < 2) return;
    var map = lens(w, h), id = "glass-" + (++count), probe = new Image();   // new id each time: browsers cache filters by id
    probe.onload = function () {
      if (id !== "glass-" + count) return;
      holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg"><filter id="' + id + '" color-interpolation-filters="sRGB" x="-10%" y="-100%" width="120%" height="300%">' +
        '<feImage href="' + map + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="map"/>' +
        pass(SCALE + SPLIT, "r", 0) + pass(SCALE, "g", 1) + pass(SCALE - SPLIT, "b", 2) +
        '<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen" result="rgb"/>' +
        '<feGaussianBlur in="rgb" stdDeviation="' + FROST + '"/></filter></svg>';
      glass.style.backdropFilter = "url(#" + id + ") saturate(1.5) brightness(.72)";
    };
    probe.src = map;
  }

  var timer = 0;
  new ResizeObserver(function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(build, 120);
  }).observe(glass);
})();
