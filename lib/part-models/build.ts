import * as THREE from 'three';
import type { Item, Mat } from './types';

/**
 * Baut detaillierte 3D-Modelle von Motorteilen aus Maßen (mm).
 * Drehteile entstehen aus Profilen (Lathe), Flachteile aus Umrissen mit Bohrungen (Extrude).
 * Keine Dateien nötig – alles wird im Browser erzeugt.
 */

type MatKey = Mat | 'chrome' | 'moly' | 'dark' | 'blued' | 'viton' | 'seatFace' | 'hone' | 'plastic' | 'copperWire';

const MAT_DEF: Record<MatKey, [string, number, number]> = {
  // Farbe, Metallanteil, Rauheit
  steel: ['#c4c8ce', 1, 0.26],
  chrome: ['#e9ebee', 1, 0.07],
  nitrid: ['#62666d', 1, 0.36],
  dark: ['#45484e', 1, 0.4],
  titan: ['#a9a59b', 1, 0.34],
  alu: ['#d3d6da', 1, 0.33],
  silver: ['#f1f2f4', 1, 0.12],
  bronze: ['#b88a52', 1, 0.32],
  copper: ['#c87a4c', 1, 0.28],
  copperWire: ['#b8632f', 1, 0.3],
  black: ['#26282c', 0.3, 0.5],
  rubber: ['#1b1b1d', 0, 0.82],
  viton: ['#3a2b22', 0, 0.62],
  friction: ['#6a4830', 0, 0.95],
  spring: ['#50545b', 1, 0.3],
  blued: ['#5a6472', 1, 0.3],
  ceramic: ['#f4f2ec', 0, 0.28],
  coat: ['#3b3e44', 0.2, 0.68],
  moly: ['#33363b', 0.25, 0.72],
  red: ['#c8102e', 0, 0.42],
  brass: ['#c9a54a', 1, 0.3],
  seatFace: ['#8d9096', 1, 0.5],
  hone: ['#7a7e85', 1, 0.55],
  plastic: ['#202226', 0, 0.55],
};

class Mats {
  private cache = new Map<MatKey, THREE.MeshStandardMaterial>();
  get(m: MatKey) {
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

// ───────────── Werkzeuge ─────────────

/** Drehteil um die y-Achse aus [Radius, Höhe]-Punkten */
function lathe(pts: P[], mat: THREE.Material, seg = 96, phiStart = 0, phiLen = TAU) {
  return new THREE.Mesh(
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)),
      seg,
      phiStart,
      phiLen
    ),
    mat
  );
}
/** Teil-Drehkörper mit geschlossenen Schnittflächen (Profil muss geschlossen sein) */
function lathePart(pts: P[], mat: THREE.Material, phiStart: number, phiLen: number, seg = 48) {
  const g = new THREE.Group();
  g.add(lathe(pts, mat, seg, phiStart, phiLen));
  const shape = new THREE.Shape(pts.map(([r, y]) => new THREE.Vector2(r, y)));
  for (const phi of [phiStart, phiStart + phiLen]) {
    const cap = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
    cap.rotation.y = phi - Math.PI / 2;
    g.add(cap);
  }
  return g;
}
/** Ring-Querschnitt mit gefasten Kanten */
function ring(ri: number, ro: number, y0: number, y1: number, ch = 0.25): P[] {
  const c = Math.min(ch, (ro - ri) / 3, (y1 - y0) / 3);
  return [
    [ri + c, y0],
    [ro - c, y0],
    [ro, y0 + c],
    [ro, y1 - c],
    [ro - c, y1],
    [ri + c, y1],
    [ri, y1 - c],
    [ri, y0 + c],
    [ri + c, y0],
  ];
}
function extrude(shape: THREE.Shape, depth: number, mat: THREE.Material, bevel = 0, curveSegments = 48) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments,
  });
  return new THREE.Mesh(g, mat);
}
function circlePath(r: number, x = 0, y = 0) {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, TAU, true);
  return p;
}
function circleShape(r: number, x = 0, y = 0) {
  const s = new THREE.Shape();
  s.absarc(x, y, r, 0, TAU, false);
  return s;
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
    const a = -(i / n) * TAU;
    const r = fn(a);
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  return s;
}
/** Ringsektor (z. B. Reibbelag-Segment) */
function sectorShape(ri: number, ro: number, a0: number, a1: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, ro, a0, a1, false);
  s.absarc(0, 0, ri, a1, a0, true);
  s.closePath();
  return s;
}
function group(...o: THREE.Object3D[]) {
  const g = new THREE.Group();
  if (o.length) g.add(...o);
  return g;
}
function at<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) {
  o.position.set(x, y, z);
  return o;
}
/** Zylinder entlang einer Achse */
function cyl(r: number, h: number, mat: THREE.Material, axis: 'x' | 'y' | 'z' = 'y', seg = 32) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  if (axis === 'x') c.rotation.z = Math.PI / 2;
  if (axis === 'z') c.rotation.x = Math.PI / 2;
  return c;
}
/** Innensechskant-Schraube (Kopf zeigt nach +y) */
function socketScrew(m: Mats, d: number, len = 0) {
  const g = group(
    lathe(
      [
        [0, 0],
        [d * 0.8, 0],
        [d * 0.8, d * 0.9],
        [d * 0.72, d],
        [d * 0.45, d],
        [d * 0.45, d * 0.55],
        [0, d * 0.55],
      ],
      m.get('black'),
      32
    )
  );
  if (len) g.add(at(cyl(d / 2, len, m.get('black'), 'y', 16), 0, -len / 2, 0));
  return g;
}
/** Sechskantmutter (liegt flach, Bohrung in y-Richtung) */
function nut(m: Mats, d: number, h: number, mat: MatKey = 'steel') {
  const s = new THREE.Shape();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * TAU;
    const r = d * 0.92;
    if (i === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.holes.push(circlePath(d / 2));
  const n = extrude(s, h, m.get(mat), 0.4, 12);
  n.rotation.x = -Math.PI / 2;
  return group(n);
}
/** Gewinde als Profil (für Lathe) */
function threadPts(r: number, y0: number, y1: number, pitch: number, depth: number): P[] {
  const pts: P[] = [];
  for (let y = y0, i = 0; y <= y1 + 1e-6; y += pitch / 2, i++) pts.push([i % 2 ? r - depth : r, y]);
  return pts;
}

/** Schraubenlinie für Federn: angelegte, plan geschliffene Enden */
class SpringCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private r: number,
    private h: number,
    private turns: number,
    private wire: number,
    private dir = 1,
    private t0 = 0,
    private t1 = 1
  ) {
    super();
  }
  getPoint(tt: number, target = new THREE.Vector3()) {
    const t = this.t0 + (this.t1 - this.t0) * tt;
    const u = t * this.turns;
    const dead = 0.9;
    const active = this.turns - 2 * dead;
    const deadH = dead * this.wire * 1.02;
    const pitch = (this.h - this.wire - 2 * deadH) / active;
    let y: number;
    if (u < dead) y = (u / dead) * deadH;
    else if (u > this.turns - dead) y = this.h - this.wire - ((this.turns - u) / dead) * deadH;
    else y = deadH + (u - dead) * pitch;
    const a = u * TAU * this.dir;
    return target.set(this.r * Math.cos(a), y + this.wire / 2, this.r * Math.sin(a));
  }
}
/** Feder um einen Ring (z. B. Zugfeder der Ventilschaftdichtung) */
class TorusCoil extends THREE.Curve<THREE.Vector3> {
  constructor(private R: number, private r: number, private n: number) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * TAU;
    const b = t * this.n * TAU;
    const rr = this.R + this.r * Math.cos(b);
    return target.set(rr * Math.cos(a), this.r * Math.sin(b), rr * Math.sin(a));
  }
}

// ───────────── Ventiltrieb ─────────────

function valve(m: Mats, head: number, stem: number, len: number, mat: Mat) {
  const R = head / 2;
  const rs = stem / 2;
  const neckY = 2.8 + R * 1.18;
  const g = new THREE.Group();
  const pts: P[] = [
    [0, 0.35],
    [R * 0.35, 0.08],
    [R - 0.9, 0],
    [R - 0.35, 0.25],
    [R, 0.7],
    [R, 1.35],
    [R - 1.45, 2.8],
  ];
  // Hohlkehle (Tulpe)
  const x0 = R - 1.45;
  const xs = rs + 0.15;
  for (let i = 1; i <= 16; i++) {
    const t = (i / 16) * (Math.PI / 2);
    pts.push([xs + (x0 - xs) * (1 - Math.sin(t)), 2.8 + (neckY - 2.8) * (1 - Math.cos(t))]);
  }
  pts.push([rs, neckY + 3]);
  // drei Keilnuten (Mehrnut-Ventilkeile)
  for (let k = 0; k < 3; k++) {
    const y = len - 9 + k * 2;
    pts.push([rs, y - 0.5], [rs - 0.35, y - 0.25], [rs - 0.35, y + 0.25], [rs, y + 0.5]);
  }
  pts.push([rs, len - 0.6], [rs - 0.6, len], [0, len]);
  g.add(lathe(pts, m.get(mat), 96));
  // 45°-Sitzfläche (geläppt)
  g.add(
    lathe(
      [
        [R + 0.02, 1.35],
        [R - 1.43, 2.82],
      ],
      m.get('seatFace'),
      96
    )
  );
  // Schaft: Titan beschichtet, Stahl hartverchromt
  const stemMat: MatKey = mat === 'titan' ? 'moly' : mat === 'nitrid' ? 'dark' : 'chrome';
  g.add(
    lathe(
      [
        [rs + 0.02, neckY + 3],
        [rs + 0.02, len - 10],
      ],
      m.get(stemMat),
      48
    )
  );
  return g;
}

function spring(m: Mats, h: number, od: number, wires: number[], mat: MatKey = 'spring') {
  const g = new THREE.Group();
  let outer = od / 2;
  wires.forEach((w, i) => {
    const r = outer - w / 2;
    const turns = 5.6 + i * 1.3;
    const dir = i % 2 ? -1 : 1;
    const curve = new SpringCurve(r, h, turns, w, dir);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.round(turns * 72), w / 2, 14), m.get(i ? 'blued' : mat)));
    // Farbmarkierung auf der obersten Windung
    if (i === 0 && wires.length > 1) {
      const mark = new SpringCurve(r, h, turns, w, dir, 0.955, 0.972);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(mark, 12, w / 2 + 0.03, 14), m.get('red')));
    }
    outer = r - w / 2 - 0.5;
  });
  return g;
}

function retainer(m: Mats, d: number, stem: number, mat: Mat) {
  const R = d / 2;
  const ri0 = stem / 2 + 1.3;
  const ri1 = stem / 2 + 2.15;
  const rBoss = Math.max(R * 0.5, ri0 + 3.5);
  const rStep = Math.max(R * 0.72, rBoss + 2.5);
  const g = group(
    lathe(
      [
        [ri0, 0],
        [rBoss - 0.5, 0],
        [rBoss, 0.5],
        [rBoss, 3.2],
        [rStep - 0.4, 3.2],
        [rStep, 3.6],
        [rStep, 5.2],
        [R - 0.9, 5.2],
        [R, 5.9],
        [R, 7.4],
        [R - 0.6, 8],
        [ri1 + 1.4, 8],
        [ri1 + 0.6, 7.6],
        [ri1, 7.3],
        [ri0, 0],
      ],
      m.get(mat),
      96
    )
  );
  // Erleichterungstaschen in der Oberseite (Titan-Federteller)
  if (mat === 'titan') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const p = cyl(R * 0.11, 0.6, m.get('dark'), 'y', 20);
      p.position.set(Math.cos(a) * (R * 0.62), 7.8, Math.sin(a) * (R * 0.62));
      g.add(p);
    }
  }
  return g;
}

function keepers(m: Mats, stem: number) {
  const rs = stem / 2;
  const h = 8.5;
  const pts: P[] = [
    [rs, 0.3],
    [rs + 0.3, 0],
    [rs + 1.0, 0],
    [rs + 2.0, h - 0.4],
    [rs + 1.7, h],
    [rs + 0.3, h],
    [rs, h - 0.3],
  ];
  // drei innere Wülste (greifen in die Keilnuten)
  for (let k = 2; k >= 0; k--) {
    const y = 1.6 + k * 2;
    pts.push([rs, y + 0.5], [rs - 0.32, y + 0.25], [rs - 0.32, y - 0.25], [rs, y - 0.5]);
  }
  pts.push([rs, 0.3]);
  const a = lathePart(pts, m.get('steel'), 0.07, Math.PI - 0.14);
  const b = lathePart(pts, m.get('steel'), Math.PI + 0.07, Math.PI - 0.14);
  a.position.z = 0.9;
  b.position.z = -0.9;
  return group(a, b);
}

function shim(m: Mats, od: number, id: number, th: number, mat: Mat) {
  if (od < 16) {
    // Ventil-Unterlegscheibe / Ventilkappe für das Schaftende
    const ri = id / 2;
    const ro = od / 2;
    return lathe(
      [
        [ri, 0],
        [ro - 0.25, 0],
        [ro, 0.25],
        [ro, th + 2.4],
        [ro - 0.4, th + 2.8],
        [0, th + 2.8],
        [0, 2.4],
        [ri, 2.4],
        [ri, 0],
      ],
      m.get(mat),
      64
    );
  }
  return lathe(ring(id / 2, od / 2, 0, th, 0.2), m.get(mat), 96);
}

function guide(m: Mats, stem: number, mat: Mat) {
  const rs = stem / 2;
  const ro = rs + 3;
  const g = group(
    lathe(
      [
        [rs + 0.4, 0],
        [ro - 0.6, 0],
        [ro, 0.6],
        [ro, 25.4],
        [ro - 0.45, 25.4],
        [ro - 0.45, 26.4],
        [ro, 26.4],
        [ro, 31.5],
        [ro - 0.6, 32],
        [ro - 0.6, 34.6],
        [ro - 0.95, 34.8],
        [ro - 0.95, 35.6],
        [ro - 0.6, 35.8],
        [ro - 0.6, 37.6],
        [ro - 1, 38],
        [rs + 0.4, 38],
        [rs, 37.6],
        [rs, 0.4],
        [rs + 0.4, 0],
      ],
      m.get(mat),
      72
    )
  );
  // Sicherungsring in der Nut
  const clip = new THREE.Mesh(new THREE.TorusGeometry(ro - 0.05, 0.55, 10, 64, TAU - 0.5), m.get('spring'));
  clip.rotation.x = Math.PI / 2;
  clip.position.y = 25.9;
  g.add(clip);
  return g;
}

function seal(m: Mats, stem: number) {
  const rs = stem / 2;
  const g = group(
    lathe(ring(rs + 3.3, rs + 4.4, 0, 5.4, 0.2), m.get('steel'), 64),
    lathe(
      [
        [rs + 0.2, 1.6],
        [rs + 3.3, 1.6],
        [rs + 4.1, 5.4],
        [rs + 3.9, 6.8],
        [rs + 3.3, 8.6],
        [rs + 1.4, 10.2],
        [rs + 0.6, 10.2],
        [rs, 9.6],
        [rs + 0.4, 8.8],
        [rs, 8.2],
        [rs + 0.2, 1.6],
      ],
      m.get('viton'),
      72
    )
  );
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new TorusCoil(rs + 3.55, 0.45, 70), 700, 0.16, 6, true), m.get('spring'));
  coil.position.y = 7.4;
  g.add(coil);
  return g;
}

function seat(m: Mats, d: number, mat: Mat) {
  const R = d / 2;
  const Ro = R + 1.8;
  const Ri = R - 3.4;
  return lathe(
    [
      [Ri, 0],
      [Ro - 0.4, 0],
      [Ro, 0.4],
      [Ro, 6.6],
      [Ro - 0.4, 7],
      [R + 0.6, 7],
      [R - 0.3, 6.5], // 30°
      [R - 1.6, 5.2], // 45° Sitz
      [R - 3, 2.8], // 60°
      [Ri, 2.6],
      [Ri, 0],
    ],
    m.get(mat),
    96
  );
}

// ───────────── Kolben ─────────────

function piston(m: Mats, it: Extract<Item, { t: 'piston' }>) {
  const B = it.bore;
  const R = B / 2;
  const ch = B * 0.3; // Kompressionshöhe (Bolzenmitte → Kolbenboden)
  const capH = 2.2;
  const yTop = ch - capH;
  const dep = Math.max(3, B * 0.038);
  const body = m.get('alu');
  const g = new THREE.Group();

  // Ringzone mit echten Nuten
  const grooves: [number, number][] = [];
  let y = yTop - 3.6;
  for (let i = 0; i < it.rings; i++) {
    const oil = i === it.rings - 1 && it.rings > 1;
    const hgt = oil ? 2.5 : i === 0 ? 1.0 : 1.2;
    grooves.push([y - hgt, y]);
    y -= hgt + 3.4;
  }
  const yb = grooves[grooves.length - 1][0] - 2.6;
  const outer: P[] = [
    [0, yTop],
    [R - 0.6, yTop],
    [R, yTop - 0.6],
  ];
  for (const [g0, g1] of grooves) outer.push([R, g1], [R - dep, g1], [R - dep, g0], [R, g0]);
  outer.push([R, yb + 0.5], [R - 0.5, yb], [R - 5.5, yb], [R - 5.5, yTop - 7.5], [0, yTop - 7.5]);
  g.add(lathe(outer, body, 128));

  // Kolbenringe in den Nuten (mit Stoß)
  grooves.forEach(([g0, g1], i) => {
    const oil = i === grooves.length - 1 && grooves.length > 1;
    const gap = 0.05;
    if (!oil) {
      g.add(lathePart(ring(R - dep + 0.25, R - 0.02, g0 + 0.04, g1 - 0.04, 0.12), m.get(i === 0 ? 'nitrid' : 'dark'), i * 2.1, TAU - gap, 128));
    } else {
      // dreiteiliger Ölabstreifring: zwei Stahlleisten + Spreizfeder
      g.add(lathePart(ring(R - dep + 0.6, R - 0.02, g0 + 0.05, g0 + 0.5, 0.08), m.get('chrome'), 0.4, TAU - gap, 128));
      g.add(lathePart(ring(R - dep + 0.6, R - 0.02, g1 - 0.5, g1 - 0.05, 0.08), m.get('chrome'), 2.4, TAU - gap, 128));
      g.add(lathe(ring(R - dep + 0.2, R - 1.0, g0 + 0.6, g1 - 0.6, 0.1), m.get('black'), 128));
      // Ölrücklaufbohrungen
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU + 0.3;
        const hole = cyl(0.9, 0.4, m.get('black'), 'y', 12);
        hole.rotation.set(0, -a, Math.PI / 2);
        hole.position.set(Math.cos(a) * (R - dep - 0.05), (g0 + g1) / 2, Math.sin(a) * (R - dep - 0.05));
        g.add(hole);
      }
    }
  });

  // Kolbenboden mit Ventiltaschen (Einlass größer)
  const crown = circleShape(R - 0.4);
  const pockets = it.pockets ?? 4;
  const pocket = (a: number, r: number, dist: number) => crown.holes.push(circlePath(r, Math.cos(a) * dist, Math.sin(a) * dist));
  if (pockets >= 4) {
    const rIn = B * 0.19;
    const rEx = B * 0.165;
    for (const s of [-1, 1]) {
      pocket(Math.PI + s * 0.62, rIn, R - rIn - 1.6);
      pocket(s * 0.66, rEx, R - rEx - 1.6);
    }
  } else {
    pocket(Math.PI, B * 0.24, R - B * 0.24 - 1.8);
    pocket(0, B * 0.2, R - B * 0.2 - 1.8);
  }
  const top = extrude(crown, capH - 0.6, m.get(it.crownCoat ? 'coat' : 'alu'), 0.6, 96);
  top.rotation.x = -Math.PI / 2;
  top.position.y = yTop;
  g.add(top);
  if (it.crownCoat) {
    g.add(
      lathe(
        [
          [0, yTop + 0.01],
          [R - 0.7, yTop + 0.01],
        ],
        m.get('coat'),
        96
      )
    );
  }

  // Gleitschaft auf den Druckseiten (Bolzen liegt in x-Richtung)
  const ySk = -ch * 0.92;
  const skirt: P[] = [
    [R - 0.35, ySk],
    [R - 0.1, ySk * 0.6],
    [R, ySk * 0.2],
    [R, yb],
    [R - 2.3, yb],
    [R - 2.3, ySk + 0.6],
    [R - 2.0, ySk],
    [R - 0.35, ySk],
  ];
  for (const s of [0, Math.PI]) {
    g.add(lathePart(skirt, body, s - 0.9, 1.8, 48));
    if (it.skirtCoat) {
      g.add(
        lathe(
          [
            [R + 0.03, ySk * 0.82],
            [R + 0.03, yb - 2],
          ],
          m.get('moly'),
          48,
          s - 0.66,
          1.32
        )
      );
    }
  }
  // Bolzenaugen mit Stegen zum Boden
  const pinR = it.pin / 2;
  for (const sx of [-1, 1]) {
    const boss = lathe(
      [
        [pinR + 0.05, 0],
        [pinR + 4.6, 0],
        [pinR + 4.6, R * 0.5],
        [pinR + 0.05, R * 0.5],
        [pinR + 0.05, 0],
      ],
      body,
      48
    );
    boss.rotation.z = (sx * Math.PI) / 2;
    boss.position.x = sx * (R - 2.6);
    g.add(boss);
    const webH = yTop - 7.5 - pinR;
    const web = new THREE.Mesh(new THREE.BoxGeometry(5.5, webH, it.pin + 4), body);
    web.position.set(sx * R * 0.55, pinR + webH / 2, 0);
    g.add(web);
    // Seitenwände zwischen Schaft und Auge
    for (const sz of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(R * 0.5, -ySk * 0.75, 2.2), body);
      wall.position.set(sx * R * 0.55, ySk * 0.42, sz * (R * 0.62));
      wall.rotation.y = sx * sz * 0.35;
      g.add(wall);
    }
    // Sicherungsring im Bolzenauge
    const clip = new THREE.Mesh(new THREE.TorusGeometry(pinR + 0.45, 0.6, 10, 48, TAU - 0.6), m.get('spring'));
    clip.rotation.y = Math.PI / 2;
    clip.position.x = sx * (R - 3.4);
    g.add(clip);
  }
  // hohler Kolbenbolzen
  const pin = pinMesh(m, it.pin, 2 * (R - 4.4), 'steel');
  pin.rotation.z = Math.PI / 2;
  pin.position.x = R - 4.4;
  g.add(pin);
  return g;
}

function pinMesh(m: Mats, d: number, len: number, mat: Mat) {
  const r = d / 2;
  const ri = d * 0.3;
  const g = group(
    lathe(
      [
        [ri + 0.4, 0],
        [r - 0.6, 0],
        [r, 0.6],
        [r, len - 0.6],
        [r - 0.6, len],
        [ri + 0.4, len],
        [ri, len - 0.4],
        [ri, 0.4],
        [ri + 0.4, 0],
      ],
      m.get(mat),
      72
    )
  );
  if (mat === 'titan') {
    g.add(
      lathe(
        [
          [r + 0.02, 3],
          [r + 0.02, len - 3],
        ],
        m.get('moly'),
        72
      )
    );
  }
  return g;
}

// ───────────── Kurbeltrieb ─────────────

function crankpin(m: Mats, d: number, len: number) {
  const r = d / 2;
  const fit = len * 0.3;
  const g = group(
    lathe(
      [
        [r * 0.25, 0],
        [r - 1.2, 0],
        [r - 0.05, 1.2],
        [r - 0.05, fit],
        [r - 0.4, fit + 0.4],
        [r - 0.4, fit + 1.2],
        [r, fit + 1.6],
        [r, len - fit - 1.6],
        [r - 0.4, len - fit - 1.2],
        [r - 0.4, len - fit - 0.4],
        [r - 0.05, len - fit],
        [r - 0.05, len - 1.2],
        [r - 1.2, len],
        [r * 0.25, len],
        [r * 0.25, 0],
      ],
      m.get('steel'),
      96
    ),
    // geschliffene, polierte Lauffläche
    lathe(
      [
        [r + 0.02, fit + 1.6],
        [r + 0.02, len - fit - 1.6],
      ],
      m.get('chrome'),
      96
    ),
    // Ölbohrung quer durch die Mitte
    at(cyl(2.4, d + 0.2, m.get('black'), 'x', 20), 0, len / 2, 0)
  );
  g.children.forEach((c) => (c.position.y -= len / 2));
  return g;
}

function bearing(m: Mats, id: number, od: number, w: number) {
  const g = new THREE.Group();
  const nd = (od - id) / 2;
  const rm = (id + od) / 4;
  const cage = m.get('silver');
  g.add(lathe(ring(rm - nd * 0.3, rm + nd * 0.38, -w / 2, -w / 2 + 1.7, 0.25), cage, 96));
  g.add(lathe(ring(rm - nd * 0.3, rm + nd * 0.38, w / 2 - 1.7, w / 2, 0.25), cage, 96));
  const n = Math.max(8, Math.floor((TAU * rm) / (nd * 1.5)));
  const needle = new THREE.CapsuleGeometry(nd * 0.45, Math.max(1, w - 3.4 - nd * 0.9), 6, 16);
  const bar = new THREE.BoxGeometry(nd * 0.42, w - 3.2, nd * 0.62);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.add(at(new THREE.Mesh(needle, m.get('chrome')), Math.cos(a) * rm, 0, Math.sin(a) * rm));
    const b = at(new THREE.Mesh(bar, cage), Math.cos(a + Math.PI / n) * (rm + nd * 0.05), 0, Math.sin(a + Math.PI / n) * (rm + nd * 0.05));
    b.rotation.y = -(a + Math.PI / n);
    g.add(b);
  }
  return g;
}

function rod(m: Mats, it: Extract<Item, { t: 'rod' }>) {
  const mat = m.get(it.mat ?? 'steel');
  const T = Math.max(16, it.big * 0.48);
  const small = it.small + 2.4; // Bohrung für die Bronzebuchse
  const Rb = it.big / 2 + 6.5;
  const Rs = small / 2 + 4.2;
  const cc = it.cc;
  const wB = Rb * 1.18;
  const wS = Rs * 1.45;
  const yB = Math.sqrt(Rb * Rb - (wB / 2) ** 2);
  const yS = cc - Math.sqrt(Rs * Rs - (wS / 2) ** 2);
  const aB = Math.atan2(yB, wB / 2);
  const aS = Math.atan2(yS - cc, wS / 2);

  const outline = () => {
    const s = new THREE.Shape();
    s.moveTo(wB / 2, yB);
    s.bezierCurveTo(wB / 2 - 2, yB + 10, wS / 2 + 1, yS - 12, wS / 2, yS);
    s.absarc(0, cc, Rs, aS, Math.PI - aS, false);
    s.bezierCurveTo(-wS / 2 - 1, yS - 12, -wB / 2 + 2, yB + 10, -wB / 2, yB);
    s.absarc(0, 0, Rb, Math.PI - aB, aB + TAU, false);
    s.holes.push(circlePath(it.big / 2), circlePath(small / 2, 0, cc));
    return s;
  };
  // H-Tasche (Schaft zwischen den Flanschen)
  const pocketPath = () => {
    const p = new THREE.Path();
    const y0 = Rb + 2.5;
    const y1 = cc - Rs - 2.5;
    const half = (yy: number) => {
      const t = Math.min(1, Math.max(0, (yy - yB) / (yS - yB)));
      return wB / 2 + (wS / 2 - wB / 2) * t - 3.6;
    };
    const h0 = half(y0);
    const h1 = half(y1);
    p.moveTo(h0, y0 + 3);
    p.lineTo(h1, y1 - 3);
    p.quadraticCurveTo(h1, y1, 0, y1);
    p.quadraticCurveTo(-h1, y1, -h1, y1 - 3);
    p.lineTo(-h0, y0 + 3);
    p.quadraticCurveTo(-h0, y0, 0, y0);
    p.quadraticCurveTo(h0, y0, h0, y0 + 3);
    return p;
  };
  const tf = T * 0.32;
  const tw = T - 2 * tf;
  const g = new THREE.Group();
  const flange = () => {
    const s = outline();
    s.holes.push(pocketPath());
    return s;
  };
  const lower = extrude(flange(), tf - 0.8, mat, 0.8, 64);
  lower.position.z = 0.8;
  const web = extrude(outline(), tw, mat, 0, 64);
  web.position.z = tf;
  const upper = extrude(flange(), tf - 0.8, mat, 0.8, 64);
  upper.position.z = tf + tw;
  g.add(lower, web, upper);
  // Bronzebuchse im kleinen Auge + Ölbohrung
  const bush = lathe(ring(it.small / 2, small / 2 + 0.02, 0, T, 0.2), m.get('bronze'), 64);
  bush.rotation.x = Math.PI / 2;
  bush.position.set(0, cc, 0);
  g.add(bush);
  g.add(at(cyl(1.4, 4.4, m.get('black'), 'y', 16), 0, cc + small / 2 + 2.3, T / 2));
  if (it.withPin) {
    const pinD = it.big - 7;
    const p = crankpin(m, pinD, T + 36);
    p.rotation.x = Math.PI / 2;
    p.position.z = T / 2;
    g.add(p);
    const b = bearing(m, pinD, it.big, T - 1);
    b.rotation.x = Math.PI / 2;
    b.position.z = T / 2;
    g.add(b);
    // Anlaufscheiben
    for (const z of [-1.4, T + 0.2]) {
      const tw2 = lathe(ring(pinD / 2 + 0.1, pinD / 2 + 7, 0, 1.2, 0.2), m.get('bronze'), 72);
      tw2.rotation.x = Math.PI / 2;
      tw2.position.z = z;
      g.add(tw2);
    }
    if (it.eccentric) {
      const e = lathe(ring(0, pinD / 2 + 5, 0, 6, 0.4), m.get('steel'), 72);
      e.rotation.x = Math.PI / 2;
      e.position.set(2.5, 0, T + 26);
      g.add(e);
    }
  }
  return g;
}

function flywheels(m: Mats, d: number, stroke: number) {
  const g = new THREE.Group();
  const R = d / 2;
  const th = 21;
  const gap = 24;
  const disc = circleShape(R);
  disc.holes.push(circlePath(17.4, 0, stroke / 2));
  for (const a of [-0.55, 0, 0.55]) disc.holes.push(circlePath(a === 0 ? 14 : 10, Math.sin(a) * R * 0.62, -Math.cos(a) * R * 0.62));
  for (const s of [-1, 1]) {
    const inner = (s * gap) / 2; // Innenfläche
    const outerZ = s * (gap / 2 + th); // Außenfläche
    const w = extrude(disc, th - 3, m.get('steel'), 1.5, 128);
    w.position.z = Math.min(inner, outerZ) + 1.5;
    g.add(w);
    // Nabe + Kurbelwellenzapfen mit Konus, Passfeder, Gewinde und Mutter
    const shaft = lathe(
      [
        [0, 0],
        [30, 0],
        [26, 5],
        [17, 5],
        [17, 22],
        [15.5, 23],
        [14, 40],
        ...threadPts(10, 41, 56, 1.5, 0.7),
        [9.4, 56.6],
        [0, 56.6],
      ],
      m.get('steel'),
      96
    );
    shaft.rotation.x = (s * Math.PI) / 2;
    shaft.position.z = outerZ;
    g.add(shaft);
    const key = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 12), m.get('dark'));
    key.position.set(0, 14.6, outerZ + s * 31);
    g.add(key);
    const n = nut(m, 10, 7);
    n.rotation.x = (s * Math.PI) / 2;
    n.position.z = outerZ + s * 47;
    g.add(n);
    // Markierung OT
    const mark = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 0.3), m.get('black'));
    mark.position.set(0, R - 6, outerZ + s * 0.1);
    g.add(mark);
  }
  const pin = crankpin(m, 35, gap + 2 * th);
  pin.rotation.x = Math.PI / 2;
  pin.position.y = stroke / 2;
  g.add(pin);
  return g;
}

// ───────────── Steuerung ─────────────

function camLobe(base: number, lift: number) {
  // Grundkreis + Rampen + Flanken + Nockenspitze
  const beta = 1.28;
  return polarShape((a) => {
    const x = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(x) >= beta) return base;
    const u = 0.5 + 0.5 * Math.cos((Math.PI * x) / beta);
    return base + lift * Math.pow(u, 1.35);
  }, 240);
}

function cam(m: Mats, lobes: number, sprocket: boolean, len?: number) {
  const g = new THREE.Group();
  const multi = lobes > 2;
  const pitch = multi ? 24 : 27;
  const L = len ?? 46 + lobes * pitch + (multi ? (lobes / 2) * 10 : 0);
  // Grundwelle (hohlgebohrt), Lagerzapfen, Gewindeende
  const shaftPts: P[] = [
    [4, 0],
    ...threadPts(8, 0.5, 10, 1.25, 0.6),
    [8, 10.5],
    [11, 11],
    [12.5, 12.5],
    [12.5, 22],
    [10.5, 23],
    [10.5, L - 22],
    [12.5, L - 21],
    [12.5, L - 9],
    [11.2, L - 8],
    [9, L - 8],
    [9, L],
    [4, L],
    [4, 0],
  ];
  const shaft = lathe(shaftPts, m.get('steel'), 72);
  shaft.rotation.z = -Math.PI / 2;
  g.add(shaft);
  for (const [a, b] of [
    [12.5, 22],
    [L - 21, L - 9],
  ]) {
    const j = lathe(
      [
        [12.52, a],
        [12.52, b],
      ],
      m.get('chrome'),
      72
    );
    j.rotation.z = -Math.PI / 2;
    g.add(j);
  }
  // Nocken
  const lobeShape = camLobe(15, multi ? 8 : 9.5);
  let x = 28;
  for (let i = 0; i < lobes; i++) {
    const lobe = extrude(lobeShape, 11, m.get('steel'), 0.5, 120);
    lobe.rotation.set(Math.PI / 2 + i * (multi ? 1.57 : 1.9), Math.PI / 2, 0, 'XYZ');
    lobe.position.x = x;
    g.add(lobe);
    x += pitch;
    if (multi && i % 2 === 1 && i < lobes - 1) {
      // Lagerstelle zwischen den Zylindern
      const j = lathe(ring(0, 12.5, 0, 9, 0.5), m.get('chrome'), 72);
      j.rotation.z = -Math.PI / 2;
      j.position.x = x - 2;
      g.add(j);
      x += 10;
    }
  }
  if (multi) {
    // Schlüsselfläche
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 8, 6), m.get('steel'));
    hex.rotation.z = Math.PI / 2;
    hex.position.x = 24;
    g.add(hex);
  }
  // Passfeder + Mutter
  const key = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 3), m.get('dark'));
  key.position.set(L - 4.5, 9.4, 0);
  g.add(key);
  const n = nut(m, 8, 6);
  n.rotation.z = Math.PI / 2;
  n.position.x = 1;
  g.add(n);
  if (sprocket) {
    // Kettenrad mit Rollenketten-Verzahnung, Erleichterungsbohrungen und Schrauben
    const teeth = 32;
    const Rp = 32;
    const gear = polarShape((a) => {
      const s = ((a * teeth) / TAU) % 1;
      return Rp - 2.6 + 5.2 * Math.pow(Math.sin(Math.PI * s), 0.6);
    }, teeth * 20);
    gear.holes.push(circlePath(9.2));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      gear.holes.push(circlePath(5.2, Math.cos(a) * 21, Math.sin(a) * 21));
    }
    const sp = extrude(gear, 6.5, m.get('steel'), 0.4, 32);
    sp.rotation.y = Math.PI / 2;
    sp.position.x = L - 6.5;
    g.add(sp);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const b = socketScrew(m, 2.6);
      b.rotation.z = -Math.PI / 2;
      b.position.set(L + 0.4, Math.cos(a) * 13.5, Math.sin(a) * 13.5);
      g.add(b);
    }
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
  plate.quadraticCurveTo(p / 2, -2.7, p, -4.4);
  plate.absarc(p, 0, 4.4, -Math.PI / 2, Math.PI / 2, false);
  plate.quadraticCurveTo(p / 2, 2.7, 0, 4.4);
  const plateGeo = new THREE.ExtrudeGeometry(plate, {
    depth: 1.1,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.2,
    bevelOffset: -0.2,
    bevelSegments: 1,
    curveSegments: 16,
  });
  const roller = new THREE.CylinderGeometry(3.15, 3.15, 5.7, 24);
  const pinG = new THREE.CylinderGeometry(1.6, 1.6, 13.2, 12);
  const head = new THREE.SphereGeometry(1.75, 12, 8);
  for (let i = 0; i < n; i++) {
    const a = pos(i * p);
    const b = pos((i + 1) * p);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const outer = i % 2 === 0;
    for (const z of outer ? [4.5, -5.8] : [3.0, -4.3]) {
      const pl = new THREE.Mesh(plateGeo, m.get(outer ? 'chrome' : 'nitrid'));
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
    // vernietete Bolzenköpfe
    for (const z of [6.6, -6.6]) {
      const h = new THREE.Mesh(head, m.get('silver'));
      h.scale.set(1, 1, 0.45);
      h.position.set(a.x, a.y, z);
      g.add(h);
    }
  }
  g.rotation.x = -0.9;
  return g;
}

function tensioner(m: Mats) {
  const g = new THREE.Group();
  // Gehäuse mit Rippen
  const body: P[] = [
    [0, 0],
    [10, 0],
  ];
  for (let i = 0; i < 4; i++) body.push([10, 6 + i * 7], [11.5, 6.5 + i * 7], [11.5, 9 + i * 7], [10, 9.5 + i * 7]);
  body.push([10, 40], [8, 42], [0, 42]);
  const b = lathe(body, m.get('alu'), 72);
  b.rotation.z = -Math.PI / 2;
  g.add(b);
  // Flansch mit zwei Befestigungsbohrungen
  const fl = new THREE.Shape();
  fl.moveTo(-26, -9);
  fl.lineTo(26, -9);
  fl.absarc(26, 0, 9, -Math.PI / 2, Math.PI / 2, false);
  fl.lineTo(-26, 9);
  fl.absarc(-26, 0, 9, Math.PI / 2, (3 * Math.PI) / 2, false);
  fl.holes.push(circlePath(3.3, -26, 0), circlePath(3.3, 26, 0));
  const f = extrude(fl, 5, m.get('alu'), 0.6, 32);
  f.rotation.y = Math.PI / 2;
  f.position.x = 6;
  g.add(f);
  for (const z of [-26, 26]) {
    const s = socketScrew(m, 3);
    s.rotation.z = -Math.PI / 2;
    s.position.set(11.4, 0, z);
    g.add(s);
  }
  // Dichtung
  const gk = extrude(fl, 0.5, m.get('black'), 0, 32);
  gk.rotation.y = Math.PI / 2;
  gk.position.x = 0.4;
  g.add(gk);
  // Stößel mit Rastnuten
  const plunger: P[] = [
    [0, 0],
    [5, 0],
  ];
  for (let i = 0; i < 6; i++) plunger.push([5, 1 + i * 2], [4.4, 1.6 + i * 2], [5, 2.6 + i * 2]);
  plunger.push([5, 16], [5.8, 17], [5.8, 20], [0, 20]);
  const pl = lathe(plunger, m.get('steel'), 48);
  pl.rotation.z = Math.PI / 2;
  pl.position.x = 0.5;
  g.add(pl);
  // Verschlussschraube mit Dichtring
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 7, 6), m.get('steel'));
  cap.rotation.z = Math.PI / 2;
  cap.position.x = 46;
  g.add(cap);
  const w = lathe(ring(5, 8.5, 0, 1.4, 0.2), m.get('copper'), 48);
  w.rotation.z = -Math.PI / 2;
  w.position.x = 42;
  g.add(w);
  return g;
}

// ───────────── Kupplung ─────────────

function clutchPlates(m: Mats, d: number, count = 7) {
  const g = new THREE.Group();
  const R = d / 2;
  const tabs = 10;
  const core = polarShape((a) => ((((a * tabs) / TAU) % 1) < 0.3 ? R + 5 : R), 720);
  core.holes.push(circlePath(R - 17));
  const steelS = circleShape(R - 1);
  steelS.holes.push(polarPath((a) => ((((Math.abs(a) * 24) / TAU) % 1) < 0.45 ? R - 22 : R - 19.5), 720));
  const pads = 24;
  const padGeo = new THREE.ExtrudeGeometry(sectorShape(R - 16.2, R - 0.6, 0, TAU / pads - 0.05), {
    depth: 0.8,
    bevelEnabled: false,
    curveSegments: 6,
  });
  const coreGeo = new THREE.ExtrudeGeometry(core, { depth: 1.2, bevelEnabled: false, curveSegments: 6 });
  const steelGeo = new THREE.ExtrudeGeometry(steelS, { depth: 1.8, bevelEnabled: false, curveSegments: 6 });
  let y = 0;
  for (let i = 0; i < count * 2 - 1; i++) {
    if (i % 2 === 0) {
      // Reibscheibe: Stahlträger mit Außenklauen + Belagsegmente auf beiden Seiten
      const plate = new THREE.Group();
      plate.add(new THREE.Mesh(coreGeo, m.get('steel')));
      for (let k = 0; k < pads; k++) {
        for (const z of [-0.8, 1.2]) {
          const pad = new THREE.Mesh(padGeo, m.get('friction'));
          pad.rotation.z = (k / pads) * TAU;
          pad.position.z = z;
          plate.add(pad);
        }
      }
      plate.rotation.x = -Math.PI / 2;
      plate.position.y = y + 0.8;
      g.add(plate);
      y += 2.8 + 0.3;
    } else {
      const pl = new THREE.Mesh(steelGeo, m.get('blued'));
      pl.rotation.x = -Math.PI / 2;
      pl.position.y = y;
      g.add(pl);
      y += 1.8 + 0.3;
    }
  }
  return g;
}

function clutchSprings(m: Mats, count: number) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    g.add(at(spring(m, 42, 19, [3.2], 'steel'), Math.cos(a) * 34, 0, Math.sin(a) * 34));
  }
  return g;
}

function clutchHub(m: Mats, d: number) {
  const g = new THREE.Group();
  const R = d / 2;
  // Korb mit Fingern
  for (let i = 0; i < 10; i++) g.add(lathePart(ring(R + 3, R + 7, 4, 44, 0.4), m.get('alu'), (i / 10) * TAU + 0.12, TAU / 10 - 0.36, 16));
  g.add(lathe(ring(18, R + 7, 0, 4.5, 0.5), m.get('alu'), 96));
  // Primärzahnrad mit Nieten und Ruckdämpferfedern
  const teeth = 72;
  const gear = polarShape((a) => R + 14 + 2.2 * Math.pow(Math.abs(Math.cos((a * teeth) / 2)), 0.7), teeth * 10);
  gear.holes.push(circlePath(R + 2));
  const gr = extrude(gear, 12, m.get('steel'), 0.4, 16);
  gr.rotation.x = Math.PI / 2;
  g.add(gr);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const riv = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 10, 0, TAU, 0, Math.PI / 2), m.get('steel'));
    riv.position.set(Math.cos(a) * (R + 9), 0.3, Math.sin(a) * (R + 9));
    g.add(riv);
  }
  const plates = clutchPlates(m, d, 5);
  plates.position.y = 6;
  g.add(plates);
  // Innenkorb mit Verzahnung
  const hub = polarShape((a) => ((((a * 24) / TAU) % 1) < 0.45 ? R - 22 : R - 19.8), 720);
  hub.holes.push(polarPath((a) => ((((Math.abs(a) * 18) / TAU) % 1) < 0.5 ? 12 : 13), 360));
  const h = extrude(hub, 30, m.get('nitrid'), 0.4, 8);
  h.rotation.x = -Math.PI / 2;
  h.position.y = 6;
  g.add(h);
  // Druckplatte mit Anti-Hopping-Rampen, Federn und Schrauben
  const pp = lathe(
    [
      [14, 0],
      [R - 2, 0],
      [R - 2, 6],
      [R * 0.6, 9],
      [R * 0.6, 12],
      [14, 12],
      [14, 0],
    ],
    m.get('alu'),
    96
  );
  pp.position.y = 40;
  g.add(pp);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 6), m.get('nitrid'));
    ramp.position.set(Math.cos(a) * (R * 0.45), 38, Math.sin(a) * (R * 0.45));
    ramp.rotation.set(0.35, -a, 0);
    g.add(ramp);
    const sp = spring(m, 22, 14, [2.2], 'steel');
    sp.position.set(Math.cos(a + 0.5) * (R * 0.72), 52, Math.sin(a + 0.5) * (R * 0.72));
    g.add(sp);
    const bolt = socketScrew(m, 3.2);
    bolt.position.set(Math.cos(a + 0.5) * (R * 0.72), 74, Math.sin(a + 0.5) * (R * 0.72));
    g.add(bolt);
  }
  return g;
}

// ───────────── Zündung & Vergaser ─────────────

function ignition(m: Mats, parts: ('stator' | 'rotor' | 'coil')[]) {
  const items: THREE.Object3D[] = [];
  if (parts.includes('stator')) {
    // Stator: Grundplatte mit Langlöchern, zwei gewickelte Spulen, Kabel mit Tülle
    const base = circleShape(48);
    base.holes.push(circlePath(22));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2;
      for (const da of [-0.1, 0, 0.1]) base.holes.push(circlePath(2.8, Math.cos(a + da) * 41, Math.sin(a + da) * 41));
    }
    const st = new THREE.Group();
    const plate = extrude(base, 5, m.get('alu'), 0.6, 96);
    plate.rotation.x = -Math.PI / 2;
    st.add(plate);
    for (const a of [0.4, Math.PI + 0.4]) {
      const coil = new THREE.Group();
      coil.add(at(new THREE.Mesh(new THREE.BoxGeometry(16, 12, 6), m.get('nitrid')), 0, 6, 0));
      // Wicklung
      for (let k = 0; k < 9; k++) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.7, 8, 24), m.get('copperWire'));
        t.scale.set(1.25, 1, 1);
        t.rotation.y = Math.PI / 2;
        t.position.set(-6 + k * 1.5, 6, 0);
        coil.add(t);
      }
      coil.position.set(Math.cos(a) * 33, 5, Math.sin(a) * 33);
      coil.rotation.y = -a + Math.PI / 2;
      st.add(coil);
    }
    st.add(at(cyl(4.5, 8, m.get('rubber'), 'x', 24), 48, 6, 0));
    const cable = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(50, 6, 0), new THREE.Vector3(66, 9, 6), new THREE.Vector3(82, 5, 26), new THREE.Vector3(88, 2, 58)]),
      60,
      2.6,
      12
    );
    st.add(new THREE.Mesh(cable, m.get('black')));
    items.push(st);
  }
  if (parts.includes('rotor')) {
    const r = group(
      lathe(
        [
          [7.5, 0],
          [30, 0],
          [30, 2],
          [31, 3],
          [31, 25],
          [29, 27],
          [12, 27],
          [10, 34],
          [6, 34],
          [7.5, 0],
        ],
        m.get('steel'),
        96
      )
    );
    // Polschuhe
    for (let i = 0; i < 2; i++) r.add(lathePart(ring(31, 31.6, 5, 22, 0.1), m.get('dark'), i * Math.PI, 1.2, 24));
    const key = new THREE.Mesh(new THREE.BoxGeometry(2, 30, 2.2), m.get('dark'));
    key.position.set(7.2, 17, 0);
    r.add(key);
    items.push(r);
  }
  if (parts.includes('coil')) {
    const c = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(72, 38, 40), m.get('plastic'));
    box.position.y = 19;
    c.add(box);
    for (let i = 0; i < 6; i++) c.add(at(new THREE.Mesh(new THREE.BoxGeometry(2, 3, 40), m.get('plastic')), -25 + i * 10, 39.5, 0));
    for (const s of [-1, 1]) {
      const tab = circleShape(7);
      tab.holes.push(circlePath(3));
      const t = extrude(tab, 3, m.get('steel'), 0.3, 24);
      t.rotation.x = -Math.PI / 2;
      t.position.set(s * 42, 0, 0);
      c.add(t);
    }
    for (let i = 0; i < 2; i++) c.add(at(new THREE.Mesh(new THREE.BoxGeometry(6, 4, 1), m.get('brass')), -30 + i * 8, 20, 20.5));
    const lead = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(36, 26, 0), new THREE.Vector3(58, 34, 0), new THREE.Vector3(78, 56, 10), new THREE.Vector3(84, 86, 20)]),
      60,
      3.5,
      16
    );
    c.add(new THREE.Mesh(lead, m.get('red')));
    const capM = lathe(
      [
        [3.5, 0],
        [7.5, 0],
        [9, 6],
        [9, 22],
        [7, 30],
        [5.6, 30],
        [5.6, 34],
        [0, 34],
      ],
      m.get('black'),
      48
    );
    capM.position.set(84, 86, 20);
    c.add(capM);
    items.push(c);
  }
  return items;
}

function plug(m: Mats) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [5.6, 0], ...threadPts(7, 0.4, 19, 1.25, 0.65), [7, 19.4], [0, 19.4]], m.get('silver'), 64));
  g.add(at(lathe(ring(6.4, 8.8, 0, 1.6, 0.3), m.get('steel'), 64), 0, 19.4, 0));
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(9.25, 9.25, 9, 6), m.get('silver'));
  hex.position.y = 25.6;
  g.add(hex);
  g.add(
    at(
      lathe(
        [
          [0, 0],
          [8.4, 0],
          [7.2, 1.6],
          [7, 3],
          [0, 3],
        ],
        m.get('silver'),
        64
      ),
      0,
      30.1,
      0
    )
  );
  const ins: P[] = [
    [0, 33],
    [6.6, 33],
  ];
  for (let i = 0; i < 5; i++) {
    const y = 35 + i * 3.8;
    ins.push([6.6, y], [5.7, y + 1.2], [5.7, y + 2.6], [6.6, y + 3.8]);
  }
  ins.push([5.4, 56.5], [4.4, 58], [0, 58]);
  g.add(lathe(ins, m.get('ceramic'), 72));
  // Anschlussmutter
  g.add(at(lathe([[0, 0], [3, 0], ...threadPts(2.7, 1, 4.6, 0.7, 0.25), [3.5, 5], [3.8, 7.5], [3.2, 9], [0, 9]], m.get('steel'), 48), 0, 58, 0));
  // Mittel- und Masseelektrode
  g.add(
    at(
      lathe(
        [
          [0, 0],
          [1.2, 0],
          [1.2, 3.4],
          [2.6, 3.6],
          [0, 3.6],
        ],
        m.get('silver'),
        24
      ),
      0,
      -3.4,
      0
    )
  );
  const ground = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.4, 1.4), m.get('silver'));
  ground.position.set(5.3, -2.5, 0);
  g.add(ground);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.4, 2.6), m.get('silver'));
  tip.position.set(2.2, -4.6, 0);
  g.add(tip);
  return g;
}

function carb(m: Mats, bore: number) {
  const g = new THREE.Group();
  const r = bore / 2;
  // Gehäuse (Durchlass) mit Ansaugtrichter und Anschlussstutzen
  const body = lathe(
    [
      [r + 9, 0],
      [r + 8, 2],
      [r + 4.5, 7],
      [r + 4.5, 72],
      [r + 6, 73],
      [r + 6, 78],
      [r + 4.5, 79],
      [r + 4.5, 86],
      [r, 86],
      [r, 8],
      [r + 4, 1],
      [r + 6, 0],
      [r + 9, 0],
    ],
    m.get('alu'),
    96
  );
  body.rotation.z = Math.PI / 2;
  body.position.x = 43;
  g.add(body);
  // Klemmschelle am Stutzen
  const clamp = lathe(ring(r + 4.6, r + 6.2, 0, 8, 0.3), m.get('steel'), 72);
  clamp.rotation.z = Math.PI / 2;
  clamp.position.x = -35;
  g.add(clamp);
  g.add(at(socketScrew(m, 2.5, 6), -39, r + 7, 0));
  // Schiebergehäuse mit Deckel, Schrauben und Zugeinsteller
  const tower = lathe(
    [
      [0, 0],
      [r * 0.95, 0],
      [r * 0.95, 40],
      [r + 1, 40],
      [r + 1, 47],
      [r * 0.95 - 1, 48],
      [7, 48],
      [7, 52],
      [0, 52],
    ],
    m.get('alu'),
    72
  );
  tower.position.y = r * 0.2;
  g.add(tower);
  for (const s of [-1, 1]) g.add(at(socketScrew(m, 2.4), s * (r * 0.7), r * 0.2 + 48, 0));
  g.add(at(lathe([[0, 0], ...threadPts(3.5, 0, 10, 1, 0.4), [0, 10]], m.get('steel'), 32), 0, r * 0.2 + 52, 0));
  g.add(at(nut(m, 4, 3), 0, r * 0.2 + 54, 0));
  // Schwimmerkammer mit Schrauben und Ablassschraube
  const bowl = lathe(
    [
      [0, 0],
      [21, 0],
      [24, 3],
      [24, 24],
      [25, 24],
      [25, 27],
      [0, 27],
    ],
    m.get('alu'),
    72
  );
  bowl.position.y = -r - 32;
  g.add(bowl);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const s = socketScrew(m, 2.2);
    s.rotation.x = Math.PI;
    s.position.set(Math.cos(a) * 21, -r - 32, Math.sin(a) * 21);
    g.add(s);
  }
  const drain = nut(m, 4, 4, 'brass');
  drain.position.y = -r - 36;
  g.add(drain);
  // Benzinanschluss (Banjo) mit Schlauch
  g.add(at(cyl(4.5, 12, m.get('brass'), 'z', 24), -18, -r - 14, 26));
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([new THREE.Vector3(-18, -r - 14, 32), new THREE.Vector3(-18, -r - 8, 46), new THREE.Vector3(-30, 10, 54)]),
        40,
        3.6,
        16
      ),
      m.get('plastic')
    )
  );
  // Leerlaufschraube und Chokehebel
  g.add(at(cyl(2.2, 16, m.get('steel'), 'x', 16), 26, -r + 4, r + 6));
  const choke = new THREE.Mesh(new THREE.BoxGeometry(3, 16, 6), m.get('black'));
  choke.position.set(-14, r + 6, -r - 6);
  choke.rotation.z = 0.5;
  g.add(choke);
  return g;
}

// ───────────── Dichtungen, Gehäuseteile, Sonstiges ─────────────

function gasket(m: Mats, d: number, th: number, mat: Mat, holes = 0) {
  const R = d / 2;
  const t = Math.max(th, 0.6);
  if (!holes) {
    // Kopfdichtung: Ring mit Brennraum-Sicke
    const g = group(lathe(ring(R, R + 7, 0, t, 0.1), m.get(mat), 128));
    const bead = new THREE.Mesh(new THREE.TorusGeometry(R + 1.6, 0.55, 10, 128), m.get('steel'));
    bead.rotation.x = Math.PI / 2;
    bead.position.y = t;
    g.add(bead);
    return g;
  }
  const s = new THREE.Shape();
  const half = R + 14;
  const c = 10;
  s.moveTo(-half + c, -half);
  s.lineTo(half - c, -half);
  s.quadraticCurveTo(half, -half, half, -half + c);
  s.lineTo(half, half - c);
  s.quadraticCurveTo(half, half, half - c, half);
  s.lineTo(-half + c, half);
  s.quadraticCurveTo(-half, half, -half, half - c);
  s.lineTo(-half, -half + c);
  s.quadraticCurveTo(-half, -half, -half + c, -half);
  s.holes.push(circlePath(R));
  for (let i = 0; i < holes; i++) {
    const a = Math.PI / 4 + (i / holes) * TAU;
    s.holes.push(circlePath(4.6, Math.cos(a) * (half - 8.5) * Math.SQRT2 * 0.92, Math.sin(a) * (half - 8.5) * Math.SQRT2 * 0.92));
  }
  // Ölbohrung
  s.holes.push(circlePath(2.2, half - 8, 0));
  const e = extrude(s, t, m.get(mat), 0, 64);
  e.rotation.x = -Math.PI / 2;
  const g = group(e);
  if (mat !== 'copper') {
    // Sicke um die Bohrung
    const bead = new THREE.Mesh(new THREE.TorusGeometry(R + 2.5, 0.45, 8, 128), m.get(mat));
    bead.rotation.x = Math.PI / 2;
    bead.position.y = t;
    g.add(bead);
  }
  return g;
}

function gasketSet(m: Mats, d: number, full: boolean) {
  const items: THREE.Object3D[] = [gasket(m, d, 1, 'alu'), gasket(m, d, 0.8, 'black', 4)];
  // Ventildeckeldichtung (Formdichtung)
  const vc = new THREE.Shape();
  vc.absellipse(0, 0, 46, 30, 0, TAU, false, 0);
  vc.holes.push(new THREE.Path().absellipse(0, 0, 40, 24, 0, TAU, true, 0) as THREE.Path);
  const v = extrude(vc, 2.4, m.get('viton'), 0.4, 64);
  v.rotation.x = -Math.PI / 2;
  items.push(v);
  for (const r of [22, 14, 9]) {
    const o = new THREE.Mesh(new THREE.TorusGeometry(r, r > 15 ? 1.6 : 1.2, 12, 64), m.get('viton'));
    o.rotation.x = Math.PI / 2;
    items.push(o);
  }
  items.push(seal(m, 6), seal(m, 6));
  for (let i = 0; i < 3; i++) items.push(shim(m, 18, 6.2, 1.5, 'copper'));
  if (full) {
    // Gehäusedichtung und Kupplungsdeckeldichtung
    const cc = new THREE.Shape();
    cc.moveTo(-70, -40);
    cc.bezierCurveTo(-92, 10, -40, 72, 10, 68);
    cc.bezierCurveTo(72, 62, 92, 10, 70, -40);
    cc.bezierCurveTo(40, -72, -40, -72, -70, -40);
    const inner = new THREE.Path();
    inner.moveTo(-62, -36);
    inner.bezierCurveTo(-36, -60, 36, -60, 62, -36);
    inner.bezierCurveTo(80, 8, 62, 52, 10, 58);
    inner.bezierCurveTo(-34, 62, -80, 8, -62, -36);
    cc.holes.push(inner);
    const e = extrude(cc, 0.8, m.get('black'), 0, 64);
    e.rotation.x = -Math.PI / 2;
    items.push(e);
    const cl = circleShape(62);
    cl.holes.push(circlePath(55));
    const c = extrude(cl, 0.8, m.get('black'), 0, 96);
    c.rotation.x = -Math.PI / 2;
    const clutchGasket = group(c);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const ear = circleShape(5.5, Math.cos(a) * 62, Math.sin(a) * 62);
      ear.holes.push(circlePath(2.6, Math.cos(a) * 62, Math.sin(a) * 62));
      const em = extrude(ear, 0.8, m.get('black'), 0, 24);
      em.rotation.x = -Math.PI / 2;
      clutchGasket.add(em);
    }
    items.push(clutchGasket);
  }
  return items;
}

function liner(m: Mats, bore: number) {
  const R = bore / 2;
  const h = bore * 1.05;
  return group(
    lathe(
      [
        [R, 1],
        [R + 1.6, 0],
        [R + 2.6, 0],
        [R + 2.6, h - 6],
        [R + 6, h - 6],
        [R + 6, h - 0.6],
        [R + 5.4, h],
        [R + 0.8, h],
        [R, h - 0.8],
        [R, 1],
      ],
      m.get('nitrid'),
      128
    ),
    // gehonte Lauffläche
    lathe(
      [
        [R - 0.03, 2],
        [R - 0.03, h - 2],
      ],
      m.get('hone'),
      128
    )
  );
}

function oilcap(m: Mats) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [11, 0], ...threadPts(12, 0.5, 10, 1.5, 0.75), [12, 10], [0, 10]], m.get('alu'), 72));
  g.add(
    at(
      lathe(
        [
          [0, 0],
          [18, 0],
          [19.5, 1.5],
          [19.5, 11],
          [17.5, 13.5],
          [9, 14.5],
          [0, 14.5],
        ],
        m.get('alu'),
        96
      ),
      0,
      10.6,
      0
    )
  );
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU;
    const k = new THREE.Mesh(new THREE.BoxGeometry(1.8, 8.5, 1.8), m.get('alu'));
    k.position.set(Math.cos(a) * 19.6, 16.5, Math.sin(a) * 19.6);
    k.rotation.y = -a + Math.PI / 4;
    g.add(k);
  }
  // Sicherungsdraht-Bohrung
  g.add(at(cyl(1, 41, m.get('black'), 'x', 12), 0, 17, 0));
  const o = new THREE.Mesh(new THREE.TorusGeometry(12.3, 1.3, 10, 48), m.get('viton'));
  o.rotation.x = Math.PI / 2;
  o.position.y = 10.6;
  g.add(o);
  return g;
}

function ignCover(m: Mats) {
  const g = new THREE.Group();
  g.add(
    lathe(
      [
        [0, 22],
        [40, 22],
        [50, 16],
        [55, 6],
        [58, 4],
        [62, 4],
        [62, 0],
        [50, 0],
        [50, 2],
        [0, 2],
      ],
      m.get('alu'),
      128
    )
  );
  for (let i = 0; i < 9; i++) {
    const x = -36 + i * 9;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7, 80 * Math.sqrt(Math.max(0.05, 1 - (x / 44) ** 2))), m.get('alu'));
    fin.position.set(x, 25.5, 0);
    g.add(fin);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    g.add(at(socketScrew(m, 3), Math.cos(a) * 58, 4, Math.sin(a) * 58));
  }
  // Belüftung
  const vent = at(
    lathe(
      [
        [2.5, 0],
        [4, 0],
        [4, 14],
        [5, 15],
        [5, 18],
        [2.5, 18],
      ],
      m.get('alu'),
      32
    ),
    0,
    18,
    -36
  );
  vent.rotation.x = -0.5;
  g.add(vent);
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
  const segs = 160;
  const radial = 40;
  const geo = new THREE.TubeGeometry(curve, segs, 19, radial);
  // Anlauffarben (Edelstahl) nahe am Auslass
  const colors: number[] = [];
  const pos = geo.attributes.position;
  const c1 = new THREE.Color('#d8b46a');
  const c2 = new THREE.Color('#6c6fa8');
  const c3 = new THREE.Color('#ffffff');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const seg = Math.floor(i / (radial + 1)) / segs;
    if (seg < 0.18) tmp.copy(c1).lerp(c2, seg / 0.18);
    else tmp.copy(c2).lerp(c3, Math.min(1, (seg - 0.18) / 0.25));
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshStandardMaterial({ color: '#d6d9de', metalness: 1, roughness: 0.25, vertexColors: true, side: THREE.DoubleSide });
  const g = group(new THREE.Mesh(geo, mat));
  // Flansch und Schweißnaht
  g.add(lathe(ring(19, 31, -5, 3, 0.5), m.get('steel'), 72));
  const weld = new THREE.Mesh(new THREE.TorusGeometry(19.6, 1.3, 8, 72), m.get('nitrid'));
  weld.rotation.x = Math.PI / 2;
  weld.position.y = 3.8;
  g.add(weld);
  // Federhaken am Ende
  const end = curve.getPoint(0.92);
  for (const s of [-1, 1]) {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(4, 1.2, 8, 24, Math.PI * 1.4), m.get('steel'));
    hook.position.set(end.x, end.y + s * 20, end.z);
    hook.rotation.y = Math.PI / 2;
    g.add(hook);
  }
  return g;
}

function oil(m: Mats) {
  const g = new THREE.Group();
  g.add(
    lathe(
      [
        [0, 0],
        [40, 0],
        [45, 5],
        [45, 150],
        [40, 170],
        [17, 186],
        [16, 196],
        [0, 196],
      ],
      m.get('plastic'),
      96
    )
  );
  g.add(
    lathe(
      [
        [45.3, 30],
        [45.3, 122],
      ],
      m.get('red'),
      96
    )
  );
  g.add(
    lathe(
      [
        [45.35, 100],
        [45.35, 112],
      ],
      m.get('ceramic'),
      96,
      0.6,
      1.9
    )
  );
  const cap: P[] = [[0, 196]];
  for (let i = 0; i < 8; i++) cap.push([18, 196 + i * 2.5], [17.2, 197.2 + i * 2.5]);
  cap.push([18, 216], [0, 216]);
  g.add(lathe(cap, m.get('red'), 72));
  // Griff
  const handle = new THREE.Mesh(new THREE.TorusGeometry(26, 6, 16, 48, Math.PI), m.get('plastic'));
  handle.position.set(0, 140, -38);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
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
  const cols = Math.ceil(Math.sqrt(objs.length * 1.6));
  const cell = Math.max(...objs.map((o) => Math.max(o.size.x, o.size.z * 0.8)));
  const gap = cell * 0.18;
  const rows: { obj: THREE.Object3D; size: THREE.Vector3 }[][] = [[]];
  for (const o of objs) {
    if (rows[rows.length - 1].length === cols) rows.push([]);
    rows[rows.length - 1].push(o);
  }
  let z = 0;
  for (const r of rows) {
    const width = r.reduce((sum, o) => sum + o.size.x, 0) + gap * (r.length - 1);
    let x = -width / 2;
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
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return root;
}
