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
  }

  var dialog = document.getElementById("viewer");
  if (!dialog) return;
  var img = dialog.querySelector("img"), title = dialog.querySelector("h2"), raw = dialog.querySelector("a");
  document.querySelectorAll("[data-view]").forEach(function (b) {
    b.addEventListener("click", function () {
      img.src = b.getAttribute("data-view");
      img.alt = b.getAttribute("data-title");
      title.textContent = b.getAttribute("data-title");
      raw.href = img.src;
      dialog.showModal();
    });
  });
  dialog.querySelector("button").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
})();
