import * as THREE from 'three';
import type { Item, Mat } from './types';

/**
 * Baut 3D-Modelle von Motorteilen aus Maßen (mm): Ventile, Federn, Kolben, Pleuel, Nockenwellen …
 * Alles wird aus Profilen gedreht (Lathe) oder ausgeschnitten (Extrude) – keine Dateien nötig.
 */

const MAT_DEF: Record<Mat, [string, number, number]> = {
  // Farbe, Metallanteil, Rauheit
  steel: ['#c3c7cd', 1, 0.28],
  nitrid: ['#6e7178', 1, 0.4],
  titan: ['#a6a298', 1, 0.36],
  alu: ['#d5d8dc', 1, 0.34],
  silver: ['#eef0f3', 1, 0.14],
  bronze: ['#b98b52', 1, 0.35],
  copper: ['#c97b4e', 1, 0.3],
  black: ['#2a2c30', 0.35, 0.5],
  rubber: ['#1c1c1e', 0, 0.85],
  friction: ['#6b4a32', 0, 0.95],
  spring: ['#5d6168', 1, 0.33],
  ceramic: ['#f3f1ea', 0, 0.3],
  coat: ['#3d4046', 0.2, 0.7],
  red: ['#c8102e', 0, 0.45],
  brass: ['#c9a54a', 1, 0.3],
};

class Mats {
  private cache = new Map<Mat, THREE.MeshStandardMaterial>();
  get(m: Mat) {
    let mat = this.cache.get(m);
    if (!mat) {
      const [color, metalness, roughness] = MAT_DEF[m];
      mat = new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide });
      this.cache.set(m, mat);
    }
    return mat;
  }
}

const TAU = Math.PI * 2;
type P = [number, number];

/** Drehteil um die y-Achse aus [Radius, Höhe]-Punkten */
function lathe(pts: P[], mat: THREE.Material, seg = 72, phiStart = 0, phiLen = TAU) {
  return new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), seg, phiStart, phiLen), mat);
}
/** geschlossener Ring (Querschnitt rechteckig) */
function ringPts(ri: number, ro: number, y0: number, y1: number): P[] {
  return [
    [ri, y0],
    [ro, y0],
    [ro, y1],
    [ri, y1],
    [ri, y0],
  ];
}
function extrude(shape: THREE.Shape, depth: number, mat: THREE.Material, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 48,
  });
  return new THREE.Mesh(g, mat);
}
function circlePath(r: number, x = 0, y = 0, cw = false) {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, TAU, cw);
  return p;
}
function polarShape(fn: (a: number) => number, n = 360) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = fn(a);
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  return s;
}
function polarPath(fn: (a: number) => number, n = 360) {
  const s = new THREE.Path();
  for (let i = 0; i <= n; i++) {
    const a = (-i / n) * TAU;
    const r = fn(a);
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  return s;
}
function group(...o: THREE.Object3D[]) {
  const g = new THREE.Group();
  g.add(...o);
  return g;
}
function at<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) {
  o.position.set(x, y, z);
  return o;
}

/** Schraubenlinie für Federn; an den Enden enger gewickelt (angelegte Windungen) */
class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(private r: number, private h: number, private turns: number, private dir = 1) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * TAU * this.dir;
    const y = this.h * (t - (0.82 * Math.sin(TAU * t)) / TAU);
    return target.set(this.r * Math.cos(a), y, this.r * Math.sin(a));
  }
}

// ───────────── Ventiltrieb ─────────────

function valve(m: Mats, head: number, stem: number, len: number, mat: Mat) {
  const R = head / 2;
  const rs = stem / 2;
  const pts: P[] = [
    [0, 0],
    [R - 0.6, 0],
    [R, 0.6],
    [R, 1.5],
    [R * 0.93, 2.6],
  ];
  const tulipH = R * 1.15;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    pts.push([rs + (R * 0.9 - rs) * Math.pow(1 - t, 2.6), 2.6 + t * tulipH]);
  }
  pts.push([rs, len - 7], [rs - 0.45, len - 6.4], [rs - 0.45, len - 5.6], [rs, len - 5], [rs, len - 0.5], [rs - 0.5, len], [0, len]);
  const v = lathe(pts, m.get(mat));
  if (mat === 'titan') {
    // Titanventile: Schaft und Sitzfläche beschichtet (dunkler)
    v.add(lathe(ringPts(rs, rs + 0.03, tulipH + 4, len - 8), m.get('black')));
  }
  return v;
}

function spring(m: Mats, h: number, od: number, wires: number[], mat: Mat = 'spring') {
  const g = new THREE.Group();
  let outer = od / 2;
  wires.forEach((w, i) => {
    const r = outer - w / 2;
    const turns = 5.2 + i * 1.4;
    const geo = new THREE.TubeGeometry(new Helix(r, h - w, turns, i % 2 ? -1 : 1), Math.round(turns * 56), w / 2, 12);
    g.add(at(new THREE.Mesh(geo, m.get(mat)), 0, w / 2, 0));
    outer = r - w / 2 - 0.6;
  });
  return g;
}

function retainer(m: Mats, d: number, stem: number, mat: Mat) {
  const R = d / 2;
  const ri = stem / 2 + 1.6;
  const rb = Math.max(R * 0.62, ri + 3);
  return lathe(
    [
      [ri, 0],
      [rb - 0.5, 0],
      [rb, 0.5],
      [rb, 4.5],
      [R - 0.6, 4.5],
      [R, 5.1],
      [R, 7],
      [ri + 0.9, 7],
      [ri, 0],
    ],
    m.get(mat)
  );
}

function keepers(m: Mats, stem: number) {
  const rs = stem / 2;
  const pts: P[] = [
    [rs, 0],
    [rs + 1.1, 0],
    [rs + 2.3, 8],
    [rs, 8],
    [rs, 5],
    [rs - 0.4, 4.6],
    [rs - 0.4, 3.4],
    [rs, 3],
    [rs, 0],
  ];
  const half = (start: number) => {
    const len = Math.PI - 0.16;
    const g = group(lathe(pts, m.get('steel'), 36, start, len));
    // Schnittflächen schließen
    const prof = new THREE.Shape(pts.map(([r, y]) => new THREE.Vector2(r, y)));
    for (const phi of [start, start + len]) {
      const cap = new THREE.Mesh(new THREE.ShapeGeometry(prof), m.get('steel'));
      cap.rotation.y = phi - Math.PI / 2;
      g.add(cap);
    }
    return g;
  };
  const a = half(0.08);
  const b = half(Math.PI + 0.08);
  a.position.z = 1.2;
  b.position.z = -1.2;
  return group(a, b);
}

function shim(m: Mats, od: number, id: number, th: number, mat: Mat) {
  return lathe(ringPts(id / 2, od / 2, 0, th), m.get(mat));
}

function guide(m: Mats, stem: number, mat: Mat) {
  const rs = stem / 2;
  const ro = rs + 3;
  return lathe(
    [
      [rs, 0],
      [ro - 0.5, 0],
      [ro, 0.5],
      [ro, 25],
      [ro - 0.5, 25.3],
      [ro - 0.5, 26.3],
      [ro, 26.6],
      [ro, 37.5],
      [ro - 0.5, 38],
      [rs, 38],
      [rs, 0],
    ],
    m.get(mat)
  );
}

function seal(m: Mats, stem: number) {
  const rs = stem / 2;
  const g = group(
    lathe(
      [
        [rs + 3.4, 0],
        [rs + 4.6, 0],
        [rs + 4.6, 5],
        [rs + 3.4, 5],
        [rs + 3.4, 0],
      ],
      m.get('steel')
    ),
    lathe(
      [
        [rs + 0.2, 2],
        [rs + 3.4, 2],
        [rs + 4.2, 5.5],
        [rs + 3.4, 8.5],
        [rs + 0.6, 10],
        [rs, 9],
        [rs + 0.2, 2],
      ],
      m.get('rubber')
    )
  );
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rs + 3.6, 0.55, 10, 48), m.get('spring'));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 7.4;
  g.add(ring);
  return g;
}

function seat(m: Mats, d: number, mat: Mat) {
  const R = d / 2;
  return lathe(
    [
      [R - 3, 0],
      [R + 1.5, 0],
      [R + 1.5, 7],
      [R - 0.2, 7],
      [R - 2, 5.2],
      [R - 3, 4.2],
      [R - 3, 0],
    ],
    m.get(mat)
  );
}

// ───────────── Kolben & Kurbeltrieb ─────────────

function piston(m: Mats, it: Extract<Item, { t: 'piston' }>) {
  const B = it.bore;
  const R = B / 2;
  const H1 = B * 0.19; // Ringzone
  const g = new THREE.Group();
  const body = m.get('alu');
  g.add(
    lathe(
      [
        [0, 0],
        [R - 0.3, 0],
        [R, 0.4],
        [R, H1 - 0.6],
        [R - 0.6, H1],
        [0, H1],
      ],
      body
    )
  );
  // Kolbenboden mit Ventiltaschen
  const crown = new THREE.Shape();
  crown.absarc(0, 0, R - 1.2, 0, TAU, false);
  const pockets = it.pockets ?? 2;
  const pr = B * 0.21;
  for (let i = 0; i < pockets; i++) {
    const a = Math.PI / 2 + (i - (pockets - 1) / 2) * 1.25;
    crown.holes.push(circlePath(pr, Math.cos(a) * (R - pr - 4), Math.sin(a) * (R - pr - 4), true));
  }
  const top = extrude(crown, 1.6, m.get(it.crownCoat ? 'coat' : 'alu'), 0.5);
  top.rotation.x = -Math.PI / 2;
  top.position.y = H1;
  g.add(top);
  if (it.crownCoat) g.add(lathe(ringPts(0, R - 0.7, H1 + 0.01, H1 + 0.02), m.get('coat')));
  // Kolbenringe
  for (let i = 0; i < it.rings; i++) {
    const last = i === it.rings - 1 && it.rings > 1;
    const y = H1 - 3 - i * 3.4 - (last ? 0.8 : 0);
    g.add(lathe(ringPts(R - 2.5, R + 0.06, y - (last ? 2.4 : 1.1), y), m.get(last ? 'nitrid' : 'black')));
  }
  // Schaft (zwei Gleitflächen quer zum Bolzen)
  const skirt = m.get(it.skirtCoat ? 'coat' : 'alu');
  const sk: P[] = [
    [R - 0.15, -B * 0.33],
    [R, -B * 0.25],
    [R, 0],
  ];
  for (const s of [-0.85, Math.PI - 0.85]) {
    g.add(lathe(sk, skirt, 40, s, 1.7));
    g.add(lathe(sk.map(([r, y]) => [r - 2.2, y]), body, 40, s, 1.7));
  }
  // Bolzenaugen und Bolzen
  const boss = new THREE.CylinderGeometry(it.pin / 2 + 4, it.pin / 2 + 4, R * 0.5, 40);
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(boss, body);
    b.rotation.z = Math.PI / 2;
    b.position.set(sx * R * 0.64, -B * 0.13, 0);
    g.add(b);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(5, B * 0.13, it.pin + 6), body);
    strut.position.set(sx * R * 0.5, -B * 0.065, 0);
    g.add(strut);
  }
  const pin = pinMesh(m, it.pin, B * 0.84, 'steel');
  pin.rotation.z = Math.PI / 2;
  pin.position.set(B * 0.42, -B * 0.13, 0);
  g.add(pin);
  return g;
}

function pinMesh(m: Mats, d: number, len: number, mat: Mat) {
  const r = d / 2;
  const ri = d * 0.32;
  return lathe(
    [
      [ri, 0],
      [r - 0.6, 0],
      [r, 0.6],
      [r, len - 0.6],
      [r - 0.6, len],
      [ri, len],
      [ri, 0],
    ],
    m.get(mat)
  );
}

function crankpin(m: Mats, d: number, len: number) {
  const r = d / 2;
  const p = lathe(
    [
      [0, 0],
      [r - 1, 0],
      [r, 1],
      [r, len - 1],
      [r - 1, len],
      [0, len],
    ],
    m.get('steel')
  );
  p.position.y = -len / 2;
  return group(p);
}

function bearing(m: Mats, id: number, od: number, w: number) {
  const g = new THREE.Group();
  const nd = (od - id) / 2;
  const rm = (id + od) / 4;
  const cage = m.get('silver');
  g.add(lathe(ringPts(rm - nd * 0.25, rm + nd * 0.35, -w / 2, -w / 2 + 1.6), cage));
  g.add(lathe(ringPts(rm - nd * 0.25, rm + nd * 0.35, w / 2 - 1.6, w / 2), cage));
  const n = Math.max(8, Math.floor((TAU * rm) / (nd * 1.55)));
  const needle = new THREE.CylinderGeometry(nd * 0.46, nd * 0.46, w - 3.8, 16);
  const bar = new THREE.BoxGeometry(nd * 0.45, w - 3, nd * 0.6);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.add(at(new THREE.Mesh(needle, m.get('steel')), Math.cos(a) * rm, 0, Math.sin(a) * rm));
    const b = at(new THREE.Mesh(bar, cage), Math.cos(a + Math.PI / n) * (rm + nd * 0.05), 0, Math.sin(a + Math.PI / n) * (rm + nd * 0.05));
    b.rotation.y = -(a + Math.PI / n);
    g.add(b);
  }
  return g;
}

function rod(m: Mats, it: Extract<Item, { t: 'rod' }>) {
  const mat = m.get(it.mat ?? 'steel');
  const T = Math.max(16, it.big * 0.48);
  const Rb = it.big / 2 + 7;
  const Rs = it.small / 2 + 5;
  const g = new THREE.Group();
  const eye = (rin: number, rout: number, y: number, t: number) => {
    const s = new THREE.Shape();
    s.absarc(0, y, rout, 0, TAU, false);
    s.holes.push(circlePath(rin, 0, y, true));
    const e = extrude(s, t, mat, 0.8);
    e.position.z = (T - t) / 2;
    return e;
  };
  g.add(eye(it.big / 2, Rb, 0, T));
  g.add(eye(it.small / 2, Rs, it.cc, T * 0.86));
  // H-Schaft: zwei Flansche + dünner Steg
  const y0 = Rb - 5;
  const y1 = it.cc - Rs + 2;
  const wb = it.big * 0.62;
  const ws = it.small * 0.95;
  for (const sx of [-1, 1]) {
    const f = new THREE.Shape();
    f.moveTo((sx * wb) / 2, y0);
    f.lineTo(sx * (wb / 2 - 4.2), y0);
    f.lineTo(sx * (ws / 2 - 3.4), y1);
    f.lineTo((sx * ws) / 2, y1);
    f.closePath();
    const fl = extrude(f, T * 0.8, mat, 0.6);
    fl.position.z = T * 0.1;
    g.add(fl);
  }
  const web = new THREE.Shape();
  web.moveTo(-wb / 2 + 3, y0);
  web.lineTo(wb / 2 - 3, y0);
  web.lineTo(ws / 2 - 2.5, y1);
  web.lineTo(-ws / 2 + 2.5, y1);
  web.closePath();
  const w = extrude(web, T * 0.3, mat);
  w.position.z = T * 0.35;
  g.add(w);
  if (it.withPin) {
    const pinD = it.big - 7;
    const p = crankpin(m, pinD, T + 34);
    p.rotation.x = Math.PI / 2;
    p.position.z = T / 2;
    g.add(p);
    const b = bearing(m, pinD, it.big, T - 1);
    b.rotation.x = Math.PI / 2;
    b.position.z = T / 2;
    g.add(b);
    if (it.eccentric) {
      const e = lathe(ringPts(0, pinD / 2 + 4, 0, 5), m.get('steel'));
      e.rotation.x = Math.PI / 2;
      e.position.set(2.5, 0, T + 22);
      g.add(e);
    }
  }
  return g;
}

function flywheels(m: Mats, d: number, stroke: number) {
  const g = new THREE.Group();
  const R = d / 2;
  const th = 24;
  const gap = 24;
  const disc = new THREE.Shape();
  disc.absarc(0, 0, R, 0, TAU, false);
  disc.holes.push(circlePath(17.5, 0, stroke / 2, true));
  for (const a of [-0.55, 0, 0.55]) disc.holes.push(circlePath(a === 0 ? 14 : 10, Math.sin(a) * R * 0.62, -Math.cos(a) * R * 0.62, true));
  for (const s of [-1, 1]) {
    const w = extrude(disc, th - 3, m.get('steel'), 1.5);
    w.position.z = s > 0 ? gap / 2 + 1.5 : -gap / 2 - th + 1.5;
    g.add(w);
    const hub = lathe(
      [
        [0, 0],
        [28, 0],
        [24, 5],
        [0, 5],
      ],
      m.get('steel')
    );
    hub.rotation.x = (s * Math.PI) / 2;
    hub.position.z = s * (gap / 2 + th);
    g.add(hub);
    const shaft = lathe(
      [
        [0, 0],
        [15, 0],
        [15, 30],
        [12, 30],
        [12, 52],
        [0, 52],
      ],
      m.get('steel')
    );
    shaft.rotation.x = (s * Math.PI) / 2;
    shaft.position.z = s * (gap / 2 + th + 5);
    g.add(shaft);
  }
  const pin = crankpin(m, 35, gap + 2 * th + 2);
  pin.rotation.x = Math.PI / 2;
  pin.position.y = stroke / 2;
  g.add(pin);
  return g;
}

// ───────────── Steuerung ─────────────

function cam(m: Mats, lobes: number, sprocket: boolean, len?: number) {
  const g = new THREE.Group();
  const L = len ?? 40 + lobes * 26;
  const shaft = lathe(
    [
      [0, 0],
      [9, 0],
      [10, 1],
      [10, L - 1],
      [9, L],
      [0, L],
    ],
    m.get('steel')
  );
  shaft.rotation.z = -Math.PI / 2;
  g.add(shaft);
  const lobeShape = polarShape((a) => 14 + 9.5 * Math.pow(Math.max(0, Math.cos(a)), 2.4), 180);
  for (let i = 0; i < lobes; i++) {
    const lobe = extrude(lobeShape, 12, m.get('steel'), 0.6);
    lobe.rotation.y = Math.PI / 2;
    lobe.rotation.x = i * 1.75;
    lobe.position.x = 22 + i * 26 + (lobes > 2 ? Math.floor(i / 2) * 6 : 0);
    g.add(lobe);
  }
  // Lagerzapfen
  for (const x of [4, L - 14]) {
    const j = lathe(ringPts(0, 12.5, 0, 10), m.get('silver'));
    j.rotation.z = -Math.PI / 2;
    j.position.x = x;
    g.add(j);
  }
  if (sprocket) {
    const teeth = 30;
    const gear = polarShape((a) => 30 + 2.6 * (0.5 + 0.5 * Math.cos(a * teeth)), teeth * 12);
    gear.holes.push(circlePath(10, 0, 0, true));
    for (let i = 0; i < 3; i++) gear.holes.push(circlePath(3, Math.cos((i * TAU) / 3) * 18, Math.sin((i * TAU) / 3) * 18, true));
    const sp = extrude(gear, 6, m.get('steel'), 0.4);
    sp.rotation.y = -Math.PI / 2;
    sp.position.x = -2;
    g.add(sp);
  }
  return g;
}

function chain(m: Mats, links: number) {
  const g = new THREE.Group();
  const p = 9.525;
  const n = Math.min(links, 52);
  const Rr = 34;
  const S = (n * p - TAU * Rr) / 2;
  const total = n * p;
  const pos = (s: number) => {
    s = ((s % total) + total) % total;
    if (s < S) return new THREE.Vector2(-S / 2 + s, Rr);
    s -= S;
    if (s < Math.PI * Rr) {
      const a = Math.PI / 2 - s / Rr;
      return new THREE.Vector2(S / 2 + Math.cos(a) * Rr, Math.sin(a) * Rr);
    }
    s -= Math.PI * Rr;
    if (s < S) return new THREE.Vector2(S / 2 - s, -Rr);
    s -= S;
    const a = -Math.PI / 2 - s / Rr;
    return new THREE.Vector2(-S / 2 + Math.cos(a) * Rr, Math.sin(a) * Rr);
  };
  const plate = new THREE.Shape();
  plate.absarc(0, 0, 4.4, Math.PI / 2, (3 * Math.PI) / 2, false);
  plate.quadraticCurveTo(p / 2, -2.6, p, -4.4);
  plate.absarc(p, 0, 4.4, -Math.PI / 2, Math.PI / 2, false);
  plate.quadraticCurveTo(p / 2, 2.6, 0, 4.4);
  const plateGeo = new THREE.ExtrudeGeometry(plate, { depth: 1.2, bevelEnabled: false, curveSegments: 16 });
  const roller = new THREE.CylinderGeometry(3.2, 3.2, 5.8, 20);
  const pinG = new THREE.CylinderGeometry(1.6, 1.6, 12, 12);
  for (let i = 0; i < n; i++) {
    const a = pos(i * p);
    const b = pos((i + 1) * p);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const outer = i % 2 === 0;
    for (const z of outer ? [4.4, -5.6] : [3.0, -4.2]) {
      const pl = new THREE.Mesh(plateGeo, m.get(outer ? 'steel' : 'nitrid'));
      pl.position.set(a.x, a.y, z);
      pl.rotation.z = ang;
      g.add(pl);
    }
    const r = new THREE.Mesh(roller, m.get('steel'));
    r.rotation.x = Math.PI / 2;
    r.position.set(a.x, a.y, 0);
    g.add(r);
    const pn = new THREE.Mesh(pinG, m.get('silver'));
    pn.rotation.x = Math.PI / 2;
    pn.position.set(a.x, a.y, 0);
    g.add(pn);
  }
  g.rotation.x = -0.9;
  return g;
}

function tensioner(m: Mats) {
  const g = new THREE.Group();
  const body = lathe(
    [
      [0, 0],
      [9, 0],
      [9, 42],
      [0, 42],
    ],
    m.get('alu')
  );
  body.rotation.z = -Math.PI / 2;
  g.add(body);
  const fl = new THREE.Shape();
  fl.moveTo(-26, -9);
  fl.lineTo(26, -9);
  fl.absarc(26, 0, 9, -Math.PI / 2, Math.PI / 2, false);
  fl.lineTo(-26, 9);
  fl.absarc(-26, 0, 9, Math.PI / 2, (3 * Math.PI) / 2, false);
  fl.holes.push(circlePath(3.2, -26, 0, true), circlePath(3.2, 26, 0, true));
  const f = extrude(fl, 4, m.get('alu'), 0.5);
  f.rotation.y = Math.PI / 2;
  f.position.x = 8;
  g.add(f);
  const plunger = lathe(
    [
      [0, 0],
      [5, 0],
      [5, 18],
      [0, 18],
    ],
    m.get('steel')
  );
  plunger.rotation.z = Math.PI / 2;
  g.add(plunger);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 7, 6), m.get('steel'));
  cap.rotation.z = Math.PI / 2;
  cap.position.x = 45;
  g.add(cap);
  return g;
}

// ───────────── Kupplung ─────────────

function clutchPlates(m: Mats, d: number, count = 7) {
  const g = new THREE.Group();
  const R = d / 2;
  const friction = polarShape((a) => (((a * 10) / TAU) % 1 < 0.28 ? R + 5 : R), 720);
  friction.holes.push(circlePath(R - 17, 0, 0, true));
  const steelS = new THREE.Shape();
  steelS.absarc(0, 0, R - 1, 0, TAU, false);
  steelS.holes.push(polarPath((a) => (((Math.abs(a) * 24) / TAU) % 1 < 0.45 ? R - 22 : R - 19), 720));
  let y = 0;
  for (let i = 0; i < count * 2 - 1; i++) {
    const fr = i % 2 === 0;
    const th = fr ? 2.8 : 1.8;
    const pl = extrude(fr ? friction : steelS, th, m.get(fr ? 'friction' : 'steel'));
    pl.rotation.x = -Math.PI / 2;
    pl.position.y = y;
    g.add(pl);
    y += th + 0.4;
  }
  return g;
}

function clutchSprings(m: Mats, count: number) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    g.add(at(spring(m, 42, 19, [3.2], 'spring'), Math.cos(a) * 32, 0, Math.sin(a) * 32));
  }
  return g;
}

function clutchHub(m: Mats, d: number) {
  const g = new THREE.Group();
  const R = d / 2;
  // Kupplungskorb mit Fenstern
  for (let i = 0; i < 8; i++) {
    g.add(lathe(ringPts(R + 3, R + 7, 4, 42), m.get('alu'), 24, (i / 8) * TAU + 0.1, TAU / 8 - 0.32));
  }
  g.add(lathe(ringPts(18, R + 7, 0, 4), m.get('alu')));
  const teeth = 72;
  const gear = polarShape((a) => R + 14 + 2 * (0.5 + 0.5 * Math.cos(a * teeth)), teeth * 8);
  gear.holes.push(circlePath(R + 2, 0, 0, true));
  const gr = extrude(gear, 12, m.get('steel'), 0.4);
  gr.rotation.x = Math.PI / 2;
  gr.position.y = 0;
  g.add(gr);
  const plates = clutchPlates(m, d, 5);
  plates.position.y = 6;
  g.add(plates);
  // Druckplatte (Anti-Hopping-Rampen)
  const pp = lathe(
    [
      [12, 0],
      [R - 2, 0],
      [R - 2, 6],
      [R * 0.55, 10],
      [12, 10],
      [12, 0],
    ],
    m.get('nitrid')
  );
  pp.position.y = 42;
  g.add(pp);
  return g;
}

// ───────────── Zündung & Vergaser ─────────────

function ignition(m: Mats, parts: ('stator' | 'rotor' | 'coil')[]) {
  const items: THREE.Object3D[] = [];
  if (parts.includes('stator')) {
    const st = group(
      lathe(ringPts(20, 48, 0, 8), m.get('alu')),
      lathe(
        [
          [24, 8],
          [40, 8],
          [40, 14],
          [36, 17],
          [26, 17],
          [24, 14],
          [24, 8],
        ],
        m.get('black')
      )
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(12, 8.4, 5), m.get('black'));
      slot.position.set(Math.cos(a) * 43, 4, Math.sin(a) * 43);
      slot.rotation.y = -a + Math.PI / 2;
      st.add(slot);
    }
    const cable = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(38, 12, 0), new THREE.Vector3(60, 14, 8), new THREE.Vector3(80, 6, 30), new THREE.Vector3(84, 0, 60)]),
      40,
      2.6,
      10
    );
    st.add(new THREE.Mesh(cable, m.get('black')));
    items.push(st);
  }
  if (parts.includes('rotor')) {
    items.push(
      lathe(
        [
          [7, 0],
          [30, 0],
          [30, 26],
          [28, 28],
          [10, 28],
          [9, 34],
          [6, 34],
          [7, 0],
        ],
        m.get('steel')
      )
    );
  }
  if (parts.includes('coil')) {
    const c = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(72, 40, 42), m.get('black'));
    box.position.y = 20;
    c.add(box);
    const lead = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(36, 30, 0), new THREE.Vector3(60, 40, 0), new THREE.Vector3(80, 60, 10), new THREE.Vector3(86, 90, 20)]),
      40,
      3.5,
      12
    );
    c.add(new THREE.Mesh(lead, m.get('red')));
    const capM = lathe(
      [
        [0, 0],
        [7, 0],
        [8, 20],
        [6, 26],
        [0, 26],
      ],
      m.get('black')
    );
    capM.position.set(86, 90, 20);
    c.add(capM);
    items.push(c);
  }
  return items;
}

function plug(m: Mats) {
  const g = new THREE.Group();
  const thread: P[] = [[0, 0]];
  for (let y = 0; y <= 19; y += 0.7) thread.push([Math.round(y / 0.7) % 2 ? 6.3 : 7, y]);
  thread.push([7, 19.5], [0, 19.5]);
  g.add(lathe(thread, m.get('silver'), 48));
  g.add(at(lathe(ringPts(5, 8.6, 0, 1.5), m.get('steel')), 0, 19.5, 0));
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.2, 9, 6), m.get('silver'));
  hex.position.y = 25.5;
  g.add(hex);
  const ins: P[] = [[0, 30]];
  for (let i = 0; i < 6; i++) {
    const y = 34 + i * 3.6;
    ins.push([6.4, y], [5.6, y + 1.8]);
  }
  ins.push([5, 56], [4.2, 58], [0, 58]);
  g.add(lathe([[0, 29.8], [7, 30], ...ins.slice(1)], m.get('ceramic')));
  g.add(at(lathe(ringPts(0, 3.6, 0, 7), m.get('steel')), 0, 58, 0));
  // Mittel- und Masseelektrode
  g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3, 12), m.get('silver')), 0, -1.5, 0));
  const ground = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5, 1.4), m.get('silver'));
  ground.position.set(5.5, -2.5, 0);
  g.add(ground);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(7, 1.4, 1.4), m.get('silver'));
  tip.position.set(2.5, -4.6, 0);
  g.add(tip);
  return g;
}

function carb(m: Mats, bore: number) {
  const g = new THREE.Group();
  const r = bore / 2;
  const body = lathe(
    [
      [r + 7, 0],
      [r + 5, 4],
      [r + 5, 80],
      [r + 9, 80],
      [r + 9, 84],
      [r, 84],
      [r, 6],
      [r + 4, 0],
      [r + 7, 0],
    ],
    m.get('alu')
  );
  body.rotation.z = Math.PI / 2;
  body.position.x = 42;
  g.add(body);
  const tower = lathe(
    [
      [0, 0],
      [r * 0.9, 0],
      [r * 0.9, 42],
      [r * 0.95, 42],
      [r * 0.95, 50],
      [6, 52],
      [6, 62],
      [0, 62],
    ],
    m.get('alu')
  );
  tower.position.y = r * 0.3;
  g.add(tower);
  const bowl = lathe(
    [
      [0, 0],
      [22, 0],
      [24, 3],
      [24, 26],
      [0, 26],
    ],
    m.get('alu')
  );
  bowl.position.y = -r - 30;
  g.add(bowl);
  const banjo = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 20, 20), m.get('brass'));
  banjo.rotation.z = Math.PI / 2;
  banjo.position.set(-30, -r - 12, 0);
  g.add(banjo);
  return g;
}

// ───────────── Dichtungen, Gehäuseteile, Sonstiges ─────────────

function gasket(m: Mats, d: number, th: number, mat: Mat, holes = 0) {
  const R = d / 2;
  if (!holes) return lathe(ringPts(R, R + 6, 0, Math.max(th, 0.6)), m.get(mat));
  const s = new THREE.Shape();
  const half = R + 14;
  s.moveTo(-half + 8, -half);
  s.lineTo(half - 8, -half);
  s.quadraticCurveTo(half, -half, half, -half + 8);
  s.lineTo(half, half - 8);
  s.quadraticCurveTo(half, half, half - 8, half);
  s.lineTo(-half + 8, half);
  s.quadraticCurveTo(-half, half, -half, half - 8);
  s.lineTo(-half, -half + 8);
  s.quadraticCurveTo(-half, -half, -half + 8, -half);
  s.holes.push(circlePath(R, 0, 0, true));
  for (let i = 0; i < holes; i++) {
    const a = Math.PI / 4 + (i / holes) * TAU;
    s.holes.push(circlePath(4.5, Math.cos(a) * (half - 7) * Math.SQRT2 * 0.92, Math.sin(a) * (half - 7) * Math.SQRT2 * 0.92, true));
  }
  const e = extrude(s, Math.max(th, 0.6), m.get(mat));
  e.rotation.x = -Math.PI / 2;
  return e;
}

function gasketSet(m: Mats, d: number, full: boolean) {
  const items: THREE.Object3D[] = [gasket(m, d, 1, 'alu'), gasket(m, d, 0.8, 'black', 4)];
  const cover = new THREE.Shape();
  cover.absellipse(0, 0, 46, 30, 0, TAU, false);
  cover.holes.push(new THREE.Path().absellipse(0, 0, 40, 24, 0, TAU, true) as unknown as THREE.Path);
  const c = extrude(cover, 0.8, m.get('black'));
  c.rotation.x = -Math.PI / 2;
  items.push(c);
  const oring = new THREE.Mesh(new THREE.TorusGeometry(22, 1.6, 12, 48), m.get('rubber'));
  oring.rotation.x = Math.PI / 2;
  items.push(oring);
  if (full) {
    const cc = new THREE.Shape();
    cc.moveTo(-70, -40);
    cc.bezierCurveTo(-90, 10, -40, 70, 10, 66);
    cc.bezierCurveTo(70, 60, 90, 10, 70, -40);
    cc.bezierCurveTo(40, -70, -40, -70, -70, -40);
    const inner = new THREE.Path();
    inner.moveTo(-62, -36);
    inner.bezierCurveTo(-36, -60, 36, -60, 62, -36);
    inner.bezierCurveTo(80, 8, 62, 52, 10, 58);
    inner.bezierCurveTo(-34, 62, -80, 8, -62, -36);
    cc.holes.push(inner);
    const e = extrude(cc, 0.8, m.get('black'));
    e.rotation.x = -Math.PI / 2;
    items.push(e);
    for (let i = 0; i < 3; i++) items.push(shim(m, 14, 6.2, 1.5, 'copper'));
  }
  return items;
}

function liner(m: Mats, bore: number) {
  const R = bore / 2;
  const h = bore * 1.05;
  return lathe(
    [
      [R, 0],
      [R + 2.6, 0],
      [R + 2.6, h - 6],
      [R + 6, h - 6],
      [R + 6, h],
      [R, h],
      [R, 0],
    ],
    m.get('nitrid'),
    96
  );
}

function oilcap(m: Mats) {
  const g = new THREE.Group();
  const thread: P[] = [[0, 0]];
  for (let y = 0; y <= 10; y += 1) thread.push([y % 2 ? 11.2 : 12, y]);
  thread.push([12, 10], [0, 10]);
  g.add(lathe(thread, m.get('alu')));
  g.add(
    at(
      lathe(
        [
          [0, 0],
          [18, 0],
          [19, 1],
          [19, 11],
          [17, 13],
          [0, 13],
        ],
        m.get('alu')
      ),
      0,
      10,
      0
    )
  );
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const k = new THREE.Mesh(new THREE.BoxGeometry(2, 9, 2), m.get('alu'));
    k.position.set(Math.cos(a) * 19, 16, Math.sin(a) * 19);
    k.rotation.y = -a;
    g.add(k);
  }
  g.add(at(new THREE.Mesh(new THREE.TorusGeometry(12.5, 1.3, 10, 40), m.get('rubber')), 0, 10, 0).rotateX(Math.PI / 2));
  return g;
}

function ignCover(m: Mats) {
  const g = new THREE.Group();
  g.add(
    lathe(
      [
        [0, 22],
        [40, 22],
        [52, 14],
        [56, 4],
        [62, 4],
        [62, 0],
        [50, 0],
        [50, 2],
        [0, 2],
      ],
      m.get('alu'),
      96
    )
  );
  for (let i = 0; i < 9; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(3, 7, 78), m.get('alu'));
    fin.position.set(-36 + i * 9, 25, 0);
    fin.scale.z = Math.sqrt(Math.max(0.05, 1 - Math.pow((-36 + i * 9) / 44, 2)));
    g.add(fin);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 5, 6), m.get('steel'));
    bolt.position.set(Math.cos(a) * 58, 6, Math.sin(a) * 58);
    g.add(bolt);
  }
  return g;
}

function header(m: Mats) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 40, 10),
    new THREE.Vector3(30, 110, 40),
    new THREE.Vector3(120, 150, 50),
    new THREE.Vector3(260, 150, 30),
  ]);
  const g = group(new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 19, 32), m.get('steel')));
  const fl = lathe(ringPts(19, 30, -4, 4), m.get('steel'));
  g.add(fl);
  return g;
}

function oil(m: Mats) {
  const g = new THREE.Group();
  g.add(
    lathe(
      [
        [0, 0],
        [42, 0],
        [45, 4],
        [45, 150],
        [40, 170],
        [17, 186],
        [16, 196],
        [0, 196],
      ],
      m.get('black'),
      72
    )
  );
  g.add(lathe(ringPts(45.2, 45.6, 30, 120), m.get('red'), 72));
  g.add(lathe([[0, 196], [18, 196], [18, 216], [0, 216]], m.get('red'), 48));
  return g;
}

// ───────────── Zusammenbauen ─────────────

function buildItem(m: Mats, it: Item): THREE.Object3D[] {
  switch (it.t) {
    case 'valve':
      return [valve(m, it.head, it.stem, it.len, it.mat)];
    case 'spring':
      return [spring(m, it.h, it.od, it.wires, it.mat)];
    case 'retainer':
      return [retainer(m, it.d, it.stem, it.mat)];
    case 'keepers':
      return [keepers(m, it.stem)];
    case 'shim':
      return [shim(m, it.od, it.id, it.th, it.mat)];
    case 'guide':
      return [guide(m, it.stem, it.mat)];
    case 'seal':
      return [seal(m, it.stem)];
    case 'seat':
      return [seat(m, it.d, it.mat)];
    case 'piston':
      return [piston(m, it)];
    case 'pin':
      return [pinMesh(m, it.d, it.len, it.mat)];
    case 'rod':
      return [rod(m, it)];
    case 'crankpin':
      return [crankpin(m, it.d, it.len)];
    case 'bearing':
      return [bearing(m, it.id, it.od, it.w)];
    case 'flywheels':
      return [flywheels(m, it.d, it.stroke)];
    case 'cam':
      return [cam(m, it.lobes, !!it.sprocket, it.len)];
    case 'chain':
      return [chain(m, it.links)];
    case 'clutchPlates':
      return [clutchPlates(m, it.d, it.plates)];
    case 'clutchSprings':
      return [clutchSprings(m, it.springs)];
    case 'clutchHub':
      return [clutchHub(m, it.d)];
    case 'ignition':
      return ignition(m, it.parts);
    case 'plug':
      return [plug(m)];
    case 'carb':
      return [carb(m, it.bore)];
    case 'gasket':
      return [gasket(m, it.d, it.th, it.mat, it.holes)];
    case 'gasketSet':
      return gasketSet(m, it.d, it.full);
    case 'liner':
      return [liner(m, it.bore)];
    case 'oilcap':
      return [oilcap(m)];
    case 'ignCover':
      return [ignCover(m)];
    case 'header':
      return [header(m)];
    case 'oil':
      return [oil(m)];
    case 'tensioner':
      return [tensioner(m)];
  }
}

/** Objekt um seinen Mittelpunkt zentrieren; lange, stehende Teile hinlegen */
function normalize(o: THREE.Object3D) {
  const wrap = new THREE.Group();
  wrap.add(o);
  let b = new THREE.Box3().setFromObject(wrap);
  let s = b.getSize(new THREE.Vector3());
  if (s.y > 1.6 * Math.max(s.x, s.z)) {
    o.rotation.z += -Math.PI / 2;
    b = new THREE.Box3().setFromObject(wrap);
    s = b.getSize(new THREE.Vector3());
  }
  const c = b.getCenter(new THREE.Vector3());
  o.position.sub(c);
  return { obj: wrap, size: s };
}

/** Alle Teile eines Produkts bauen und nebeneinander (bei vielen in einem Raster) anordnen. */
export function buildModel(items: Item[]): THREE.Group {
  const m = new Mats();
  const objs: { obj: THREE.Object3D; size: THREE.Vector3 }[] = [];
  for (const it of items) {
    const count = 'count' in it && it.count ? it.count : 1;
    for (let i = 0; i < count; i++) for (const o of buildItem(m, it)) objs.push(normalize(o));
  }
  const root = new THREE.Group();
  if (objs.length === 1) {
    root.add(objs[0].obj);
    return root;
  }
  const cols = Math.ceil(Math.sqrt(objs.length * 1.6));
  const cell = Math.max(...objs.map((o) => Math.max(o.size.x, o.size.z * 0.8)));
  const gap = cell * 0.18;
  let x = 0;
  let col = 0;
  let z = 0;
  const rows: { obj: THREE.Object3D; size: THREE.Vector3 }[][] = [[]];
  for (const o of objs) {
    if (col === cols) {
      rows.push([]);
      col = 0;
    }
    rows[rows.length - 1].push(o);
    col++;
  }
  for (const r of rows) {
    const width = r.reduce((sum, o) => sum + o.size.x, 0) + gap * (r.length - 1);
    x = -width / 2;
    const rowDepth = Math.max(...r.map((o) => o.size.z));
    for (const o of r) {
      o.obj.position.set(x + o.size.x / 2, 0, z);
      root.add(o.obj);
      x += o.size.x + gap;
    }
    z += rowDepth + gap;
  }
  // auf gemeinsamen Boden stellen und mittig ausrichten
  const b = new THREE.Box3().setFromObject(root);
  root.children.forEach((c) => {
    const cb = new THREE.Box3().setFromObject(c);
    c.position.y += b.min.y - cb.min.y;
  });
  const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
  root.children.forEach((c) => c.position.sub(center));
  return root;
}
