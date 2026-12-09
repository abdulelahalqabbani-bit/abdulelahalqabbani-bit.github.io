// Three 3D models drawn from my traced sheets: the H.E.R.O. hospital structure, the museum's five
// long-span systems, and the MASAR tower as one sequence. three.js loads only when a model nears the
// screen; frames are drawn on demand, and nothing moves unless the reader asks.

const stages = Array.from(document.querySelectorAll('.stage[data-scene]'));
const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = window.matchMedia('(pointer: coarse)').matches;
let T = null;
let Orbit = null;

async function lib() {
  if (!T) {
    T = await import('../vendor/three.module.min.js');
    Orbit = (await import('../vendor/OrbitControls.js')).OrbitControls;
  }
}

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}

function tween(obj, to, dur, onUpdate) {
  if (RM || !window.gsap) { Object.assign(obj, to); onUpdate(); return; }
  window.gsap.to(obj, { ...to, duration: dur, ease: 'power2.inOut', overwrite: true, onUpdate });
}

function fail(stage, text) {
  let m = stage.querySelector('.msg');
  if (!m) { m = document.createElement('div'); m.className = 'msg'; stage.appendChild(m); }
  m.textContent = text || 'The 3D view could not start in this browser. The drawings on this page show the same structure.';
}

// a flat outline [[x, z], ...] extruded downwards: top face at y = 0, bottom at y = -t
function slabGeo(outer, holes, t) {
  const sh = new T.Shape(outer.map(([x, z]) => new T.Vector2(x, z)));
  (holes || []).forEach((h) => sh.holes.push(new T.Path(h.map(([x, z]) => new T.Vector2(x, z)))));
  const g = new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  return g;
}

function segMatrix(a, b, r, m4) {
  const A = new T.Vector3(a[0], a[1], a[2]);
  const B = new T.Vector3(b[0], b[1], b[2]);
  const d = new T.Vector3().subVectors(B, A);
  const L = d.length() || 0.001;
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  m4.compose(A.add(B).multiplyScalar(0.5), q, new T.Vector3(r, L, r));
}

// ------------------------------------------------------------------ one stage: renderer, camera, controls
function setup(stage, opts) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch (e) {
    fail(stage);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x11161c, 1);
  const cv = renderer.domElement;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', opts.label);
  const msg = stage.querySelector('.msg');
  if (msg) msg.remove();
  stage.prepend(cv);

  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  scene.add(new T.HemisphereLight(0xffffff, 0x2a313b, 1.35));
  const sun = new T.DirectionalLight(0xffffff, 1.0);
  sun.position.set(-0.55, 1, 0.75);
  scene.add(sun);

  const controls = new Orbit(cam, cv);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.rotateSpeed = 0.65;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;

  let S = 50;
  let raf = 0;
  let shown = false;
  const render = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      renderer.render(scene, cam);
      if (!shown) { shown = true; cv.classList.add('ready'); }
    });
  };
  controls.addEventListener('change', render);

  function frame() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const a = w / h;
    cam.left = -S * a; cam.right = S * a; cam.top = S; cam.bottom = -S;
    cam.updateProjectionMatrix();
    render();
  }

  const home = { az: opts.az, el: opts.el, target: new T.Vector3() };
  function aim(target) {
    const dir = new T.Vector3(Math.cos(home.el) * Math.sin(home.az), Math.sin(home.el), Math.cos(home.el) * Math.cos(home.az));
    controls.target.copy(target);
    cam.position.copy(target).addScaledVector(dir, 1000);
    cam.lookAt(target);
    controls.update();
  }
  // fit the half-height so the box fills the frame from the home direction
  function fit(box3, margin) {
    const c = box3.getCenter(new T.Vector3());
    home.target.copy(c);
    aim(c);
    cam.updateMatrixWorld();
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    let mx = 0, my = 0;
    for (const x of [box3.min.x, box3.max.x]) for (const y of [box3.min.y, box3.max.y]) for (const z of [box3.min.z, box3.max.z]) {
      const v = new T.Vector3(x, y, z).sub(c);
      mx = Math.max(mx, Math.abs(v.dot(right)));
      my = Math.max(my, Math.abs(v.dot(up)));
    }
    const a = (stage.clientWidth || 16) / (stage.clientHeight || 10);
    S = Math.max(my, mx / a) * (margin || 1.08);
    frame();
  }
  function setTarget(x, y, z) {
    const d = new T.Vector3(x, y, z).sub(controls.target);
    controls.target.add(d);
    cam.position.add(d);
    controls.update();
  }
  function setZoom(z) { cam.zoom = z; cam.updateProjectionMatrix(); }

  // controls: a mouse drags straight away; on touch screens the page keeps scrolling until "Rotate model"
  const hint = document.createElement('div');
  hint.className = 'hint';
  const mkBtn = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', fn); hint.appendChild(b); return b; };
  if (COARSE) {
    controls.enabled = false;
    cv.style.touchAction = 'pan-y';
    const rot = mkBtn('Rotate model', () => {
      const on = !controls.enabled;
      controls.enabled = on;
      stage.classList.toggle('live', on);
      cv.style.touchAction = on ? 'none' : 'pan-y';
      rot.textContent = on ? 'Done' : 'Rotate model';
      rot.setAttribute('aria-pressed', String(on));
    });
    rot.setAttribute('aria-pressed', 'false');
  }
  const api = { T, scene, cam, controls, renderer, render, frame, fit, setTarget, setZoom, home, onReset: null };
  mkBtn('Reset view', () => {
    const t = controls.target.clone();
    aim(t);
    if (api.onReset) api.onReset();
    render();
  });
  stage.appendChild(hint);

  if ('ResizeObserver' in window) new ResizeObserver(frame).observe(stage);
  else window.addEventListener('resize', frame);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(stage, 'The 3D view was paused by the browser. Reload the page to see it again.'); });
  return api;
}

// ------------------------------------------------------------------ H.E.R.O.: four storeys and the dome
async function hero(stage) {
  const data = await getJSON('data/hero.json');
  const V = setup(stage, { az: -0.62, el: 0.56, label: 'Schematic 3D model of the H.E.R.O. hospital structure: four flat slabs with drop panels on their columns, and the dome of 18 ribs' });
  if (!V) return;
  const [x0, x1, z0, z1] = data.bounds;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const root = new T.Group();
  root.position.set(-cx, 0, -cz);
  V.scene.add(root);

  const M = {
    slab: new T.MeshLambertMaterial({ color: 0x243040, side: T.DoubleSide, transparent: true }),
    col: new T.MeshLambertMaterial({ color: 0x6f7a87, transparent: true }),
    drop: new T.MeshLambertMaterial({ color: 0x3d5fa8, transparent: true }),
    mark: new T.MeshBasicMaterial({ color: 0x7d9be6, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    edge: new T.LineBasicMaterial({ color: 0xe8e6df, transparent: true, opacity: 0.78 }),
    rib: new T.MeshLambertMaterial({ color: 0xf2f0e9, transparent: true }),
  };
  const box = new T.BoxGeometry(1, 1, 1);
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), P = new T.Vector3(), Sc = new T.Vector3();

  const storeys = data.storeys.map((s) => {
    const g = new T.Group();
    s.outlines.forEach((o, k) => {
      const geo = slabGeo(o, k === 0 ? s.holes : [], s.t);
      geo.translate(0, s.level, 0);
      g.add(new T.Mesh(geo, M.slab));
      g.add(new T.LineSegments(new T.EdgesGeometry(geo, 30), M.edge));
    });
    const hcol = s.to - s.t - s.from;
    const ic = new T.InstancedMesh(box, M.col, s.columns.length);
    s.columns.forEach(([x, z, w, d], j) => { m4.compose(P.set(x, s.from + hcol / 2, z), q0, Sc.set(w, hcol, d)); ic.setMatrixAt(j, m4); });
    g.add(ic);
    const dr = s.drops.filter((d) => d[4] > s.t + 0.004);
    if (dr.length) {
      const below = new T.InstancedMesh(box, M.drop, dr.length);
      const marks = new T.InstancedMesh(plane, M.mark, dr.length);
      dr.forEach(([a, b, c, e, td], j) => {
        const hh = td - s.t;
        m4.compose(P.set((a + c) / 2, s.level - s.t - hh / 2, (b + e) / 2), q0, Sc.set(c - a, hh, e - b));
        below.setMatrixAt(j, m4);
        m4.compose(P.set((a + c) / 2, s.level + 0.02, (b + e) / 2), q0, Sc.set(c - a, 1, e - b));
        marks.setMatrixAt(j, m4);
      });
      marks.renderOrder = 5;
      g.add(below, marks);
    }
    root.add(g);
    return g;
  });

  // the dome: 18 radial ribs, 200 mm wide and 1600 mm deep, legs to the hall floor, arched over the 14.4 m span
  const dm = data.dome;
  const ro = dm.R + dm.d / 2, ri = dm.R - dm.d / 2, N = 28;
  const pts = [new T.Vector2(ri, dm.base), new T.Vector2(ro, dm.base), new T.Vector2(ro, dm.spring)];
  for (let k = 1; k <= N; k++) { const a = (k / N) * Math.PI / 2; pts.push(new T.Vector2(ro * Math.cos(a), dm.spring + ro * Math.sin(a))); }
  for (let k = N; k >= 0; k--) { const a = (k / N) * Math.PI / 2; pts.push(new T.Vector2(Math.max(ri * Math.cos(a), 0), dm.spring + ri * Math.sin(a))); }
  const ribGeo = new T.ExtrudeGeometry(new T.Shape(pts), { depth: dm.w, bevelEnabled: false });
  ribGeo.translate(0, 0, -dm.w / 2);
  const dome = new T.Group();
  dome.position.set(dm.cx, 0, dm.cz);
  for (let k = 0; k < dm.ribs; k++) { const m = new T.Mesh(ribGeo, M.rib); m.rotation.y = (k * 2 * Math.PI) / dm.ribs; dome.add(m); }
  root.add(dome);

  const bb = new T.Box3().setFromObject(root);
  V.fit(bb, 1.02);
  const c0 = V.home.target.clone();
  const GAP = 8;
  const st = { gap: 0, ghost: 1, dome: 1, zoom: 1, tx: c0.x, ty: c0.y, tz: c0.z };
  const domeC = new T.Vector3(dm.cx - cx, (dm.base + dm.spring + dm.R) / 2 + 1, dm.cz - cz);
  const views = {
    whole: { gap: 0, ghost: 1, dome: 1, zoom: 1, tx: c0.x, ty: c0.y, tz: c0.z },
    apart: { gap: GAP, ghost: 1, dome: 0, zoom: 0.74, tx: c0.x, ty: c0.y + 1.5 * GAP, tz: c0.z },
    dome: { gap: 0, ghost: 0.1, dome: 1, zoom: 2.5, tx: domeC.x, ty: domeC.y, tz: domeC.z },
  };
  function apply() {
    storeys.forEach((g, i) => { g.position.y = i * st.gap; });
    ['slab', 'col', 'drop'].forEach((k) => { M[k].opacity = st.ghost; M[k].depthWrite = st.ghost > 0.6; });
    M.mark.opacity = 0.8 * st.ghost;
    M.edge.opacity = 0.6 * st.ghost;
    M.rib.opacity = st.dome;
    dome.visible = st.dome > 0.02;
    V.setZoom(st.zoom);
    V.setTarget(st.tx, st.ty, st.tz);
    V.render();
  }
  let current = 'whole';
  const ctl = document.getElementById('hero-view');
  if (ctl) ctl.addEventListener('pick', (e) => { current = e.detail; tween(st, views[current], 0.8, apply); });
  // on desktop the scroll plays the sequence: assembled, floors apart, then the dome
  const mix = (a, b, t) => { const o = {}; Object.keys(a).forEach((k) => { o[k] = a[k] + (b[k] - a[k]) * t; }); return o; };
  const ease = (t) => t * t * (3 - 2 * t);
  function setProgress(p) {
    let s;
    if (p < 0.4) s = mix(views.whole, views.apart, ease(p / 0.4));
    else if (p < 0.58) s = views.apart;
    else if (p < 0.95) s = mix(views.apart, views.dome, ease((p - 0.58) / 0.37));
    else s = views.dome;
    current = p < 0.28 ? 'whole' : p < 0.76 ? 'apart' : 'dome';
    if (window.gsap) window.gsap.killTweensOf(st);
    Object.assign(st, s);
    apply();
  }
  window.addEventListener('scene:progress', (e) => { if (e.detail && e.detail.scene === 'hero') setProgress(e.detail.p); });
  V.onReset = () => { Object.assign(st, views[current]); apply(); };
  if (window.__seqP && typeof window.__seqP.hero === 'number') setProgress(window.__seqP.hero);
  else apply();
}

// ------------------------------------------------------------------ Museum: five systems
async function museum(stage) {
  const d = await getJSON('data/museum.json');
  const V = setup(stage, { az: 2.55, el: 0.62, label: 'Schematic 3D model of the museum structure: space frames, Pratt trusses, the rigid steel frame, tension cables and concrete cores' });
  if (!V) return;
  const xs = [], zs = [];
  d.floors.forEach((f) => f.outline.forEach(([x, z]) => { xs.push(x); zs.push(z); }));
  d.cores.forEach((c) => c.outline.forEach(([x, z]) => { xs.push(x); zs.push(z); }));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const root = new T.Group();
  root.position.set(-cx, 0, -cz);
  V.scene.add(root);

  const sys = {};
  const mk = (key, mat, base, noDepth) => {
    mat.transparent = true;
    mat.opacity = base;
    mat.userData = { base, noDepth: !!noDepth };
    if (noDepth) mat.depthWrite = false;
    (sys[key] = sys[key] || []).push(mat);
    return mat;
  };
  const m4 = new T.Matrix4();
  const cyl = new T.CylinderGeometry(1, 1, 1, 10);
  const inst = (segs, r, mat) => {
    const im = new T.InstancedMesh(cyl, mat, segs.length);
    segs.forEach((s, j) => { segMatrix(s.slice(0, 3), s.slice(3, 6), r, m4); im.setMatrixAt(j, m4); });
    root.add(im);
    return im;
  };
  const edgeMat = (key, base) => mk(key, new T.LineBasicMaterial({ color: 0xe8e6df }), base);

  // context: floors, rafts and the columns no sheet assigns to one system
  const mFloor = mk('neutral', new T.MeshLambertMaterial({ color: 0x243040, side: T.DoubleSide }), 1);
  const mRaft = mk('neutral', new T.MeshLambertMaterial({ color: 0x2c3846 }), 1);
  const mCol = mk('neutral', new T.MeshLambertMaterial({ color: 0x6f7a87 }), 1);
  const eN = edgeMat('neutral', 0.5);
  d.floors.forEach((f) => { const g = slabGeo(f.outline, [], 0.2); g.translate(0, f.y, 0); root.add(new T.Mesh(g, mFloor)); root.add(new T.LineSegments(new T.EdgesGeometry(g, 30), eN)); });
  d.foundations.forEach((f) => { const g = slabGeo(f.outline, [], f.t); g.translate(0, f.y, 0); root.add(new T.Mesh(g, mRaft)); });
  inst(d.columns, 0.25, mCol);

  // concrete cores
  const mCore = mk('core', new T.MeshLambertMaterial({ color: 0x3b4756 }), 1);
  const eC = edgeMat('core', 0.7);
  d.cores.forEach((c) => { const g = slabGeo(c.outline, [], c.y1 - c.y0); g.translate(0, c.y1, 0); root.add(new T.Mesh(g, mCore)); root.add(new T.LineSegments(new T.EdgesGeometry(g, 30), eC)); });

  // rigid steel frame: beams and the columns that stand in it
  const mFrame = mk('frame', new T.MeshLambertMaterial({ color: 0xf2f0e9 }), 1);
  inst(d.steel, 0.32, mFrame);
  inst(d.frame_columns, 0.32, mFrame);

  // tension cables
  const mCable = mk('cable', new T.MeshBasicMaterial({ color: 0x8fd0c3 }), 1);
  inst(d.cables, 0.16, mCable);

  // flat Pratt trusses: the 3 m band under each top chord, and the two chords
  const tp = [];
  const quad = (a, b, c, e) => { tp.push(...a, ...b, ...c, ...a, ...c, ...e); };
  const chords = [];
  d.trusses.forEach((t) => {
    const [ax, ay, az, bx, by, bz, dep] = t;
    quad([ax, ay, az], [bx, by, bz], [bx, by - dep, bz], [ax, ay - dep, az]);
    chords.push([ax, ay, az, bx, by, bz], [ax, ay - dep, az, bx, by - dep, bz]);
  });
  const tg = new T.BufferGeometry();
  tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3));
  root.add(new T.Mesh(tg, mk('truss', new T.MeshBasicMaterial({ color: 0xc8a66b, side: T.DoubleSide }), 0.3, true)));
  inst(chords, 0.16, mk('truss', new T.MeshLambertMaterial({ color: 0xd9bd86 }), 1));

  // space frames: the roof patches with their 4 m depth hanging below
  const sp = [], sl = [];
  d.spaceframes.forEach((poly) => {
    const contour = poly.map(([x, , z]) => new T.Vector2(x, z));
    const tris = T.ShapeUtils.triangulateShape(contour, []);
    const top = poly.map(([x, y, z]) => [x, y, z]);
    const bot = poly.map(([x, y, z]) => [x, y - 4.0, z]);
    tris.forEach(([a, b, c]) => { sp.push(...top[a], ...top[b], ...top[c], ...bot[a], ...bot[b], ...bot[c]); });
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      sp.push(...top[i], ...top[j], ...bot[j], ...top[i], ...bot[j], ...bot[i]);
      sl.push(...top[i], ...top[j], ...bot[i], ...bot[j], ...top[i], ...bot[i]);
    }
  });
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  root.add(new T.Mesh(sg, mk('space', new T.MeshBasicMaterial({ color: 0x7d9be6, side: T.DoubleSide }), 0.16, true)));
  const lg = new T.BufferGeometry();
  lg.setAttribute('position', new T.Float32BufferAttribute(sl, 3));
  root.add(new T.LineSegments(lg, mk('space', new T.LineBasicMaterial({ color: 0x9db4ee }), 1)));

  const bb = new T.Box3().setFromObject(root);
  V.fit(bb, 1.0);

  let current = 'all';
  function show(k, animate) {
    Object.keys(sys).forEach((key) => {
      const f = k === 'all' ? 1 : key === k ? 1 : key === 'neutral' ? 0.3 : 0.07;
      sys[key].forEach((m) => {
        const to = m.userData.base * f;
        if (!m.userData.noDepth) m.depthWrite = f > 0.5;
        if (animate && !RM && window.gsap) window.gsap.to(m, { opacity: to, duration: 0.6, ease: 'power2.out', overwrite: true, onUpdate: V.render });
        else m.opacity = to;
      });
    });
    V.render();
  }
  const ctl = document.getElementById('mus-toggle');
  if (ctl) ctl.addEventListener('pick', (e) => { current = e.detail; show(current, true); });
  show('all', false);
}

// ------------------------------------------------------------------ MASAR: the tower as one sequence
// Eight steps, driven by one number p from 0 to 1 (scroll on desktop, a timed play on phones, or the step buttons):
// the structure rises to the 8th floor; the view closes in on that floor, its walls stand cut at half height; its HVAC
// lifts out above it; lighting and power drop in from the top; the layers close onto the floor and the slab above
// drops on; the structure continues to the roof; every floor takes the same services; the architecture closes it.
// Slab edges are each framing plan's own, so the flat plates show where they run past the perimeter columns (sand).
function mergeGeos(list) {
  let n = 0;
  const parts = list.map((g) => { const ng = g.index ? g.toNonIndexed() : g; n += ng.attributes.position.count; return ng; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  parts.forEach((g) => {
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  });
  const m = new T.BufferGeometry();
  m.setAttribute('position', new T.BufferAttribute(pos, 3));
  m.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return m;
}

async function masar(stage) {
  const d = await getJSON('data/masar.json');
  const V = setup(stage, { az: -0.72, el: 0.5, label: 'Schematic 3D model of the MASAR tower in eight steps: the flat-plate structure rises to the 8th floor; that floor is shown with its walls cut at half height, its HVAC, lighting and power lifted apart and then closed together; the structure continues to the roof; the services repeat on every floor; the walls close the tower' });
  if (!V) return;
  const L = d.levels, NL = L.length, TH = d.t, F = d.ex.floor, SH = L[1] - L[0], SOF = SH - TH, X = d.ex;
  const root = new T.Group();
  root.position.set(-59.524 / 2, 0, -35.55 / 2);
  V.scene.add(root);
  const box = new T.BoxGeometry(1, 1, 1);
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), P = new T.Vector3(), Sc = new T.Vector3();
  const C = { slab: 0x243040, xray: 0x8796a8, edge: 0xe8e6df, core: 0x3b4756, cant: 0xd2b47a, wall: 0xe9e6dd, light: 0xfff0c4, power: 0xa98bff };

  // two sets of structure materials: the 8th floor's (slab, columns, the slab above) and everyone else's, which fade
  const set = () => ({
    slab: new T.MeshLambertMaterial({ color: C.slab, side: T.DoubleSide, transparent: true }),
    edge: new T.LineBasicMaterial({ color: C.edge, transparent: true, opacity: 0.75 }),
    core: new T.MeshLambertMaterial({ color: C.core, transparent: true }),
    cant: new T.MeshLambertMaterial({ color: C.cant, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    col: {},
  });
  const A = set(), B = set();
  const colMat = (S, c) => (S.col[c] = S.col[c] || new T.MeshLambertMaterial({ color: c, transparent: true }));

  // slabs: each level with its own framing plan's edge; the plate beyond the perimeter column faces in sand. Not on the
  // ground slab, nor on the first suspended slab, which the 400 mm ground-storey columns hold at its edges.
  const slabGeoOf = {}, edgeOf = {}, cantOf = {};
  Object.entries(d.slabs).forEach(([k, ring]) => {
    slabGeoOf[k] = slabGeo(ring, [], TH);
    edgeOf[k] = new T.EdgesGeometry(slabGeoOf[k], 30);
    cantOf[k] = (d.cant[k] || []).map((p) => slabGeo(p.o, p.h, TH));
  });
  const slabs = L.map((y, k) => {
    const S = (k === F || k === F + 1) ? B : A, v = d.slab_of[k];
    const g = new T.Group();
    g.add(new T.Mesh(slabGeoOf[v], S.slab), new T.LineSegments(edgeOf[v], S.edge));
    if (k >= 2) cantOf[v].forEach((cg) => g.add(new T.Mesh(cg, S.cant)));
    g.position.y = y; g.userData.y = y;
    root.add(g);
    return g;
  });

  // cores and blade walls: one unit-tall geometry each, stretched storey by storey
  const coreGeos = d.cores.map((c) => { const g = slabGeo(c.outer, c.holes, 1); g.translate(0, 1, 0); return g; });
  const coreUnit = mergeGeos(coreGeos), coreEdge = mergeGeos(coreGeos.map((g) => new T.EdgesGeometry(g, 30)));
  const bladeGeos = d.walls.map(([a, b, c, e]) => { const g = new T.BoxGeometry(c - a, 1, e - b); g.translate((a + c) / 2, 0.5, (b + e) / 2); return g; });
  const bladeUnit = mergeGeos(bladeGeos), bladeEdge = mergeGeos(bladeGeos.map((g) => new T.EdgesGeometry(g)));
  const stretch = (g, S, h, withBlades) => {
    const parts = withBlades ? [[coreUnit, coreEdge], [bladeUnit, bladeEdge]] : [[coreUnit, coreEdge]];
    parts.forEach(([mg, eg]) => {
      const me = new T.Mesh(mg, S.core); me.scale.y = h; g.add(me);
      const le = new T.LineSegments(eg, S.edge); le.scale.y = h; g.add(le);
    });
  };

  // columns storey by storey, at the size the schedule gives each type on that floor
  const CLS = { '1200 × 1200': 0x315ccb, '1200 × 900': 0x7d9be6, '1200 × 750': 0xb9c8ee };
  const OTHER = 0x6f7a87;
  const ranges = {};
  Object.entries(d.types).forEach(([ty, list]) => {
    ranges[ty] = list.map(([fl, size]) => {
      const m = String(fl).match(/(\d+)\s*-\s*(\d+)/);
      return m ? { lo: +m[1], hi: +m[2], size } : { lo: +fl, hi: +fl + 1, size };
    });
  });
  const sizeAt = (ty, k) => { const r = (ranges[ty] || []).find((q) => k >= q.lo && k < q.hi); return r ? r.size : null; };
  const foot = (col, size) => {
    const [ty, x, z, w, dd] = col;
    const [a, b] = size.split('×').map((s) => parseFloat(s) / 1000);
    if (ty === 'C1') { const zf = z - dd / 2; return [x, zf + b / 2, w, b]; }   // keeps its face towards grid 1
    const big = Math.max(a, b), small = Math.min(a, b);
    return w >= dd ? [x, z, big, small] : [x, z, small, big];
  };
  const storeys = [null];
  for (let k = 1; k < NL; k++) {
    const S = k === F + 1 ? B : A;
    const yb = L[k - 1], h = L[k] - TH - yb;
    const g = new T.Group();
    const byCol = new Map();
    d.columns.forEach((col) => {
      const size = sizeAt(col[0], k);
      if (!size) return;
      const c = CLS[size] !== undefined ? CLS[size] : OTHER;
      if (!byCol.has(c)) byCol.set(c, []);
      byCol.get(c).push(foot(col, size));
    });
    byCol.forEach((list, c) => {
      const im = new T.InstancedMesh(box, colMat(S, c), list.length);
      list.forEach(([x, z, w, dd], j) => { m4.compose(P.set(x, h / 2, z), q0, Sc.set(w, h, dd)); im.setMatrixAt(j, m4); });
      g.add(im);
    });
    stretch(g, S, h, true);
    g.position.y = yb;
    root.add(g);
    storeys.push(g);
  }
  const capG = new T.Group();                         // stair and lift cores above the roof
  stretch(capG, A, d.core_top - L[NL - 1], false);
  capG.position.y = L[NL - 1];
  root.add(capG);

  // ---------------- one typical floor's kit, in floor coordinates (y = 0 at the slab top)
  const wallUnit = mergeGeos(X.walls.map(([p, q]) => {
    const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz) + 0.18;
    const g = new T.BoxGeometry(len, 1, 0.18);
    g.translate(0, 0.5, 0);
    g.rotateY(-Math.atan2(dz, dx));
    g.translate((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2);
    return g;
  }));
  const mWall = new T.MeshLambertMaterial({ color: C.wall });
  const M = d.mep, RF = d.roof;
  const SV = { duct: 0xd9432f, units: 0x3e6fe0, supply_grille: 0x2ea55a, return_grille: 0xc640b8, supply_pipe: 0x3e6fe0, return_pipe: 0xe68a1e, drain: 0x9e2f25 };
  const DROP = { duct: 0.42, units: 0.42, supply_pipe: 0.15, return_pipe: 0.15, drain: 0.2, supply_grille: 0.75, return_grille: 0.75 };
  const lineGeo = (segs) => {
    const a = new Float32Array(segs.length * 6);
    segs.forEach(([p, q], i) => a.set([p[0], 0, p[1], q[0], 0, q[1]], i * 6));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); return g;
  };
  const lineMat = {}, floorGeo = {}, roofGeo = {};
  Object.entries(SV).forEach(([k, c]) => { lineMat[k] = new T.LineBasicMaterial({ color: c }); floorGeo[k] = lineGeo(M.layers[k] || []); });
  ['duct', 'drain', 'supply_pipe', 'return_pipe'].forEach((k) => { roofGeo[k] = lineGeo(RF[k] || []); });
  const mFcu = new T.MeshLambertMaterial({ color: 0x3e6fe0 });
  const mLight = new T.MeshBasicMaterial({ color: C.light });
  const mPower = new T.MeshBasicMaterial({ color: C.power });
  function kit() {
    const k = { walls: new T.Mesh(wallUnit, mWall), hvac: new T.Group(), light: new T.Group(), power: new T.Group() };
    Object.keys(SV).forEach((key) => { const Ln = new T.LineSegments(floorGeo[key], lineMat[key]); Ln.position.y = SOF - DROP[key]; k.hvac.add(Ln); });
    const fc = new T.InstancedMesh(box, mFcu, M.fcus.length);
    M.fcus.forEach(([x0, z0, x1, z1], j) => { m4.compose(P.set((x0 + x1) / 2, SOF - 0.3 - M.fcu_h / 2, (z0 + z1) / 2), q0, Sc.set(x1 - x0, M.fcu_h, z1 - z0)); fc.setMatrixAt(j, m4); });
    k.hvac.add(fc);
    const lf = new T.InstancedMesh(box, mLight, X.fixtures.length);
    X.fixtures.forEach(([x, z], j) => { m4.compose(P.set(x, SOF - 0.04, z), q0, Sc.set(0.42, 0.05, 0.42)); lf.setMatrixAt(j, m4); });
    k.light.add(lf);
    const so = new T.InstancedMesh(box, mPower, X.sockets.length);
    X.sockets.forEach(([x, z], j) => { m4.compose(P.set(x, 0.35, z), q0, Sc.set(0.32, 0.32, 0.32)); so.setMatrixAt(j, m4); });
    k.power.add(so);
    const g = new T.Group(); g.add(k.walls, k.hvac, k.light, k.power); g.userData.k = k;
    return g;
  }
  const kits = [];
  for (let s = 1; s < NL - 1; s++) { const g = kit(); g.position.y = L[s]; root.add(g); kits[s] = g; }
  const KF = kits[F].userData.k;

  // risers and the roof plant
  const riserG = new T.Group();
  const y0 = L[1], RISE_TOP = L[NL - 1] + 0.6;
  M.fahu_risers.forEach(([x0, z0, x1, z1]) => { const r = new T.Mesh(box, new T.MeshLambertMaterial({ color: SV.duct })); r.scale.set(x1 - x0, 1, z1 - z0); r.position.set((x0 + x1) / 2, 0.5, (z0 + z1) / 2); riserG.add(r); });
  M.pipe_risers.forEach(([kind, x, z]) => { const r = new T.Mesh(box, new T.MeshLambertMaterial({ color: { supply: SV.supply_pipe, return: SV.return_pipe, drain: SV.drain }[kind] })); r.scale.set(0.12, 1, 0.12); r.position.set(x, 0.5, z); riserG.add(r); });
  riserG.position.y = y0; root.add(riserG);
  const roofG = new T.Group();
  const yr = L[NL - 1];
  const mPlantE = new T.LineBasicMaterial({ color: C.edge, transparent: true, opacity: 0.75 });
  const plant = (rect, h, c) => { const [x0, z0, x1, z1] = rect; const g = new T.BoxGeometry(x1 - x0, h, z1 - z0); g.translate((x0 + x1) / 2, yr + h / 2, (z0 + z1) / 2); roofG.add(new T.Mesh(g, new T.MeshLambertMaterial({ color: c })), new T.LineSegments(new T.EdgesGeometry(g), mPlantE)); };
  plant(RF.fahu, RF.fahu_h, 0xd9432f);
  RF.units.forEach((u) => plant(u, RF.units_h, 0x58c7d8));
  Object.keys(roofGeo).forEach((k) => { const Ln = new T.LineSegments(roofGeo[k], lineMat[k]); Ln.position.y = yr + (k === 'duct' ? 0.6 : 0.15); roofG.add(Ln); });
  root.add(roofG);

  // labels for the separated layers of the 8th floor
  const labs = {};
  [['hvac', 'HVAC'], ['light', 'Lighting'], ['power', 'Power'], ['floor', '8th floor']].forEach(([k, t]) => {
    const el = document.createElement('div'); el.className = 'x3-lab'; el.textContent = t; el.hidden = true; stage.appendChild(el); labs[k] = el;
  });

  // ---------------- camera frames
  const tower = new T.Box3().setFromObject(root);
  V.fit(tower, 1.04);
  const plate = new T.Box3().setFromObject(slabs[F]);
  const proj = (bx) => {
    V.cam.updateMatrixWorld();
    const c = bx.getCenter(new T.Vector3());
    const right = new T.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 1);
    let mx = 0, my = 0;
    for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) {
      const v = new T.Vector3(x, y, z).sub(c); mx = Math.max(mx, Math.abs(v.dot(right))); my = Math.max(my, Math.abs(v.dot(up)));
    }
    return { c, S: Math.max(my, mx / ((stage.clientWidth || 16) / (stage.clientHeight || 10))) };
  };
  let full, camTower, camFloor, camApart, camLow;
  // the film keeps one bearing; it looks down at 29° and, as the walls close the tower, lowers to 15° so the walls
  // show between the cantilevered plates
  const AZ = -0.72, EL = 0.5, EL_END = 0.26;
  function orient(el) {
    const t = V.controls.target;
    V.cam.position.copy(t).addScaledVector(new T.Vector3(Math.cos(el) * Math.sin(AZ), Math.sin(el), Math.cos(el) * Math.cos(AZ)), 1000);
    V.cam.lookAt(t);
    V.controls.update();
    V.cam.updateMatrixWorld();
  }
  const frameOf = (y0_, y1_, ref) => {
    const bx = (ref || tower).clone(); bx.min.y = y0_; bx.max.y = y1_;
    const h = proj(bx);
    return { zoom: Math.min(3.2, full.S / h.S / 1.06), x: h.c.x, y: h.c.y, z: h.c.z };
  };
  const UP = { hvac: 10.5, light: 21, power: 31.5 };          // heights of the separated layers above the 8th-floor slab
  function frames() {
    orient(EL);
    full = proj(tower);
    const tc = tower.getCenter(new T.Vector3());
    camTower = { zoom: 0.97, x: tc.x, y: tc.y, z: tc.z };
    camFloor = frameOf(L[F] - TH, L[F] + SH, plate);
    camApart = frameOf(L[F] - TH, L[F] + UP.power + 0.6, plate);
    orient(EL_END);
    const lo = proj(tower);
    camLow = { zoom: full.S / lo.S / 1.05, x: lo.c.x, y: lo.c.y, z: lo.c.z };
    orient(EL);
  }
  frames();

  // ---------------- the sequence
  const W = [1.4, 1.25, 1, 1.2, 1.05, 1.4, 1.3, 1.25];
  const NK = NL - 2;                                           // typical floors 1 to 18 carry the kit
  const ORDER = kits.map((g, s) => s).filter((s) => kits[s]).sort((a, b) => Math.abs(a - F) - Math.abs(b - F) || a - b);
  const E = [0]; W.forEach((w) => E.push(E[E.length - 1] + w));
  const TOT = E[E.length - 1];
  const STEP_END = E.slice(1).map((e) => e / TOT);
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const io = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const out = (x) => 1 - Math.pow(1 - x, 3);
  const lerp = (a, b, u) => a + (b - a) * u;
  const mix = (a, b, u) => ({ zoom: lerp(a.zoom, b.zoom, u), x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) });
  const cA = new T.Color(C.slab), cX = new T.Color(C.xray);
  let cur = -1, step = -1, labOn = {};
  // a label sits just left of its layer's leftmost corner (found from the current view), kept inside the frame
  const KB = { x0: 4.4, x1: 55.4, z0: 4.1, z1: 31.7 };
  function labels() {
    const ks = KF, w = stage.clientWidth, h = stage.clientHeight;
    const y = { floor: L[F] + 0.8, hvac: L[F] + ks.hvac.position.y + SOF - 0.42, light: L[F] + ks.light.position.y + SOF - 0.04, power: L[F] + ks.power.position.y + 0.35 };
    Object.entries(labs).forEach(([k, el]) => {
      el.hidden = !labOn[k];
      if (!labOn[k]) return;
      let best = null;
      for (const x of [KB.x0, KB.x1]) for (const z of [KB.z0, KB.z1]) {
        const v = new T.Vector3(x, y[k], z); root.localToWorld(v); v.project(V.cam);
        if (!best || v.x < best.x) best = v;
      }
      const px = (best.x + 1) / 2 * w, py = (1 - best.y) / 2 * h;
      el.style.transform = `translate(${Math.max(el.offsetWidth + 6, px - 10).toFixed(1)}px, ${py.toFixed(1)}px) translate(-100%, -50%)`;
    });
  }
  function apply(p) {
    cur = p;
    const u = W.map((w, i) => (p - E[i] / TOT) / (w / TOT * 0.8));     // each step acts in its first 80%, then holds
    const U = (i, a, b) => clamp((u[i] - a) / (b - a));
    // structure: slabs 0..F in step 1, the 8th floor's columns in step 2, the slab above in step 5, the rest in step 6
    const n1 = lerp(1, F + 1, U(0, 0, 1));
    const n2 = lerp(F + 2, NL, U(5, 0.2, 1));
    slabs.forEach((g, k) => {
      let vis, dy = 0;
      if (k <= F) { vis = k < n1; if (vis && k === Math.floor(n1)) dy = (1 - (n1 - k)) * 2.4; }
      else if (k === F + 1) { const v = U(4, 0.55, 1); vis = v > 0; dy = (1 - out(v)) * 7; }
      else { vis = u[5] > 0.2 && k < n2; if (vis && k === Math.floor(n2)) dy = (1 - (n2 - k)) * 2.4; }
      g.visible = vis; g.position.y = g.userData.y + dy;
    });
    storeys.forEach((g, k) => {
      if (!g) return;
      let vis, sy = 1;
      if (k <= F) { vis = k < n1; if (vis && k === Math.floor(n1)) sy = n1 - k; }
      else if (k === F + 1) { const v = U(1, 0.25, 0.65); vis = v > 0; sy = io(v); }
      else { vis = u[5] > 0.2 && k < n2; if (vis && k === Math.floor(n2)) sy = n2 - k; }
      g.visible = vis; g.scale.y = Math.max(sy, 0.001);
    });
    capG.visible = n2 >= NL - 0.02;
    // everyone else fades while the 8th floor is studied; every slab turns to glass while the services repeat
    const ghost = u[1] < 0 ? 1 : u[5] < 0 ? lerp(1, 0.12, io(U(1, 0, 0.5))) : lerp(0.12, 1, io(U(5, 0, 0.35)));
    const xr = u[6] < 0 ? 0 : u[7] < 0 ? io(U(6, 0, 0.3)) : 1 - io(U(7, 0.55, 1));
    [A, B].forEach((S) => {
      const g = S === A ? ghost : 1;
      const so = Math.min(g, lerp(1, 0.2, xr));
      S.slab.opacity = so; S.slab.depthWrite = so > 0.6; S.slab.color.copy(cA).lerp(cX, xr);
      S.edge.opacity = 0.75 * g * lerp(1, 0.5, xr);
      S.core.opacity = g; S.core.depthWrite = g > 0.6;
      S.cant.opacity = g; S.cant.depthWrite = g > 0.6;
      Object.values(S.col).forEach((m) => { m.opacity = g; m.depthWrite = g > 0.6; });
    });
    // the 8th floor
    const order = (s) => ORDER.indexOf(s);
    const wallH = u[7] > 0 ? lerp(1.6, SOF, io(clamp(U(7, 0, 1) * (NK + 2) / 3 - order(F) / 3))) : 1.6 * io(U(1, 0.55, 1));
    KF.walls.visible = wallH > 0.01; KF.walls.scale.y = Math.max(wallH, 0.001);
    const merge = io(U(4, 0, 0.6));
    const hv = io(U(2, 0, 1));
    KF.hvac.visible = hv > 0; KF.hvac.position.y = UP.hvac - SOF + 0.4;
    KF.hvac.position.y *= u[4] > 0 ? 1 - merge : hv;
    const dl = out(U(3, 0, 0.75)), dp = out(U(3, 0.25, 1));
    KF.light.visible = dl > 0; KF.light.position.y = (u[4] > 0 ? 1 - merge : 1) * (UP.light - SOF) + (1 - dl) * 46;
    KF.power.visible = dp > 0; KF.power.position.y = (u[4] > 0 ? 1 - merge : 1) * (UP.power - 0.35) + (1 - dp) * 46;
    // every floor takes the same services, bottom to top; then the walls close the tower, bottom to top
    // copies leave the 8th floor for the nearest floors first, each sliding to its own level
    const dup = U(6, 0.1, 1), arch = U(7, 0, 1);
    kits.forEach((g, s) => {
      if (!g || s === F) return;
      const k = g.userData.k, o = order(s);
      const t = clamp(dup * (NK + 1) / 3 - (o - 1) / 3), ta = clamp(arch * (NK + 2) / 3 - o / 3);
      const off = (L[F] - L[s]) * (1 - io(t));
      k.hvac.visible = k.light.visible = k.power.visible = t > 0;
      k.hvac.position.y = k.light.position.y = k.power.position.y = off;
      k.walls.visible = ta > 0; k.walls.scale.y = Math.max(SOF * io(ta), 0.001);
    });
    riserG.visible = dup > 0; riserG.scale.y = Math.max(dup * (RISE_TOP - y0), 0.01);
    roofG.visible = dup > 0.96;
    // camera
    let cam, el = EL;
    if (u[7] > 0) el = lerp(EL, EL_END, io(U(7, 0.3, 1)));
    orient(el);
    if (u[1] <= 0) cam = frameOf(-1, Math.max(L[Math.min(NL - 1, Math.ceil(n1))] + 6, 34));
    else if (u[2] <= 0) cam = mix(frameOf(-1, L[F + 1] + 6 > 34 ? L[F + 1] + 6 : 34), camFloor, io(U(1, 0, 0.6)));
    else if (u[4] <= 0) cam = mix(camFloor, camApart, io(Math.max(U(2, 0, 1) * 0.55, U(3, 0, 0.6))));
    else if (u[5] <= 0) cam = mix(camApart, camFloor, io(U(4, 0, 0.6)));
    else if (u[7] <= 0) cam = mix(camFloor, camTower, io(U(5, 0, 0.45)));
    else cam = mix(camTower, camLow, io(U(7, 0.3, 1)));
    V.setZoom(cam.zoom); V.setTarget(cam.x, cam.y, cam.z);
    const lab = p > STEP_END[1] - 0.025 && u[4] < 0.08;
    labOn = { floor: lab, hvac: lab && hv > 0.6, light: lab && dl > 0.9, power: lab && dp > 0.9 };
    labels();
    const st = STEP_END.findIndex((t) => p <= t + 1e-6);
    if (st !== step) { step = st; stage.dispatchEvent(new CustomEvent('seqstep', { detail: st })); }
    V.render();
  }
  stage.addEventListener('seq', (e) => apply(clamp(+e.detail)));
  V.controls.addEventListener('change', labels);
  V.onReset = () => apply(cur < 0 ? 1 : cur);
  if ('ResizeObserver' in window) new ResizeObserver(() => { frames(); if (cur >= 0) apply(cur); }).observe(stage);
  stage.dataset.steps = STEP_END.map((t) => t.toFixed(4)).join(',');
  apply(stage.dataset.p !== undefined ? clamp(+stage.dataset.p) : (RM ? 1 : 0));
  stage.dispatchEvent(new CustomEvent('seqready'));
}

const SCENES = { hero, museum, masar };

async function start(stage) {
  try {
    await lib();
    await SCENES[stage.dataset.scene](stage);
  } catch (err) {
    if (window.console) console.error(err);
    fail(stage);
  }
}

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); start(e.target); } });
  }, { rootMargin: '700px 0px' });
  stages.forEach((s) => io.observe(s));
} else {
  stages.forEach(start);
}
