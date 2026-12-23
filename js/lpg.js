/* LPG pool-fire CFD page: the vessel drawing, the time slider, the flow-field notes,
   readable chart text and the poster viewer. Nothing moves until the visitor asks.
   The drawing is driven by the Fluent histories in js/lpg-data.js (window.LPG_DATA). */
(() => {
  'use strict';
  const D = window.LPG_DATA;
  const $ = (s, r = document) => r.querySelector(s);

  /* ---------- Cases: which walls are in the fire ---------- */
  const CASES = {
    A: { name: 'A · Full engulfment', walls: 'all four walls in the fire', heat: { b: 1, t: 1, l: 1, r: 1 }, colour: '#F2F4F5' },
    B: { name: 'B · Bottom', walls: 'fire under the liquid side', heat: { b: 1, t: 0, l: 0, r: 0 }, colour: '#4FC3F7' },
    C: { name: 'C · Heads', walls: 'fire on both ends', heat: { b: 0, t: 0, l: 1, r: 1 }, colour: '#FFB627' },
    D: { name: 'D · Bottom and heads', walls: 'three walls in the fire, crown clear', heat: { b: 1, t: 0, l: 1, r: 1 }, colour: '#B392F0' }
  };

  /* ---------- Colour ramps, same knots as the poster ---------- */
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const FIRE = ['#0B1030', '#24185A', '#5B1A73', '#A0255F', '#D9433A', '#F57A1F', '#FDBB3E', '#FFF1BF'].map(hex);
  const METAL = ['#3A4048', '#5E3A33', '#A2341E', '#E8561A', '#FF9A3C', '#FFE7B0'].map(hex);
  const TK = [[280, 300, 320, 340, 400, 600, 1000], [0, .2, .4, .55, .7, .85, 1]];
  const WK = [[280, 400, 600, 800, 1050], [0, .25, .5, .75, 1]];
  const knot = (T, k) => {
    const [x, y] = k; if (T <= x[0]) return 0; if (T >= x[x.length - 1]) return 1;
    for (let i = 1; i < x.length; i++) if (T <= x[i]) return y[i - 1] + (y[i] - y[i - 1]) * (T - x[i - 1]) / (x[i] - x[i - 1]);
    return 1;
  };
  const ramp = (stops, f) => {
    const p = Math.min(.9999, Math.max(0, f)) * (stops.length - 1), i = Math.floor(p), u = p - i, a = stops[i], b = stops[i + 1];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  };
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const fluidC = T => ramp(FIRE, knot(T, TK));
  const steelC = T => ramp(METAL, knot(T, WK));

  /* ---------- State: the drawing opens at the end of the run ---------- */
  const END = 400.5;
  let caseId = 'A', t = END;

  const sample = (key, time) => {
    time = Math.min(END, Math.max(0, time));
    const s = D[caseId], i = Math.min(s.t.length - 2, Math.floor(time / 2.5));
    const u = Math.min(1, Math.max(0, (time - s.t[i]) / (s.t[i + 1] - s.t[i])));
    return s[key][i] + (s[key][i + 1] - s[key][i]) * u;
  };

  /* ---------- Readouts and time slider ---------- */
  const rt = $('#r-t'), rp = $('#r-p'), rs = $('#r-s'), rf = $('#r-f'), scrub = $('#scrub'), head = $('#head');
  const pathFor = id => {
    const s = D[id]; let d = '';
    s.t.forEach((x, i) => { d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (100 - (s.p[i] - 5.4) / (11.6 - 5.4) * 100).toFixed(2); });
    return d;
  };
  const drawTrack = () => {
    $('#ghost').setAttribute('d', Object.keys(CASES).filter(k => k !== caseId).map(pathFor).join(''));
    $('#live').setAttribute('d', pathFor(caseId));
    $('#track').style.setProperty('--c', CASES[caseId].colour);
  };
  const updateReadout = () => {
    const p = sample('p', t);
    rt.textContent = Math.floor(t);
    rp.textContent = p.toFixed(2);
    rs.textContent = Math.round(sample('tsx', t));
    rf.textContent = Math.round(sample('tf', t));
    scrub.value = t;
    scrub.setAttribute('aria-valuetext', `${Math.floor(t)} s, ${p.toFixed(2)} bar`);
    head.setAttribute('x1', t); head.setAttribute('x2', t);
  };

  document.querySelectorAll('.cases button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.case === caseId) return;
    prevCase = caseId; caseId = b.dataset.case; startWipe();
    document.querySelectorAll('.cases button').forEach(o => o.setAttribute('aria-pressed', o === b));
    $('#case-name').textContent = CASES[caseId].name;
    $('#case-walls').textContent = CASES[caseId].walls;
    drawTrack(); updateReadout(); draw();
  }));
  scrub.addEventListener('input', () => { t = +scrub.value; updateReadout(); draw(); });

  /* ---------- Play: runs the clock over the Fluent histories; the drawing stays at 400 s ---------- */
  const PLAY_SECONDS = 8;   // how long the 400 s take on screen
  const play = $('#play');
  let playing = false, run = 0;   // run: only the newest start may move the clock
  const setPlaying = on => {
    playing = !!on; run++;
    play.classList.toggle('is-playing', !!on);
    play.textContent = on ? 'Pause' : 'Play';
    play.setAttribute('aria-label', on ? 'Pause the history' : 'Play the 400 second history');
  };
  play.hidden = false;
  document.documentElement.classList.add('has-play');
  play.addEventListener('click', () => {
    if (playing) { setPlaying(false); return; }
    if (t >= END) t = 0;
    setPlaying(true);
    let last = performance.now();
    const mine = run;
    const step = now => {
      if (!playing || mine !== run) return;
      t = Math.min(END, t + Math.min(100, Math.max(0, now - last)) / 1000 * END / PLAY_SECONDS); last = now;
      updateReadout();
      if (t >= END) setPlaying(false); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  addEventListener('pageshow', () => updateReadout());   // browsers put back an old slider value on Back
  ['pointerdown', 'keydown', 'input'].forEach(n => scrub.addEventListener(n, e => { if (playing && e.key !== 'Tab') setPlaying(false); }));

  /* ---------- The vessel, drawn like a section view ---------- */
  const cv = $('#tank'), ctx = cv.getContext('2d');
  const R = 0.85, HALF = 2.0, HEAD = 0.44, WALL = 0.06;   // metres; wall drawn thicker than its 11.85 mm to be seen
  let W = 0, H = 0, S = 1, cx = 0, cy = 0;
  const X = x => cx + x * S, Y = y => cy - y * S;
  const MONO = '"JetBrains Mono", ui-monospace, monospace';

  const resize = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = W < 640 ? 0 : 58;   // room for the legend lines above the drawing
    S = Math.min(W / (W < 600 ? 6.4 : 6.6), (H - top) / 2.75); cx = W / 2; cy = top + (H - top) * .5;
  };

  const outline = (inset = 0) => {
    const r = R - inset, h = HEAD - inset;
    ctx.beginPath();
    ctx.moveTo(X(-HALF), Y(r)); ctx.lineTo(X(HALF), Y(r));
    ctx.ellipse(X(HALF), Y(0), h * S, r * S, 0, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(X(-HALF), Y(-r));
    ctx.ellipse(X(-HALF), Y(0), h * S, r * S, 0, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
  };

  // a dimension line with ticks and a centred label
  const dim = (x1, y1, x2, y2, label, vertical) => {
    ctx.strokeStyle = 'rgba(140,150,160,.7)'; ctx.fillStyle = 'rgba(160,170,180,.95)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const tk = 5;
    ctx.beginPath();
    if (vertical) { ctx.moveTo(x1 - tk, y1); ctx.lineTo(x1 + tk, y1); ctx.moveTo(x2 - tk, y2); ctx.lineTo(x2 + tk, y2); }
    else { ctx.moveTo(x1, y1 - tk); ctx.lineTo(x1, y1 + tk); ctx.moveTo(x2, y2 - tk); ctx.lineTo(x2, y2 + tk); }
    ctx.stroke();
    ctx.save();
    ctx.font = `400 ${fs}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, w = ctx.measureText(label).width + 10;
    if (vertical) { ctx.translate(mx, my); ctx.rotate(-Math.PI / 2); ctx.fillStyle = '#0F1216'; ctx.fillRect(-w / 2, -fs, w, fs * 2); ctx.fillStyle = 'rgba(160,170,180,.95)'; ctx.fillText(label, 0, 0); }
    else { ctx.fillStyle = '#0F1216'; ctx.fillRect(mx - w / 2, my - fs, w, fs * 2); ctx.fillStyle = 'rgba(160,170,180,.95)'; ctx.fillText(label, mx, my); }
    ctx.restore();
  };
  let fs = 11;

  // the four 400 s Fluent fields (transparent renders), extent in metres as in the poster's fields.py
  const EXT = [-2.56, 2.56, -0.955, 0.955];
  const FIELD = {};
  Object.keys(CASES).forEach(k => { const im = new Image(); im.decoding = 'async'; im.onload = () => k === caseId && draw(); im.src = `assets/lpg/field_${k}.webp`; FIELD[k] = im; });

  // 400 s temperature of the nearest Fluent cell, from js/lpg-probe.js
  const PR = window.LPG_PROBE, GRID = {};
  if (PR) Object.keys(CASES).forEach(k => {
    const b = atob(PR[k]), a = new Uint16Array(b.length / 2);
    for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8);
    GRID[k] = a;
  });
  const cellAt = (k, x, y) => {
    if (!GRID[k]) return null;
    const i = Math.floor((x - PR.ext[0]) / (PR.ext[1] - PR.ext[0]) * PR.w), j = Math.floor((PR.ext[3] - y) / (PR.ext[3] - PR.ext[2]) * PR.h);
    if (i < 0 || j < 0 || i >= PR.w || j >= PR.h) return null;
    const c = GRID[k][j * PR.w + i];
    return c ? { T: c & 4095, phase: c >> 12 } : null;
  };
  const HOT = {};
  const hottest = k => {
    if (HOT[k] || !GRID[k]) return HOT[k] || null;
    let best = -1, at = 0;
    GRID[k].forEach((c, i) => { if (c >> 12 === 2 && (c & 4095) > best) { best = c & 4095; at = i; } });
    const i = at % PR.w, j = Math.floor(at / PR.w);
    return (HOT[k] = { x: PR.ext[0] + (i + .5) / PR.w * (PR.ext[1] - PR.ext[0]), y: PR.ext[3] - (j + .5) / PR.h * (PR.ext[3] - PR.ext[2]) });
  };
  let probe = null, prevCase = caseId, wipe = 1;

  const draw = () => {
    if (!W) return;
    fs = W < 600 ? 9.5 : 11;
    const level = sample('lv', END);
    ctx.clearRect(0, 0, W, H);

    // the real Fluent field of the chosen case at 400 s; a new case crossfades in over the old one
    const surf = Y(level), x0 = X(EXT[0]), y0 = Y(EXT[3]), fw = (EXT[1] - EXT[0]) * S, fh = (EXT[3] - EXT[2]) * S;
    const now = FIELD[caseId], was = FIELD[prevCase];
    const ready = im => im && im.complete && im.naturalWidth > 0;
    // both renders have transparent grounds, so each gets its own opacity: nothing of the
    // old case shows through the new one once the fade ends
    if (wipe < 1 && ready(was)) { ctx.globalAlpha = 1 - wipe; ctx.drawImage(was, x0, y0, fw, fh); }
    if (ready(now)) { ctx.globalAlpha = wipe; ctx.drawImage(now, x0, y0, fw, fh); }
    ctx.globalAlpha = 1;

    // dimensions, as on the poster's drawing
    const yDim = Y(-R - .42);
    dim(X(-HALF - HEAD), yDim, X(HALF + HEAD), yDim, '4880 mm');
    const xDim = X(HALF + HEAD + .42);
    dim(xDim, Y(R), xDim, Y(-R), 'Ø1700 mm', true);
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(140,150,160,.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(-HALF - HEAD), Y(-R)); ctx.lineTo(X(-HALF - HEAD), yDim + 6);
    ctx.moveTo(X(HALF + HEAD), Y(-R)); ctx.lineTo(X(HALF + HEAD), yDim + 6);
    ctx.moveTo(X(HALF), Y(R)); ctx.lineTo(xDim + 6, Y(R));
    ctx.moveTo(X(HALF), Y(-R)); ctx.lineTo(xDim + 6, Y(-R));
    ctx.stroke(); ctx.setLineDash([]);

    // labels on the drawing
    ctx.font = `400 ${fs}px ${MONO}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = '#4FC3F7';
    ctx.fillText(`liquid level +${level.toFixed(3)} m`, X(-HALF + .12), surf - fs * 1.1);
    // temperature probe: rests on the hottest steel until the visitor points somewhere
    const pr = probe || hottest(caseId);
    if (pr && ready(now)) {
      ctx.globalAlpha = wipe * wipe;   // the probe arrives with the new field
      const v = cellAt(caseId, pr.x, pr.y);
      if (v) {
        const px = X(pr.x), py = Y(pr.y), kind = v.phase === 2 ? 'steel' : v.phase === 1 ? 'liquid' : 'vapour';
        ctx.strokeStyle = 'rgba(233,237,240,.9)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px - 12, py); ctx.lineTo(px - 8, py); ctx.moveTo(px + 8, py); ctx.lineTo(px + 12, py);
        ctx.moveTo(px, py - 12); ctx.lineTo(px, py - 8); ctx.moveTo(px, py + 8); ctx.lineTo(px, py + 12); ctx.stroke();
        const label = `${v.T} K · ${kind}${probe ? '' : ', hottest steel'}`;
        ctx.font = `500 ${fs}px ${MONO}`; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width + 14, th = fs + 10;
        let lx = px + 16, ly = py - 16 - th;
        if (lx + tw > W - 8) lx = px - 16 - tw;
        if (ly < 4) ly = py + 16;
        lx = Math.max(4, Math.min(lx, W - tw - 4));
        ctx.fillStyle = 'rgba(10,12,15,.88)'; ctx.fillRect(lx, ly, tw, th);
        ctx.strokeStyle = v.phase === 2 ? rgb(steelC(v.T)) : 'rgba(233,237,240,.35)'; ctx.strokeRect(lx + .5, ly + .5, tw - 1, th - 1);
        ctx.fillStyle = '#E9EDF0'; ctx.textAlign = 'left'; ctx.fillText(label, lx + 7, ly + th / 2 + .5);
      }
      ctx.globalAlpha = 1;
    }
  };

  // a new case crossfades in; ease-in-out so it neither jumps at the start nor crawls at the end
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let wipeRun = 0;
  function startWipe() {
    if (calm) { wipe = 1; return; }
    const id = ++wipeRun, t0 = performance.now(), DUR = 420;
    wipe = 0;
    const step = now => {
      if (id !== wipeRun) return;
      const p = Math.min(1, (now - t0) / DUR);
      wipe = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      draw();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // pointing at the tank moves the probe; leaving it puts the probe back on the hottest steel
  const toMetres = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - cx) / S, y: (cy - (e.clientY - r.top)) / S }; };
  const point = e => { const m = toMetres(e); probe = cellAt(caseId, m.x, m.y) ? m : null; draw(); };
  cv.addEventListener('pointermove', point);
  cv.addEventListener('pointerdown', point);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { probe = null; draw(); } });

  new ResizeObserver(() => { resize(); draw(); }).observe(cv);
  resize(); drawTrack(); updateReadout(); draw();
  document.fonts && document.fonts.ready.then(draw);

  /* ---------- Flow-field notes and pins light each other; pressing a pin goes to its note ---------- */
  document.querySelectorAll('.notes li').forEach(li => {
    const pin = $(`.pin[data-pin="${li.dataset.note}"]`);
    if (!pin) return;
    const on = v => () => { pin.classList.toggle('on', v); li.classList.toggle('on', v); };
    [li, pin].forEach(el => {
      el.addEventListener('mouseenter', on(true)); el.addEventListener('mouseleave', on(false));
      el.addEventListener('focus', on(true)); el.addEventListener('blur', on(false));
    });
    pin.addEventListener('click', () => { li.focus({ preventScroll: true }); li.scrollIntoView({ block: 'nearest' }); });
  });

  /* ---------- Chart text at a readable size: the charts scale with their box, so the font size is set back ---------- */
  const charts = [...document.querySelectorAll('svg.draw')];
  const fitText = () => charts.forEach(svg => {
    const w = svg.getBoundingClientRect().width; if (!w) return;
    svg.style.setProperty('--fs', Math.min(12.5, Math.max(6.5, 11 * 508 / w)) + 'px');
  });
  new ResizeObserver(fitText).observe(document.body); fitText();

  /* ---------- Poster viewer ---------- */
  const dlg = $('#viewer'), img = $('#viewer-img');
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
    img.src = b.dataset.view; img.alt = b.querySelector('img').alt; $('#viewer-h').textContent = b.dataset.title; $('#viewer-open').href = b.dataset.view;
    dlg.showModal();
  }));
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.matches('[data-close]')) dlg.close(); });
})();
