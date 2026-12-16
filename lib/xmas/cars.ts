// Detailed little cars for the winter street. Cars face +x, up is +y, width runs along z.
// Four models (sedan, hatchback, SUV, delivery van), each with smooth bevelled bodywork, glass, bumpers, grille, lights,
// number plates, door lines, handles, mirrors, alloy wheels, and a bit of Christmas on top.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const paint = (g0: THREE.BufferGeometry, c: string) => {
  const g = g0.index ? g0.toNonIndexed() : g0;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  g.clearGroups();
  const k = new THREE.Color(c), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), c);
const cyl = (r: number, h: number, x: number, y: number, z: number, c: string, axis: "x" | "y" | "z" = "y", seg = 16) => {
  const g = new THREE.CylinderGeometry(r, r, h, seg); if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(Math.PI / 2);
  return paint(g.translate(x, y, z), c);
};
const ball = (rx: number, ry: number, rz: number, x: number, y: number, z: number, c: string) => paint(new THREE.SphereGeometry(1, 12, 9).scale(rx, ry, rz).translate(x, y, z), c);
const poly = (pts: number[][]) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; };
/** a smooth, bevelled slab of the given silhouette, `depth` wide in total, centred on z = 0 */
const slab = (shape: THREE.Shape, depth: number, c: string, bev = 0.22) => {
  const d = Math.max(0.1, depth - 2 * bev);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -d / 2);
  for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
  return paint(toCreasedNormals(g, 0.75), c);
};

export interface Car {
  g: THREE.Group; body: THREE.Group; wheels: THREE.Mesh[]; R: number; L: number; W: number;
  heads: THREE.Vector3[]; tails: THREE.Vector3[]; dispose: () => void;
}

export const CAR_COLORS = ["#c23b3b", "#2d5f9a", "#2f7d4f", "#e3b23c", "#eef2f8", "#6f5d94", "#d9742b", "#2a2f3a"];

export function buildCar(kind: 0 | 1 | 2 | 3, color: string): Car {
  const P: THREE.BufferGeometry[] = [], GL: THREE.BufferGeometry[] = [], LT: THREE.BufferGeometry[] = [];
  const chrome = "#cfd5e0", dark = "#15171c", glass = "#223148", trim = "#2a2d36", snow = "#f6f9ff";
  // per-model proportions
  const M = [
    { L: 15.2, W: 5.8, R: 1.15, belt: 3.0, wF: 4.9, wR: -4.9 },
    { L: 13.4, W: 5.6, R: 1.1, belt: 3.0, wF: 4.2, wR: -4.1 },
    { L: 15.6, W: 6.2, R: 1.35, belt: 3.5, wF: 5.0, wR: -5.0 },
    { L: 16.6, W: 6.4, R: 1.3, belt: 3.1, wF: 5.5, wR: -4.7 },
  ][kind];
  const { L, W, R, belt, wF, wR } = M, ys = 0.8, ar = R + 0.52, Wc = W * 0.84;

  // ---- lower body with real wheel arches
  const sh = new THREE.Shape();
  if (kind !== 3) {
    sh.moveTo(-L / 2, ys); sh.lineTo(-L / 2, belt - 0.5); sh.quadraticCurveTo(-L / 2, belt, -L / 2 + 0.9, belt);
    sh.lineTo(L / 2 - 4.6, belt); sh.quadraticCurveTo(L / 2 - 1.6, belt - 0.05, L / 2, belt - 0.8);
    sh.lineTo(L / 2, ys + 0.15);
  } else {
    sh.moveTo(-L / 2, ys); sh.lineTo(-L / 2, 7.0); sh.quadraticCurveTo(-L / 2, 7.4, -L / 2 + 0.6, 7.4); sh.lineTo(-1.4, 7.4); sh.quadraticCurveTo(-1.0, 7.4, -0.95, 6.9);
    sh.lineTo(-0.9, 6.0); sh.lineTo(2.6, 6.0); sh.lineTo(5.3, 3.6); sh.lineTo(L / 2 - 1.2, 3.35); sh.quadraticCurveTo(L / 2, 3.2, L / 2, 2.5); sh.lineTo(L / 2, ys + 0.15);
  }
  sh.lineTo(wF + ar, ys); sh.absarc(wF, ys, ar, 0, Math.PI, false); sh.lineTo(wR + ar, ys); sh.absarc(wR, ys, ar, 0, Math.PI, false); sh.lineTo(-L / 2, ys);
  P.push(slab(sh, W, color));

  // ---- cabin, glass, pillars
  let roofY = 5.0, roofX0 = -2.9, roofX1 = 1.6;
  if (kind !== 3) {
    const cab = kind === 0 ? [[-4.5, belt], [-3.0, 4.9], [1.6, 4.9], [3.5, belt]] : kind === 1 ? [[-6.3, belt], [-5.1, 5.0], [1.2, 5.0], [3.1, belt]] : [[-6.9, belt], [-6.5, 5.75], [2.0, 5.75], [3.9, belt]];
    roofY = cab[1][1]; roofX0 = cab[1][0]; roofX1 = cab[2][0];
    P.push(slab(poly(cab), Wc, color, 0.2));
    // side windows (front + rear door glass, B-pillar between them)
    const x0 = cab[0][0] + 0.5, x3 = cab[3][0] - 0.5, g0 = belt + 0.35, g1 = roofY - 0.4, mid = (kind === 1 ? -1.5 : kind === 0 ? -0.9 : -1.4);
    const topL = cab[1][0] + 0.7, topR = cab[2][0] - 0.1;
    GL.push(slab(poly([[x0 + 0.35, g0], [topL, g1], [mid - 0.2, g1], [mid - 0.2, g0]]), Wc + 0.12, glass, 0.03), slab(poly([[mid + 0.2, g0], [mid + 0.2, g1], [topR, g1], [x3 - 0.2, g0]]), Wc + 0.12, glass, 0.03));
    if (kind === 2) GL.push(slab(poly([[-6.45, g0], [-6.15, g1], [-4.6, g1], [-4.6, g0]]), Wc + 0.12, glass, 0.03));
    // windscreen + rear screen: tilted panes sitting proud of the roof pillars
    const pane = (xa: number, ya: number, xb: number, yb: number) => {
      const dx = xb - xa, dy = yb - ya, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx); let nx = dy / len, ny = -dx / len; if (ny < 0) { nx = -nx; ny = -ny; }
      GL.push(paint(new THREE.BoxGeometry(len - 0.5, 0.18, Wc - 0.9).rotateZ(ang).translate((xa + xb) / 2 + nx * 0.07, (ya + yb) / 2 + ny * 0.07, 0), glass));
    };
    pane(cab[3][0] - 0.08, cab[3][1] + 0.18, cab[2][0] + 0.05, cab[2][1] - 0.2); pane(cab[0][0] + 0.08, cab[0][1] + 0.18, cab[1][0] - 0.05, cab[1][1] - 0.2);
    // mirrors
    for (const s of [-1, 1]) P.push(bx(0.9, 0.7, 0.5, cab[3][0] - 0.9, belt + 0.85, s * (Wc / 2 + 0.55), color), bx(0.25, 0.25, 0.6, cab[3][0] - 0.85, belt + 0.6, s * (Wc / 2 + 0.2), trim));
    // roof snow
    P.push(slab(poly([[roofX0 + 0.1, roofY + 0.02], [roofX0 + 0.35, roofY + 0.36], [roofX1 - 0.35, roofY + 0.36], [roofX1 - 0.1, roofY + 0.02]]), Wc * 0.86, snow, 0.12));
    // antenna
    P.push(cyl(0.05, 2.2, roofX0 + 0.4, roofY + 1.1, -Wc * 0.3, dark));
    // snow on the hood and boot
    P.push(slab(poly([[L / 2 - 6.0, belt], [L / 2 - 5.6, belt + 0.25], [L / 2 - 2.2, belt + 0.2], [L / 2 - 1.4, belt - 0.15], [L / 2 - 2.2, belt]]), W * 0.55, snow, 0.1));
  } else {
    // delivery van: cab windows, windscreen, mirror, big festive cargo box
    GL.push(slab(poly([[-0.2, 3.95], [-0.2, 5.6], [2.35, 5.6], [4.35, 3.95]]), W + 0.12, glass, 0.03));
    const dx = 5.3 - 2.6, dy = 3.6 - 6.0, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), nx = -dy / len, ny = dx / len;
    GL.push(paint(new THREE.BoxGeometry(len - 0.5, 0.2, W - 1.1).rotateZ(ang).translate(3.95 + nx * 0.07, 4.8 + ny * 0.07, 0), glass));
    for (const s of [-1, 1]) P.push(bx(0.9, 0.9, 0.5, 4.2, 4.8, s * (W / 2 + 0.55), color), bx(0.25, 0.25, 0.6, 4.2, 4.5, s * (W / 2 + 0.2), trim));
    P.push(bx(9.4, 0.7, W + 0.1, -4.4, 3.6, 0, "#c23b3b"), bx(9.4, 0.22, W + 0.12, -4.4, 4.05, 0, "#f6f9ff"));   // festive stripe
    P.push(bx(9.7, 0.4, W - 0.2, -4.35, 7.55, 0, snow));                                                                                       // snow on the roof
    for (const s of [-1, 1]) P.push(paint(new THREE.TorusGeometry(1.5, 0.38, 8, 22).translate(-4.4, 5.55, s * (W / 2 + 0.2)), "#2f7a4f"), bx(1.0, 0.8, 0.2, -4.4, 4.0, s * (W / 2 + 0.3), "#c23b3b"), bx(0.2, 0.8, 0.3, -2.9, 5.8, s * (W / 2 + 0.3), "#c23b3b"));
    roofY = 7.4; roofX0 = -L / 2 + 0.6; roofX1 = -1.0;
    P.push(cyl(0.06, 2.4, -L / 2 + 1.2, 8.5, W * 0.3, dark));
  }

  // ---- body details: grille, bumpers, skirts, door lines, handles, plates, exhaust
  const noseY = kind === 3 ? 2.9 : belt - 0.85;
  P.push(bx(0.3, 0.95, W * 0.5, L / 2 + 0.02, ys + 1.15, 0, dark), bx(0.34, 0.12, W * 0.5, L / 2 + 0.05, ys + 1.0, 0, chrome), bx(0.34, 0.12, W * 0.5, L / 2 + 0.05, ys + 1.4, 0, chrome),
    bx(0.7, 0.55, W * 0.96, L / 2 - 0.1, ys + 0.1, 0, chrome), bx(0.7, 0.6, W * 0.96, -L / 2 + 0.1, ys + 0.15, 0, chrome),
    bx(L * 0.46, 0.22, 0.14, (wF + wR) / 2, ys + 0.35, W / 2 + 0.02, trim), bx(L * 0.46, 0.22, 0.14, (wF + wR) / 2, ys + 0.35, -W / 2 - 0.02, trim));
  for (const s of [-1, 1]) {
    const z = s * (W / 2 + 0.02), dl = kind === 3 ? [1.2] : [wR + 2.4, (wF + wR) / 2 + 0.3, wF - 2.0];
    for (const dxl of dl) P.push(bx(0.07, kind === 3 ? 3.0 : 2.1, 0.07, dxl, kind === 3 ? 4.6 : ys + 1.2 + (belt - 2.0) / 2 + 0.4, z, "#1b1d24"));
    for (const hx of kind === 3 ? [0.4, -8] : [wR + 3.3, (wF + wR) / 2 + 1.1]) if (hx > -7.9) P.push(bx(0.9, 0.16, 0.18, hx, belt - 0.5, s * (W / 2 + 0.07), chrome));
  }
  P.push(bx(0.12, 0.8, 1.9, L / 2 + 0.08, ys + 0.3, 0, "#f4f6fa"), bx(0.14, 0.12, 1.2, L / 2 + 0.1, ys + 0.3, 0, "#3a4a7a"), bx(0.12, 0.8, 1.9, -L / 2 - 0.08, ys + 0.45, 0, "#f4f6fa"), bx(0.14, 0.12, 1.2, -L / 2 - 0.1, ys + 0.45, 0, "#3a4a7a"));
  P.push(cyl(0.22, 0.9, -L / 2 - 0.2, ys + 0.15, W * 0.32, "#3b3e47", "x", 10));

  // ---- lights (glow in their own unlit material)
  const hz = W * 0.32, hy = kind === 3 ? 2.35 : belt - 1.25;
  for (const s of [-1, 1]) {
    P.push(bx(0.25, 0.9, 1.5, L / 2 - 0.05, hy, s * hz, chrome));
    LT.push(bx(0.2, 0.62, 1.2, L / 2 + 0.1, hy, s * hz, "#fff6d4"), bx(0.2, 0.28, 0.4, L / 2 + 0.1, ys + 0.65, s * (W * 0.42), "#ffcf6a"));
    LT.push(bx(0.2, 0.55, 1.5, -L / 2 - 0.08, belt - 0.75 + (kind === 3 ? 1.2 : 0), s * (W * 0.34), "#ff2a2a"), bx(0.16, 0.18, 0.5, -L / 2 - 0.1, ys + 0.85, s * (W * 0.42), "#ffa040"));
  }
  const heads = [-1, 1].map((s) => new THREE.Vector3(L / 2 + 0.5, hy, s * hz)), tails = [-1, 1].map((s) => new THREE.Vector3(-L / 2 - 0.5, belt - 0.75 + (kind === 3 ? 1.2 : 0), s * W * 0.34));

  // ---- a bit of Christmas
  if (kind === 0) { P.push(paint(new THREE.TorusGeometry(0.95, 0.28, 8, 20).translate(L / 2 + 0.25, ys + 1.15, 0), "#2f7a4f")); P.push(bx(0.2, 0.5, 0.55, L / 2 + 0.3, ys + 0.35, 0, "#c23b3b")); }
  if (kind === 1) {   // a little tree strapped to the roof
    const tx = (roofX0 + roofX1) / 2;
    P.push(bx(1.0, 0.18, Wc * 0.9, tx, roofY + 0.45, 0, "#3b3e47"), cyl(0.18, 0.7, tx, roofY + 0.75, 0, "#6b4a33"));
    for (let k = 0; k < 4; k++) P.push(paint(new THREE.ConeGeometry(1.9 - k * 0.38, 1.5, 9).translate(tx, roofY + 1.5 + k * 1.05, 0), "#2f7a4f"));
    LT.push(ball(0.2, 0.2, 0.2, tx + 0.5, roofY + 2.2, 0.9, "#ffd24a"), ball(0.2, 0.2, 0.2, tx - 0.6, roofY + 3.0, -0.7, "#ff5a5a"), ball(0.2, 0.2, 0.2, tx + 0.2, roofY + 4.2, 0.2, "#6fd0ff"), ball(0.3, 0.3, 0.3, tx, roofY + 5.3, 0, "#fff1a8"));
  }
  if (kind === 2) {   // roof rack with presents
    const tx = (roofX0 + roofX1) / 2;
    for (const s of [-1, 1]) P.push(bx(roofX1 - roofX0 - 0.6, 0.18, 0.2, tx, roofY + 0.55, s * Wc * 0.4, "#3b3e47"));
    for (const k of [-1, 1]) P.push(bx(0.2, 0.18, Wc * 0.8, tx + k * 2.6, roofY + 0.55, 0, "#3b3e47"));
    P.push(bx(2.4, 1.8, 2.0, tx - 1.8, roofY + 1.55, 0.5, "#c23b3b"), bx(2.5, 0.25, 0.4, tx - 1.8, roofY + 1.55, 0.5, "#f2c14e"), bx(0.4, 1.9, 2.1, tx - 1.8, roofY + 1.55, 0.5, "#f2c14e"));
    P.push(bx(1.9, 1.5, 1.7, tx + 1.3, roofY + 1.4, -0.7, "#2d5f9a"), bx(0.35, 1.6, 1.8, tx + 1.3, roofY + 1.4, -0.7, "#f6f9ff"), bx(2.0, 0.25, 0.35, tx + 1.3, roofY + 1.4, -0.7, "#f6f9ff"));
    P.push(bx(1.5, 1.2, 1.4, tx + 0.2, roofY + 2.75, 0.2, "#2f7d4f"), bx(0.3, 1.3, 1.5, tx + 0.2, roofY + 2.75, 0.2, "#f2c14e"));
  }
  if (kind === 0 || kind === 2) for (const s of [-1, 1]) {   // reindeer antlers on the windows
    const ax = kind === 0 ? -1.2 : -1.0, ay = roofY - 0.2;
    const z = s * (Wc / 2 + 0.4), rod = (r: number, len: number, x: number, y: number, rz: number) => paint(new THREE.CylinderGeometry(r, r, len, 6).rotateZ(rz).translate(x, y, z), "#7a5233");
    P.push(rod(0.08, 1.6, ax, ay + 0.8, 0), rod(0.06, 0.9, ax - 0.35, ay + 1.5, 0.6), rod(0.06, 0.8, ax + 0.32, ay + 1.3, -0.6));
  }

  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x666a70 });
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 140, specular: 0xaabbdd });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x333333 });
  const body = new THREE.Group(), g = new THREE.Group(); g.add(body);
  const geos: THREE.BufferGeometry[] = [];
  const mk = (gs: THREE.BufferGeometry[], mat: THREE.Material) => { const geo = mergeGeometries(gs, false)!; geos.push(geo); const m = new THREE.Mesh(geo, mat); body.add(m); return m; };
  mk(P, mBody); mk(GL, mGlass); mk(LT, mLight);

  // ---- alloy wheel: tyre, rim, hub and spokes on both faces
  const WG: THREE.BufferGeometry[] = [paint(new THREE.TorusGeometry(R - 0.32, 0.32, 12, 30).scale(1, 1, 1.5), "#16171b"), cyl(R - 0.5, 0.78, 0, 0, 0, "#c3c9d4", "z", 24), cyl(R - 0.62, 0.84, 0, 0, 0, "#9aa3b2", "z", 24), cyl(0.3, 0.98, 0, 0, 0, "#3b3e47", "z", 12)];
  for (const z of [-0.43, 0.43]) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); WG.push(paint(new THREE.BoxGeometry(R - 0.75, 0.2, 0.08).translate((R - 0.75) / 2 + 0.1, 0, 0).rotateZ(a).translate(0, 0, z), "#dfe4ee")); void c; void s; }
  const wGeo = mergeGeometries(WG, false)!; geos.push(wGeo);
  const wheels: THREE.Mesh[] = [];
  for (const x of [wF, wR]) for (const s of [-1, 1]) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, s * (W / 2 - 0.62)); g.add(w); wheels.push(w); }
  g.position.y = 0;
  return { g, body, wheels, R, L, W, heads, tails, dispose: () => { geos.forEach((x) => x.dispose()); [mBody, mGlass, mLight, mWheel].forEach((m) => m.dispose()); } };
}
