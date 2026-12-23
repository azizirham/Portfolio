/* ==========================================================================
   Slider: lets a finger scroll past a range slider without moving it.

   Browsers move a slider the moment it is touched, even when the swipe turns
   out to be a scroll. Here a touch only counts once it moves sideways, or
   ends as a tap. Mouse and keyboard are untouched. Used on the home page and
   both study pages.
   ========================================================================== */
(function () {
  "use strict";
  if (!window.PointerEvent) return;

  // ---- Settings you can change ---------------------------------------------
  var SIDEWAYS = 8;      // px of sideways movement before a touch moves the slider
  // --------------------------------------------------------------------------

  var touch = null;
  document.addEventListener("pointerdown", function (e) {
    var el = e.target;
    touch = e.pointerType === "touch" && el.matches && el.matches("input[type=range]") ? { el: el, id: e.pointerId, value: el.value, want: null, x: e.clientX, y: e.clientY } : null;
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (!touch || e.pointerId !== touch.id) return;
    var dx = Math.abs(e.clientX - touch.x);
    if (dx > SIDEWAYS && dx > Math.abs(e.clientY - touch.y)) release(true);
  }, true);
  document.addEventListener("input", function (e) {
    if (!touch || e.target !== touch.el) return;
    e.stopImmediatePropagation();
    touch.want = touch.el.value;
    touch.el.value = touch.value;
  }, true);
  function release(use) {
    var t = touch;
    touch = null;
    if (!t) return;
    t.el.value = use && t.want !== null ? t.want : t.value;
    if (use && t.want !== null) t.el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  document.addEventListener("pointerup", function (e) { if (touch && e.pointerId === touch.id) release(true); }, true);
  document.addEventListener("pointercancel", function (e) { if (touch && e.pointerId === touch.id) release(false); }, true);
})();
