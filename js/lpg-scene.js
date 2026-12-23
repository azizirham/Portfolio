/* ==========================================================================
   LPG fire run (home page): scrolling plays the 400 s of case A.

   Pressure and peak steel come from the Fluent histories in js/lpg-data.js.
   The temperature picture is a result at 400 s only, so it stays dim and
   labelled, and lights up when the run arrives there. The slider and the
   scroll position always agree. Without room to pin (short screens) or with
   reduced motion, the scene stays still at 400 s and the slider still works.
   ========================================================================== */
(function () {
  "use strict";

  var scene = document.querySelector("[data-lpg-scene]"), data = window.LPG_DATA && window.LPG_DATA.A;
  if (!scene || !data) return;

  // ---- Settings you can change ---------------------------------------------
  var TRAVEL = 1.15;    // how much scrolling the scene takes, in screens
  var RUN = 0.66;       // share of that scroll in which the 400 s pass
  var LIT = 0.8;        // by this share the picture is fully lit; the rest holds it
  var FOLLOW = 0.2;     // how quickly the curves catch up with the scroll (1 = at once)
  var SURFACE = 39;     // height of the liquid surface in the picture, in %: the light opens from here
  // --------------------------------------------------------------------------

  var END = data.t[data.t.length - 1];
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var stage = scene.querySelector(".lpg-stage"), picture = scene.querySelector(".plate img");

  function curve(key) {
    var a = data[key], min = Math.min.apply(null, a), max = Math.max.apply(null, a);
    return {
      values: a, min: min, max: max,
      path: a.map(function (v, i) { return (i ? "L" : "M") + (data.t[i] / END * 400).toFixed(1) + " " + (100 - (v - min) / (max - min) * 100).toFixed(2); }).join("")
    };
  }
  function at(values, time) {
    var i = Math.min(data.t.length - 2, Math.floor(time / 2.5));
    while (i > 0 && data.t[i] > time) i--;
    var u = Math.min(1, (time - data.t[i]) / (data.t[i + 1] - data.t[i]));
    return values[i] + (values[i + 1] - values[i]) * u;
  }

  var charts = [
    { name: "Vessel pressure", unit: "bar a", digits: 2, colour: "var(--ink)", curve: curve("p") },
    { name: "Peak steel", unit: "K", digits: 0, colour: "var(--accent)", curve: curve("tsx") }
  ];
  var run = document.createElement("div");
  run.className = "run";
  run.innerHTML = '<div class="run__charts">' + charts.map(function (c) {
    var svg = '" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path d="' + c.curve.path + '"/></svg>';
    return '<div style="--c: ' + c.colour + '"><p class="run__head"><span>' + c.name + "</span><b><span data-value></span><small>" + c.unit + "</small></b></p>" +
      '<div class="run__plot"><svg class="rest' + svg + '<svg class="live' + svg + '<i class="run__dot"></i></div><p class="run__ends"><span>0 s, ' + c.curve.min.toFixed(c.digits) + " " + c.unit + "</span><span>400 s, " + c.curve.max.toFixed(c.digits) + " " + c.unit + "</span></p></div>";
  }).join("") + '</div><div class="run__time"><label for="lpg-time"></label><input id="lpg-time" type="range" autocomplete="off" aria-label="Simulated time" min="0" max="400" step="5"></div>';
  stage.appendChild(run);
  charts.forEach(function (c, i) {
    var el = run.querySelectorAll(".run__charts > div")[i];
    c.value = el.querySelector("[data-value]"); c.live = el.querySelector(".live"); c.dot = el.querySelector(".run__dot"); c.plot = el.querySelector(".run__plot");
  });
  var slider = run.querySelector("input"), label = run.querySelector("label");

  // Two dark veils meet at the liquid surface and draw back when the run reaches 400 s
  var veils = ["top", "bottom"].map(function (side) {
    var v = document.createElement("i");
    v.className = "veil";
    v.style.cssText = side === "top" ? "top:0;height:" + SURFACE + "%;transform-origin:top" : "bottom:0;height:" + (100 - SURFACE) + "%;transform-origin:bottom";
    picture.parentNode.appendChild(v);
    return v;
  });

  // place: 0 at the start of the scroll, 1 at its end
  var place = 1, goal = 1, pinned = false, moving = false, travel = 1, start = 0;
  function draw() {
    var share = pinned ? Math.min(1, place / RUN) : place, time = share * END;
    var light = pinned ? Math.max(0, Math.min(1, (place - RUN) / (LIT - RUN))) : (share > 0.997 ? 1 : 0);
    if (light > 0.995) light = 1;
    charts.forEach(function (c) {
      var v = at(c.curve.values, time);
      c.value.textContent = v.toFixed(c.digits);
      c.live.style.clipPath = "inset(-4px " + ((1 - share) * 100).toFixed(2) + "% -4px 0)";
      c.dot.style.transform = "translate(" + (share * c.w).toFixed(1) + "px," + ((1 - (v - c.curve.min) / (c.curve.max - c.curve.min)) * c.h).toFixed(1) + "px)";
    });
    veils.forEach(function (v) { v.style.transform = "scaleY(" + (1 - light).toFixed(4) + ")"; });
    var seconds = Math.min(400, Math.round(time));
    label.textContent = "Time " + seconds + " s";
    if (document.activeElement !== slider || Math.abs(slider.value - seconds) > 5) slider.value = seconds;
    slider.style.setProperty("--at", (share * 100).toFixed(1) + "%");
    slider.setAttribute("aria-valuetext", seconds + " seconds, " + charts[0].value.textContent + " bar, peak steel " + charts[1].value.textContent + " kelvin");
  }

  function step() {
    var gap = goal - place;
    place = Math.abs(gap) < 0.0008 ? goal : place + gap * FOLLOW;
    draw();
    if (place !== goal) window.requestAnimationFrame(step); else moving = false;
  }
  function follow() { if (!moving && place !== goal) { moving = true; window.requestAnimationFrame(step); } }

  function read() {
    if (!pinned) return;
    goal = Math.max(0, Math.min(1, (start - scene.getBoundingClientRect().top) / travel));
    follow();
  }

  function measure() {
    var was = pinned;
    var room = window.innerHeight - 72, first = stage.firstElementChild;
    // the height of what is inside, so the scene never has to be unpinned to measure it
    var tall = run.offsetTop + run.offsetHeight - first.offsetTop;
    pinned = !calm && tall + 16 <= room;
    scene.classList.toggle("is-pinned", pinned);
    if (pinned) {
      scene.style.setProperty("--travel", TRAVEL * 100 + "svh");
      start = parseFloat(window.getComputedStyle(stage).top) || 0;
      travel = Math.max(1, scene.offsetHeight - stage.offsetHeight);
    }
    charts.forEach(function (c) { c.w = c.plot.clientWidth; c.h = c.plot.clientHeight; });
    if (pinned) { read(); if (!was) place = goal; }
    else if (was) place = goal = 1;
    draw();
  }

  slider.addEventListener("input", function () {
    var share = slider.value / 400;
    if (pinned) {
      // 400 s on the slider means the end of the scene, with the picture lit
      place = goal = share >= 1 ? LIT : share * RUN;
      window.scrollTo({ top: window.scrollY + scene.getBoundingClientRect().top - start + place * travel, behavior: "instant" });
    } else place = goal = share;
    draw();
  });
  window.addEventListener("scroll", read, { passive: true });

  var width = 0, height = 0;
  function resized() {
    // Phones change the height as their bars slide away; only real changes count
    if (window.innerWidth === width && Math.abs(window.innerHeight - height) < 130) return;
    width = window.innerWidth; height = window.innerHeight;
    measure();
  }
  window.addEventListener("resize", resized);
  resized();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
})();
