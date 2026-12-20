/* ==========================================================================
   Entry: how each page opens. The top bar, the heading, the words and the
   buttons rise in turn, then the picture settles in. On the coal page the
   three tubes sweep in from the inlet side, the way the flow enters.

   A one-line script in each page's <head> adds .entering before anything
   paints (and a 3 s safety net), so nothing flashes. This file starts the
   entrance once the fonts are in, then removes every trace of it, so later
   hover and scroll effects work on clean elements. Visitors who ask for
   reduced motion never get .entering and see the page at once.
   ========================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("entering")) return;

  // ---- Settings you can change ---------------------------------------------
  var ORDER = [          // first match of each line, in the order they arrive
    ".nav", ".meta",
    ".hero h1", ".lead h1",
    ".hero__row p", ".hero__words .lead", ".lead__head > div > p:first-child",
    ".hero .btns", ".lead__head .role",
    ".lead__head .award",
    ".hero__burst", ".rig"
  ];
  var STEP = 80;         // ms between items
  // --------------------------------------------------------------------------

  var d = 0;
  // the stylesheets hide these from the first paint; this only sets when each arrives
  function mark(el) {
    if (!el || el.hasAttribute("data-entry")) return;
    el.setAttribute("data-entry", "");
    el.style.setProperty("--d", d + "ms");
    d += STEP;
  }
  ORDER.forEach(function (s) { mark(document.querySelector(s)); });
  // the coal page: each tube sweeps in from the inlet, one after another
  document.querySelectorAll(".bench .tube").forEach(function (el, i) {
    el.setAttribute("data-entry", "");
    el.style.setProperty("--d", d + 120 + i * 110 + "ms");
  });

  var started = false;
  function go() {
    if (started) return;
    started = true;
    clearTimeout(window.entryNet);   // the safety net in <head> is no longer needed
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.add("entered"); });
    });
    // clean up once everything has landed
    setTimeout(function () {
      root.classList.remove("entering", "entered");
      document.querySelectorAll("[data-entry]").forEach(function (el) {
        el.removeAttribute("data-entry"); el.style.removeProperty("--d");
      });
    }, d + 1800);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
  setTimeout(go, 700);   // do not wait on slow fonts for long
})();
