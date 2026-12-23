/* Phone menu and poster viewer. */
(function () {
  "use strict";
  var toggle = document.querySelector(".nav__toggle"), nav = document.querySelector(".nav");
  if (toggle) {
    var set = function (open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Close" : "Menu";
    };
    toggle.addEventListener("click", function () { set(!nav.classList.contains("is-open")); });
    nav.querySelectorAll(".nav__links a").forEach(function (a) { a.addEventListener("click", function () { set(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); }
    });
    // a tap elsewhere, or tabbing past the last link, closes the menu
    document.addEventListener("click", function (e) { if (nav.classList.contains("is-open") && !nav.contains(e.target)) set(false); });
    nav.addEventListener("focusout", function (e) { if (nav.classList.contains("is-open") && e.relatedTarget && !nav.contains(e.relatedTarget)) set(false); });
  }

  // ---- Poster viewer -------------------------------------------------------
  var dialog = document.getElementById("viewer");
  if (!dialog) return;

  // ---- Settings you can change ---------------------------------------------
  var STEP = 1.5;       // how much one press of + or - zooms
  var MAX = 8;          // closest zoom, compared with the whole poster in view
  var PAN = 90;         // px moved by one arrow key press
  var OPEN = 420, CLOSE = 260;   // ms
  // --------------------------------------------------------------------------

  var body = dialog.querySelector(".viewer__body"), img = body.querySelector("img");
  var title = dialog.querySelector("h2"), raw = dialog.querySelector("a"), zoomers = dialog.querySelectorAll("[data-zoom]");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var from = null, base = { w: 0, h: 0 }, scale = 1, x = 0, y = 0, points = {}, moved = 0, closing = false, glide = null;

  function place() { return "translate(" + x + "px," + y + "px) scale(" + scale + ")"; }
  function draw(smooth) {
    var w = body.clientWidth, h = body.clientHeight, iw = base.w * scale, ih = base.h * scale;
    x = iw <= w ? (w - iw) / 2 : Math.min(0, Math.max(w - iw, x));     // never drag the poster out of view
    y = ih <= h ? (h - ih) / 2 : Math.min(0, Math.max(h - ih, y));
    var before = window.getComputedStyle(img).transform;
    if (glide) { glide.cancel(); glide = null; }
    img.style.transform = place();
    if (smooth && !calm.matches) glide = img.animate([{ transform: before }, { transform: place() }], { duration: 220, easing: "cubic-bezier(.2, .8, .2, 1)" });
    body.classList.toggle("is-zoomed", scale > 1.001);
    zoomers.forEach(function (b) {
      var k = b.getAttribute("data-zoom");
      if (k === "fit") b.textContent = Math.round(scale * 100) + "%";
      else b.setAttribute("aria-disabled", String(k === "in" ? scale >= MAX : scale <= 1));
    });
  }
  function fit() {
    var w = body.clientWidth, h = body.clientHeight, pad = w < 700 ? 0 : 24;
    var ratio = Math.min((w - pad * 2) / from.w, (h - pad * 2) / from.h);
    base = { w: from.w * ratio, h: from.h * ratio };
    img.style.width = base.w + "px"; img.style.height = base.h + "px";
  }
  // Zoom while keeping the point (cx, cy) of the viewer still
  function zoom(to, cx, cy, smooth) {
    to = Math.min(MAX, Math.max(1, to));
    if (cx === undefined) { cx = body.clientWidth / 2; cy = body.clientHeight / 2; }
    x = cx - (cx - x) * to / scale; y = cy - (cy - y) * to / scale;
    scale = to;
    draw(smooth);
  }
  function thumb() {                       // the small poster on the page, in the viewer's coordinates
    var t = from.button.querySelector("img").getBoundingClientRect(), b = body.getBoundingClientRect();
    return "translate(" + (t.left - b.left) + "px," + (t.top - b.top) + "px) scale(" + t.width / base.w + ")";
  }

  document.querySelectorAll("[data-view]").forEach(function (b) {
    b.addEventListener("click", function () {
      var small = b.querySelector("img");
      from = { button: b, w: small.naturalWidth || small.width, h: small.naturalHeight || small.height };
      img.src = b.getAttribute("data-view");
      img.alt = small.alt;
      title.textContent = b.getAttribute("data-title");
      raw.href = img.src;
      dialog.showModal();
      scale = 1; x = y = 0; points = {};
      fit(); draw();
      if (calm.matches) return;
      body.style.overflow = "visible";     // let it grow from outside the frame
      glide = img.animate([{ transform: thumb() }, { transform: place() }], { duration: OPEN, easing: "cubic-bezier(.2, .8, .2, 1)" });
      glide.onfinish = glide.oncancel = function () { if (!closing) body.style.overflow = ""; };
    });
  });

  function shut() {
    if (closing) return;
    if (calm.matches) { dialog.close(); return; }
    closing = true;
    var t = from.button.getBoundingClientRect(), near = t.bottom > 0 && t.top < window.innerHeight;
    var now = window.getComputedStyle(img).transform;
    if (glide) glide.cancel();
    body.style.overflow = "visible";
    dialog.classList.add("is-closing");
    glide = img.animate(near ? [{ transform: now }, { transform: thumb() }] : [{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" });
    setTimeout(function () { if (dialog.open) dialog.close(); }, CLOSE);
  }
  dialog.addEventListener("close", function () {
    closing = false;
    dialog.classList.remove("is-closing");
    body.classList.remove("is-dragging");
    body.style.overflow = "";
    if (glide) { glide.cancel(); glide = null; }
    if (from) from.button.focus({ preventScroll: true });
  });
  dialog.addEventListener("cancel", function (e) { e.preventDefault(); shut(); });
  dialog.querySelector("[data-close]").addEventListener("click", shut);

  zoomers.forEach(function (b) {
    b.addEventListener("click", function () {
      var k = b.getAttribute("data-zoom");
      zoom(k === "in" ? scale * STEP : k === "out" ? scale / STEP : 1, undefined, undefined, true);
    });
  });
  dialog.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key, move = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
    if (k === "+" || k === "=") zoom(scale * STEP, undefined, undefined, true);
    else if (k === "-" || k === "_") zoom(scale / STEP, undefined, undefined, true);
    else if (k === "0") zoom(1, undefined, undefined, true);
    else if (move) { x += move[0] * PAN; y += move[1] * PAN; draw(true); }
    else return;
    e.preventDefault();
  });
  dialog.addEventListener("wheel", function (e) {
    e.preventDefault();                    // keeps the page behind still
    if (!body.contains(e.target)) return;
    var r = body.getBoundingClientRect(), d = e.deltaMode ? e.deltaY * 30 : e.deltaY;
    zoom(scale * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // Drag with one finger or the mouse, pinch with two
  function list() { return Object.keys(points).map(function (k) { return points[k]; }); }
  function middle(p) { return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 }; }
  body.addEventListener("pointerdown", function (e) {
    if (closing || e.button > 0) return;
    if (!list().length) moved = 0;
    points[e.pointerId] = { x: e.clientX, y: e.clientY };
    body.setPointerCapture(e.pointerId);
    if (scale > 1) body.classList.add("is-dragging");
  });
  body.addEventListener("pointermove", function (e) {
    var p = points[e.pointerId];
    if (!p) return;
    var two = list().length === 2, before = two && middle(list());
    moved += Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (!two) { x += e.clientX - p.x; y += e.clientY - p.y; }
    p.x = e.clientX; p.y = e.clientY;
    if (!two) { draw(); return; }
    var after = middle(list()), r = body.getBoundingClientRect();
    x += after.x - before.x; y += after.y - before.y;
    zoom(scale * after.d / before.d, after.x - r.left, after.y - r.top);
  });
  function lift(e) {
    if (!points[e.pointerId]) return;
    var last = list().length === 1;
    delete points[e.pointerId];
    if (!last) { moved = 99; return; }
    body.classList.remove("is-dragging");
    if (e.type !== "pointerup" || moved > 6) return;
    // A plain click: zoom in on that spot, go back to the whole poster, or close from the empty edge
    var r = body.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    var inside = cx >= x && cy >= y && cx <= x + base.w * scale && cy <= y + base.h * scale;
    if (!inside) shut(); else zoom(scale > 1.001 ? 1 : 2.5, cx, cy, true);
  }
  body.addEventListener("pointerup", lift);
  body.addEventListener("pointercancel", lift);
  window.addEventListener("resize", function () { if (dialog.open && !closing) { fit(); draw(); } });
})();
