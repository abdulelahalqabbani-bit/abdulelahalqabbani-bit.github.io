/* The research opener as a short film, real data only.
   1. A globe (Natural Earth 1:110m) turns to Saudi Arabia.  2. It zooms in; the 1:50m outlines take over.
   3. Saudi Arabia alone fills with its annual mean temperature (CHELSA V2.1, 1981-2010), hottest ground first.
   4. The temperature resolves into the three SBC 601 climate zones (the code's cooling degree-day classes applied to
      the grid), the zone boundaries draw, then the six simulated cities appear with their zones.
   Plays once when it comes into view; afterwards the reader can switch between temperature and zones, or play it again.
   With reduced motion it is a still of the last frame. */
(function () {
  'use strict';
  var box = document.getElementById('globe');
  var d3 = window.d3;
  if (!box || !d3 || !d3.geoOrthographic) return;
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv = box.querySelector('.gl-c'), ctx = cv.getContext('2d'), pinBox = box.querySelector('.gl-pins');
  var wrap = box.parentNode, key = wrap.querySelector('.gl-key'), ctl = wrap.querySelector('.gl-ctl');
  var L0 = [12, 8];                                     // the turn starts over Africa
  var T = { rot: [0.5, 3.0], zoom: [2.6, 5.4], heat: [5.6, 8.2], scale: 6.6, zones: [8.7, 9.9], lines: [9.7, 11.1], zlab: 10.5, cities: 11.2, end: 12.6 };
  var W = 0, H = 0, DPR = 1, D = null, F = null, s0 = 1, C = [45, 23.9];
  var IM = {}, work = null, wctx = null, tdat = null, hdat = null, out = null, lines = [], pins = [], zlabs = [];
  var played = false, raf = 0, t0 = 0, last = -1, view = 'zones';
  var proj = d3.geoOrthographic().clipAngle(90).precision(0.35), path = d3.geoPath(proj, ctx);
  var grat = d3.geoGraticule().step([15, 15])(), SPHERE = { type: 'Sphere' };
  var land, borders, region, sau;

  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function span(t, a) { return clamp((t - a[0]) / (a[1] - a[0])); }
  function inout(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function sine(x) { return -(Math.cos(Math.PI * x) - 1) / 2; }
  function lerp(a, b, u) { return a + (b - a) * u; }

  function size() {
    var r = box.getBoundingClientRect();
    if (!r.width) return false;
    W = r.width; H = r.height; DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    s0 = Math.min(W, H) * 0.41;
    if (D) {                                            // the final view is fixed in the data, so the images register with it
      F = { s: D.final.k * W, t: [D.final.a * W, D.final.b * W] };
      lines = ['3500', '5000'].reduce(function (acc, lev) {
        return acc.concat(D.zlines[lev].map(function (ln) {
          var pts = ln.map(function (p) { return [p[0] * W, p[1] * H]; }), len = [0];
          for (var i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          return { pts: pts, len: len };
        }));
      }, []);
      placePins();
    }
    return true;
  }

  function prepReveal() {                               // 600 px working copy: temperature (8-bit) and colour
    var n = 600;
    work = document.createElement('canvas'); work.width = work.height = n; wctx = work.getContext('2d');
    wctx.drawImage(IM.temp, 0, 0, n, n); tdat = wctx.getImageData(0, 0, n, n).data;
    wctx.clearRect(0, 0, n, n); wctx.drawImage(IM.heat, 0, 0, n, n); hdat = wctx.getImageData(0, 0, n, n).data;
    out = wctx.createImageData(n, n);
  }
  function reveal(q) {                                  // cells at or above the threshold, hottest first
    var o = out.data, th = Math.max(1, Math.round(q));
    for (var i = 0, j = 0; i < tdat.length; i += 4, j++) {
      if (tdat[i] >= th) { o[i] = hdat[i]; o[i + 1] = hdat[i + 1]; o[i + 2] = hdat[i + 2]; o[i + 3] = hdat[i + 3]; }
      else o[i + 3] = 0;
    }
    wctx.putImageData(out, 0, 0);
    return work;
  }

  function placePins() {
    pinBox.innerHTML = '';
    proj.rotate([-C[0], -C[1]]).scale(F.s).translate(F.t);
    var left = { Makkah: 1, Madinah: 1, Dhahran: 1 };
    pins = D.cities.map(function (c) {
      var p = proj([c.lon, c.lat]), el = document.createElement('span');
      el.className = 'gl-pin' + (left[c.n] ? ' end' : '') + (c.n === 'Abha' ? ' abha' : '');
      el.style.left = (p[0] / W * 100).toFixed(2) + '%';
      el.style.top = (p[1] / H * 100).toFixed(2) + '%';
      el.innerHTML = '<i></i><b>' + c.n + '</b><em>' + c.z + '</em>';
      pinBox.appendChild(el);
      return el;
    });
    var names = { 1: 'Zone 1<small>extremely hot</small>', 2: 'Zone 2<small>very hot</small>', 3: 'Zone 3<small>hot</small>' };
    zlabs = Object.keys(D.zlabels).map(function (z) {
      var el = document.createElement('span'), p = D.zlabels[z];
      el.className = 'gl-zl z' + z;
      el.style.left = (p[0] * 100).toFixed(2) + '%'; el.style.top = (p[1] * 100).toFixed(2) + '%';
      el.innerHTML = names[z];
      pinBox.appendChild(el);
      return el;
    });
  }

  function partial(l, u) {                              // a boundary drawn to fraction u of its length
    var L = l.len[l.len.length - 1] * u, P = l.pts;
    ctx.moveTo(P[0][0], P[0][1]);
    for (var i = 1; i < P.length; i++) {
      if (l.len[i] <= L) ctx.lineTo(P[i][0], P[i][1]);
      else { var f = (L - l.len[i - 1]) / (l.len[i] - l.len[i - 1]); ctx.lineTo(lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][1], P[i][1], f)); break; }
    }
  }

  function draw(t) {
    var a = clamp(t / 0.9), r = sine(span(t, T.rot)), z = inout(span(t, T.zoom)), h = span(t, T.heat);
    var zf = inout(span(t, T.zones)), lf = inout(span(t, T.lines)), reg = clamp((z - 0.35) / 0.5);
    if (t >= T.end && view === 'temp') { zf = 0; lf = 0; }
    var lon = lerp(L0[0], C[0], r), lat = lerp(L0[1], C[1], r);
    proj.rotate([-lon, -lat]).scale(s0 * Math.pow(F.s / s0, z)).translate([lerp(W / 2, F.t[0], z), lerp(H / 2, F.t[1], z)]);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalAlpha = a;
    ctx.beginPath(); path(SPHERE); ctx.fillStyle = '#131B25'; ctx.fill();
    ctx.beginPath(); path(grat); ctx.strokeStyle = 'rgba(120,151,217,.13)'; ctx.lineWidth = 0.8; ctx.stroke();
    var dim = 1 - 0.35 * h;
    if (reg < 1) {
      ctx.globalAlpha = a * (1 - reg) * dim;
      ctx.beginPath(); path(land); ctx.fillStyle = '#212C39'; ctx.fill(); ctx.strokeStyle = 'rgba(201,199,191,.30)'; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.beginPath(); path(borders); ctx.strokeStyle = 'rgba(201,199,191,.16)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    if (reg > 0) {
      ctx.globalAlpha = a * reg * dim;
      region.forEach(function (f) {
        ctx.beginPath(); path(f); ctx.fillStyle = '#212C39'; ctx.fill(); ctx.strokeStyle = 'rgba(201,199,191,.26)'; ctx.lineWidth = 0.8; ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
    if (reg > 0) { ctx.globalAlpha = a * reg; ctx.beginPath(); path(sau); ctx.fillStyle = '#212C39'; ctx.fill(); ctx.globalAlpha = 1; }
    if (h > 0 && h < 1 && work) ctx.drawImage(reveal(lerp(256, 1, inout(h))), 0, 0, W, H);
    else if (h >= 1) {
      if (zf < 1) ctx.drawImage(IM.heat, 0, 0, W, H);
      if (zf > 0) { ctx.globalAlpha = zf; ctx.drawImage(IM.zones, 0, 0, W, H); ctx.globalAlpha = 1; }
    }
    if (lf > 0) {
      ctx.strokeStyle = 'rgba(242,240,233,.92)'; ctx.lineWidth = 1.15;
      ctx.beginPath(); lines.forEach(function (l) { partial(l, lf); }); ctx.stroke();
    }
    if (reg > 0) {
      ctx.globalAlpha = a * reg;
      ctx.beginPath(); path(sau); ctx.strokeStyle = 'rgba(232,230,223,' + (0.55 + 0.4 * h).toFixed(2) + ')'; ctx.lineWidth = 1.1 + 0.3 * h; ctx.stroke();
    }
    ctx.globalAlpha = a * (1 - z);
    ctx.beginPath(); path(SPHERE); ctx.strokeStyle = 'rgba(120,151,217,.45)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.globalAlpha = 1;
    var zonesOn = t >= T.end ? view === 'zones' : t >= T.zones[0];
    if (key) {
      key.classList.toggle('k-temp', t >= T.scale && !(t >= T.end ? view === 'zones' : t >= T.zones[0] + 0.6));
      key.classList.toggle('k-zones', t >= T.end ? view === 'zones' : t >= T.zones[0] + 0.6);
    }
    zlabs.forEach(function (el) { el.classList.toggle('on', zonesOn && t >= T.zlab); });
    pins.forEach(function (el) { el.classList.toggle('on', t >= T.cities); });
    if (last < 0) box.classList.add('live');
    last = t;
  }

  function tick(now) {
    var t = (now - t0) / 1000;
    draw(Math.min(t, T.end));
    if (t < T.end) raf = requestAnimationFrame(tick);
    else { raf = 0; played = true; if (ctl) ctl.hidden = false; }
  }
  function play(again) {
    if ((played && !again) || raf || !D || !size()) return;
    if (RM) { played = true; draw(T.end); if (ctl) ctl.hidden = false; return; }
    if (!work) prepReveal();
    view = 'zones'; sync();
    box.classList.add('film');
    t0 = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    if (!ctl) return;
    Array.prototype.forEach.call(ctl.querySelectorAll('[data-v]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === view ? 'true' : 'false'); });
  }
  if (ctl) ctl.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || raf) return;
    if (b.hasAttribute('data-again')) { play(true); return; }
    view = b.getAttribute('data-v'); sync(); draw(T.end);
  });

  function img(src) { return new Promise(function (ok, no) { var i = new Image(); i.decoding = 'async'; i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }
  function load() {
    if (D || load.busy) return;
    load.busy = true;
    Promise.all([fetch('data/globe.json').then(function (r) { return r.json(); }), img('img/gl-heat.webp'), img('img/gl-zones.webp'), img('img/gl-temp.png')]).then(function (res) {
      var d = res[0]; IM.heat = res[1]; IM.zones = res[2]; IM.temp = res[3];
      land = { type: 'MultiPolygon', coordinates: d.land };
      borders = { type: 'MultiLineString', coordinates: d.borders };
      region = d.region.filter(function (f) { return f.a3 !== 'SAU'; }).map(function (f) { return { type: 'MultiPolygon', coordinates: f.rings }; });
      sau = { type: 'MultiPolygon', coordinates: d.sau };
      C = d.final.c;
      D = d;
      size();
      if (box.getAttribute('data-seen')) play();
    }).catch(function (e) { if (window.console) console.error('globe', e); });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) load(); }, { rootMargin: '150% 0px' }).observe(box);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { box.setAttribute('data-seen', '1'); play(); io.disconnect(); } });
    }, { threshold: 0.45 });
    io.observe(box);
  } else { box.setAttribute('data-seen', '1'); load(); }

  if ('ResizeObserver' in window) {
    var rw = 0;
    new ResizeObserver(function () {
      var w = box.getBoundingClientRect().width;
      if (!D || Math.abs(w - rw) < 2) return;
      rw = w; size();
      if (!raf && last >= 0) draw(last);
    }).observe(box);
  }
})();
