/* ==========================================================================
   Study: scroll motion and reading aids for coal-cfd.html and lpg-cfd.html,
   plus the leadership track on about.html. Styles are in css/study.css.

   - Headings rise and blocks fade up once as they arrive.
   - The top bar turns into a list of sections and shows how far you are.
     Section names come from data-toc="..." on each <section>.
   - Workflow steps light in turn; chart lines uncover from left to right.
   Visitors who ask for reduced motion get the contents list and no movement.
   ========================================================================== */
(function () {
  "use strict";

  // ---- Settings you can change ---------------------------------------------
  var FADES = ".sec__head p, .kpis > div, .notes li, .split > div, .tables > div, .setup-h, .spec--two > div, .ratio + .field-row > div, .compare, .field-row > div, .chart, .exposure, .results, .finds li, .close > *";
  var FLOW_FROM = 0.85, FLOW_TO = 0.45;   // the steps light while the row crosses this part of the screen
  var TRACK_AT = 0.62;                    // the leadership line fills down to this height of the screen
  // --------------------------------------------------------------------------

  var root = document.documentElement;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var all = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var jobs = [];                          // run on every scroll frame

  // ---- Contents list in the top bar ----------------------------------------
  var bar = document.querySelector(".meta"), parts = all("main > section[data-toc]");
  if (bar && parts.length) {
    var wrap = bar.querySelector(".wrap"), toc = document.createElement("nav");
    toc.className = "toc"; toc.setAttribute("aria-label", "Contents");
    toc.innerHTML = '<button type="button" class="toc__btn" aria-expanded="false" aria-controls="toc-list"></button><div class="toc__list" id="toc-list"></div>';
    var button = toc.firstChild, list = toc.lastChild;
    var links = parts.map(function (p) {
      var a = document.createElement("a");
      a.href = "#" + p.id; a.textContent = p.dataset.toc;
      if (p.id === "poster") a.className = "toc__poster";      // wide screens already show this link
      list.appendChild(a);
      return a;
    });
    wrap.insertBefore(toc, wrap.querySelector(".meta__links"));
    var line = document.createElement("span");
    line.className = "meta__line"; line.setAttribute("aria-hidden", "true");
    bar.appendChild(line);
    root.classList.add("has-toc");

    var open = function (yes) { toc.classList.toggle("is-open", yes); button.setAttribute("aria-expanded", String(yes)); };
    button.addEventListener("click", function () { open(button.getAttribute("aria-expanded") !== "true"); });
    list.addEventListener("click", function () { open(false); });
    document.addEventListener("click", function (e) { if (!toc.contains(e.target)) open(false); });
    toc.addEventListener("focusout", function (e) { if (e.relatedTarget && !toc.contains(e.relatedTarget)) open(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toc.classList.contains("is-open")) { open(false); button.focus(); }
    });

    var current = -2;
    jobs.push(function (vh) {
      var end = root.scrollHeight - vh, at = -1;
      parts.forEach(function (p, i) { if (p.getBoundingClientRect().top < Math.min(vh * 0.4, 140)) at = i; });
      if (window.scrollY >= end - 2) at = parts.length - 1;
      line.style.transform = "scaleX(" + (end > 0 ? Math.min(1, window.scrollY / end) : 0).toFixed(4) + ")";
      if (at === current) return;
      current = at;
      root.classList.toggle("is-reading", at >= 0);
      links.forEach(function (a, i) { if (i === at) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      button.innerHTML = at < 0 ? "Contents" : "<b>" + (at + 1) + "/" + parts.length + "</b>" + parts[at].dataset.toc;
    });
  }

  if (!calm && "IntersectionObserver" in window) {
    // ---- Reveals and charts (study pages only: about.html has js/motion.js) --
    if (bar) {
      root.classList.add("study-motion");
      var seen = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting && e.boundingClientRect.top > 0) return;      // still below the screen
          var el = e.target;
          seen.unobserve(el);
          el.classList.add(el.matches(".draw") ? "is-drawn" : "is-in");
          // hand the element back to its own hover styles once it has landed
          if (el.hasAttribute("data-reveal")) setTimeout(function () {
            el.removeAttribute("data-reveal"); el.classList.remove("is-in"); el.style.removeProperty("--i");
          }, 1500);
        });
      }, { rootMargin: "0px 0px -8% 0px" });

      all("main .sec h2").forEach(function (h) {
        h.innerHTML = '<span class="lift"><span>' + h.innerHTML + "</span></span>";
        seen.observe(h);
      });
      var count = new Map();
      all(FADES).forEach(function (el) {
        var n = count.get(el.parentNode) || 0;
        count.set(el.parentNode, n + 1);
        el.setAttribute("data-reveal", "");
        el.style.setProperty("--i", el.matches(".chart, .exposure") ? 0 : Math.min(n, 5));
        seen.observe(el);
      });
      // chart data lines: every plotted path except the grid and the legend
      all("svg.draw").forEach(function (svg) {
        var n = 0;
        all('g[id*="_line2d_"] > path, polyline.s', svg).forEach(function (p) {
          if (p.closest('g[id*="legend"]') || /#171b20/i.test(p.getAttribute("style") || "")) return;
          p = p.matches("polyline") ? p : p.parentNode;                        // the path has its own clip already
          p.setAttribute("data-line", ""); p.style.setProperty("--i", n++);
        });
        seen.observe(svg);
      });
    }

    // ---- Workflow steps ------------------------------------------------------
    all(".flow").forEach(function (flow) {
      var steps = all("li", flow);
      jobs.push(function (vh) {
        steps.forEach(function (li, i) {
          var top = li.getBoundingClientRect().top / vh;
          var row = steps.filter(function (o) { return o.offsetTop === li.offsetTop; });
          var turn = FLOW_FROM - (FLOW_FROM - FLOW_TO) * (row.indexOf(li) + 0.5) / row.length;
          li.classList.toggle("is-lit", top < turn);
        });
      });
    });

    // ---- Leadership track ----------------------------------------------------
    all(".track-list").forEach(function (ul) {
      ul.classList.add("is-live");
      var items = all("li", ul);
      jobs.push(function (vh) {
        var r = ul.getBoundingClientRect(), y = vh * TRACK_AT;
        var fill = Math.max(0, Math.min(1, (y - r.top - 34) / (r.height - 34)));
        ul.style.setProperty("--fill", fill.toFixed(4));
        items.forEach(function (li) { li.classList.toggle("is-past", r.top + li.offsetTop + 34 <= y); });
      });
    });
  }

  if (!jobs.length) return;
  var waiting = false;
  function tick() { waiting = false; jobs.forEach(function (f) { f(window.innerHeight); }); }
  function ask() { if (!waiting) { waiting = true; window.requestAnimationFrame(tick); } }
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  tick();
})();
