/* ==========================================================================
   Motion: quiet scroll effects on both pages.

   - Section headings rise into place line by line, from behind a mask.
   - Paragraphs, rows, tables and pictures fade up a little as they arrive.
   - The big faint section labels slide sideways while you scroll past.
   Each reveal plays once. Nothing moves for visitors who ask for reduced
   motion: the page simply shows everything.
   ========================================================================== */
(function () {
  "use strict";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("motion");

  // ---- Settings you can change ---------------------------------------------
  var HEADINGS = "main h2, .end h2";
  var FADES = ".head p, .rows li, .plate, .spec div, table, .note, .sources, .pair > div > h3, .end__main > p, .end__main .btns";
  var SLIDE = 160;   // how far the section labels travel, in px
  // --------------------------------------------------------------------------

  function esc(t) { return t.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  // Split a heading into its visual lines, each wrapped in a mask.
  function lines(h) {
    if (h.querySelector("*:not(br)")) {                       // rich content: rise as one block
      h.innerHTML = '<span class="rise"><span>' + h.innerHTML + "</span></span>";
      return;
    }
    var words = [];
    h.childNodes.forEach(function (n) {
      if (n.nodeType === 3) n.textContent.split(/\s+/).forEach(function (w) { if (w) words.push(w); });
      else words.push(null);                                  // a <br>
    });
    h.innerHTML = words.map(function (w) { return w === null ? "<br>" : "<span class=\"w\">" + esc(w) + "</span>"; }).join(" ");
    var groups = [], lastTop = null;
    h.querySelectorAll(".w").forEach(function (w) {
      var t = w.offsetTop;
      if (lastTop === null || Math.abs(t - lastTop) > 4) groups.push([]);
      groups[groups.length - 1].push(esc(w.textContent));
      lastTop = t;
    });
    h.innerHTML = groups.map(function (g, i) {
      return '<span class="rise" style="--i:' + i + '"><span>' + g.join(" ") + "</span></span>";
    }).join("");
  }

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      seen.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });

  function start() {
    document.querySelectorAll(HEADINGS).forEach(function (h) {
      if (h.closest(".hero") || h.closest("dialog")) return;
      lines(h);
      seen.observe(h);
    });
    var count = new Map();
    document.querySelectorAll(FADES).forEach(function (el) {
      if (el.closest(".hero") || el.closest("dialog")) return;
      var n = count.get(el.parentNode) || 0;                  // stagger siblings
      count.set(el.parentNode, n + 1);
      el.setAttribute("data-fade", "");
      el.style.setProperty("--i", Math.min(n, 5));
      seen.observe(el);
    });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start();

  // Section labels slide with the scroll.
  var labelled = [].slice.call(document.querySelectorAll(".sec[data-label]"));
  var waiting = false;
  function slide() {
    waiting = false;
    var vh = window.innerHeight;
    labelled.forEach(function (sec) {
      var r = sec.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var progress = (vh - r.top) / (vh + r.height);           // 0 entering, 1 leaving
      sec.style.setProperty("--slide", ((0.5 - progress) * SLIDE * 2).toFixed(1) + "px");
    });
  }
  if (labelled.length) {
    window.addEventListener("scroll", function () { if (!waiting) { waiting = true; window.requestAnimationFrame(slide); } }, { passive: true });
    slide();
  }
})();
