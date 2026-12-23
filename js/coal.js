/* Coal combustion page (coal-cfd.html): the field switch on the first screen
   and the poster viewer. Pictures and values come from the three final Fluent
   runs (mid-plane of the jet); every field uses one colour scale for all three
   air ratios, so they compare directly. Nothing moves on its own. */
(function () {
  "use strict";

  var FIELDS = {
    temp: {
      name: "Static temperature", grad: "#0B1030, #24185A, #5B1A73, #A0255F, #D9433A, #F57A1F, #FDBB3E, #FFF1BF",
      ticks: ["300 K", "950", "1600", "2250 K"],
      peaks: ["peak 2235 K", "peak 1932 K", "peak 1725 K"],
      trend: "Peak temperature falls <b>2235 → 1725 K</b>, and the flame lifts off further from the inlet as air is added."
    },
    co2: {
      name: "CO₂ mass fraction", grad: "#0A0C0F, #0D2630, #11504F, #2E8C78, #6FD3A8, #E6FFF3",
      ticks: ["0", "0.07", "0.13", "0.20"],
      peaks: ["peak 0.229", "peak 0.151", "peak 0.123"],
      trend: "CO₂ is <b>most concentrated near stoichiometric</b> burning and is diluted by the extra air."
    },
    vel: {
      name: "Velocity magnitude", grad: "#0A0C0F, #0E2A3D, #1B5E85, #4FC3F7, #D8F3FF",
      ticks: ["0", "2", "4", "6 m/s"],
      peaks: ["peak 5.0 m/s", "peak 8.8 m/s", "peak 7.0 m/s"],
      trend: "A <b>faster primary jet</b> carries the coal further down the tube before it ignites."
    },
    devol: {
      name: "Devolatilization rate", grad: "#0A0C0F, #2A1240, #5B1A73, #B04BC8, #F2B8FF",
      ticks: ["0", "", "", "3.6×10⁻⁸ kg/s"],
      peaks: ["26.9% of coal", "26.9% of coal", "26.9% of coal"],
      trend: "Every run releases <b>all its volatiles</b>; extra air only stretches the zone where they come off."
    },
    res: {
      name: "Particle residence time", grad: "#1B5E85, #4FC3F7, #6FD3A8, #FDBB3E, #FF5A1F",
      ticks: ["0 s", "0.07", "0.13", "0.2 s"],
      peaks: ["median 83 ms", "median 46 ms", "median 61 ms"],
      trend: "Residence time <b>follows the jet speed</b>: the fast base case clears its particles in half the time."
    },
    burn: {
      name: "Char burnout rate", grad: "#0A0C0F, #3A1A06, #8A3A0A, #F57A1F, #FFE0A8",
      ticks: ["0", "", "", "6.0×10⁻⁸ kg/s"],
      peaks: ["57.8% burnt", "54.7% burnt", "57.4% burnt"],
      trend: "Char burnout <b>barely moves, 55 to 58%</b>: air changes where the char burns, not how much."
    }
  };
  var ALPHAS = ["10", "12", "14"], LABELS = ["1.0", "1.2", "1.4"];

  var bench = document.getElementById("bench");
  if (bench) {
    var imgs = bench.querySelectorAll("img"), peaks = bench.querySelectorAll(".bench__peak");
    var label = document.getElementById("field-name"), trend = document.getElementById("trend");
    var bar = document.getElementById("bench-bar"), ticks = document.querySelectorAll("#bench-ticks span");
    var buttons = document.querySelectorAll("[data-field]");
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Load every picture up front, so switching is instant.
    Object.keys(FIELDS).forEach(function (f) { ALPHAS.forEach(function (a) { new Image().src = "assets/coal/fields/" + f + "_" + a + ".webp"; }); });

    var show = function (f) {
      var d = FIELDS[f];
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.field === f)); });
      label.textContent = d.name;
      trend.innerHTML = d.trend;
      bar.style.background = "linear-gradient(90deg, " + d.grad + ")";
      ticks.forEach(function (t, i) { t.textContent = d.ticks[i]; });
      imgs.forEach(function (img, i) {
        var src = "assets/coal/fields/" + f + "_" + ALPHAS[i] + ".webp";
        img.alt = d.name + " on the mid-plane of the jet at α = " + LABELS[i];
        if (calm) { img.src = src; return; }
        img.classList.add("is-swapping");
        setTimeout(function () { img.src = src; img.classList.remove("is-swapping"); }, 160);
      });
      peaks.forEach(function (s, i) { s.textContent = d.peaks[i]; if (window.shuffleNumbers) window.shuffleNumbers(s); });
    };
    buttons.forEach(function (b) { b.addEventListener("click", function () { show(b.dataset.field); }); });
  }

  // Results: pointing at one air ratio, or pressing its button, dims the other two
  document.querySelectorAll("#results, #physics").forEach(function (sec) {
    var held = "", keys = sec.querySelectorAll("[data-ratio]");
    var light = function (a) { if (a) sec.setAttribute("data-hot", a); else sec.removeAttribute("data-hot"); };
    sec.addEventListener("pointerover", function (e) {
      if (e.pointerType !== "mouse") return;
      var el = e.target.closest("[data-a], [data-ratio]");
      light(el ? el.dataset.a || el.dataset.ratio : held);
    });
    sec.addEventListener("pointerleave", function () { light(held); });
    keys.forEach(function (b) {
      b.parentNode.hidden = false;
      b.addEventListener("click", function () {
        held = held === b.dataset.ratio ? "" : b.dataset.ratio;
        keys.forEach(function (k) { k.setAttribute("aria-pressed", String(k.dataset.ratio === held)); });
        light(held);
      });
    });
  });

  // Results: the divider between the two temperature fields
  var compare = document.getElementById("compare");
  if (compare) {
    var view = compare.querySelector(".compare__view"), range = compare.querySelector("input");
    var split = function () {
      view.style.setProperty("--x", range.value + "%");
      range.setAttribute("aria-valuetext", range.value + "% α = 1.0, " + (100 - range.value) + "% α = 1.4");
    };
    range.addEventListener("input", split);
    window.addEventListener("pageshow", split);
    compare.hidden = false;
    split();
  }

  // Poster viewer
  var dlg = document.getElementById("viewer"), img = document.getElementById("viewer-img");
  if (dlg) {
    document.querySelectorAll("[data-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        img.src = b.dataset.view; img.alt = b.querySelector("img").alt;
        document.getElementById("viewer-h").textContent = b.dataset.title;
        document.getElementById("viewer-open").href = b.dataset.view;
        dlg.showModal();
      });
    });
    dlg.querySelector("[data-close]").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  }
})();
