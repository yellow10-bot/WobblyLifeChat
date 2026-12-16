// Little low-poly cars for the winter street, modelled on the user's reference set: chunky boxy bodies, light-blue glass with the
// seats showing through, thick black bumpers, dark slatted grilles, square headlights and small grey-hubbed wheels.
// Cars face +x, up is +y, width runs along z. Eight models: pink convertible, yellow hatchback and white pickup (the user's own 3D models, see pinkCar.ts, yellowCar.ts and whitePickup.ts),
// blue hatchback, red pickup, purple wagon, teal sedan and a white flatbed truck.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildYellowHatch } from "./yellowCar";
import { buildPinkConvertible } from "./pinkCar";
import { buildWhitePickup } from "./whitePickup";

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
const cyl = (r: number, h: number, x: number, y: number, z: number, c: string, axis: "x" | "y" | "z" = "y", seg = 14) => {
  const g = new THREE.CylinderGeometry(r, r, h, seg); if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(Math.PI / 2);
  return paint(g.translate(x, y, z), c);
};
const poly = (pts: number[][]) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; };
/** a flat-sided slab of the silhouette, `depth` wide in total and centred on z; a small chamfer keeps the edges catching the light */
const slab = (shape: THREE.Shape, depth: number, c: string, bev = 0.14, z = 0) => {
  const d = Math.max(0.05, depth - 2 * bev);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 14 });
  g.translate(0, 0, -d / 2 + z);
  for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
  return paint(toCreasedNormals(g, 0.5), c);
};
/** a thin box laid along the line (xa,ya)→(xb,yb) */
const strut = (xa: number, ya: number, xb: number, yb: number, t: number, z: number, c: string, d = t) => paint(new THREE.BoxGeometry(Math.hypot(xb - xa, yb - ya), t, d).rotateZ(Math.atan2(yb - ya, xb - xa)).translate((xa + xb) / 2, (ya + yb) / 2, z), c);

export interface Car {
  g: THREE.Group; body: THREE.Group; wheels: THREE.Mesh[]; R: number; L: number; W: number;
  heads: THREE.Vector3[]; tails: THREE.Vector3[]; dispose: () => void;
}
export const CAR_KINDS = 8;

interface Cfg { L: number; W: number; R: number; wF: number; wR: number; belt: number; color: string; top: number[][]; tailY: number }
interface Cab { xb0: number; xr0: number; xr1: number; xb1: number; roof: number; wins: [number, number][]; seats: number[]; open?: boolean }

const BLACK = "#16171b", GREY = "#8d929c", SEAT = "#59606c", SNOW = "#f6f9ff";

export function buildCar(kind: number): Car {
  if (kind === 0) return buildPinkConvertible();   // the pink convertible and the yellow hatchback are the user's own 3D models; the other five are still built by hand below (and the white pickup is a third of the user's own models, added as an eighth)
  if (kind === 1) return buildYellowHatch();
  if (kind === 7) return buildWhitePickup();       // an eighth model: the white flatbed pickup, also the user's own 3D model
  const P: THREE.BufferGeometry[] = [], GL: THREE.BufferGeometry[] = [], LT: THREE.BufferGeometry[] = [];
  const glass = "#a8d4ec", ys = 0.7;
  // ---- the seven models
  const CF: [Cfg, Cab][] = [
    [{ L: 14.6, W: 6.0, R: 1.05, wF: 4.6, wR: -4.5, belt: 3.0, color: "#c46be3", tailY: 2.4, top: [[-7.3, 2.75], [-6.8, 3.0], [3.0, 3.0], [7.3, 2.4]] }, { xb0: -3.2, xr0: -3.2, xr1: 1.5, xb1: 2.7, roof: 4.9, wins: [], seats: [-0.9, -3.8], open: true }],
    [{ L: 14.2, W: 5.9, R: 1.05, wF: 4.5, wR: -4.5, belt: 3.0, color: "#f2b92e", tailY: 2.3, top: [[-7.1, 3.0], [3.0, 3.0], [7.1, 2.35]] }, { xb0: -6.4, xr0: -6.2, xr1: 1.6, xb1: 3.1, roof: 5.7, wins: [[-5.8, -3.3], [-2.9, -0.6], [-0.2, 2.2]], seats: [0.1, -2.4] }],
    [{ L: 12.4, W: 5.6, R: 1.0, wF: 4.0, wR: -3.8, belt: 2.9, color: "#4aa8e8", tailY: 2.3, top: [[-6.2, 2.9], [2.5, 2.9], [6.2, 2.3]] }, { xb0: -5.2, xr0: -4.5, xr1: 0.5, xb1: 2.3, roof: 5.5, wins: [[-4.2, -1.1], [-0.7, 1.8]], seats: [-0.2, -2.9] }],
    [{ L: 15.4, W: 6.0, R: 1.1, wF: 4.8, wR: -4.6, belt: 3.0, color: "#a8241f", tailY: 2.3, top: [[-7.7, 2.1], [-2.7, 2.1], [-2.7, 3.0], [3.5, 3.0], [7.7, 2.4]] }, { xb0: -2.7, xr0: -2.1, xr1: 1.6, xb1: 3.3, roof: 5.7, wins: [[-1.7, 2.2]], seats: [-0.3] }],
    [{ L: 15.4, W: 6.2, R: 1.15, wF: 5.0, wR: -5.0, belt: 3.1, color: "#7a3cd8", tailY: 2.5, top: [[-7.7, 3.1], [3.7, 3.1], [7.7, 2.5]] }, { xb0: -7.0, xr0: -6.8, xr1: 2.0, xb1: 3.7, roof: 5.9, wins: [[-6.4, -4.0], [-3.6, -0.9], [-0.5, 2.7]], seats: [0.3, -2.4, -5.0] }],
    [{ L: 14.8, W: 5.8, R: 1.05, wF: 4.7, wR: -4.6, belt: 3.0, color: "#63d9d9", tailY: 2.4, top: [[-7.4, 3.0], [3.0, 3.0], [7.4, 2.35]] }, { xb0: -4.1, xr0: -3.3, xr1: 1.1, xb1: 2.9, roof: 5.5, wins: [[-3.0, -0.4], [0.0, 2.1]], seats: [-0.1, -2.6] }],
    [{ L: 17.6, W: 6.4, R: 1.2, wF: 5.7, wR: -4.9, belt: 3.7, color: "#ececee", tailY: 3.4, top: [[-8.8, 2.8], [-1.4, 2.8], [-1.4, 3.7], [8.4, 3.7], [8.8, 3.4]] }, { xb0: -1.4, xr0: -1.1, xr1: 6.4, xb1: 7.2, roof: 7.3, wins: [[-0.7, 2.7], [3.1, 6.3]], seats: [4.2, 0.6] }],
  ];
  const [cf, cb] = CF[kind];
  const { L, W, R, wF, wR, belt, color, top, tailY } = cf, Wc = W - 0.7;

  // ---- lower body with wheel arches
  {
    const sh = new THREE.Shape(), ar = R + 0.45;
    sh.moveTo(-L / 2, ys); for (const [x, y] of top) sh.lineTo(x, y);
    sh.lineTo(L / 2, ys + 0.2);
    sh.lineTo(wF + ar, ys); sh.absarc(wF, ys, ar, 0, Math.PI, false); sh.lineTo(wR + ar, ys); sh.absarc(wR, ys, ar, 0, Math.PI, false); sh.lineTo(-L / 2, ys);
    P.push(slab(sh, W, color, 0.16));
  }

  // ---- cabin: roof, pillars, glass, and the seats you can see inside
  {
    const { xb0, xr0, xr1, xb1, roof, wins, seats, open } = cb, hr = roof - belt, xRear = (y: number) => xb0 + ((xr0 - xb0) * (y - belt)) / hr, xFront = (y: number) => xb1 + ((xr1 - xb1) * (y - belt)) / hr;
    const zc = Wc / 2;
    for (const s of [-1, 1]) P.push(strut(xb1, belt, xr1, roof, 0.55, s * zc, color));                                           // A pillars
    if (!open) {
      P.push(bx(xr1 - xr0 + 0.7, 0.42, W - 0.3, (xr0 + xr1) / 2, roof - 0.2, 0, color), bx(xr1 - xr0 - 0.2, 0.26, W - 1.6, (xr0 + xr1) / 2, roof + 0.1, 0, SNOW));
      for (const s of [-1, 1]) P.push(strut(xb0, belt, xr0, roof, 0.8, s * zc, color));                                         // C pillars
      for (let i = 0; i + 1 < wins.length; i++) for (const s of [-1, 1]) P.push(bx(0.55, hr, 0.5, (wins[i][1] + wins[i + 1][0]) / 2, belt + hr / 2, s * zc, color));   // B pillars
      GL.push(strut(xb0 + 0.12, belt + 0.3, xr0 + 0.12, roof - 0.3, 0.14, 0, glass, Wc - 1.2));                                  // rear glass
      const yb = belt + 0.3, yt = roof - 0.45;
      for (const [a, b] of wins) for (const s of [-1, 1]) {                                                                      // side windows
        const lt = Math.max(a, xRear(yt) + 0.5), rt = Math.min(b, xFront(yt) - 0.35);
        GL.push(slab(poly([[a, yb], [b, yb], [rt, yt], [lt, yt]]), 0.14, glass, 0, s * (zc - 0.02)));
      }
    } else {
      P.push(bx(0.5, 0.5, W - 0.5, xr1, roof - 0.1, 0, color));                                                                  // top of the windscreen frame
    }
    GL.push(strut(xb1 - 0.1, belt + 0.3, xr1 - 0.05, roof - 0.35, 0.14, 0, glass, Wc - 0.95));                                   // windscreen
    for (const x of seats) for (const s of [-1, 1]) P.push(bx(1.8, 0.7, 1.8, x, belt + 0.35, s * Wc * 0.24, SEAT), bx(0.55, 1.8, 1.8, x - 0.8, belt + 1.4, s * Wc * 0.24, SEAT));
    P.push(bx(1.3, 0.8, Wc - 0.5, xb1 - 1.0, belt + 0.4, 0, "#3a3e47"), bx(0.2, 1.1, 1.1, xb1 - 1.8, belt + 1.0, -Wc * 0.24, BLACK, -0.5));
    if (open) P.push(bx(3.2, 1.0, W - 0.7, xb0 - 0.4, belt + 0.5, 0, "#4a4e57"), bx(0.5, 1.7, W - 0.9, xb0 + 1.4, belt + 0.8, 0, "#4a4e57"));   // folded roof behind the rear seat
    for (const s of [-1, 1]) {                                                                                                   // mirrors, door line, handle
      P.push(bx(0.55, 0.65, 0.55, xb1 - 0.5, belt + 0.95, s * (W / 2 + 0.3), BLACK));
      const lx = open ? 0 : (wins.length ? wins[wins.length - 1][0] - 0.2 : xb1 - 1.8);
      P.push(bx(0.07, belt - 0.9, 0.08, lx, (belt + ys) / 2 + 0.1, s * (W / 2 + 0.01), "#2a2c33"), bx(0.6, 0.15, 0.14, lx + 0.9, belt - 0.5, s * (W / 2 + 0.06), BLACK));
    }
  }

  // ---- pickup bed / flatbed with wooden sides and some cargo
  if (kind === 3) {
    const x0 = -7.5, x1 = -2.9, bl = x1 - x0, cx = (x0 + x1) / 2;
    P.push(bx(bl, 0.2, W - 0.3, cx, 2.2, 0, "#7b4c2d"));
    for (const s of [-1, 1]) P.push(bx(bl, 1.2, 0.4, cx, 2.8, s * (W / 2 - 0.35), color), bx(bl - 0.5, 0.75, 0.3, cx, 2.65, s * (W / 2 - 0.55), "#5e3a24"));
    P.push(bx(0.4, 1.3, W - 0.3, x0, 2.8, 0, color), bx(0.4, 1.2, W - 0.3, x1, 2.8, 0, color));
    P.push(bx(1.6, 1.4, 1.6, cx - 0.6, 3.0, 1.0, "#c23b3b"), bx(1.7, 0.2, 0.3, cx - 0.6, 3.0, 1.0, "#f2c14e"), bx(0.3, 1.5, 1.7, cx - 0.6, 3.0, 1.0, "#f2c14e"), bx(1.3, 1.1, 1.3, cx + 1.1, 2.85, -1.2, "#2d5f9a"), bx(1.4, 0.18, 0.3, cx + 1.1, 2.85, -1.2, SNOW));
  }
  if (kind === 6) {
    const x0 = -8.6, x1 = -1.7, bl = x1 - x0, cx = (x0 + x1) / 2;
    P.push(bx(bl, 0.3, W - 0.2, cx, 2.95, 0, "#b0763c"));
    for (const s of [-1, 1]) P.push(bx(bl, 1.0, 0.35, cx, 3.5, s * (W / 2 - 0.3), "#f4f4f6"), bx(bl - 0.5, 0.6, 0.28, cx, 3.45, s * (W / 2 - 0.5), "#5e3a24"));
    P.push(bx(0.35, 1.0, W - 0.2, x0, 3.5, 0, "#f4f4f6"), bx(0.35, 1.0, W - 0.2, x1, 3.5, 0, "#f4f4f6"));
    for (let k = 0; k < 4; k++) P.push(paint(new THREE.ConeGeometry(2.0 - k * 0.4, 1.7, 9).translate(cx - 2.2, 4.6 + k * 1.15, 0), "#2f7a4f"));   // a Christmas tree on the back
    P.push(cyl(0.2, 0.8, cx - 2.2, 3.5, 0, "#6b4a33", "y", 6), bx(1.8, 1.5, 1.8, cx + 1.8, 3.9, 0.9, "#c23b3b"), bx(1.9, 0.2, 0.3, cx + 1.8, 3.9, 0.9, "#f2c14e"), bx(1.5, 1.3, 1.6, cx + 2.4, 3.8, -1.3, "#2f7d4f"));
  }

  // ---- bumpers, grille, sills, plates, lights
  const hz = W / 2 - 0.95, hy = 2.25;
  P.push(bx(1.1, 1.05, W + 0.15, L / 2 + 0.1, 0.95, 0, BLACK), bx(1.1, 1.0, W + 0.15, -L / 2 - 0.05, 0.95, 0, BLACK));
  P.push(bx(0.3, 1.15, W * 0.52, L / 2 + 0.02, 2.2, 0, "#23252c"));
  for (let k = 0; k < 4; k++) P.push(bx(0.34, 0.1, W * 0.5, L / 2 + 0.05, 1.8 + k * 0.28, 0, "#4a4e58"));
  for (const s of [-1, 1]) {
    P.push(bx(L * 0.5, 0.32, 0.12, (wF + wR) / 2, ys + 0.22, s * (W / 2 + 0.03), GREY));
    P.push(bx(0.4, 1.15, 1.35, L / 2 - 0.02, hy, s * hz, "#2a2c33"));
    LT.push(bx(0.2, 0.85, 1.05, L / 2 + 0.17, hy, s * hz, "#f6edcf"), bx(0.2, 0.32, 0.6, L / 2 + 0.17, 1.65, s * hz, "#ffb347"));
    LT.push(bx(0.2, 0.6, 1.2, -L / 2 - 0.12, tailY, s * hz, "#ff2a2a"));
  }
  P.push(bx(0.12, 0.55, 1.6, L / 2 + 0.68, 0.95, 0, "#f4f6fa"), bx(0.12, 0.55, 1.6, -L / 2 - 0.62, 0.95, 0, "#f4f6fa"));
  const heads = [-1, 1].map((s) => new THREE.Vector3(L / 2 + 0.6, hy, s * hz)), tails = [-1, 1].map((s) => new THREE.Vector3(-L / 2 - 0.5, tailY, s * hz));
  if (kind === 1 || kind === 5) P.push(paint(new THREE.TorusGeometry(0.95, 0.27, 6, 16).translate(L / 2 + 0.3, 2.2, 0), "#2f7a4f"), bx(0.2, 0.5, 0.5, L / 2 + 0.34, 1.35, 0, "#c23b3b"));   // wreath on the grille

  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 45, specular: 0x555a62 });
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.58, depthWrite: false, shininess: 120, specular: 0xbbccee });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 25, specular: 0x222222 });
  const body = new THREE.Group(), g = new THREE.Group(); g.add(body);
  const geos: THREE.BufferGeometry[] = [];
  const mk = (gs: THREE.BufferGeometry[], mat: THREE.Material, order = 0) => { const geo = mergeGeometries(gs, false)!; geos.push(geo); const m = new THREE.Mesh(geo, mat); m.renderOrder = order; body.add(m); return m; };
  mk(P, mBody); mk(LT, mLight); mk(GL, mGlass, 2);

  // ---- small wheels: black tyre, grey hub, dark centre cap
  const WG: THREE.BufferGeometry[] = [cyl(R, 1.0, 0, 0, 0, "#17181c", "z", 14), cyl(R * 0.56, 1.08, 0, 0, 0, "#b9bec8", "z", 12), cyl(R * 0.22, 1.14, 0, 0, 0, "#4a4e58", "z", 8)];
  const wGeo = mergeGeometries(WG, false)!; geos.push(wGeo);
  const wheels: THREE.Mesh[] = [];
  for (const x of [wF, wR]) for (const s of [-1, 1]) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, s * (W / 2 - 0.65)); g.add(w); wheels.push(w); }
  return { g, body, wheels, R, L, W, heads, tails, dispose: () => { geos.forEach((x) => x.dispose()); [mBody, mGlass, mLight, mWheel].forEach((m) => m.dispose()); } };
}
