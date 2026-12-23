/* ==========================================================================
   Scroll: small answers to scrolling, on the home and about pages.

   - A thin line inside the glass header fills as you read down the page.
   - A marker slides under the header link of the section you are in.
   - The name in the hero drifts off slightly faster than the page.
   - The toolkit strip picks up speed with the scroll, runs backwards when
     you scroll up, then settles to its own pace.

   Visitors who ask for reduced motion keep the line and the marker (they
   show where you are) but nothing drifts. "Pause motion" stops the strip and
   the name.
   ========================================================================== */
(function () {
  "use strict";

  // ---- Settings you can change ---------------------------------------------
  var BELONGS = { lpg: "cfd" };   // sections without a link of their own: section id -> link id
  var READING = 0.4;              // a section is current once its top passes this share of the screen
  var DRIFT = 0.14;               // extra speed of the name (0 = moves with the page)
  var PUSH = 2.4;                 // how strongly scrolling drives the toolkit strip
  var MOST = 5;                   // fastest the strip may run, times its normal speed
  // --------------------------------------------------------------------------

  var root = document.documentElement;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var nav = document.querySelector(".nav"), links = document.querySelector(".nav__links");
  var line = document.querySelector(".nav__progress"), mark = document.querySelector(".nav__mark");
  var hero = document.querySelector(".hero"), name = hero && hero.querySelector("h1");
  var end = document.querySelector(".end");

  // ---- Which link belongs to which section ----------------------------------
  var stops = [], byId = {};
  if (links) {
    links.querySelectorAll('a[href^="#"]').forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    document.querySelectorAll("main > section[id]").forEach(function (s) {
      var a = byId[BELONGS[s.id] || s.id];
      if (a) stops.push({ el: s, link: a });
    });
  }
  var home = links && links.querySelector('[aria-current="page"]'), current = home || null;

  function moveMark(jump) {
    if (!mark) return;
    if (!current || !links.offsetWidth) { mark.style.opacity = "0"; return; }
    if (jump || mark.style.opacity !== "1") mark.style.transition = "opacity .25s";   // appear in place, then slide
    mark.style.transform = "translateX(" + current.offsetLeft + "px) scaleX(" + current.offsetWidth / 100 + ")";
    mark.offsetWidth;
    mark.style.transition = "";
    mark.style.opacity = "1";
  }
  function setCurrent(a) {
    if (a === current) return;
    if (current && current !== home) current.removeAttribute("aria-current");
    current = a;
    if (a && a !== home) a.setAttribute("aria-current", "true");
    moveMark(false);
  }

  var waiting = false, paused = false;
  function update() {
    waiting = false;
    var y = window.scrollY, vh = window.innerHeight, far = root.scrollHeight - vh;
    if (line) line.style.transform = "scaleX(" + (far > 0 ? Math.min(1, Math.max(0, y / far)).toFixed(4) : 0) + ")";
    if (stops.length) {
      var found = null;
      if (!end || end.getBoundingClientRect().top > vh * READING) {
        stops.forEach(function (s) { if (s.el.getBoundingClientRect().top <= vh * READING) found = s.link; });
      }
      setCurrent(found);
    }
    if (name && !calm && y < hero.offsetHeight) name.style.translate = paused || y <= 0 ? "" : "0 " + (-y * DRIFT).toFixed(1) + "px";
  }
  function ask() { if (!waiting) { waiting = true; window.requestAnimationFrame(update); } }
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", function () { moveMark(true); ask(); });
  if (nav && mark) nav.classList.add("has-mark");
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveMark(true); });
  update(); moveMark(true);

  // ---- Toolkit strip ----------------------------------------------------------
  var strip = document.querySelector(".tools"), track = strip && strip.querySelector(".tools__track");
  document.addEventListener("heat:pause", function (e) { paused = e.detail; ask(); });
  if (!track || calm || !track.getAnimations || !("IntersectionObserver" in window)) return;

  var drift = null, rate = 1, target = 1, lastY = window.scrollY, lastT = 0, seen = false, rolling = false;
  function begin() {
    drift = track.getAnimations()[0] || null;
    if (!drift) return;
    var once = drift.effect.getComputedTiming().duration;
    drift.currentTime = (drift.currentTime || 0) + once * 1000;   // room to run backwards
  }
  function roll(now) {
    rolling = false;
    if (!seen || !drift || document.hidden) return;
    var dt = Math.min(0.1, (now - (lastT || now - 16)) / 1000) || 0.016, y = window.scrollY;
    var speed = (y - lastY) / dt / 1000;                           // px per ms
    lastT = now; lastY = y;
    target = Math.max(-MOST, Math.min(MOST, 1 + speed * PUSH));
    rate += (target - rate) * (1 - Math.exp(-dt * (Math.abs(speed) > 0.02 ? 7 : 2.2)));
    if (Math.abs(rate - 1) < 0.01 && !speed) { rate = 1; drift.playbackRate = 1; lastT = 0; return; }
    drift.playbackRate = rate;
    go();
  }
  function go() { if (!rolling) { rolling = true; window.requestAnimationFrame(roll); } }
  new IntersectionObserver(function (e) {
    seen = e[e.length - 1].isIntersecting;
    if (seen && !drift) begin();
    if (!seen && drift) { rate = 1; drift.playbackRate = 1; }
    lastY = window.scrollY; lastT = 0;
  }).observe(strip);
  window.addEventListener("scroll", function () { if (seen && drift && !paused) { if (!rolling && !lastT) lastT = performance.now() - 16; go(); } }, { passive: true });
})();

/* Keep the reader's place when the window is resized or a phone is turned.
   The scroll scenes are measured in screens, so their height changes with it. */
(function () {
  "use strict";
  var BLOCKS = ".hero, .head, .rows li, .plate, .coal-steps li, .lpg-scene, .setup, .sources, table, .balance-view, .pair, .btns, .end__main, .end__links";
  var LINE = 100;        // the height on screen, in px, that counts as the reader's place
  var coarse = window.matchMedia("(pointer: coarse)");
  var blocks = [].slice.call(document.querySelectorAll("main " + BLOCKS.split(", ").join(", main ") + ", .end__main, .end__links"));
  var spot = null, timer = 0, width = window.innerWidth, height = window.innerHeight;

  function note() {
    var best = null, gap = Infinity;
    blocks.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.height) return;
      var d = r.top > LINE ? r.top - LINE : r.bottom < LINE ? LINE - r.bottom : 0;
      if (d < gap || (d === 0 && gap === 0 && r.height < best.height)) { gap = d; best = { el: el, height: r.height, top: r.top }; }
    });
    // inside a block: remember how far through it; beside one: remember the distance
    spot = best && (gap === 0 ? { el: best.el, share: (LINE - best.top) / best.height } : { el: best.el, top: best.top });
  }
  function restore() {
    if (!spot || window.scrollY < 40) return;
    var r = spot.el.getBoundingClientRect();
    var by = spot.share === undefined ? r.top - spot.top : r.top + spot.share * r.height - LINE;
    if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: "instant" });
  }
  window.addEventListener("scroll", function () { clearTimeout(timer); timer = setTimeout(note, 160); }, { passive: true });
  window.addEventListener("resize", function () {
    // Phones change the height as their bars slide away; that is not a real change
    if (window.innerWidth === width && Math.abs(window.innerHeight - height) < (coarse.matches ? 130 : 1)) return;
    width = window.innerWidth; height = window.innerHeight;
    clearTimeout(timer);
    window.requestAnimationFrame(restore);
  });
})();
