/* ==========================================================================
   Shuffle: numbers roll through random digits and settle, left to right,
   the first time they scroll into view. Used on every page.

   Only digits change; letters, units and signs stay put, and the digits use
   fixed-width figures so nothing shifts while they roll. Other scripts can
   call window.shuffleNumbers(element) after they change a number.
   Nothing moves for visitors who ask for reduced motion.
   ========================================================================== */
(function () {
  "use strict";

  // ---- Settings you can change ---------------------------------------------
  var TARGETS = [
    ".kpis b", ".peaks dd", ".bench__peak", ".spec dd", ".tbl td", ".exposure dd", ".finds b",
    ".rows span", "td", ".lpg-facts dd", ".chart p b", ".track__ticks span"
  ].join(", ");
  var DURATION = 900;   // ms for a whole number to settle
  var STEP = 45;        // ms between random digits
  // --------------------------------------------------------------------------

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DIGIT = /[0-9]/;

  function textNodes(el) {
    var out = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (DIGIT.test(walk.currentNode.nodeValue)) out.push(walk.currentNode);
    return out;
  }

  function shuffle(el) {
    if (calm || !el) return;
    if (el._shuffleRestore) el._shuffleRestore();          // put back a run that is still rolling
    var nodes = textNodes(el);
    if (!nodes.length) return;
    var originals = nodes.map(function (n) { return n.nodeValue; });
    var total = originals.join("").replace(/[^0-9]/g, "").length;
    var id = el._shuffleId = (el._shuffleId || 0) + 1;   // a newer call cancels this one
    el._shuffleRestore = function () { nodes.forEach(function (n, i) { n.nodeValue = originals[i]; }); el._shuffleRestore = null; };
    el.style.fontVariantNumeric = "tabular-nums";
    var start = performance.now(), last = 0;
    function frame(now) {
      if (el._shuffleId !== id) return;
      var t = (now - start) / DURATION;
      if (t >= 1) {
        el._shuffleRestore();
        return;
      }
      if (now - last >= STEP) {
        last = now;
        var k = 0;
        nodes.forEach(function (n, i) {
          n.nodeValue = originals[i].replace(/[0-9]/g, function (d) {
            var settleAt = 0.25 + 0.7 * (k++ / Math.max(1, total));   // left digits settle first
            return t >= settleAt ? d : String(Math.floor(Math.random() * 10));
          });
        });
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  window.shuffleNumbers = shuffle;

  if (calm || !("IntersectionObserver" in window)) return;
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      // wait for a fade-in from js/motion.js, if any, to get going
      setTimeout(function () { shuffle(e.target); }, e.target.closest("[data-fade]") ? 180 : 0);
    });
  }, { threshold: 0.6 });

  function start() {
    document.querySelectorAll(TARGETS).forEach(function (el) {
      if (el.closest(".hero, dialog, .readout")) return;   // the LPG readout follows its slider
      if (!DIGIT.test(el.textContent)) return;
      if (el.parentElement && el.parentElement.closest(TARGETS)) return;   // only the outermost match
      seen.observe(el);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
