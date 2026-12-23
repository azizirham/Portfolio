/* ==========================================================================
   Coal scene: the five contour analyses on the home page.

   While the analyses scroll past, three tubes stay in view beside them, one
   per excess-air ratio. The analysis you are reading decides which field the
   tubes show; a new field is uncovered from the inlet side, the way the flow
   enters. Click an analysis to go to it. Point at a tube to follow one air
   ratio, or press it to keep it picked.

   The pictures are the mid-plane fields of the three final Fluent runs, the
   same files and colour scales as coal-cfd.html. The page scrolls normally;
   this only watches where you are. Visitors who ask for reduced motion get
   the same pictures, switched at once.
   ========================================================================== */
(function () {
  "use strict";

  var scene = document.getElementById("coal-scene");
  if (!scene) return;

  // ---- Settings you can change ---------------------------------------------
  var WIPE = 800;        // ms for a new field to uncover
  var STAGGER = 90;      // ms between one tube and the next
  var FOLDER = "assets/coal/fields/";
  var FIELDS = {         // name, colour scale, its ticks, and peaks where the page quotes them
    temp:  { name: "Static temperature", grad: "#0B1030, #24185A, #5B1A73, #A0255F, #D9433A, #F57A1F, #FDBB3E, #FFF1BF", ticks: ["300 K", "950", "1600", "2250 K"], peaks: ["2235 K", "1932 K", "1725 K"] },
    co2:   { name: "CO<sub>2</sub> mass fraction", grad: "#0A0C0F, #0D2630, #11504F, #2E8C78, #6FD3A8, #E6FFF3", ticks: ["0", "0.07", "0.13", "0.20"], peaks: ["0.229", "0.151", "0.123"] },
    devol: { name: "Devolatilization rate", grad: "#0A0C0F, #2A1240, #5B1A73, #B04BC8, #F2B8FF", ticks: ["0", "3.6\u00d710\u207b\u2078 kg/s"] },
    res:   { name: "Particle residence time", grad: "#1B5E85, #4FC3F7, #6FD3A8, #FDBB3E, #FF5A1F", ticks: ["0 s", "0.07", "0.13", "0.2 s"] },
    burn:  { name: "Char burnout rate, not total burnt", grad: "#0A0C0F, #3A1A06, #8A3A0A, #F57A1F, #FFE0A8", ticks: ["0", "6.0\u00d710\u207b\u2078 kg/s"] }
  };
  // --------------------------------------------------------------------------

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stage = scene.querySelector(".coal-stage"), list = scene.querySelector(".coal-steps");
  var steps = [].slice.call(list.children), tubes = [].slice.call(scene.querySelectorAll(".coal-tube"));
  var name = scene.querySelector("[data-coal-name]"), bar = scene.querySelector(".coal-scale__bar"), ticks = scene.querySelector(".coal-scale__ticks");
  var order = steps.map(function (li) { return li.getAttribute("data-coal"); }), active = 0, shown = 0, asked = 0;

  // Stack the other four fields over the first one in every tube.
  bar.textContent = "";
  order.forEach(function (f, i) {
    var strip = document.createElement("i");
    strip.style.background = "linear-gradient(90deg, " + FIELDS[f].grad + ")";
    if (!i) strip.className = "is-shown";
    bar.appendChild(strip);
  });
  tubes.forEach(function (tube, t) {
    var view = tube.querySelector(".coal-tube__view");
    view.style.setProperty("--wipe", WIPE + "ms");
    view.style.setProperty("--wait", t * STAGGER + "ms");
    order.slice(1).forEach(function (f) {
      var img = new Image(1200, 300);
      img.loading = "lazy"; img.decoding = "async"; img.alt = "";
      img.src = FOLDER + f + "_" + tube.getAttribute("data-air") + ".webp";
      view.appendChild(img);
    });
    var scan = document.createElement("span");
    scan.className = "coal-tube__scan";
    view.appendChild(scan);
  });

  // Fetch every field once the scene is near, before it is needed
  function fetchAll() { [].forEach.call(scene.querySelectorAll(".coal-tube img"), function (img) { img.loading = "eager"; }); }
  if ("IntersectionObserver" in window) {
    var near = new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) { near.disconnect(); fetchAll(); } }, { rootMargin: "1800px 0px" });
    near.observe(scene);
  } else fetchAll();

  function show(next) {
    if (next === active) return;
    active = next;
    steps.forEach(function (li, i) {
      li.classList.toggle("is-on", i === next);
      if (i === next) li.querySelector("button").setAttribute("aria-current", "step");
      else li.querySelector("button").removeAttribute("aria-current");
    });
    // The pictures, their name and their scale change together, and only once all
    // three pictures are here: a field must never sit under another field's name.
    var ask = ++asked, pictures = tubes.map(function (tube) { return tube.querySelectorAll("img")[next]; });
    if (pictures.every(function (img) { return img.complete && img.naturalWidth; })) { swap(next); return; }
    fetchAll();
    Promise.all(pictures.map(function (img) { return img.decode(); })).then(function () { if (ask === asked) swap(next); }, function () {});
  }

  function swap(next) {
    if (next === shown) return;
    var down = next > shown, field = FIELDS[order[next]];
    shown = next;
    name.innerHTML = field.name;
    [].forEach.call(bar.children, function (s, i) { s.classList.toggle("is-shown", i === next); });
    ticks.innerHTML = field.ticks.map(function (t) { return "<span>" + t + "</span>"; }).join("");
    tubes.forEach(function (tube, t) {
      [].forEach.call(tube.querySelectorAll("img"), function (img, i) { img.classList.toggle("is-shown", i <= next); });
      var peak = tube.querySelector(".coal-tube__peak");
      peak.classList.toggle("is-off", !field.peaks);
      peak.setAttribute("aria-hidden", String(!field.peaks));
      if (peak._shuffleRestore) peak._shuffleRestore();
      peak._shuffleId = (peak._shuffleId || 0) + 1;             // stop a number that is still rolling
      if (field.peaks) {
        peak.innerHTML = "<i>peak </i>" + field.peaks[t];
        if (window.shuffleNumbers) window.shuffleNumbers(peak);
      }
      // a fine line rides the edge of the wipe
      var scan = tube.querySelector(".coal-tube__scan");
      if (calm.matches || !scan.animate || document.documentElement.classList.contains("is-paused")) return;
      if (scan.run) scan.run.cancel();
      scan.run = scan.animate([{ transform: "translateX(-100%)" }, { transform: "translateX(0)" }],
        { duration: WIPE, delay: t * STAGGER, easing: "cubic-bezier(.65, 0, .35, 1)", direction: down ? "normal" : "reverse" });
    });
  }

  // The height on screen where an analysis counts as being read.
  function line() {
    var top = parseFloat(getComputedStyle(stage).top) || 0, h = stage.offsetHeight, vh = window.innerHeight;
    var beside = list.getBoundingClientRect().left + 40 < stage.getBoundingClientRect().left;
    return beside ? Math.min(top + h / 2, vh * 0.6) : top + h + (vh - top - h) * 0.45;
  }
  function middle(li) { var r = li.getBoundingClientRect(); return r.top + r.height / 2; }

  var waiting = false;
  function read() {
    waiting = false;
    var box = scene.getBoundingClientRect();
    if (box.bottom < -200 || box.top > window.innerHeight + 200) return;
    var at = line(), best = 0, gap = Infinity;
    steps.forEach(function (li, i) {
      var d = Math.abs(middle(li) - at);
      if (d < gap) { gap = d; best = i; }
    });
    show(best);
  }
  function ask() { if (!waiting) { waiting = true; window.requestAnimationFrame(read); } }

  function go(li) {
    window.scrollTo({ top: window.pageYOffset + middle(li) - line(), behavior: calm.matches ? "auto" : "smooth" });
  }
  steps.forEach(function (li) {
    var button = li.querySelector("button");
    button.addEventListener("click", function () { go(li); });
    button.addEventListener("focus", function () { if (button.matches(":focus-visible")) go(li); });   // Tab walks through the scene
  });

  // Follow one air ratio
  var kept = null, rest = null;
  function pick(tube) {
    var on = tube || kept;
    tubes.forEach(function (t) { t.classList.toggle("is-picked", t === on); });
    if (on) stage.setAttribute("data-pick", ""); else stage.removeAttribute("data-pick");
  }
  tubes.forEach(function (tube) {
    tube.disabled = false;
    // only a mouse that really moves counts, not the page sliding under a resting one
    tube.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      var where = e.screenX + "," + e.screenY;
      if (rest !== null && rest !== where) pick(tube);
      rest = where;
    });
    tube.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") pick(null); });
    tube.addEventListener("focus", function () { if (tube.matches(":focus-visible")) pick(tube); });
    tube.addEventListener("blur", function () { pick(null); });
    tube.addEventListener("click", function () {
      kept = kept === tube ? null : tube;
      tubes.forEach(function (t) { t.setAttribute("aria-pressed", String(t === kept)); });
      pick(null);
    });
  });

  steps[0].classList.add("is-on");
  steps[0].querySelector("button").setAttribute("aria-current", "step");
  scene.classList.add("is-live");
  window.addEventListener("scroll", function () { ask(); if (stage.hasAttribute("data-pick")) pick(null); }, { passive: true });
  window.addEventListener("resize", ask);
  read();

  // A link such as #residence opens on that analysis
  function linked() {
    var li = steps.filter(function (s) { return "#" + s.id === window.location.hash; })[0];
    if (li) window.scrollTo({ top: window.pageYOffset + middle(li) - line(), behavior: "instant" });
  }
  window.addEventListener("hashchange", linked);
  window.addEventListener("load", function () {
    var how = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (!how || how.type === "navigate") window.requestAnimationFrame(linked);
  });
})();
