/* Motion for the portfolio: one calm language across the site.
   - Cover: the name rises line by line; then the register fills, every sheet of four drawing sets, discipline by discipline.
   - Every heading rises from behind a mask; words, figures and charts arrive once, in reading order.
   - Chapter openers: the picture settles as it arrives, the outlined numeral drifts slower than the page.
   - Desktop only: wheel scrolling is smoothed, and four engineering sequences pin while the scroll plays them
     (the test box, the wall, the hospital floors and dome, the museum's systems). The tower plays like a short film
     on every screen (site.js), so it adds no scroll length.
   Without JavaScript, or with reduced motion, everything is simply there. */
(function () {
  'use strict';
  var g = window.gsap, ST = window.ScrollTrigger;
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!g || !ST || RM) return;
  g.registerPlugin(ST);
  if (window.SplitText) g.registerPlugin(window.SplitText);

  var EASE = 'power4.out';            // close to cubic-bezier(.22, 1, .36, 1)
  var DESK = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;
  var root = document.documentElement;
  root.classList.add('motion');
  if (!document.getElementById('cover')) root.classList.remove('pre-motion');
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function safe(name, fn) { try { fn(); } catch (e) { if (window.console) console.error('motion:' + name, e); } }

  /* one-time arrivals. A trigger fires when its element reaches the fold line; a sweep after every
     scroll stop and refresh catches anything a jump carried past without entering. */
  var sweeps = [], pending = [];
  function onceIn(el, fn, at) {
    var line = at || 0.84, done = false;
    function run() { if (!done) { done = true; fn(); } }
    pending.push({ el: el, run: run, line: line, done: function () { return done; } });
    ST.create({ trigger: el, start: 'top ' + Math.round(line * 100) + '%', once: true, onEnter: run });
  }
  sweeps.push(function () {
    var vh = window.innerHeight;
    pending = pending.filter(function (p) {
      if (p.done()) return false;
      if (p.el.getBoundingClientRect().top < vh * p.line) { p.run(); return false; }
      return true;
    });
  });
  function sweep() { sweeps.forEach(function (f) { safe('sweep', f); }); }
  ST.addEventListener('scrollEnd', sweep);
  ST.addEventListener('refresh', sweep);

  /* ------------------------------------------------------------ smooth wheel scrolling and anchor jumps */
  var lenis = null;
  safe('lenis', function () {
    if (!DESK || !window.Lenis) return;
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
    lenis.on('scroll', ST.update);
    g.ticker.add(function (t) { lenis.raf(t * 1000); });
    g.ticker.lagSmoothing(0);
  });
  function scrollToY(y) {
    if (lenis) lenis.scrollTo(y, { duration: 1.4 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  }
  safe('anchors', function () {
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var t = document.getElementById(id.slice(1));
      if (!t) return;
      e.preventDefault();
      var y = t.getBoundingClientRect().top + window.scrollY - 8;
      if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else window.scrollTo({ top: y, behavior: 'smooth' });
      if (history.replaceState) history.replaceState(null, '', id);
    });
  });

  /* ------------------------------------------------------------ header steps aside while reading down */
  safe('header', function () {
    var h = $('#header');
    if (!h) return;
    ST.create({ start: 0, end: 'max', onUpdate: function (self) {
      var y = self.scroll();
      if (y > 480 && self.direction === 1) h.classList.add('hide');
      else if (self.direction === -1 || y < 480) h.classList.remove('hide');
    } });
  });

  /* ------------------------------------------------------------ the investigation line
     One line runs through the seven projects. Each drawing on it carries its own timing (data-t, data-d, seconds),
     set where it was traced; this script only plays it. The line is drawn once, at a steady pace, and the drawings
     build as it reaches them; afterwards light runs along it while it is on screen. */
  function trim(svg) {                         // the line and its flow run exactly to the edges of the band
    var th = $('.ln-th', svg), host = svg.closest('section'), m = svg.getScreenCTM();
    if (!th || !host || !m || !svg.getBoundingClientRect().width) return null;
    var inv = m.inverse(), r = host.getBoundingClientRect(), p = svg.createSVGPoint(), y = th.getAttribute('data-y');
    p.y = 0; p.x = r.left; var xl = p.matrixTransform(inv).x - 2;
    p.x = r.right; var xr = p.matrixTransform(inv).x + 2;
    th.setAttribute('d', 'M' + xl.toFixed(1) + ',' + y + ' H' + xr.toFixed(1));
    $$('.ln-fl', svg).forEach(function (fl) {
      var segs = fl.getAttribute('data-segs').split(';').map(function (s) { return s.split(',').map(Number); }), w = fl.getAttribute('data-seg');
      if (w !== 'out') segs[0][0] = xl;
      if (w !== 'in') segs[segs.length - 1][1] = xr;
      fl.setAttribute('d', segs.map(function (s) { return 'M' + s[0].toFixed(1) + ',' + y + ' H' + s[1].toFixed(1); }).join(' '));
    });
    return { xl: xl, xr: xr };
  }
  function drawIn(tl, el, at, dur, ease) {
    tl.fromTo(el, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: dur, ease: ease || 'power1.inOut' }, at);
  }
  function partsIn(tl, grp, at) {               // every path and label of one drawing, at the times its builder set
    $$('[data-t]', grp).forEach(function (el) {
      var t = at + (+el.getAttribute('data-t') || 0);
      if (el.tagName.toLowerCase() === 'text') tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'none' }, t);
      else drawIn(tl, el, t, +el.getAttribute('data-d') || 0.8);
    });
  }
  function uOf(p) { return Math.acos(1 - 2 * Math.max(0, Math.min(1, p))) / Math.PI; }   // when sine.inOut reaches p
  function liveWhileSeen(el, target) {          // light runs along the line only while it is on screen
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) { es.forEach(function (e) { (target || el).classList.toggle('ln-paused', !e.isIntersecting); }); }).observe(el);
  }
  var trimmed = [];
  function lineIntro(tl, t0) {
    var box = $('#inv');
    if (!box) return 0;
    var svg = $('.inv-svg', box), ol = $('.inv-st', box), lis = $$('li[data-i]', ol), pts = $$('li.inv-pt', ol), T = 3.6;
    var e = svg ? trim(svg) : null;
    if (e) {                                    // wide screens: one line across, seven drawings on it
      trimmed.push(svg);
      var th = $('.ln-th', svg), CW = svg.viewBox.baseVal.width;
      var arr = svg.getAttribute('data-arrive').split(',').map(Number);
      drawIn(tl, th, t0, T, 'sine.inOut');
      $$('.ln-st', svg).forEach(function (grp, i) {
        var ta = t0 + T * uOf((arr[i] * CW - e.xl) / (e.xr - e.xl)), nd = $('.ln-nd[data-i="' + i + '"]', svg);
        if (nd) { tl.fromTo(nd, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'none' }, ta - 0.08); tl.call(function () { nd.classList.add('on'); }, null, ta + 0.2); }
        partsIn(tl, grp, ta);
        if (lis[i]) tl.fromTo(lis[i], { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: EASE }, ta + 0.1);
      });
      $$('.inv-ph', box).forEach(function (ph, k) { tl.fromTo(ph, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'none' }, t0 + (k ? T * 0.5 : 0)); });
      tl.call(function () { $$('.ln-fl', svg).forEach(function (f) { f.classList.add('on'); }); }, null, t0 + T);
    } else {                                    // phones: the line runs down the list
      tl.fromTo(ol, { '--lp': 0 }, { '--lp': 1, duration: T, ease: 'sine.inOut' }, t0);
      var H = ol.offsetHeight || 1;
      lis.forEach(function (li) {
        var ta = t0 + T * uOf(li.offsetTop / H), vg = $('.inv-vg', li);
        tl.fromTo(li, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: EASE }, ta);
        tl.call(function () { li.classList.add('on'); }, null, ta + 0.15);
        if (vg) partsIn(tl, vg, ta + 0.1);
      });
      pts.forEach(function (li) { tl.fromTo(li, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'none' }, t0 + T * uOf(li.offsetTop / H)); });
      tl.call(function () { ol.classList.add('flow'); }, null, t0 + T);
    }
    return t0 + T;
  }

  /* ------------------------------------------------------------ cover: the name rises; then the register fills, discipline by
     discipline, every sheet of the four drawing sets landing in its place as its discipline is named. */
  safe('cover', function () {
    var cover = $('#cover');
    if (!cover) return;
    root.classList.remove('pre-motion');
    var wall = $('#rg-wall'), keys = $$('#rg-key li');
    var tl = g.timeline({ defaults: { ease: EASE }, delay: 0.1 });
    tl.from('.cover-kicker', { opacity: 0, y: 14, duration: 0.7 }, 0.15)
      .from('.cover-name .ln > span', { yPercent: 135, duration: 1.1, stagger: 0.12 }, 0.25)
      .from('.cover-role', { opacity: 0, y: 14, duration: 0.8 }, 0.6)
      .from('.cover-line', { opacity: 0, y: 16, duration: 0.9 }, 0.75)
      .from('.cover-scroll', { opacity: 0, duration: 0.6 }, 1.1)
      .from('.cover-scroll i', { scaleX: 0, duration: 0.9, ease: 'power3.inOut' }, 1.1);
    var t = 0.7, all = [];
    keys.forEach(function (li) {
      var d = li.getAttribute('data-d'), ts = $$('.rg-t[data-d="' + d + '"]', wall), each = Math.min(0.014, 0.6 / Math.max(ts.length, 1));
      all = all.concat(ts);
      tl.fromTo(li, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, t)
        .fromTo(ts, { opacity: 0, scale: 0.9 }, { opacity: 0.84, scale: 1, duration: 0.55, ease: 'power2.out', stagger: each }, t);
      t += 0.16 + ts.length * each * 0.55;
    });
    tl.fromTo('.rg-cap', { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'none' }, t + 0.2)
      .set(all, { clearProps: 'opacity,transform,scale' });
    g.to('.cv-top', { y: -50, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: cover, start: '20% top', end: 'bottom top', scrub: true } });
  });

  /* ------------------------------------------------------------ contents: the line runs through the seven projects once it is
     on screen, and each drawing builds as the line reaches it */
  safe('contents', function () {
    var sec = $('#contents');
    if (!sec || !$('#inv')) return;
    var tl = g.timeline({ paused: true });
    lineIntro(tl, 0.1);
    liveWhileSeen(sec);
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { tl.play(); io.disconnect(); } }); },
        { rootMargin: '0px 0px -25% 0px', threshold: 0 });
      io.observe(sec);
    } else tl.progress(1);
  });

  /* ------------------------------------------------------------ the band that opens each chapter: the line turns into the project
     Plays like a short film once half of it is on screen: the line comes in from the left edge, the drawing builds on it
     in the order it was built, the line runs on to the right edge, and then light keeps moving along it. */
  safe('handovers', function () {
    $$('.handover').forEach(function (band) {
      var svg = $('.ho-svg', band), e = svg ? trim(svg) : null;
      if (!e) return;
      trimmed.push(svg);
      var th = $('.ln-th', svg), grp = $('.ln-st', svg), cap = $('.ho-cap', band);
      var fb = Math.max(0, Math.min(1, (+th.getAttribute('data-b') - e.xl) / (e.xr - e.xl)));
      var flIn = $('.ln-fl[data-seg="in"]', svg), flOut = $('.ln-fl[data-seg="out"]', svg), K = 0.85;
      var tl = g.timeline({ paused: true });
      tl.fromTo($$('.ho-k > *', band), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.8, ease: EASE, stagger: 0.08 }, 0);
      tl.fromTo(th, { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 1 - fb, duration: 1.1, ease: 'power1.inOut' }, 0);
      if (flIn) tl.call(function () { flIn.classList.add('on'); }, null, 1.0);   // light runs in along the line at once
      var t0 = 0.75, tEnd = t0 + K * (+svg.getAttribute('data-end') || 3);
      $$('[data-t]', grp).forEach(function (el) {
        var t = t0 + K * (+el.getAttribute('data-t') || 0);
        if (el.tagName.toLowerCase() === 'text') tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'none' }, t);
        else drawIn(tl, el, t, K * (+el.getAttribute('data-d') || 0.8));
      });
      tl.to(th, { strokeDashoffset: 0, duration: 0.9, ease: 'power1.inOut' }, tEnd - 0.45);
      if (cap) tl.fromTo(cap, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.8, ease: EASE }, tEnd - 0.7);
      if (flOut) tl.call(function () { flOut.classList.add('on'); }, null, tEnd + 0.4);
      if ('IntersectionObserver' in window) {   // starts as soon as the band is on screen and plays in time, like a film
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (x) { if (x.isIntersecting) { tl.play(); io.disconnect(); } });
        }, { rootMargin: '0px 0px -20% 0px', threshold: 0 });
        io.observe(band);
      } else tl.progress(1);
      liveWhileSeen(band);
    });
    var rz = null;                              // the edges move with the window
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { trimmed.forEach(function (s) { trim(s); }); }, 200); });
  });

  /* ------------------------------------------------------------ headings rise line by line from behind a mask */
  safe('headings', function () {
    $$('main .display, main .h2, main .h3, main .ch-title, main .statement').forEach(function (el) {
      if (window.SplitText) {
        // the split is redone when fonts arrive or the width changes; the newest tween is the one that plays
        var cur = null, played = false;
        window.SplitText.create(el, {
          type: 'lines', mask: 'lines', linesClass: 'sl', autoSplit: true,
          onSplit: function (self) {
            cur = g.from(self.lines, { yPercent: 140, duration: 1.0, ease: EASE, stagger: 0.09, paused: true });
            if (played) cur.progress(1);
            return cur;
          }
        });
        onceIn(el, function () { played = true; if (cur) cur.play(); }, 0.86);
      } else {
        var tw = g.from(el, { opacity: 0, y: 24, duration: 0.7, ease: EASE, paused: true });
        onceIn(el, function () { tw.play(); }, 0.86);
      }
    });
  });

  /* ------------------------------------------------------------ words and small parts arrive once, in reading order */
  safe('batch', function () {
    var sel = ['main .who', 'main .lede', 'main .body > p', 'main .cap', 'main .label', 'main .datum', 'main .facts li', 'main .ch-kicker',
      'main .ch-lede', 'main .ch-facts li', 'main .ch-credit', 'main .callouts li', 'main .list-clean li', 'main .tbl-wrap', 'main .toggle',
      'main .legend', 'main .dv-legend', 'main .controls', 'main .sys button', 'main .open-foot', 'main .note', 'main .w-meta', 'main .work h3',
      'main .work p', 'main .inst-read', 'main .foot', 'main .dv-title', 'main .drawing', 'main .layers', 'main .stage', 'main .inst figure', 'main .map'].join(',');
    var els = $$(sel), shown = new WeakSet();
    function reveal(list, fast) {
      list = list.filter(function (el) { return !shown.has(el); });
      if (!list.length) return;
      var gone = [], here = [];
      list.forEach(function (el) { shown.add(el); (el.getBoundingClientRect().bottom < 0 ? gone : here).push(el); });
      if (gone.length) g.set(gone, { opacity: 1, y: 0, overwrite: true });   // already scrolled past: set, do not animate
      if (here.length) g.to(here, { opacity: 1, y: 0, duration: fast ? 0.5 : 0.8, ease: EASE,
        stagger: Math.min(fast ? 0.04 : 0.07, 0.6 / here.length), overwrite: true });
    }
    g.set(els, { opacity: 0, y: 22 });
    ST.batch(els, {
      start: 'top 90%', once: true,
      onEnter: function (b) { reveal(b); },
      onEnterBack: function (b) { reveal(b, true); }
    });
    // a jump (reload mid-page, End key, a link) can pass a trigger without entering it: show whatever is already above the fold line
    sweeps.push(function () {
      var line = window.innerHeight * 0.9;
      reveal(els.filter(function (el) { return !shown.has(el) && el.getBoundingClientRect().top < line; }), true);
    });
  });

  /* ------------------------------------------------------------ pictures: a mask opens upward, the image settles */
  safe('figures', function () {
    $$('main .fig-img').forEach(function (el) {
      if (el.closest('.ch-media')) return;
      var img = el.querySelector('img, svg');
      var tl = g.timeline({ paused: true });
      tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'power3.inOut' });
      if (img) tl.fromTo(img, { scale: 1.14 }, { scale: 1, duration: 1.6, ease: 'power2.out', clearProps: 'transform' }, 0);
      onceIn(el, function () { tl.play(); }, 0.9);
    });
  });

  /* ------------------------------------------------------------ datum lines draw across */
  safe('datum', function () {
    $$('main .datum').forEach(function (el) {
      el.style.setProperty('--dx', '0');
      onceIn(el, function () { el.style.setProperty('--dx', '1'); }, 0.88);
    });
  });

  /* ------------------------------------------------------------ charts: values grow from their baselines, once */
  safe('bars', function () {
    $$('.bars-chart').forEach(function (box) {
      var bars = $$('.bar-row .b', box), bands = $$('.tg-band', box), dots = $$('.tg-dot', box), refs = $$('.refs', box), vals = $$('.bar-row:not(.axis) .vl', box);
      if (bars.length) g.set(bars, { scaleX: 0, transformOrigin: '0% 50%' });
      if (bands.length) g.set(bands, { scaleX: 0, transformOrigin: '0% 50%' });
      if (dots.length) g.set(dots, { opacity: 0, x: -24 });
      if (refs.length) g.set(refs, { opacity: 0 });
      if (vals.length) g.set(vals, { opacity: 0 });
      onceIn(box, function () {
        var tl = g.timeline();
        if (bars.length) tl.to(bars, { scaleX: 1, duration: 1.0, ease: EASE, stagger: 0.1 }, 0);
        if (bands.length) tl.to(bands, { scaleX: 1, duration: 1.0, ease: EASE, stagger: 0.1 }, 0);
        if (dots.length) tl.to(dots, { opacity: 1, x: 0, duration: 0.7, ease: EASE, stagger: 0.1 }, 0.5);
        if (vals.length) tl.to(vals, { opacity: 1, duration: 0.35, stagger: 0.08 }, 0.6);
        if (refs.length) tl.to(refs, { opacity: 1, duration: 0.5 }, 0.8);
      });
    });
    $$('.dots').forEach(function (box) {
      var d = $$('.bar-row .dot', box), vals = $$('.bar-row:not(.axis) .vl', box);
      g.set(d, { opacity: 0, x: -36 });
      g.set(vals, { opacity: 0 });
      onceIn(box, function () {
        g.to(d, { opacity: 1, x: 0, duration: 0.9, ease: EASE, stagger: 0.06 });
        g.to(vals, { opacity: 1, duration: 0.35, stagger: 0.08, delay: 0.5 });
      });
    });
  });
  safe('bills', function () {
    var box = $('#chart-bills');
    if (!box) return;
    function prep() {
      var lines = $$('svg path[stroke]', box), area = $('svg path[fill-opacity]', box), marks = $$('svg circle, svg text.an, svg text.lb', box);
      lines.forEach(function (p) { var L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; });
      if (area) area.style.opacity = 0;
      marks.forEach(function (m) { m.style.opacity = 0; });
      return { lines: lines, area: area, marks: marks };
    }
    var parts = prep();
    onceIn(box, function () {
      if (!parts.lines.length || !parts.lines[0].isConnected) parts = prep();
      g.to(parts.lines, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', stagger: 0.35 });
      if (parts.area) g.to(parts.area, { opacity: 1, duration: 0.8, delay: 1.4 });
      g.to(parts.marks, { opacity: 1, duration: 0.5, delay: 1.7, stagger: 0.08 });
    });
  });

  /* ------------------------------------------------------------ chapter openers */
  safe('chapters', function () {
    $$('.chapter').forEach(function (ch) {
      var media = $('.ch-media', ch), img = media ? $('img', media) : null, num = $('.ch-num', ch), draw = media ? $('.ch-draw', media) : null;
      if (img && ch.classList.contains('ch-full')) {
        g.fromTo(img, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
      } else if (img) {
        g.fromTo(media, { clipPath: 'inset(9% 7% 9% 7%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none', scrollTrigger: { trigger: ch, start: 'top 90%', end: 'top 10%', scrub: true } });
        if (!ch.classList.contains('portrait'))   // a portrait opener shows its whole picture: no push-in
          g.fromTo(img, { scale: 1.14 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
      }
      if (draw && $('[data-t]', draw)) {           // a drawing with its own timing builds part by part, then names its parts
        var dt = g.timeline({ paused: true });
        $$('[data-t]', draw).forEach(function (el) {
          var t = +el.getAttribute('data-t') || 0, tag = el.tagName.toLowerCase();
          if (el.hasAttribute('pathLength') || tag === 'circle' && el.getAttribute('pathLength')) drawIn(dt, el, t, +el.getAttribute('data-d') || 0.8);
          else dt.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'none' }, t);
        });
        var heat = $('.pa-heat', draw);
        if (heat) dt.call(function () { heat.classList.add('on'); }, null, 2.6);
        liveWhileSeen(ch);
        onceIn(ch, function () { dt.play(); }, 0.8);
      } else if (draw && !$('.globe', draw)) {   // the globe plays its own film (globe.js)
        var dw = g.fromTo(draw, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 1.3, ease: EASE, paused: true });
        onceIn(ch, function () { dw.play(); }, 0.72);
      }
      if (num) g.fromTo(num, { yPercent: 22 }, { yPercent: -22, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  });

  /* ------------------------------------------------------------ the engineering sequences */
  function pinRow(row, lenVh, tl, onUpdate) {
    var tall = row.offsetHeight > window.innerHeight - 60;
    return ST.create({
      trigger: row, start: tall ? 'top top+=16' : 'center center', end: '+=' + Math.round(window.innerHeight * lenVh),
      pin: true, pinSpacing: true, scrub: 0.8, animation: tl || null, onUpdate: onUpdate || null, anticipatePin: 1,
      refreshPriority: 1 // pins are measured first, so every trigger below them includes their scroll length
    });
  }
  function seqRow(name) { return $('.pin-row[data-seq="' + name + '"]'); }

  safe('box', function () {
    var row = seqRow('box');
    if (!row || !$('#bx-cap')) return;
    var tl = g.timeline({ defaults: { ease: 'none' } })
      .fromTo('#bx-cap', { y: 0 }, { y: -150, duration: 1 }, 0)
      .fromTo('#bx-up', { y: 0 }, { y: -78, duration: 1 }, 0)
      .fromTo('#bx-sensor', { x: 69.8, y: -40.3 }, { x: 0, y: 0, duration: 0.8 }, 0.55)
      .fromTo('#bx-sensor-co', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 1.2);
    if (DESK) pinRow(row, 1.4, tl);
    else ST.create({ trigger: '#box-fig', start: 'top 85%', end: 'bottom 40%', scrub: 0.6, animation: tl });
  });
  safe('wall', function () {
    var row = seqRow('wall');
    if (!row || !$('#wl-1')) return;
    var tl = g.timeline({ defaults: { ease: 'none' } })
      .fromTo('#wl-1', { x: 0, y: 0 }, { x: -50, y: -14.3 }, 0)
      .fromTo('#wl-3', { x: 0, y: 0 }, { x: 50, y: 14.3 }, 0);
    if (DESK) pinRow(row, 1.2, tl);
    else ST.create({ trigger: '#wall-fig', start: 'top 85%', end: 'center 40%', scrub: 0.6, animation: tl });
  });

  /* H.E.R.O. climate section: heat (gardens, riwaq, roshan, insulation), then wind, then fresh air from the malqaf */
  safe('climate', function () {
    /* plays like a video as soon as a quarter of the drawing is on screen: in the first two seconds the sun's rays
       and the streams of air draw and start moving, and keep moving; then the six steps run in time, a few seconds
       each. It pauses when it leaves the screen; the reader can pause, replay or pick a step. No scroll pinning. */
    var row = seqRow('climate'), svg = $('#hc-svg'), fig = $('#hc-fig'), band = $('#hero-climate');
    if (!row || !svg || !fig) return;
    var roots = [svg, $('#hc-det')].filter(Boolean);
    function all(sel) { var out = []; roots.forEach(function (r) { out = out.concat($$(sel, r)); }); return out; }
    var items = $$('.hc-steps li', row), calls = $$('.hc-c', svg), at = [];
    var ctl = $('#hc-ctl'), btnPlay = $('#hc-play'), btnAgain = $('#hc-again'), bar = $('#hc-bar i');
    function mark(n) {
      items.forEach(function (li) { li.classList.toggle('on', +li.getAttribute('data-step') === n); });
      calls.forEach(function (c) { c.classList.toggle('on', c.id === 'hc-c' + n); });
    }
    var tl = g.timeline({ paused: true, defaults: { ease: 'none' } }), flows = [];
    function draw(el, t, d) {                    // a line grows along itself; hidden until its turn (no stray caps)
      var L = el.getTotalLength();
      g.set(el, { strokeDasharray: L, strokeDashoffset: L, opacity: 0 });
      tl.set(el, { opacity: 1 }, t);
      tl.to(el, { strokeDashoffset: 0, duration: d || 1.3, ease: 'power1.inOut' }, t);
    }
    var ins = all('.hc-xps, .hc-xps-d, .hc-xps-t');
    g.set(ins, { opacity: 0.35 });
    // first the climate itself, so it is moving from the start: every sun ray draws and its light runs down it,
    // and every stream of air draws and its air moves; then the six steps show, a few seconds each, what the design does
    all('.hc-sun').forEach(function (gr, i) {
      var ray = gr.querySelector('.hc-ray'), d0 = 0.15 + (i % 9) * 0.07;
      draw(ray, d0, 1.0);
      flows.push({ g: gr, t: d0 + 0.7 });
    });
    all('.hc-air').forEach(function (gr, i) {
      var t1 = 0.35 + (i % 12) * 0.06, hd = gr.querySelector('.hd');
      $$('.gl, .ln', gr).forEach(function (el) { draw(el, t1, 1.3); });
      if (hd) { g.set(hd, { opacity: 0 }); tl.to(hd, { opacity: 1, duration: 0.3 }, t1 + 1.1); }
      flows.push({ g: gr, t: t1 + 0.4 });          // the air moves while its line is still growing
    });
    var STEP = { 1: 3.6, 2: 3.6, 3: 4.0, 4: 3.8, 5: 3.8, 6: 4.6 }, t = 1.4;
    [1, 2, 3, 4, 5, 6].forEach(function (n) {
      var t0 = t, q = '[data-step="' + n + '"]';
      at.push(t0);
      all('.hc-reduced' + q).forEach(function (el) { g.set(el, { opacity: 0 }); tl.to(el, { opacity: 1, duration: 0.8 }, t0 + 0.6); });
      all('.hc-heat' + q + ', .hc-temp' + q).forEach(function (el, i) { draw(el, t0 + 0.3 + i * 0.1, 1.6); });
      var fades = all('.hc-glow' + q + ', .hc-lit' + q + ', .hc-shade' + q + ', .hc-in' + q + ', .hc-cool' + q + ', text' + q);
      if (fades.length) { g.set(fades, { opacity: 0 }); tl.to(fades, { opacity: 1, duration: 0.9 }, t0 + 0.3); }
      if (n === 4) tl.to(ins, { opacity: 1, duration: 0.9 }, t0 + 0.2);
      t += STEP[n];
    });
    tl.to({}, { duration: 0.4 }, t - 0.4);
    var total = tl.duration();
    function sync() {
      var now = tl.time(), n = 1;
      at.forEach(function (a, i) { if (now >= a - 0.05) n = i + 1; });
      mark(n);
      flows.forEach(function (f) { f.g.classList.toggle('flow', now >= f.t); });
      if (bar) bar.style.transform = 'scaleX(' + (now / total).toFixed(4) + ')';
    }
    tl.eventCallback('onUpdate', sync);
    var seen = false, held = false;               // held: the reader paused it
    function label() {
      if (!btnPlay) return;
      var playing = !tl.paused() && tl.progress() < 1;
      btnPlay.textContent = playing ? 'Pause' : (tl.progress() >= 1 ? 'Replay' : 'Play');
      btnPlay.setAttribute('aria-label', btnPlay.textContent + ' the climate sequence');
    }
    tl.eventCallback('onComplete', function () { sync(); label(); });
    function run() { if (seen && !held && tl.progress() < 1) tl.play(); label(); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (band) band.classList.toggle('hc-live', e.isIntersecting);       // the flowing lines run only on screen
          seen = e.intersectionRatio >= 0.25;
          if (seen) run(); else { tl.pause(); label(); }
        });
      }, { threshold: [0, 0.25, 0.5, 0.75] }).observe(fig);
    } else { if (band) band.classList.add('hc-live'); seen = true; run(); }
    if (ctl) {
      ctl.hidden = false;
      btnPlay.addEventListener('click', function () {
        if (tl.progress() >= 1) { held = false; tl.restart(); }
        else if (tl.paused() || !tl.isActive()) { held = false; tl.play(); }
        else { held = true; tl.pause(); }
        label();
      });
      btnAgain.addEventListener('click', function () { held = false; tl.restart(); label(); });
    }
    items.forEach(function (li) {                 // a step can be picked: the sequence jumps there and runs on
      var n = +li.getAttribute('data-step');
      li.setAttribute('tabindex', '0'); li.setAttribute('role', 'button');
      li.setAttribute('aria-label', 'Play from step ' + n);
      function go() { held = false; tl.seek(at[n - 1]); sync(); tl.play(); label(); }
      li.addEventListener('click', go);
      li.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    sync(); label();
  });

  /* ------------------------------------------------------------ keep trigger positions true as images and fonts arrive */
  safe('refresh', function () {
    function again() { ST.sort(); ST.refresh(); }
    window.addEventListener('load', again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
  });

  if (!DESK) return; // the 3D sequences pin on desktop only; phones keep their buttons and slider

  window.__seqP = window.__seqP || {};
  var auto = false;
  function press(group, v) {
    var b = group ? group.querySelector('button[data-v="' + v + '"]') : null;
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    auto = true; b.click(); auto = false;
  }
  function jumpTo(st, p) { scrollToY(st.start + (st.end - st.start) * p); }

  safe('hero3d', function () {
    var row = seqRow('hero'), group = $('#hero-view');
    if (!row) return;
    var st = pinRow(row, 2.4, null, function (self) {
      var p = self.progress;
      window.__seqP.hero = p;
      window.dispatchEvent(new CustomEvent('scene:progress', { detail: { scene: 'hero', p: p } }));
      var v = p < 0.28 ? 'whole' : p < 0.76 ? 'apart' : 'dome';
      if (group) $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
    });
    window.__seqP.hero = 0;
    if (group) group.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      jumpTo(st, { whole: 0.0, apart: 0.48, dome: 1.0 }[b.getAttribute('data-v')]);
    }, true);
  });

  safe('museum3d', function () {
    var row = seqRow('museum'), group = $('#mus-toggle');
    if (!row) return;
    var steps = ['all', 'space', 'truss', 'frame', 'cable', 'core', 'all'];
    var st = pinRow(row, 2.6, null, function (self) {
      var i = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
      press(group, steps[i]);
    });
    if (group) group.addEventListener('click', function (e) {
      if (auto) return;
      var b = e.target.closest('button');
      if (!b) return;
      e.stopPropagation();
      var i = steps.indexOf(b.getAttribute('data-v'));
      jumpTo(st, b.getAttribute('data-v') === 'all' ? 0 : (i + 0.5) / steps.length);
    }, true);
  });

})();
