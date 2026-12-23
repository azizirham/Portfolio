/* ==========================================================================
   Heat balance: point at, tap or tab to a table row to see it drawn.

   Every bar is worked out from the numbers written in that row, on a scale
   from zero, so editing the table in index.html is enough. A published value
   such as "> 1.3%" has no upper limit, so its bar fades out to the right.
   ========================================================================== */
(function () {
  "use strict";

  var table = document.querySelector(".balance table");
  if (!table) return;

  // ---- Settings you can change ---------------------------------------------
  var HEADROOM = 1.15;   // the scale ends this far above the row's largest number
  // --------------------------------------------------------------------------

  var panel = document.createElement("div");
  panel.className = "balance-view";
  panel.id = "balance-view";
  panel.innerHTML = '<p class="balance-view__title"><b></b><span></span></p>' +
    '<div class="lane lane--ours"><p><span>Our HYSYS FCC</span><span></span></p><div class="lane__track"><div class="lane__bar"></div></div></div>' +
    '<div class="lane"><p><span>Published RCC</span><span></span></p><div class="lane__track"><div class="lane__bar"></div></div></div>' +
    '<p class="balance-view__scale"><span>0</span><span></span></p><p class="balance-view__hint">Choose a row to compare it.</p>';
  var balance = table.closest(".balance");
  // beside the table on wide screens, above it on small ones
  var wide = window.matchMedia("(min-width: 1001px)");
  function settle() { if (wide.matches) balance.parentNode.insertBefore(panel, balance.nextSibling); else balance.insertBefore(panel, balance.firstChild); }
  settle();
  if (wide.addEventListener) wide.addEventListener("change", settle);
  balance.parentNode.classList.add("has-balance-view");

  var name = panel.querySelector(".balance-view__title b"), verdict = panel.querySelector(".balance-view__title span");
  var texts = panel.querySelectorAll(".lane p span:last-child"), bars = panel.querySelectorAll(".lane__bar");
  var end = panel.querySelector(".balance-view__scale span:last-child");

  function numbers(text) { return (text.match(/\d+(\.\d+)?/g) || []).map(Number); }
  function cut(bar, from, to) { bar.style.clipPath = "inset(0 " + (100 - to * 100).toFixed(2) + "% 0 " + (from * 100).toFixed(2) + "%)"; }

  var rows = [];
  table.querySelectorAll("tbody tr").forEach(function (tr) {
    var th = tr.querySelector("th"), cells = tr.querySelectorAll("td");
    var ours = numbers(cells[0].textContent)[0], range = numbers(cells[1].textContent);
    if (ours === undefined || !range.length) return;
    var row = {
      tr: tr, name: th.textContent, ours: ours, low: range[0], open: cells[1].textContent.indexOf(">") > -1,
      high: range[range.length - 1], oursText: cells[0].textContent, rangeText: cells[1].textContent
    };
    row.top = Math.max(ours, row.high) * HEADROOM;
    var button = document.createElement("button");
    button.type = "button"; button.className = "row-pick"; button.textContent = row.name;
    button.setAttribute("aria-controls", "balance-view");
    th.textContent = ""; th.appendChild(button);
    row.button = button;
    tr.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(row); });
    tr.addEventListener("click", function () { show(row); });
    button.addEventListener("focus", function () { show(row); });
    rows.push(row);
  });

  function show(row) {
    rows.forEach(function (r) {
      r.tr.classList.toggle("is-on", r === row);
      r.button.setAttribute("aria-pressed", String(r === row));
    });
    name.textContent = row.name;
    verdict.textContent = row.ours < row.low ? "Below the published range" : !row.open && row.ours > row.high ? "Above the published range" : "Within the published range";
    texts[0].textContent = row.oursText;
    texts[1].textContent = row.rangeText + (row.open ? ", no upper limit given" : "");
    cut(bars[0], 0, row.ours / row.top);
    cut(bars[1], row.low / row.top, row.open ? 1 : row.high / row.top);
    bars[1].classList.toggle("is-open", row.open);
    bars[1].style.setProperty("--from", (row.low / row.top * 100).toFixed(1) + "%");
    var unit = row.oursText.replace(/^[\d.\s]+/, "");
    end.textContent = Number(row.top.toPrecision(3)) + (unit ? (unit === "%" ? "" : " ") + unit : "");
  }
  if (rows.length) show(rows[0]);
})();
