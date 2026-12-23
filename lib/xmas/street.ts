// The winter street: a row of houses you can see into, mountains behind, forest at the far side,
// and a handful of 3D winter Wobblys doing calm things (slow walking, chatting, waving, looking around).
// Nothing in here adds props: the Wobblys only move their own bodies.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Wobbly3D, WINTER, SANTA } from "./wobbly3d";
import { FigureMotion } from "./motion";
import { codeSeason } from "./secret";
import { buildAmbulance } from "./ambulance";
import { buildCar, CAR_KINDS, CAR_COLOURS, type Car } from "./cars";
import { DriverBank } from "./driver";
import { createScenes } from "./scenes";
import { buildPizzaTruck } from "./pizzaTruck";
import { frontY, type Vehicle } from "./sceneKit";
import type { Actor } from "./actors";

declare global { interface Window { __xmasLow?: boolean; __xmasManual?: boolean; __xmasHour?: number; __xmasSeed?: number; __xmasSantaTest?: boolean; __xmasCodeTest?: boolean; __xmas?: unknown } }

/** one number for how lively the street is: 1 = the calm default; lower is even stiller */
export const CALM = 1;

// ---------------------------------------------------------------- shared helpers
const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const bas = new THREE.MeshBasicMaterial({ vertexColors: true });
const basIn = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });

const paint = (g0: THREE.BufferGeometry, c: string) => {
  const g = g0.index ? g0.toNonIndexed() : g0;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  g.clearGroups();
  const k = new THREE.Color(c), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, ry = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c);
function gable(span: number, rise: number, len: number, x: number, y: number, z: number, c: string) {
  const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, rise); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x - len / 2, y, z); return paint(g, c);
}
function snowRoof(len: number, y: number) {
  const sh = new THREE.Shape(); sh.moveTo(-10.3, 0.2); sh.lineTo(-10.3, 1.45); sh.lineTo(0, 9.55); sh.lineTo(10.3, 1.45); sh.lineTo(10.3, 0.2); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-len / 2, y, 0); return paint(g, "#f6f9ff");
}
const shadeHex = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();

// ---------------------------------------------------------------- festive lights (positions in house space)
const BULB_COLS = ["#ff3b3b", "#3bd16f", "#ffd24a", "#4aa8ff", "#fff1d0"];
function bulbSpots(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [], strand = (x0: number, x1: number, y: number, z: number, n: number, droop: number, scallops: number) => {
    for (let i = 0; i <= n; i++) { const u = i / n; out.push(new THREE.Vector3(x0 + (x1 - x0) * u, y - droop * Math.sin(Math.PI * ((u * scallops) % 1)), z)); }
  };
  strand(-16, 16, H_ - 0.2, D_ / 2 + 1.9, 18, 0.7, 4);                 // along the front eave
  strand(-15.2, 15.2, BASE + FH + 0.2, D_ / 2 + 0.55, 16, 0.5, 4);     // along the band between the floors
  const hd = D_ / 2;                                                    // around the front door
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; out.push(new THREE.Vector3(Math.cos(a) * 3.5, BASE + 7.7 + Math.sin(a) * 1.2, hd + 0.75)); }
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) out.push(new THREE.Vector3(sx * 3.5, BASE + 6.8 - k * 1.7, hd + 0.75));
  return out;
}

// ---------------------------------------------------------------- the houses
const W_ = 32, D_ = 20, FH = 8.6, T = 0.8, BASE = 1.0, H_ = BASE + FH * 2;
const warm = "#f4dcaa", wood = "#b9824f", ceil = "#fbeccb";
function room(y0: number, h: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(W_ - 2 * T - 0.16, h - 0.16, D_ - 2 * T - 0.16); g.translate(0, y0 + h / 2, 0);
  const n = g.getAttribute("normal"), p = g.getAttribute("position"), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = new THREE.Color(n.getY(i) < -0.5 ? wood : n.getY(i) > 0.5 ? ceil : warm); if (Math.abs(n.getZ(i)) > 0.5 && n.getZ(i) < 0) c.multiplyScalar(0.93); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); return g.toNonIndexed();
}
type Op = { x: number; w: number; y: number; h: number };
function wallBand(L: THREE.BufferGeometry[], y0: number, y1: number, ops: Op[], c: string, fz: number) {
  const hw = W_ / 2; let x = -hw; const sorted = [...ops].sort((a, b) => a.x - b.x);
  for (const o of sorted) {
    const l = o.x - o.w / 2, r = o.x + o.w / 2;
    if (l > x) L.push(box(l - x, y1 - y0, T, (x + l) / 2, (y0 + y1) / 2, fz, c));
    if (o.y > y0) L.push(box(o.w, o.y - y0, T, o.x, (y0 + o.y) / 2, fz, c));
    if (o.y + o.h < y1) L.push(box(o.w, y1 - o.y - o.h, T, o.x, (o.y + o.h + y1) / 2, fz, c));
    x = r;
  }
  if (x < hw) L.push(box(hw - x, y1 - y0, T, (x + hw) / 2, (y0 + y1) / 2, fz, c));
}
function house(wall: string, idx: number): { g: THREE.Group; chimney: THREE.Vector3; door: THREE.Group } {
  const L: THREE.BufferGeometry[] = [], B: THREE.BufferGeometry[] = [], hw = W_ / 2, hd = D_ / 2, fz = hd - T / 2, trim = "#f4efe4";
  L.push(box(W_ + 1.2, BASE, D_ + 1.2, 0, BASE / 2, 0, "#4b5160"));
  const gOps: Op[] = [{ x: -9.5, w: 6, y: BASE + 2.4, h: 5.2 }, { x: 9.5, w: 6, y: BASE + 2.4, h: 5.2 }, { x: 0, w: 4.8, y: BASE, h: 7.4 }];
  const uOps: Op[] = [-11, 0, 11].map((x) => ({ x, w: 6, y: BASE + FH + 2.2, h: 5.2 }));
  wallBand(L, BASE, BASE + FH, gOps, wall, fz); wallBand(L, BASE + FH, H_, uOps, wall, fz);
  for (const sx of [-1, 1]) L.push(box(T, H_ - BASE, D_, sx * (hw - T / 2), (BASE + H_) / 2, 0, wall));
  L.push(box(W_, H_ - BASE, T, 0, (BASE + H_) / 2, -hd + T / 2, wall));
  L.push(box(W_ - 2 * T, 0.5, D_ - 2 * T, 0, BASE + FH, 0, "#d8c19a"));
  L.push(gable(D_ + 3, 9, W_ + 3, 0, H_, 0, "#2c3040"), snowRoof(W_ + 2.4, H_));
  L.push(box(W_ - 2 * T, 0.3, D_ - 2 * T, 0, H_ - 0.15, 0, ceil));
  // the walk up to the door: stone stoop under the porch, steps down, paved path with joints and edging, ramp onto the sidewalk
  {
    const stone = "#8e98ab", snow = "#eef3fb", joint = "#68718a", slabC = "#c2c9d6", PS = 15.4, PE = SW0 + HB, PY0 = 0.1, PY1 = 0.4, th = Math.atan2(PY1 - PY0, PE - PS), cs = Math.cos(th);
    const py = (z: number) => PY0 + (z - PS) * Math.tan(th);                       // surface height of the path at distance z
    const tilt = (w: number, h: number, d: number, x: number, z: number, lift: number, c: string) => paint(new THREE.BoxGeometry(w, h, d).rotateX(-th).translate(x, py(z) + lift - (h / 2) * cs, z), c);
    L.push(box(8.2, 1.0, 2.7, 0, 0.5, hd + 0.6 + 1.35 - 0.1, stone), box(8.2, 0.06, 2.7, 0, 1.03, hd + 0.6 + 1.35 - 0.1, snow));           // stoop
    for (const sx of [-1, 1]) L.push(box(0.9, 0.8, 0.9, sx * 3.6, 1.4, hd + 2.8, stone));                                                  // plinths under the porch posts
    L.push(box(6.4, 0.68, 1.15, 0, 0.34, 13.78, stone), box(6.4, 0.06, 1.15, 0, 0.71, 13.78, snow));                                      // top step
    L.push(box(6.0, 0.34, 1.15, 0, 0.17, 14.93, stone), box(6.0, 0.06, 1.15, 0, 0.37, 14.93, snow));                                      // lower step
    L.push(tilt(6.0, 0.6, PE - PS, 0, (PS + PE) / 2, 0, joint));                                                                           // path bed (the joints show through)
    const flag = [slabC, "#b6bece", "#cdd3df", "#bcc4d3"];
    const nr = Math.max(1, Math.round((PE - PS) / 1.28)), pitch = (PE - PS) / nr;
    for (let r = 0; r < nr; r++) for (let c = 0; c < 4; c++) L.push(tilt(1.25, 0.5, pitch - 0.1, -2.055 + c * 1.37, PS + pitch * (r + 0.5), 0.05, flag[(r * 3 + c * 5 + idx) % 4]));   // square flagstones
    for (const sx of [-1, 1]) L.push(tilt(0.5, 0.6, PE - PS, sx * 3.0, (PS + PE) / 2, 0.14, stone));                                      // edging
  }
  // chimney: brick stack standing proud of the roof on the street side of the ridge, with a snow cap
  const cx = idx % 2 === 0 ? -9 : 9, cz = 2.2, cy0 = H_ + 2, ctop = H_ + 14.5;
  L.push(box(4.4, ctop - cy0, 4.4, cx, (cy0 + ctop) / 2, cz, "#8f4a3c"));
  for (let k = 0; k < 4; k++) L.push(box(4.6, 0.22, 4.6, cx, cy0 + 3 + k * 2.6, cz, "#6e382d"));   // brick courses
  L.push(box(5.4, 0.8, 5.4, cx, ctop + 0.4, cz, "#4a2c27"), box(5.2, 1.1, 5.2, cx, ctop + 1.25, cz, "#f6f9ff"));
  L.push(box(2.6, 0.2, 2.6, cx, ctop + 1.85, cz, "#262a34"));                                          // flue opening
  // rooms behind the windows
  const RM: THREE.BufferGeometry[] = [room(BASE + 0.1, FH - 0.4), room(BASE + FH + 0.5, FH - 0.9)];
  const fr = (cx2: number, cy: number, w: number, h: number) => { L.push(box(w + 0.7, 0.4, 0.5, cx2, cy - h / 2 - 0.2, hd + 0.1, trim), box(w + 0.7, 0.4, 0.5, cx2, cy + h / 2 + 0.2, hd + 0.1, trim), box(0.4, h, 0.5, cx2 - w / 2 - 0.2, cy, hd + 0.1, trim), box(0.4, h, 0.5, cx2 + w / 2 + 0.2, cy, hd + 0.1, trim), box(0.25, h, 0.3, cx2, cy, hd - 0.1, trim), box(w, 0.25, 0.3, cx2, cy, hd - 0.1, trim)); };
  for (const o of gOps.slice(0, 2)) fr(o.x, o.y + o.h / 2, o.w, o.h);
  for (const o of uOps) fr(o.x, o.y + o.h / 2, o.w, o.h);
  L.push(box(5.6, 0.5, 0.6, 0, BASE + 7.65, hd + 0.05, trim), box(0.5, 7.9, 0.6, -2.7, BASE + 3.95, hd + 0.05, trim), box(0.5, 7.9, 0.6, 2.7, BASE + 3.95, hd + 0.05, trim));
  L.push(box(7.5, 0.5, 3.2, 0, BASE + 8.2, hd + 1.4, "#2c3040"), box(0.5, 7.6, 0.5, -3.6, BASE + 4.2, hd + 2.8, trim), box(0.5, 7.6, 0.5, 3.6, BASE + 4.2, hd + 2.8, trim));
  const lamp = (x: number, y: number, z: number) => { L.push(box(0.2, 3, 0.2, x, y + 1.5, z, "#444")); B.push(box(1.2, 1.3, 1.2, x, y + 3.5, z, "#ffe7a8")); };
  const tree = (x: number, y: number, z: number) => { for (let k = 0; k < 3; k++) L.push(paint(new THREE.ConeGeometry(2.1 - k * 0.55, 2.2, 8).translate(x, y + 1.6 + k * 1.5, z), "#2f7a4f")); B.push(box(0.35, 0.35, 0.35, x + 0.8, y + 2.4, z + 1, "#ff5a5a"), box(0.35, 0.35, 0.35, x - 0.9, y + 3.6, z + 0.9, "#ffd24a"), box(0.35, 0.35, 0.35, x + 0.3, y + 4.6, z + 0.7, "#5aa8ff")); };
  const sofa = (x: number, y: number, z: number, c: string) => { L.push(box(7, 1.6, 2.8, x, y + 0.8, z, c), box(7, 2.2, 0.8, x, y + 2.1, z - 1.4, shadeHex(c, 0.85)), box(0.8, 2.2, 2.8, x - 3.6, y + 1.6, z, shadeHex(c, 0.85)), box(0.8, 2.2, 2.8, x + 3.6, y + 1.6, z, shadeHex(c, 0.85))); };
  const bed = (x: number, y: number, z: number, c: string) => { L.push(box(6.5, 1.3, 8, x, y + 0.65, z, "#8a6a4a"), box(6.1, 0.9, 7.6, x, y + 1.6, z, c), box(5, 0.6, 1.6, x, y + 2.3, z - 3, "#ffffff")); };
  const shelf = (x: number, y: number, z: number) => { L.push(box(5, 6.5, 1.2, x, y + 3.25, z, "#7a5238")); for (let k = 0; k < 3; k++) L.push(box(4.4, 0.9, 0.9, x, y + 1.2 + k * 1.9, z + 0.2, ["#c63a3a", "#3a6ac6", "#d1a23c"][(k + idx) % 3])); };
  const g0 = BASE + 0.3, u0 = BASE + FH + 0.7, zf = hd - 5;
  lamp(-12.5, g0, zf - 1); sofa(-8.5, g0, zf - 2, ["#b5483d", "#3f7a62", "#35568a"][idx % 3]);
  if (idx % 2 === 0) tree(9.5, g0, zf - 2); else { sofa(9.5, g0, zf - 2, "#d1a23c"); lamp(13, g0, zf - 1); }
  bed(-11, u0, zf - 2, ["#c9604f", "#4f86c9", "#6fae6f"][idx % 3]); lamp(-5, u0, zf - 1);
  shelf(0, u0, -hd + 3); lamp(6.5, u0, zf - 1); bed(11, u0, zf - 2, ["#6fae6f", "#c9604f", "#4f86c9"][idx % 3]);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries(L)!, lam), new THREE.Mesh(mergeGeometries(B)!, bas), new THREE.Mesh(mergeGeometries(RM)!, basIn));
  // the front door is its own leaf, hinged on the left, so a scene can open it (it swings inward: rotation.y 0 is shut)
  const door = new THREE.Group(); door.position.set(-2.4, 0, hd - 0.4);
  door.add(new THREE.Mesh(box(4.8, 7.4, 0.5, 2.4, BASE + 3.7, 0, "#3a2a22"), lam), new THREE.Mesh(box(0.4, 0.4, 0.15, 4.0, BASE + 3.5, 0.3, "#ffd27a"), bas));
  g.add(door); g.userData.door = door;
  return { g, chimney: new THREE.Vector3(cx, ctop + 1.9, cz), door };
}

function mountain(r: number, h: number, seed: number): THREE.Mesh {
  const g = new THREE.ConeGeometry(r, h, 7, 6, true); const p = g.getAttribute("position"), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = (y + h / 2) / h, a = Math.atan2(p.getX(i), p.getZ(i));
    const j = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(y * 0.09 + a * 5 + seed * 2);
    p.setX(i, p.getX(i) * j); p.setZ(i, p.getZ(i) * j); p.setY(i, y + Math.sin(a * 4 + seed) * h * 0.03 * (1 - k));
    const c = new THREE.Color(k > 0.55 + 0.06 * Math.sin(a * 5 + seed) ? "#f4f8ff" : k > 0.3 ? "#8b9cbd" : "#6f819f"); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

// ---------------------------------------------------------------- street geometry
const dir = new THREE.Vector3(1, 0, -0.2).normalize(), SP = 42, X0 = -52, Z0 = -30, NH = 10;
const nrm = new THREE.Vector3(-dir.z, 0, dir.x); if (nrm.z < 0) nrm.negate();
const yaw = Math.atan2(nrm.x, nrm.z);
const at = (t: number, off: number) => new THREE.Vector3(X0 + dir.x * t + nrm.x * off, 0, Z0 + dir.z * t + nrm.z * off);
const WR = 1.4, NAVR = 1.7;           // how much room a Wobbly needs (body plus swinging arms) when walking past things / when planning a route
const WALK_OFF = 23.3;                 // middle of the pavement
const SW_H = 0.4, SW0 = 17, SW1 = 29.5, HB = 3.5;   // HB: how far the houses are set back from the street line to make room for the wider sidewalk   // sidewalk height and where it starts / ends across the street
const RW0 = 47, RW1 = 50.4;                 // the slim sidewalk on the market side of the road
const FURN_L = 28.2, FURN_R = 48.3;         // one straight line for lamp posts and signs on each side (1.3 in from the kerb)
const sm01 = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const sideLift = (off: number) => Math.max(sm01(SW0 - 0.5, SW0 + 0.3, off) * (1 - sm01(SW1 - 0.2, SW1 + 0.6, off)), sm01(RW0 - 0.4, RW0 + 0.3, off) * (1 - sm01(RW1 - 0.2, RW1 + 0.6, off)));

// ---------------------------------------------------------------- calm Wobblys
type Slot = { x: number; z: number; face: number; group: number };
type Mode = "idle" | "walk" | "turn" | "go" | "wait" | "browse";
const WSC = 0.5;                                  // size of every Wobbly on the street
interface RP { x: number; z: number; wait?: boolean; browse?: number; face?: number; uncross?: boolean; spot?: number; nav?: boolean }
class Walker {
  w: Wobbly3D; x = 0; z = 0; heading = 0; wantHeading = 0; mode: Mode = "idle"; slot = 0; target = 0;
  clock = 0; until = 0; speed = 0; wave = 0; look = 0; lookT = 0; lookNext = 0; gest = 0; gestNext = 0; mates = 0; trips = 0; lookDir = 1; seed: number;
  route: RP[] = []; cross = false; waitT = 0; clearT = 0; browseT = 0; browseFace = 0; browsing = -1; curSpot = -1; retSlot = -1; commuter = false; regular = false;
  progP: RP | null = null; progBest = 0; progT = 0; progTry = 0;
  m: FigureMotion; pYaw = NaN; yawV = 0; watch = 0;      // how he moves: the poses are sprung towards their targets (so a gesture or a stop never snaps), a turn starts with the head, and so on (see motion.ts)
  pace = 0.86 + Math.random() * 0.28;       // everybody strolls at their own speed
  constructor(public i: number, outfit = WINTER[i % WINTER.length]) { this.w = new Wobbly3D(outfit); this.seed = i * 1.7 + 0.3; this.w.root.scale.setScalar(WSC); this.m = new FigureMotion(this.w, this.seed); }
}

const GROUPS = [42, 84, 126, 168, 210];           // centres along the street, each midway between two lamp posts
function makeSlots(): Slot[] {
  const s: Slot[] = [];
  GROUPS.forEach((t, gi) => {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + gi * 0.7, c = at(t, WALK_OFF);
      const x = c.x + Math.cos(a) * 4.2, z = c.z + Math.sin(a) * 2.2;
      s.push({ x, z, face: Math.atan2(c.x - x, c.z - z), group: gi });
    }
  });
  return s;
}

// ---------------------------------------------------------------- day and night
export interface Env { night: number; dusk: number; hour: number }
function envNow(): Env {
  const d = new Date();
  const h = window.__xmasHour ?? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (h - a) / (b - a)));
  const day = h < 12 ? ramp(5.5, 7.5) : 1 - ramp(17, 19);
  return { night: 1 - day, dusk: day > 0 && day < 1 ? Math.sin(Math.PI * day) ** 2 : 0, hour: h };
}

/** Starts the winter street inside `mount`. Throws if WebGL isn't available (the caller falls back to the flat scene). */
export function startStreet(mount: HTMLElement): () => void {
  const low = window.__xmasLow ?? (window.innerWidth < 700 || (navigator.hardwareConcurrency || 4) <= 2);
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 1.5));
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
  mount.appendChild(renderer.domElement);

  const disposables: { dispose(): void }[] = [];
  const cleanup: (() => void)[] = [];
  let raf = 0;
  const teardown = () => {
    cancelAnimationFrame(raf); cleanup.forEach((f) => f());
    disposables.forEach((d) => d.dispose());
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };

  try {
    const sc = new THREE.Scene();
    const skyDay = new THREE.Color("#8fb3d6"), skyNight = new THREE.Color("#0b1330"), skyDusk = new THREE.Color("#f0a98a");
    const fogDay = new THREE.Color("#9cbbd8"), fogNight = new THREE.Color("#121c42"), fogDusk = new THREE.Color("#e8b9a4");
    const gDay = new THREE.Color("#c8d3e6"), gNight = new THREE.Color("#46557f");
    sc.background = skyDay.clone(); sc.fog = new THREE.Fog(fogDay.clone(), 350, 3200);
    const hemi = new THREE.HemisphereLight(0xdcebff, 0xf3f6ff, 1.9), key = new THREE.DirectionalLight(0xfff2dd, 2.6);
    key.position.set(-30, 50, 40); sc.add(hemi, key);
    const groundMat = new THREE.MeshLambertMaterial({ color: gDay.clone() });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), groundMat); ground.rotation.x = -Math.PI / 2; sc.add(ground);
    disposables.push(groundMat, ground.geometry);

    // pavement + road, running out to the horizon
    {
      const geo = new THREE.PlaneGeometry(12000, 18), mat = new THREE.MeshLambertMaterial({ color: "#9aa5ba" }), m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2;
      const g = new THREE.Group(); g.add(m); g.rotation.y = Math.atan2(-dir.z, dir.x); const p = at(3500, 38); p.y = 0.05; g.position.copy(p); sc.add(g); disposables.push(geo, mat);
    }
    // a real sidewalk: a raised concrete slab with paving joints and a stone kerb along the road
    {
      const cv = document.createElement("canvas"); cv.width = cv.height = 128; const cx = cv.getContext("2d")!;
      cx.fillStyle = "#d5dce8"; cx.fillRect(0, 0, 128, 128);
      let r3 = 11; const q = () => ((r3 = (r3 * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 160; i++) { cx.fillStyle = q() < 0.5 ? "rgba(255,255,255,0.45)" : "rgba(150,160,180,0.22)"; cx.fillRect(q() * 128, q() * 128, 2 + q() * 4, 2 + q() * 3); }
      cx.fillStyle = "#9ca6b7"; cx.fillRect(0, 0, 128, 4); cx.fillRect(0, 0, 4, 128);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12000 / 4.5, (SW1 - SW0) / 4.5); tex.anisotropy = 4;
      const top = new THREE.MeshLambertMaterial({ map: tex }), kerb = new THREE.MeshLambertMaterial({ color: "#8a93a6" });
      const geo = new THREE.BoxGeometry(12000, SW_H, SW1 - SW0), m = new THREE.Mesh(geo, [kerb, kerb, top, kerb, kerb, kerb]); m.position.y = SW_H / 2;
      const g = new THREE.Group(); g.add(m); g.rotation.y = Math.atan2(-dir.z, dir.x); const p = at(3500, (SW0 + SW1) / 2); p.y = 0; g.position.copy(p); sc.add(g); disposables.push(geo, top, kerb, tex);
      const tex2 = tex.clone(); tex2.needsUpdate = true; tex2.repeat.set(12000 / 4.5, (RW1 - RW0) / 4.5); const top2 = new THREE.MeshLambertMaterial({ map: tex2 });
      const geo2 = new THREE.BoxGeometry(12000, SW_H, RW1 - RW0), m2 = new THREE.Mesh(geo2, [kerb, kerb, top2, kerb, kerb, kerb]); m2.position.y = SW_H / 2;
      const g2 = new THREE.Group(); g2.add(m2); g2.rotation.y = g.rotation.y; const p2 = at(3500, (RW0 + RW1) / 2); p2.y = 0; g2.position.copy(p2); sc.add(g2); disposables.push(geo2, top2, tex2);
    }
    // side roads: a cross road at the end of the houses, a road along the front of the city, streets between the skyscrapers, and a path to every front door
    const roadMat = new THREE.MeshLambertMaterial({ color: "#7b869c" }), pathMat = new THREE.MeshLambertMaterial({ color: "#cfd8e6" }), lineMat = new THREE.MeshBasicMaterial({ color: "#e8edf6", transparent: true, opacity: 0.55 });
    disposables.push(roadMat, pathMat, lineMat);
    const strip = (t0: number, o0: number, t1: number, o1: number, w: number, mat: THREE.Material, y: number, dashed = false) => {
      const a = at(t0, o0), b = at(t1, o1), L = Math.hypot(b.x - a.x, b.z - a.z), g = new THREE.Group();
      const geo = new THREE.PlaneGeometry(L, w), m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; g.add(m); disposables.push(geo);
      if (dashed) for (let d = 4; d < L - 4; d += 12) { const dg = new THREE.PlaneGeometry(5, 0.5), dm = new THREE.Mesh(dg, lineMat); dm.rotation.x = -Math.PI / 2; dm.position.set(d - L / 2, 0.02, 0); g.add(dm); disposables.push(dg); }
      g.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); g.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2); sc.add(g);
    };
    strip(428, 30, 428, -330, 14, roadMat, 0.07, true);                   // cross road just past the last house, running toward the city
    strip(300, -110, 1050, -110, 12, roadMat, 0.07, true);                // road along the front of the city
    for (const t of [520, 690, 838]) strip(t, -110, t, -330, 12, roadMat, 0.07, true);   // streets between the skyscrapers
    for (const t of [620, 800]) { strip(t, -98, t, 22, 12, roadMat, 0.07, true); strip(t, 47, t, 97, 12, roadMat, 0.07, true); }   // streets inside the big city blocks
    strip(440, -38, 1000, -38, 12, roadMat, 0.07, true);
    // ---- a proper road: edge lines, double yellow centre line, a zebra crosswalk with stop lines and warning signs
    const CT = 42, LANE_NEAR = 42.5, LANE_FAR = 33.5;       // crosswalk position along the street; lane centres (cars drive on the right)
    const blink: THREE.Mesh[] = [];
    // things a Wobbly has to walk around: sign poles, lamp posts and the footprint of every stall (filled in as they are built)
    const poles: { x: number; z: number; r: number }[] = [], stallBoxes: { x: number; z: number; c: number; s: number; hx: number; z0: number; z1: number }[] = [];
    const dynBoxes: typeof stallBoxes = [];                              // things that move and must be walked round (the parked ambulance); the route planner does not know about them
    const ambBox = { x: 0, z: 0, c: 1, s: 0, hx: 4.0 * 1.15 + 0.5, z0: -8.5 * 1.15 - 0.5, z1: 8.5 * 1.15 + 0.5 };
    interface ShopSpot { x: number; z: number; face: number; si: number; via?: THREE.Vector3 }
    const shopSpots: ShopSpot[] = [], vendorSpots: { x: number; z: number; face: number; sk: number; si: number; side: number }[] = [];
    {
      const ML: THREE.BufferGeometry[] = [], yaw0 = Math.atan2(-dir.z, dir.x), q0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw0);
      const mark = (t0: number, t1: number, o0: number, o1: number, c: string) => {
        const g = new THREE.PlaneGeometry(t1 - t0, o1 - o0).rotateX(-Math.PI / 2), p = at((t0 + t1) / 2, (o0 + o1) / 2); p.y = 0.085;
        g.applyMatrix4(new THREE.Matrix4().compose(p, q0, new THREE.Vector3(1, 1, 1))); ML.push(paint(g, c));
      };
      const gap = 6.5;
      for (const [o, c, w] of [[30.4, "#e8edf6", 0.38], [45.6, "#e8edf6", 0.38], [37.55, "#e6bd48", 0.3], [38.45, "#e6bd48", 0.3]] as [number, string, number][]) {
        mark(-260, CT - gap, o - w / 2, o + w / 2, c); mark(CT + gap, 720, o - w / 2, o + w / 2, c);
      }
      for (let i = 0; i < 8; i++) mark(CT - 3, CT + 3, 30.9 + i * 2.05, 31.9 + i * 2.05, "#f1f4fa");                  // zebra bars
      mark(CT - 5.6, CT - 5.0, 38.7, 45.4, "#f1f4fa"); mark(CT + 5.0, CT + 5.6, 30.6, 37.3, "#f1f4fa");                // stop lines (right-hand traffic)
      for (const t of [CT - 26, CT + 30, CT - 66, CT + 70, CT - 108, CT + 112]) {                                      // dashed-looking lane arrows are skipped; add short "bike-lane" ticks near the curb instead
        mark(t, t + 7, 31.6, 31.85, "#e8edf6"); mark(t, t + 7, 44.2, 44.45, "#e8edf6");
      }
      const rm = new THREE.Mesh(mergeGeometries(ML)!, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      rm.frustumCulled = false; sc.add(rm); disposables.push(rm.geometry, rm.material as THREE.Material);
      const signDecal = (() => {
        const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c2 = cv.getContext("2d")!; c2.strokeStyle = c2.fillStyle = "#f6f9ff"; c2.lineCap = c2.lineJoin = "round";
        c2.beginPath(); c2.arc(140, 52, 26, 0, Math.PI * 2); c2.fill();                                               // head
        const ln = (x0: number, y0: number, x1: number, y1: number, w: number) => { c2.lineWidth = w; c2.beginPath(); c2.moveTo(x0, y0); c2.lineTo(x1, y1); c2.stroke(); };
        ln(132, 92, 124, 164, 40);                                                                                    // body
        ln(134, 100, 92, 146, 18); ln(136, 100, 180, 140, 18);                                                        // arms swinging
        ln(124, 160, 96, 226, 22); ln(124, 160, 168, 226, 22);                                                        // legs in mid-stride
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); disposables.push(tex, mat); return mat;
      })();
      // pedestrian signs: one on each kerb, straight across from each other, on the same line as the lamp posts, with the picture on both faces
      for (const o of [FURN_L, FURN_R]) {
        const p = at(CT + 4.4, o), g = new THREE.Group(); p.y = SW_H;
        const parts: THREE.BufferGeometry[] = [box(0.3, 7.4, 0.3, 0, 3.7, 0, "#4a4f5a"), box(0.22, 3.4, 3.4, 0, 9.0, 0, "#f6f9ff"), box(0.3, 3.0, 3.0, 0, 9.0, 0, "#2a5fb5"), box(0.24, 0.6, 0.24, 0, 10.95, 0, "#4a4f5a"), box(0.3, 0.5, 2.0, 0, 11.4, 0, "#2a2d36")];
        for (const f of [1, -1]) { const dg = new THREE.PlaneGeometry(2.7, 2.7).rotateY((Math.PI / 2) * f).translate(0.158 * f, 9.0, 0); const dm = new THREE.Mesh(dg, signDecal); g.add(dm); disposables.push(dg); }   // the walking figure is a flat picture, not a model
        poles.push({ x: p.x, z: p.z, r: 0.45 });
        const sm2 = new THREE.Mesh(mergeGeometries(parts)!, lam); g.add(sm2); disposables.push(sm2.geometry);
        for (const dx of [0.1, -0.1]) for (const dz of [-0.6, 0.6]) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffb020" })); bl.position.set(dx, 11.4, dz); g.add(bl); blink.push(bl); disposables.push(bl.geometry, bl.material as THREE.Material); }
        g.position.copy(p); g.rotation.y = yaw0; sc.add(g);
      }
    }
    // houses + lamp posts
    const walls = ["#b5483d", "#3f7a62", "#35568a", "#d1a23c", "#6f5d94"];
    const lampGeo = mergeGeometries([box(0.6, 11, 0.6, 0, 5.5, 0, "#232733"), box(2.2, 0.5, 2.2, 0, 0.25, 0, "#232733"), box(1.8, 0.5, 1.8, 0, 11.2, 0, "#232733")])!, lampBulb = mergeGeometries([box(1.4, 1.8, 1.4, 0, 10.2, 0, "#ffe2a0")])!;
    disposables.push(lampGeo, lampBulb);
    const houseList = low ? NH - 2 : NH, houseDoors: THREE.Group[] = [];
    for (let i = 0; i < houseList; i++) {
      const { g, chimney, door } = house(walls[i % walls.length], i); houseDoors[i] = door; g.userData.house = i; g.userData.chimney = chimney; g.position.copy(at(i * SP, -HB)); g.rotation.y = yaw; sc.add(g);
      g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) disposables.push(m.geometry); });
      const l = new THREE.Group(); l.add(new THREE.Mesh(lampGeo, lam), new THREE.Mesh(lampBulb, bas)); l.position.copy(at(i * SP + SP / 2, FURN_L)); l.position.y = SW_H; l.rotation.y = yaw; if (i % 2 === 0) { sc.add(l); poles.push({ x: l.position.x, z: l.position.z, r: 0.8 }); }
    }
    // festive string lights on every house + a puff of smoke from each chimney
    const spots = bulbSpots(), nb = spots.length * houseList;
    const bulbGeo = new THREE.SphereGeometry(0.5, 8, 6);
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g2 = c.getContext('2d')!; const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.3)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), haloMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const haloPos = new Float32Array(nb * 3), haloGeo = new THREE.PlaneGeometry(1, 1);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, nb), halos = new THREE.InstancedMesh(haloGeo, haloMat, nb); halos.renderOrder = 5;
    bulbs.frustumCulled = halos.frustumCulled = false; sc.add(bulbs, halos); disposables.push(bulbGeo, haloGeo, bulbMat, haloMat, glowTex, bulbs);
    const bulbT: number[] = [], bulbBase: THREE.Color[] = [], bulbPh: number[] = [], mm = new THREE.Matrix4(), hm = new THREE.Matrix4();
    const smokeTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g2 = c.getContext("2d")!; const gr = g2.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.5, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    disposables.push(smokeTex);
    const puffs: { s: THREE.Sprite; x: number; y: number; z: number; ph: number; life: number; wob: number }[] = [];
    const PUFFS = low ? 4 : 7;
    for (let i = 0; i < houseList; i++) {
      const hg = sc.children.find((o) => o.userData.house === i)!; hg.updateMatrixWorld(true);
      spots.forEach((p, j) => {
        const k = i * spots.length + j; mm.compose(p.clone().applyMatrix4(hg.matrixWorld), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
        bulbs.setMatrixAt(k, mm); halos.setColorAt(k, new THREE.Color(1, 1, 1)); haloPos.set([mm.elements[12], mm.elements[13], mm.elements[14]], k * 3);
        const c = new THREE.Color(BULB_COLS[(j + i) % BULB_COLS.length]); bulbBase.push(c); bulbPh.push(i * 1.3 + j * 0.5);
        bulbs.setColorAt(k, c); bulbT.push((mm.elements[12] - X0) * dir.x + (mm.elements[14] - Z0) * dir.z);
      });
      const cp = (hg.userData.chimney as THREE.Vector3).clone().applyMatrix4(hg.matrixWorld);
      for (let j = 0; j < PUFFS; j++) {
        const mat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff });
        const sp = new THREE.Sprite(mat); sc.add(sp); disposables.push(mat);
        puffs.push({ s: sp, x: cp.x, y: cp.y, z: cp.z, ph: (j / PUFFS) + i * 0.137, life: 8 + (i % 3), wob: i * 2.1 + j * 0.9 });
      }
    }
    // forest on the far side: thick at the back, thinning toward the road, in clumps
    {
      const N = low ? 1800 : 3600, tiers = [0, 1, 2].map((j) => new THREE.InstancedMesh(new THREE.ConeGeometry(5.2 - j * 1.2, 6.5, 8), new THREE.MeshLambertMaterial({ flatShading: true }), N));
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.9, 3, 6), new THREE.MeshLambertMaterial({ color: "#5a4030" }), N);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), rnd = (() => { let x = 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
      let n = 0;
      for (let tries = 0; tries < 40000 && n < N; tries++) {
        const t = -60 + rnd() * 900, f = rnd(), off = 95 + f * 405, edge = Math.min(1, f / 0.22);
        if (t > 60 && t < 265 && off < 190) continue;   // clearing for the market
        const clump = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.021 + off * 0.013) * Math.sin(t * 0.009 - off * 0.02));
        if (rnd() > Math.pow(1 - f, 1.6) * 0.5 * clump * edge * edge + 0.006 * edge) continue;
        const k = 0.8 + rnd() * 0.8, p = at(t, off + (rnd() - 0.5) * 14), i = n++;
        const shade = new THREE.Color().setHSL(0.39 + rnd() * 0.03, 0.55, 0.12 + rnd() * 0.09);
        tiers.forEach((tm, j) => { m.compose(new THREE.Vector3(p.x, (6 + j * 3.6) * k, p.z), q, new THREE.Vector3(k, k, k)); tm.setMatrixAt(i, m); tm.setColorAt(i, shade); });
        m.compose(new THREE.Vector3(p.x, 1.5 * k, p.z), q, new THREE.Vector3(k, k, k)); trunk.setMatrixAt(i, m);
      }
      [...tiers, trunk].forEach((o) => { o.count = n; o.frustumCulled = false; sc.add(o); disposables.push(o.geometry, o.material as THREE.Material, o); });
    }
    // a city of skyscrapers behind the houses, in front of the mountains
    const winTex = (lit: boolean) => {
      const c = document.createElement("canvas"); c.width = c.height = 256; const g2 = c.getContext("2d")!;
      g2.fillStyle = lit ? "#000" : "#ffffff"; g2.fillRect(0, 0, 256, 256);
      let r = 11; const rn = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) {
        const on = rn() < 0.55; g2.fillStyle = lit ? (on ? (rn() < 0.7 ? "#ffd98a" : "#cfe6ff") : "#000") : (on ? "#8fa6c4" : "#3f5272");
        g2.fillRect(x * 42.6 + 9, y * 32 + 7, 24, 17);
      }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    };
    const cityTex = winTex(false), cityLit = winTex(true);
    const cityMat = new THREE.MeshLambertMaterial({ map: cityTex, emissiveMap: cityLit, emissive: 0xffffff, emissiveIntensity: 0.05, vertexColors: true });
    disposables.push(cityTex, cityLit, cityMat);
    {
      const parts: THREE.BufferGeometry[] = [], rnd = (() => { let x = 21; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
      const tints = ["#9fb0c9", "#b7a99a", "#8a9bb5", "#a9b8c2", "#c2b6a6", "#7f93ad", "#b1a3b8"];
      // one box of a building: windowed wall or a plain painted slab, standing from y0 up by hh
      const mk = (w: number, hh: number, d: number, y0: number, p: THREE.Vector3, tint: string, windowed: boolean) => {
        const g = new THREE.BoxGeometry(w, hh, d).toNonIndexed(), uv = g.getAttribute("uv"), nr = g.getAttribute("normal");
        for (let i = 0; i < uv.count; i++) {
          const side = Math.abs(nr.getY(i)) < 0.5 && windowed, span = Math.abs(nr.getX(i)) > 0.5 ? d : w;
          uv.setXY(i, side ? (uv.getX(i) * span) / 22 : 0.015, side ? (uv.getY(i) * hh) / 30 : 0.015);
        }
        const col = new Float32Array(g.getAttribute("position").count * 3), k = new THREE.Color(tint);
        for (let i = 0; i < col.length; i += 3) { col[i] = k.r; col[i + 1] = k.g; col[i + 2] = k.b; }
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        g.rotateY(yaw); g.translate(p.x, y0 + hh / 2, p.z); parts.push(g);
      };
      const place = (w: number, h: number, d: number, t: number, off: number, tint: string, cap = true) => {
        const p = at(t, off), light = "#" + new THREE.Color(tint).lerp(new THREE.Color("#ffffff"), 0.3).getHexString(), dark = "#" + new THREE.Color(tint).multiplyScalar(0.5).getHexString();
        mk(w + 9, 1.2, d + 9, -0.7, p, "#c9d3e2", false);                                        // paved plaza around the building
        if (h > 52) {
          mk(w * 1.16, 13, d * 1.16, 0.5, p, light, true);                                       // low podium, wider than the tower
          mk(w * 1.2, 1.2, d * 1.2, 13.5, p, "#f1f5fb", false);                                  // snowy podium roof
          mk(w * 1.17, 3.4, d * 1.17, 0.5, p, "#2b3342", false);                                 // dark glass shopfront band
          for (const sx of [-0.42, 0.42]) { const q = p.clone().add(new THREE.Vector3(dir.x * w * 1.16 * sx, 0, dir.z * w * 1.16 * sx)); mk(1.6, 5, 1.6, 0.5, q, "#e8e4da", false); }   // entrance columns
        }
        const base = h > 52 ? 14.7 : 0.5, full = h - base;
        if (h > 110) {                                                                           // tall towers step in near the top
          const lo = full * 0.64;
          mk(w, lo, d, base, p, tint, true); mk(w * 0.8, full - lo, d * 0.8, base + lo, p, dark === tint ? tint : tint, true);
          mk(w * 0.9, 1.2, d * 0.9, base + lo - 0.4, p, "#f6f9ff", false);                         // snow on the ledge
          if (cap) mk(w * 0.84, 1.6, d * 0.84, h - 1.2, p, "#f6f9ff", false);
        } else {
          mk(w, full, d, base, p, tint, true);
          if (cap) mk(w * 1.04, 1.6, d * 1.04, h - 1.2, p, "#f6f9ff", false);
        }
      };
      // the sections the user outlined on the overhead map: [t0, t1, off0, off1, max height]
      const REGIONS: number[][] = [[316, 406, -92, -26, 80], [445, 492, -214, -130, 110], [534, 677, -224, -126, 150], [710, 816, -198, -123, 170], [856, 985, -241, -112, 210], [445, 992, -98, 22, 230], [455, 992, 55, 92, 120]];
      for (const [t0, t1, o0, o1, hmax] of REGIONS) {
        const big = t1 - t0 > 150, mid = Math.exp(-Math.pow(((t0 + t1) / 2 - 820) / 260, 2));
        const lf = low ? 1.1 : 1, nx = Math.max(1, Math.round((t1 - t0) / ((big ? 40 : 32) * lf))), ny = Math.max(1, Math.round((o1 - o0) / ((big ? 34 : 30) * lf)));
        mk(t1 - t0 + 22, 0.5, o1 - o0 + 22, -0.47, at((t0 + t1) / 2, (o0 + o1) / 2), "#aab5c8", false);      // paved city ground under the whole section
        for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
          const cw = (t1 - t0) / nx, ch = (o1 - o0) / ny, w = cw * (0.8 + rnd() * 0.15), d = ch * (0.8 + rnd() * 0.15);
          const edge = Math.min(a, ny - 1 - b), ef = edge === 0 ? 0.42 : edge === 1 ? 0.78 : 1;   // low buildings at the edge, towers in the middle
          let h = Math.min(hmax, 40 + rnd() * 60 + mid * rnd() * (hmax - 80) + (rnd() < 0.12 ? 45 : 0)) * ef;
          h = Math.max(h, 16 + rnd() * 14);
          const tc = t0 + (a + 0.5) * cw, oc = o0 + (b + 0.5) * ch;
          // keep the streets clear
          if (big && Math.abs(tc - 620) < w / 2 + 9 || big && Math.abs(tc - 800) < w / 2 + 9 || big && Math.abs(oc + 38) < d / 2 + 9) continue;
          place(w, h, d, tc, oc, tints[Math.floor(rnd() * tints.length)]);
          if (h > 120 && rnd() < 0.5) { const an = new THREE.BoxGeometry(1.2, 22, 1.2).toNonIndexed(), au = an.getAttribute("uv"); for (let j = 0; j < au.count; j++) au.setXY(j, 0.015, 0.015); an.setAttribute("color", new THREE.BufferAttribute(new Float32Array(au.count * 3).fill(0.35), 3)); an.rotateY(yaw); const p = at(tc, oc); an.translate(p.x, h + 10, p.z); parts.push(an); }
        }
      }
      const merged = mergeGeometries(parts, false)!; parts.forEach((g) => g.dispose());
      const cityMesh = new THREE.Mesh(merged, cityMat); cityMesh.frustumCulled = false; sc.add(cityMesh); disposables.push(merged);
    }

    // trees and lamp posts lining the city streets
    {
      const lines: number[][] = [[300, -110, 1050, -110], [620, -98, 620, 22], [800, -98, 800, 22], [440, -38, 1000, -38], [520, -110, 520, -330], [690, -110, 690, -330], [838, -110, 838, -330], [428, 30, 428, -330], [620, 47, 620, 97], [800, 47, 800, 97]];
      const spots: { x: number; z: number; k: number; lamp: boolean }[] = [];
      let r = 5; const rr = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (const [t0, o0, t1, o1] of lines) {
        const len = Math.hypot(t1 - t0, o1 - o0), ux = (t1 - t0) / len, uo = (o1 - o0) / len;
        for (let d = 14, n = 0; d < len - 8; d += 22, n++) for (const side of [-1, 1]) {
          const t = t0 + ux * d - uo * side * 10, o = o0 + uo * d + ux * side * 10, p = at(t, o);
          spots.push({ x: p.x, z: p.z, k: 0.3 + rr() * 0.12, lamp: n % 2 === 0 && side === 1 });
        }
      }
      const trees = spots.filter((s2) => !s2.lamp), lamps = spots.filter((s2) => s2.lamp);
      const tiers = [0, 1, 2].map((j) => new THREE.InstancedMesh(new THREE.ConeGeometry(5.2 - j * 1.2, 6.5, 8), new THREE.MeshLambertMaterial({ color: "#2f7a4f", flatShading: true }), trees.length));
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.9, 3, 6), new THREE.MeshLambertMaterial({ color: "#5a4030" }), trees.length);
      const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
      trees.forEach((tr, i) => { tiers.forEach((tm, j) => { m4.compose(new THREE.Vector3(tr.x, (6 + j * 3.6) * tr.k, tr.z), q4, new THREE.Vector3(tr.k, tr.k, tr.k)); tm.setMatrixAt(i, m4); }); m4.compose(new THREE.Vector3(tr.x, 1.5 * tr.k, tr.z), q4, new THREE.Vector3(tr.k, tr.k, tr.k)); trunk.setMatrixAt(i, m4); });
      [...tiers, trunk].forEach((o) => { o.frustumCulled = false; sc.add(o); disposables.push(o.geometry, o.material as THREE.Material, o); });
      const lampsA = new THREE.InstancedMesh(lampGeo, lam, Math.max(1, lamps.length)), lampsB = new THREE.InstancedMesh(lampBulb, bas, Math.max(1, lamps.length));
      lamps.forEach((l, i) => { m4.compose(new THREE.Vector3(l.x, 0, l.z), q4, new THREE.Vector3(0.9, 0.9, 0.9)); lampsA.setMatrixAt(i, m4); lampsB.setMatrixAt(i, m4); });
      lampsA.count = lampsB.count = lamps.length; lampsA.frustumCulled = lampsB.frustumCulled = false; sc.add(lampsA, lampsB); disposables.push(lampsA, lampsB);
    }
    // christmas market: booths spread along a part circle that curves around the camera, no tree, no paved floor
    {
      type V = THREE.Vector3;
      const solid: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [], gems: { p: V; c: string; k: number }[] = [];
      const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const cone = (r: number, h: number, x: number, y: number, z: number, c: string, seg = 9) => paint(new THREE.ConeGeometry(r, h, seg).translate(x, y, z), c);
      const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, c: string, seg = 10) => paint(new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z), c);
      const sph = (r: number, x: number, y: number, z: number, c: string) => paint(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z), c);
      const slab = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rx = 0, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
      const ring = (r: number, t: number, x: number, y: number, z: number, c: string) => paint(new THREE.TorusGeometry(r, t, 6, 14).translate(x, y, z), c);
      const wood = "#6b4a33", dark = "#4a3426", snow = "#f6f9ff", goods = ["#d9534f", "#f2c14e", "#4f9d69", "#8b5a3c", "#e9eef7", "#c9732f"];
      const posts = (P: THREE.BufferGeometry[], w: number, h: number, d = 3) => { for (const px of [-w / 2, w / 2]) for (const pz of [-d, d]) P.push(box(0.5, h, 0.5, px, h / 2, pz, dark)); };
      const counter = (P: THREE.BufferGeometry[], w: number, z: number, top = "#e9eef7") => P.push(box(w - 0.4, 3.2, 1.6, 0, 1.6, z, wood), box(w, 0.38, 2.0, 0, 3.39, z, top));
      const wall = (P: THREE.BufferGeometry[], w: number, h: number, z = -3) => P.push(box(w, h, 0.4, 0, h / 2, z, wood));
      const wreath = (P: THREE.BufferGeometry[], x: number, y: number, z: number) => P.push(ring(0.9, 0.28, x, y, z, "#2f7a4f"), box(0.6, 0.5, 0.2, x, y - 0.9, z + 0.1, "#c23b3b"));
      const lantern = (L: THREE.BufferGeometry[], x: number, y: number, z: number) => L.push(box(0.9, 1.3, 0.9, x, y, z, "#ffd88a"));
      type Build = (P: THREE.BufferGeometry[], L: THREE.BufferGeometry[], G: { p: V; c: string; k: number }[], si: number) => V[];
      const builders: Build[] = [
        // 0 hot cocoa: gabled red roof, stovepipe, mugs, hanging sign
        (P, L, G, si) => {
          wall(P, 10, 7.2); counter(P, 10, 2.2); posts(P, 10, 7.2);
          P.push(gable(7.6, 2.4, 11, 0, 7.2, 0, "#b8352f"), gable(4.0, 1.5, 11.2, 0, 8.4, 0, snow), box(10.6, 0.9, 0.3, 0, 6.75, 3.75, "#f4efe6"), cyl(0.5, 0.5, 3.2, 3, 10.6, -1.6, "#2a2a33"), cyl(0.6, 0.6, 0.3, 3, 12.3, -1.6, snow));
          for (let g = 0; g < 7; g++) P.push(cyl(0.45, 0.4, 0.9, -4 + g * 1.3, 4.05, 2.2, g % 2 ? "#f6f9ff" : "#8b5a3c"));
          P.push(box(3, 1.2, 0.25, 0, 5.4, 3.9, "#5a3a26")); L.push(box(2.4, 0.7, 0.2, 0, 5.4, 4.05, "#ffd88a"));
          lantern(L, -4, 5.6, 2.8); lantern(L, 4, 5.6, 2.8);
          return [V3(-5.2, 7.6, 3.3), V3(5.2, 7.6, 3.3), V3(-5.2, 7.6, -3.3), V3(5.2, 7.6, -3.3), V3(0, 11, 0)];
        },
        // 1 ornament stall: striped awning, hanging baubles, wreaths
        (P, L, G, si) => {
          wall(P, 9, 8); counter(P, 9, 2.2);
          for (const px of [-4.5, 4.5]) { P.push(box(0.5, 6.4, 0.5, px, 3.2, 3, dark), box(0.5, 8.2, 0.5, px, 4.1, -3, dark)); }
          for (let i = 0; i < 6; i++) P.push(slab(1.55, 0.3, 7.6, -3.9 + i * 1.56, 7.45, 0, i % 2 ? "#f4efe6" : "#c23b3b", 0.3));
          P.push(box(9.4, 0.3, 0.3, 0, 6.2, 3.5, snow));
          for (let i = 0; i < 8; i++) { const x = -4 + i * 1.15, c = BULB_COLS[(i + si) % BULB_COLS.length]; P.push(cyl(0.04, 0.04, 1.2, x, 5.6, 3.3, "#aaaaaa", 4)); G.push({ p: V3(x, 4.7, 3.3), c, k: 1.5 }); }
          wreath(P, -2.6, 5.6, -2.6); wreath(P, 0, 5.6, -2.6); wreath(P, 2.6, 5.6, -2.6);
          for (let g = 0; g < 5; g++) P.push(sph(0.45, -3.6 + g * 1.8, 4.1, 2.2, goods[(g + si) % goods.length]));
          return [V3(-4.7, 6.3, 3.4), V3(4.7, 6.3, 3.4), V3(-4.7, 8.2, -3.3), V3(4.7, 8.2, -3.3)];
        },
        // 2 toy booth: red flat roof, nutcrackers on the counter, teddies on a shelf
        (P, L, G, si) => {
          wall(P, 10, 7.4); counter(P, 10, 2.2); posts(P, 10, 7.4);
          P.push(box(11, 0.5, 7.4, 0, 7.65, 0, "#c23b3b"), box(10.6, 0.7, 7.0, 0, 8.25, 0, snow), box(10.6, 0.9, 0.3, 0, 6.9, 3.75, "#f4efe6"));
          for (let g = 0; g < 5; g++) { const x = -3.2 + g * 1.6, c = ["#c23b3b", "#2d5f9a", "#2f7d4f", "#c23b3b", "#2d5f9a"][(g + si) % 5]; P.push(box(0.9, 1.8, 0.9, x, 4.4, 2.2, c), sph(0.5, x, 5.6, 2.2, "#f0d2a8"), box(0.8, 0.7, 0.8, x, 6.2, 2.2, "#2a2a33")); }
          P.push(box(9, 0.3, 1.4, 0, 5.2, -2.3, wood)); for (let g = 0; g < 6; g++) P.push(sph(0.55, -3.8 + g * 1.5, 5.9, -2.3, g % 2 ? "#b07a4a" : "#d9b48a"));
          L.push(box(3, 0.8, 0.2, 0, 5.9, 3.95, "#ffd88a")); lantern(L, -4.2, 5.6, 2.8); lantern(L, 4.2, 5.6, 2.8);
          return [V3(-5.5, 7.8, 3.7), V3(5.5, 7.8, 3.7), V3(-5.5, 7.8, -3.7), V3(5.5, 7.8, -3.7)];
        },
        // 3 big hip-roofed gift hall with shelves of presents
        (P, L, G, si) => {
          wall(P, 11, 7.6); counter(P, 11, 2.2); posts(P, 11, 7.6);
          P.push(paint(new THREE.ConeGeometry(8.4, 3.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, 9.4, 0), "#2d5f9a"), paint(new THREE.ConeGeometry(4.4, 2.1, 4).rotateY(Math.PI / 4).scale(1, 1, 0.72).translate(0, 10.9, 0), snow));
          for (let g = 0; g < 6; g++) { const w = 1.1 + (g % 2) * 0.4, x = -4.2 + g * 1.7; P.push(box(w, w, w, x, 3.6 + w / 2, 2.2, goods[(g + si) % goods.length]), box(w + 0.1, 0.18, 0.25, x, 3.6 + w * 0.5, 2.2, "#f2c14e"), box(0.8, 0.8, 0.8, x, 3.6 + w + 0.42, 2.2, goods[(g + si + 3) % goods.length])); }
          P.push(box(10.4, 0.3, 1.2, 0, 5.73, -2.4, wood));
          for (let g = 0; g < 5; g++) P.push(box(1.2, 1.2, 1.2, -4 + g * 2, 6.5, -2.4, goods[(g + si + 1) % goods.length]));
          wreath(P, 0, 5.6, 3.5); lantern(L, -4.6, 5.6, 2.8); lantern(L, 4.6, 5.6, 2.8);
          return [V3(-5.7, 7.6, 3.3), V3(5.7, 7.6, 3.3), V3(-5.7, 7.6, -3.3), V3(5.7, 7.6, -3.3), V3(0, 11.2, 0)];
        },
        // 4 sausage grill booth: green gabled roof, stovepipe, glowing grill, buns
        (P, L, G, si) => {
          wall(P, 10, 7); counter(P, 10, 2.2); posts(P, 10, 7);
          P.push(gable(7.6, 2.4, 11, 0, 7, 0, "#2f6f4f"), gable(4.0, 1.5, 11.2, 0, 8.2, 0, snow), box(10.6, 0.9, 0.3, 0, 6.6, 3.75, "#f4efe6"), cyl(0.5, 0.5, 3.2, -3, 10.4, -1.6, "#2a2a33"), cyl(0.6, 0.6, 0.3, -3, 12.1, -1.6, snow));
          P.push(box(3.2, 1.0, 1.7, -2, 4.1, 2.2, "#2a2a33")); L.push(box(2.8, 0.15, 1.3, -2, 4.65, 2.2, "#ff7a2a"));
          for (let g = 0; g < 4; g++) P.push(slab(1.8, 0.28, 0.28, -2.6 + (g % 2) * 1.2, 4.85, 1.8 + (g >> 1) * 0.7, "#a0522d"));
          for (let g = 0; g < 4; g++) P.push(box(1.2, 0.5, 0.8, 1.6 + (g % 2) * 1.4, 3.85 + (g >> 1) * 0.53, 2.2, "#d9b48a"));
          P.push(box(2.6, 1.6, 0.2, 3.4, 5.6, -2.6, "#23262f")); L.push(box(2.0, 0.2, 0.15, 3.4, 5.9, -2.45, "#f6f9ff"));
          lantern(L, -4.2, 5.4, 2.8); lantern(L, 4.2, 5.4, 2.8);
          return [V3(-5.2, 7.2, 3.3), V3(5.2, 7.2, 3.3), V3(-5.2, 7.2, -3.3), V3(5.2, 7.2, -3.3), V3(0, 10.8, 0)];
        },
        // 5 scarf and hat booth: blue striped awning, scarves hanging down, hats on the counter
        (P, L, G, si) => {
          wall(P, 9, 8); counter(P, 9, 2.2);
          for (const px of [-4.5, 4.5]) { P.push(box(0.5, 6.4, 0.5, px, 3.2, 3, dark), box(0.5, 8.2, 0.5, px, 4.1, -3, dark)); }
          for (let i = 0; i < 6; i++) P.push(slab(1.55, 0.3, 7.6, -3.9 + i * 1.56, 7.45, 0, i % 2 ? "#f4efe6" : "#2d5f9a", 0.3));
          P.push(box(9.4, 0.3, 0.3, 0, 6.2, 3.5, snow));
          for (let i = 0; i < 8; i++) P.push(box(0.7, 2.6 + (i % 3) * 0.5, 0.12, -4 + i * 1.15, 4.7 - (i % 3) * 0.25, 3.3, [ "#c23b3b", "#2f7d4f", "#f4efe6", "#f2c14e"][(i + si) % 4]));
          for (let g = 0; g < 5; g++) P.push(sph(0.6, -3.6 + g * 1.8, 4.2, 2.2, goods[(g + si) % goods.length]));
          P.push(box(9, 0.3, 1.2, 0, 5.78, -2.4, wood));
          for (let g = 0; g < 4; g++) P.push(box(1.4, 0.9, 1.0, -3 + g * 2, 6.4, -2.4, goods[(g + si + 2) % goods.length]));
          return [V3(-4.7, 6.3, 3.4), V3(4.7, 6.3, 3.4), V3(-4.7, 8.2, -3.3), V3(4.7, 8.2, -3.3)];
        },
        // 6 candy house: pink icing roof, candy-cane posts, jars of sweets
        (P, L, G, si) => {
          wall(P, 9, 6.8); counter(P, 9, 2.2, "#f9d9e3"); P.push(box(8.8, 4.4, 0.46, 0, 5.0, -3, "#f4e4d4"));
          for (const px of [-4.4, 4.4]) for (let j = 0; j < 4; j++) P.push(cyl(0.3, 0.3, 1.6, px, 0.8 + j * 1.6, 3, j % 2 ? "#f4efe6" : "#d63a4d", 8));
          for (const px of [-4.4, 4.4]) P.push(box(0.5, 6.4, 0.5, px, 3.2, -3, dark));
          P.push(gable(7.4, 2.6, 10.6, 0, 6.5, 0, "#e98fab"), gable(4.6, 1.4, 10.8, 0, 7.8, 0, "#fdf4f6"));
          for (let i = 0; i < 6; i++) P.push(sph(0.5, -4.4 + i * 1.76, 6.65, 3.5, goods[(i + si) % goods.length]));
          for (let i = 0; i < 6; i++) P.push(cyl(0.55, 0.55, 1.3, -3.25 + i * 1.3, 4.25, 2.2, "#f9e4a8", 8), sph(0.42, -3.25 + i * 1.3, 5.1, 2.2, goods[(i + si + 2) % goods.length]));
          L.push(box(3, 1.0, 0.2, 0, 5.2, -2.7, "#ffd88a"));
          return [V3(-4.4, 6.6, 3.2), V3(4.4, 6.6, 3.2), V3(-4.4, 6.6, -3.2), V3(4.4, 6.6, -3.2), V3(0, 9.6, 0)];
        },
        // 7 mulled wine: low dark roof with snow, steaming cauldron, barrels and a garland
        (P, L, G, si) => {
          wall(P, 10, 6.6); counter(P, 10, 2.2); posts(P, 10, 6.6);
          P.push(box(11, 0.5, 7.4, 0, 6.9, 0, "#3b3b4a"), box(10.6, 0.7, 7.0, 0, 7.5, 0, snow), box(10.4, 0.5, 0.5, 0, 6.3, 3.7, "#2f7a4f"));
          for (let i = 0; i < 9; i++) G.push({ p: V3(-4.8 + i * 1.2, 6.0, 3.95), c: i % 2 ? "#d63a4d" : "#ffd24a", k: 1.1 });
          P.push(cyl(1.2, 1.0, 2.0, -1.6, 4.6, 2.2, "#2a2a33", 12)); L.push(cyl(1.05, 1.05, 0.15, -1.6, 5.65, 2.2, "#ff7a2a", 12));
          for (let g = 0; g < 5; g++) P.push(cyl(0.34, 0.3, 0.8, 1.2 + g * 0.75, 4.0, 2.2, "#f6f9ff"));
          for (const [bx, by] of [[0.6, 1.1], [3.0, 1.1], [1.8, 3.3]] as number[][]) P.push(cyl(1.1, 1.1, 2.1, -6.3, by, bx, "#7d5233"), cyl(1.15, 1.15, 0.2, -6.3, by + 0.6, bx, "#3a3a44"));
          lantern(L, -4.2, 5.4, 3.0); lantern(L, 4.2, 5.4, 3.0);
          return [V3(-5.5, 7.4, 3.7), V3(5.5, 7.4, 3.7), V3(-5.5, 7.4, -3.7), V3(5.5, 7.4, -3.7)];
        },
      ];
      // layout drawn by the user (street coordinates t along the road, off across it): one perfect arc round the camera
      // and eight parallel rows running out from the road. Booths in the arc face its middle; booths in the rows face the camera.
      const MT = 150, MO = 78;   // market group origin
      const spots: [number, number, number, number, number][] = [];   // local x, local z, turn, booth kind, scale
      {
        const SH = 12, ACX = 12.9, ACO = 47.8 + SH, AR = 56.9, rows: [number, number, number][] = [[82, 58.5, 105.4], [99.4, 58.2, 107.2], [121, 63, 151.3], [141.7, 62.4, 140], [165, 66, 154.6], [184.4, 65.1, 163], [214, 65.1, 141.5], [240.2, 59.4, 134.7]];
        const KIND = [0, 5, 2, 7, 4, 1, 6, 3]; let n = 0; const sc2 = (k: number) => 0.92 + ((k * 37) % 7) * 0.03;
        const nArc = 5;
        for (let i = 0; i < nArc; i++) {
          const th = (6 + (70 * i) / (nArc - 1)) * (Math.PI / 180), t = ACX + AR * Math.cos(th), o = 47.8 + SH + AR * Math.sin(th), lx = t - MT, lz = o - MO;
          spots.push([lx, lz, Math.atan2(ACX - MT - lx, ACO - MO - lz), KIND[(n + Math.floor(n / 8) * 3) % 8], sc2(n)]); n++;
        }
        rows.forEach(([t, o0, o1], r) => {
          const cnt = Math.max(3, Math.round((o1 - o0) / 15) + 1);
          for (let i = 0; i < cnt; i++) {
            if (low && (i + r) % 2) continue;
            const o = SH + o0 + ((o1 - o0) * i) / (cnt - 1);
            spots.push([t - MT, o - MO, -Math.PI / 2 + (((n * 13) % 5) - 2) * 0.05, KIND[(n + Math.floor(n / 8) * 3) % 8], sc2(n)]); n++;
          }
        });
      }
      const fps: [number, number, number][] = [];   // real footprint of every booth in its own units (half-width, back, front): awnings, signs and posts included
      const xfs: THREE.Matrix4[] = [], anch: V[][] = [], xf = new THREE.Matrix4(), qq = new THREE.Quaternion(), upY = V3(0, 1, 0);
      spots.forEach(([sx, sz, rot, kind, sk], si) => {
        const P: THREE.BufferGeometry[] = [], L: THREE.BufferGeometry[] = [], G: { p: V; c: string; k: number }[] = [];
        builders[kind](P, L, G, si);
        const pxs = si % 2 ? 6.3 : -6.3; P.push(cyl(0.2, 0.26, 15.2, pxs, 7.6, 3.6, "#5a4030", 6)); L.push(sph(0.55, pxs, 15.6, 3.6, "#ffd88a"));
        const an = [V3(pxs, 15.3, 3.6)];
        { let hx = 0, zb = 1e9, zf = -1e9; for (const g of [...P, ...L]) { const a = g.getAttribute("position"); for (let i = 0; i < a.count; i++) { hx = Math.max(hx, Math.abs(a.getX(i))); zb = Math.min(zb, a.getZ(i)); zf = Math.max(zf, a.getZ(i)); } } fps.push([hx, zb, zf]); }
        xf.compose(V3(sx, 0, sz), qq.setFromAxisAngle(upY, rot), V3(sk, sk, sk)); xfs.push(xf.clone());
        P.forEach((g) => { g.applyMatrix4(xf); solid.push(g); }); L.forEach((g) => { g.applyMatrix4(xf); lit.push(g); });
        G.forEach((g) => { g.p.applyMatrix4(xf); gems.push(g); }); anch.push(an.map((v) => v.clone().applyMatrix4(xf)));
      });
      // where shopkeepers stand (behind the counter) and where shoppers browse (in front of it, facing it)
      {
        const toW = (lx: number, lz: number) => at(MT + lx, MO + lz);
        spots.forEach(([sx, sz, rot, , sk], si) => {
          const side = si % 2 ? 1 : -1, sd = side * 2.9 * sk, v = toW(sx + Math.sin(rot) * 0.5 * sk + Math.cos(rot) * sd, sz + Math.cos(rot) * 0.5 * sk - Math.sin(rot) * sd), dist = Math.max(6.6 * sk, fps[si][2] * sk + WR + 0.45), c = toW(sx + Math.sin(rot) * dist, sz + Math.cos(rot) * dist), face = yaw + rot, tc = MT + sx;
          vendorSpots.push({ x: v.x, z: v.z, face, sk, si, side });
          const bc = toW(sx, sz); stallBoxes.push({ x: bc.x, z: bc.z, c: Math.cos(face), s: Math.sin(face), hx: fps[si][0] * sk, z0: fps[si][1] * sk, z1: fps[si][2] * sk });
          const arc = si < 5, rowOk = si >= 5 && tc > 95 && tc < 146 && MO + sz < 135;
          if (arc || rowOk) shopSpots.push({ x: c.x, z: c.z, face: face + Math.PI, si, via: arc ? undefined : at(tc + Math.sin(rot) * dist, 52.5) });
        });
      }
      let rs = 11; const rr = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
      // thin string lights between neighbouring booths
      {
        const tmpV = V3(0, 0, 0), done = new Set<string>();
        const strands: [V, V, number][] = [], rp = (arr: V[]) => arr[Math.floor(rr() * arr.length)];
        for (let i = 0; i < anch.length; i++) {
          const order = anch.map((_, j) => j).filter((j) => j !== i).sort((p, q) => Math.hypot(spots[p][0] - spots[i][0], spots[p][1] - spots[i][1]) - Math.hypot(spots[q][0] - spots[i][0], spots[q][1] - spots[i][1]));
          for (let n = 0; n < 2; n++) { const j = order[n]; if (j === undefined) continue; const key = Math.min(i, j) + "-" + Math.max(i, j); if (done.has(key)) continue; done.add(key); if (Math.hypot(spots[j][0] - spots[i][0], spots[j][1] - spots[i][1]) < 26) strands.push([rp(anch[i]), rp(anch[j]), 1.2 + rr() * 2.2]); }
        }
        let nb2 = 0;
        strands.forEach(([p0, p1, sag]) => { const L2 = p0.distanceTo(p1), n = Math.max(3, Math.floor(L2 / 1.7)); for (let q = 1; q < n; q++) { const u = q / n; tmpV.lerpVectors(p0, p1, u); tmpV.y -= Math.sin(u * Math.PI) * sag; gems.push({ p: tmpV.clone(), c: BULB_COLS[(nb2++ + Math.floor(rr() * 3)) % BULB_COLS.length], k: 0.55 }); } });
      }
      // dirt on the right-hand side of the road, fading softly into snow toward the road edge, the forest and the distant skyscrapers
      {
        const cvs = document.createElement("canvas"); cvs.width = cvs.height = 256; const g = cvs.getContext("2d")!;
        g.fillStyle = "#86613f"; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 2600; i++) { const x = rr() * 256, y = rr() * 256, v = rr(); g.fillStyle = v < 0.4 ? "rgba(66,44,27,0.34)" : v < 0.85 ? "rgba(160,121,82,0.34)" : "rgba(235,240,250,0.22)"; g.fillRect(x, y, 2 + rr() * 6, 2 + rr() * 4); }
        const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
        const T0 = -120, T1 = 480, O0 = 47, O1 = 260, DW = T1 - T0, DO = O1 - O0; tex.repeat.set(DW / 36, DO / 36);
        const ac = document.createElement("canvas"); ac.width = 300; ac.height = 107; const ag = ac.getContext("2d")!, img = ag.createImageData(300, 107);
        const sm = (a0: number, a1: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a0) / (a1 - a0))); return k * k * (3 - 2 * k); };
        for (let y = 0; y < 107; y++) for (let x = 0; x < 300; x++) {
          const t = T0 + (x / 299) * DW, o = O0 + (y / 106) * DO;
          const v = sm(48, 62, o) * (1 - sm(150, 235, o)) * sm(-110, 0, t) * (1 - sm(250, 420, t));
          const k = (y * 300 + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(255 * v); img.data[k + 3] = 255;
        }
        ag.putImageData(img, 0, 0);
        const atex = new THREE.CanvasTexture(ac); atex.colorSpace = THREE.NoColorSpace; atex.minFilter = THREE.LinearFilter;
        const dmat = new THREE.MeshLambertMaterial({ map: tex, alphaMap: atex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const dm = new THREE.Mesh(new THREE.PlaneGeometry(DW, DO).rotateX(-Math.PI / 2), dmat);
        const dg = new THREE.Group(); dg.position.copy(at(T0 + DW / 2, O0 + DO / 2)); dg.position.y = 0.025; dg.rotation.y = yaw; dg.add(dm); sc.add(dg);
        disposables.push(dm.geometry, dmat, tex, atex);
      }
      const mg = new THREE.Group(); mg.userData.market = true; mg.position.copy(at(150, 78)); mg.rotation.y = yaw; sc.add(mg);
      const sm = new THREE.Mesh(mergeGeometries(solid)!, lam), lm = new THREE.Mesh(mergeGeometries(lit)!, bas);
      sm.frustumCulled = lm.frustumCulled = false; mg.add(sm, lm); disposables.push(sm.geometry, lm.geometry);
      const gm = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), gems.length), gmM = new THREE.Matrix4();
      gems.forEach((g, i) => { gmM.compose(g.p, new THREE.Quaternion(), new THREE.Vector3(g.k, g.k, g.k)); gm.setMatrixAt(i, gmM); gm.setColorAt(i, new THREE.Color(g.c)); });
      gm.frustumCulled = false; mg.add(gm); disposables.push(gm.material as THREE.Material, gm);
    }
    // mountains behind the houses
    for (let i = 0; i < 9; i++) { const h = 150 + ((i * 37) % 5) * 22, m = mountain(130 + (i % 3) * 25, h, i * 1.7); const p = at(-120 + i * 105, -420 - (i % 3) * 80); m.position.set(p.x, h / 2 - 2, p.z); sc.add(m); disposables.push(m.geometry, m.material as THREE.Material); }
    for (let i = 0; i < 7; i++) { const h = 85 + ((i * 53) % 4) * 18, m = mountain(95, h, i * 2.3 + 5); const p = at(-60 + i * 130, -300); m.position.set(p.x, h / 2 - 2, p.z); sc.add(m); disposables.push(m.geometry, m.material as THREE.Material); }
    // stars for the night
    const sp: number[] = [];
    for (let i = 0; i < 400; i++) { const az = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 2.2, el = 0.05 + Math.abs(Math.sin(i * 78.233) * 4375.5 % 1) * 0.55, r = 6000; sp.push(Math.sin(az) * Math.cos(el) * r + 0, Math.sin(el) * r, -Math.cos(az) * Math.cos(el) * r); }
    const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const stars = new THREE.Points(starGeo, starMat); stars.frustumCulled = false; sc.add(stars); disposables.push(starGeo, starMat);

    // ---------------- Wobblys
    const slots = makeSlots();
    const groupBlocked: boolean[] = GROUPS.map(() => false);             // a chatting spot is closed while a little scene (a delivery, a snowball fight ...) is happening nearby: nobody stands about in its way
    const count = low ? 6 : 9;
    const crowd: Walker[] = [];
    const folk: Actor[] = [];                                            // the Wobblys of whatever little scene is on (see scenes.ts): the crowd steps round them
    const takenSlot = new Set<number>();
    const freeSlot = (g?: number) => { const c = slots.map((_, i) => i).filter((i) => !takenSlot.has(i) && !groupBlocked[slots[i].group] && (g === undefined || slots[i].group === g)); return c.length ? c[0] : -1; };
    const rng = (a: number, b: number) => a + Math.random() * (b - a);
    const nReg = low ? 3 : 5;
    for (let i = 0; i < count + nReg; i++) {
      const wk = new Walker(i); wk.regular = i >= count; wk.commuter = !wk.regular && i % 2 === 0;
      const s = wk.regular ? -1 : freeSlot(Math.floor(i / 2) % GROUPS.length); wk.slot = s; if (s >= 0) takenSlot.add(s);
      if (s >= 0) { wk.x = slots[s].x; wk.z = slots[s].z; wk.heading = wk.wantHeading = slots[s].face; }
      wk.until = 3 + i * 1.6; wk.lookNext = 6 + i * 1.3; wk.gestNext = 4 + i * 0.8;
      wk.w.root.position.set(wk.x, 0, wk.z); sc.add(wk.w.root); crowd.push(wk);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(1.9, 20), new THREE.MeshBasicMaterial({ color: "#3a4666", transparent: true, opacity: 0.3 })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.12; wk.w.root.add(sh);
      disposables.push(sh.geometry, sh.material as THREE.Material);
      wk.w.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m !== sh) { disposables.push(m.geometry); const mm = m.material; (Array.isArray(mm) ? mm : [mm]).forEach((x) => disposables.push(x)); } });
    }
    const baseBodyY = crowd[0].w.body.position.y;
    const moving = () => crowd.filter((k) => !k.regular && (k.mode === "walk" || k.mode === "turn" || k.mode === "go")).length;   // the market regulars stroll all day, so they must not use up the allowance that lets the others leave their chat
    const MAX_MOVING = 5;
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const WALK = 5.6 * CALM;   // world units per second — a slow stroll

    // ---------------- traffic: detailed cars that drive both ways past the crosswalk and give way to anybody on it
    const carYaw = Math.atan2(-dir.z, dir.x), T_MIN = -90, T_MAX = 330;
    interface Fx { heads: THREE.Sprite[]; tails: THREE.Sprite[]; pool: THREE.Mesh }
    type Veh = Vehicle;
    const codeHalt = { on: false, t: 0, noCross: false };
    const vehs: Veh[] = [], carFx = new Map<Car, Fx>(), pool: Car[] = [];
    const bank = new DriverBank(), paintOf = new Map<Car, string>(); disposables.push({ dispose: () => bank.dispose() } as unknown as THREE.Material);
    /** a car going out on the road gets a different driver and a different paint colour from the ones on the road now (and from its own last time) */
    const dress = (m: Car) => {
      const inUse = new Set([...vehs.filter((o) => o.m !== m).map((o) => paintOf.get(o.m)), paintOf.get(m)]);
      const opts = CAR_COLOURS.filter((h) => !inUse.has(h)), hex = opts[Math.floor(Math.random() * opts.length)] ?? CAR_COLOURS[0];
      if (m.recolor) { paintOf.set(m, hex); m.recolor(hex); }
      bank.swap(m);
    };
    /** every car on the road gets soft head- and tail-light glows and a pool of light on the road ahead (they only show at dusk and after dark) */
    const addFx = (m: Car) => {
      const mk = (c: number, size: number, p: THREE.Vector3) => { const mat = new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const sp = new THREE.Sprite(mat); sp.position.copy(p); sp.scale.set(size, size, 1); m.g.add(sp); disposables.push(mat); return sp; };
      const heads = m.heads.map((p) => mk(0xfff0c0, 6.5, p)), tails = m.tails.map((p) => mk(0xff3030, 3.8, p));
      const pmat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffeab8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), pgeo = new THREE.PlaneGeometry(30, 15).rotateX(-Math.PI / 2);
      const poolM = new THREE.Mesh(pgeo, pmat); poolM.position.set(m.L / 2 + 12, 0.1, 0); m.g.add(poolM); disposables.push(pmat, pgeo);
      carFx.set(m, { heads, tails, pool: poolM }); m.g.visible = false; sc.add(m.g);
    };
    {
      for (let k = 0; k < CAR_KINDS; k++) {       // every model is built once; the traffic picks from this pool and swaps cars as they come round again
        const m = buildCar(k); disposables.push({ dispose: m.dispose } as unknown as THREE.Material); addFx(m); pool.push(m);
      }
      const n = low ? 3 : 4, order = [2, 5, 6, 0, 4, 1, 3];
      for (let i = 0; i < n; i++) {
        const dn: 1 | -1 = i % 2 ? -1 : 1, m = pool[order[i]]; m.g.visible = true; dress(m);
        vehs.push({ m, t: T_MIN + (T_MAX - T_MIN) * ((Math.floor(i / 2) + 0.35 + (i % 2) * 0.1) / Math.ceil(n / 2)), v: 0, vPrev: 0, dirn: dn, lane: dn > 0 ? LANE_NEAR : LANE_FAR, vMax: 20 + (i % 3) * 3, ph: i * 1.7 });
      }
    }
    const swapCar = (c: Veh) => {                 // a car that has driven off comes back as a different model
      const free = pool.filter((m) => !vehs.some((o) => o.m === m) && !(m === pool[4] && (scenes.active() === "delivery" || scenes.pending() === "delivery")) && !(m === pool[5] && (scenes.active() === "pizza" || scenes.pending() === "pizza"))); if (!free.length) return;   // (the big white pickup stays off the road while the delivery truck, and the van while the pizza van, which are the same models, are out)
      c.m.g.visible = false; c.m = free[Math.floor(Math.random() * free.length)]; dress(c.m); c.m.g.visible = true;
    };
    const roadClear = () => vehs.every((c) => { if (c.park?.state === "parked") return true; const d = (CT - c.t) * c.dirn; if (c.v < 0.3 && Math.abs(d) > 11) return true; return !(d > -16 && d < 80); });   // (a car that is standing still in a queue, well away from the zebra, is no danger either: otherwise people wait at the kerb for as long as the queue lasts)   // a truck that is parked, and staying put, is no danger to anyone crossing
    const tickCars = (dt: number, time: number) => {
      const pedOn = crowd.some((k) => k.cross), nk = Math.min(1, Math.max(curEnv.night, curEnv.dusk * 0.7) * 1.3);
      for (const c of vehs) {
        let target = c.vMax;
        for (const o of vehs) { if (o === c || o.dirn !== c.dirn) continue; const gap = (o.t - c.t) * c.dirn - (o.m.L + c.m.L) / 2; if (gap > -2 && gap < 36) target = Math.min(target, Math.max(0, (gap - 9) * 1.3)); }
        if (codeHalt.on) { const dS = (codeHalt.t - (c.dirn < 0 ? 32 : 20) * c.dirn - c.t) * c.dirn - c.m.L / 2; if (dS > -3) target = Math.min(target, Math.max(0, dS - 1.5) * 1.6); }
        if (pedOn) { const dStop = (CT - c.t) * c.dirn - c.m.L / 2 - 6; if (dStop > -3 && dStop < 55) target = Math.min(target, Math.max(0, dStop - 1.5) * 1.1); }
        if (c.park) {                                                   // a delivery truck eases to its stopping place and waits there until it is sent off
          const rem = (c.park.t - c.t) * c.dirn;
          if (c.park.state === "go") target = Math.min(target, rem < 0.1 ? 0 : Math.sqrt(2 * 4.2 * Math.max(0, rem - 0.15)));
          else if (c.park.state === "parked") target = 0;
        }
        if (codeHalt.on) { c.v += Math.max(-40 * dt, Math.min(6 * dt, target - c.v)); c.acc = 0; }
        else {   // the pedals come on gradually: the pull (or the braking) builds up and eases off again, so nothing starts or stops with a jerk
          const want = Math.max(-18, Math.min(5.5, (target - c.v) * 3)), a0 = c.acc ?? 0, jerk = want < a0 ? 45 : 12;
          c.acc = a0 + Math.max(-jerk * dt, Math.min(jerk * dt, want - a0)); c.v = Math.max(0, c.v + c.acc * dt);
        }
        if (c.v < 0.05 && target === 0) { c.v = 0; c.acc = 0; }
        c.t += c.dirn * c.v * dt;
        if (c.park?.state === "go" && (c.park.t - c.t) * c.dirn < 0.3 && c.v < 1.2) { c.t = c.park.t; c.v = 0; c.park.state = "parked"; }
        if (c.once && ((c.dirn > 0 && c.t > T_MAX + 30) || (c.dirn < 0 && c.t < T_MIN))) { c.dead = true; continue; }   // a one-off vehicle is taken off the road at the far end
        if ((c.dirn > 0 && c.t > T_MAX) || (c.dirn < 0 && c.t < T_MIN)) { swapCar(c); c.t = c.dirn > 0 ? T_MIN - Math.random() * 25 : T_MAX + Math.random() * 25; c.vMax = 20 + Math.random() * 7; c.v = c.vMax * 0.8; }
        const p = at(c.t, c.lane), g = c.m.g; g.position.set(p.x, 0.06, p.z); g.rotation.y = carYaw + (c.dirn < 0 ? Math.PI : 0);
        for (const w of c.m.wheels) w.rotation.z -= (c.v * dt) / c.m.R;
        const acc = dt > 0 ? (c.v - c.vPrev) / dt : 0; c.vPrev = c.v;
        const b = c.m.body;
        {   // the body rides on springs: it dips its nose when the brakes bite, squats when the engine pulls, and rocks a little before it settles
          const tgt = Math.max(-0.06, Math.min(0.04, acc * 0.005)), n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; let pz = c.pitch ?? 0, pv = c.pitchV ?? 0;
          for (let i = 0; i < n; i++) { pv += (100 * (tgt - pz) - 2 * 0.42 * 10 * pv) * h; pz += pv * h; }
          c.pitch = pz; c.pitchV = pv; b.rotation.z = pz;
          b.position.y = (c.m.lift ?? 0) + Math.sin(time * 11 + c.ph) * 0.03 * Math.min(1, c.v / 10);
        }
        const braking = acc < -2 ? 0.45 : 0;
        const fx = carFx.get(c.m)!; for (const h of fx.heads) (h.material as THREE.SpriteMaterial).opacity = nk * 0.95; for (const tl of fx.tails) (tl.material as THREE.SpriteMaterial).opacity = 0.22 + nk * 0.45 + braking;
        (fx.pool.material as THREE.MeshBasicMaterial).opacity = nk * 0.5;
      }
      for (let i = vehs.length - 1; i >= 0; i--) if (vehs[i].dead) { vehs[i].m.g.visible = false; vehs.splice(i, 1); }
    };

    // ---------------- the market: shopkeepers behind the counters, shoppers at the stalls
    interface Vend { w: Wobbly3D; seed: number; cust: Walker | null; serve: number; si: number; side: number }
    const vends: Vend[] = [], vendBy = new Map<number, Vend>();
    {
      const order = vendorSpots.map((_, i) => i), cap = low ? 5 : 12;
      order.slice(0, cap).forEach((si, n) => {
        const vs = vendorSpots[si], w = new Wobbly3D(WINTER[(n * 3 + 2) % WINTER.length]); w.root.scale.setScalar(WSC * vs.sk);
        w.root.position.set(vs.x, 0, vs.z); w.root.rotation.y = vs.face; sc.add(w.root);
        w.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { disposables.push(m.geometry); const mm = m.material; (Array.isArray(mm) ? mm : [mm]).forEach((x) => disposables.push(x)); } });
        const v: Vend = { w, seed: n * 2.3 + 0.7, cust: null, serve: 0, si, side: vs.side }; vends.push(v); vendBy.set(si, v);
      });
    }
    const tickVend = (v: Vend, dt: number, t: number) => {
      const w = v.w; v.serve += ((v.cust ? 1 : 0) - v.serve) * Math.min(1, dt * 3); const sv = v.serve, s0 = v.seed;
      w.stand(t + s0, -0.18);
      const tidy = Math.sin(t * 1.7 + s0) * 0.5 + 0.5, tidy2 = Math.sin(t * 2.2 + s0 * 2) * 0.5 + 0.5;
      w.arms[0].rotation.x = (-0.5 - tidy * 0.55) * (1 - sv * 0.5); w.arms[0].rotation.z = -0.18 + Math.sin(t * 1.1 + s0) * 0.08;
      w.arms[1].rotation.x = -0.45 - tidy2 * 0.5 - sv * (0.55 + Math.sin(t * 2.4 + s0) * 0.18); w.arms[1].rotation.z = 0.18;
      w.head.rotation.y = (1 - sv) * Math.sin(t * 0.42 + s0 * 3) * 0.65 + sv * (-v.side * 0.45 + Math.sin(t * 1.3 + s0) * 0.12); w.head.rotation.x = 0.06 + sv * 0.12 + Math.sin(t * 0.9 + s0) * 0.04;
      w.body.position.y = baseBodyY + (Math.sin(t * 1.5 + s0) * 0.5 + 0.5) * 0.1; w.body.rotation.z = Math.sin(t * 0.8 + s0) * 0.02;
      w.legs[0].rotation.x = 0; w.legs[1].rotation.x = 0;
      w.finish(dt);
    };
    const spotTaken = new Set<number>();
    const pickSpot = (avoid = -1) => { const c = shopSpots.map((_, i) => i).filter((i) => !spotTaken.has(i) && i !== avoid); return c.length ? c[Math.floor(Math.random() * c.length)] : -1; };
    const P2 = (v: THREE.Vector3, extra: Partial<RP> = {}): RP => ({ x: v.x, z: v.z, ...extra });
    const WP = { out0: at(CT - 1.7, SW1 - 3.2), out1: at(CT - 1.7, RW0 + 1.6), back0: at(CT + 1.7, RW0 + 2.4), back1: at(CT + 1.7, SW1 - 2.8) };   // waiting spots are well back from the kerb
    const toSpot = (i: number, dur: number): RP[] => { const sp = shopSpots[i]; spotTaken.add(i); return [...(sp.via ? [P2(sp.via)] : []), { x: sp.x, z: sp.z, browse: dur, face: sp.face, spot: i }]; };
    const fromSpot = (i: number): RP[] => { const sp = shopSpots[i]; return sp.via ? [P2(sp.via)] : []; };
    const startTrip = (k: Walker) => {
      const a = pickSpot(); if (a < 0) return false;
      const r: RP[] = [P2(WP.out0, { wait: true, face: yaw }), P2(WP.out1, { uncross: true }), ...toSpot(a, 9 + Math.random() * 7)];
      let last = a;
      if (Math.random() < 0.55) { const b = pickSpot(a); if (b >= 0) { r.push(...fromSpot(a), ...toSpot(b, 8 + Math.random() * 6)); last = b; } }
      const rs = freeSlot(); if (rs < 0) { spotTaken.delete(a); return false; }
      takenSlot.delete(k.slot); takenSlot.add(rs); k.retSlot = rs; k.slot = rs;
      r.push(...fromSpot(last), P2(WP.back0, { wait: true, face: yaw + Math.PI }), P2(WP.back1, { uncross: true }), { x: slots[rs].x, z: slots[rs].z, face: slots[rs].face });
      k.route = r; k.mode = "go"; k.clock = 0; return true;
    };
    const planNext = (k: Walker) => {
      const b = pickSpot(k.curSpot); if (b < 0) { k.mode = "browse"; k.browseT = 2; k.browseFace = k.heading; return; }
      k.route = [...(k.curSpot >= 0 ? fromSpot(k.curSpot) : []), ...toSpot(b, 9 + Math.random() * 9)]; k.mode = "go";
    };
    const finishRoute = (k: Walker) => {
      if (k.retSlot >= 0) { k.slot = k.retSlot; k.retSlot = -1; k.mode = "idle"; k.clock = 0; k.until = rng(7, 17) / CALM; k.trips++; k.wantHeading = slots[k.slot].face; k.wave = 1; k.cross = false; }
      else if (k.regular) planNext(k);
      else { k.mode = "idle"; k.clock = 0; k.until = 6; }
    };
    // ---------------- finding a way round the market: a straight line is fine until a stall row is in the way, then plan a route round it
    const NC = 1;
    const nav = (() => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      const ext = (x: number, z: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
      for (const b of stallBoxes) ext(b.x, b.z); for (const o of poles) ext(o.x, o.z); for (const q of shopSpots) ext(q.x, q.z); for (const q of slots) ext(q.x, q.z);
      x0 -= 40; z0 -= 40; x1 += 40; z1 += 40;
      const W = Math.ceil((x1 - x0) / NC), Hh = Math.ceil((z1 - z0) / NC), caches = new Map<number, Uint8Array>();
      const gA = new Float32Array(W * Hh), stA = new Uint32Array(W * Hh), cmA = new Int32Array(W * Hh), clA = new Uint32Array(W * Hh); let gen = 0;
      const blockedAt = (r: number, px: number, pz: number) => {
        for (const o of poles) { if (Math.abs(px - o.x) > 5 || Math.abs(pz - o.z) > 5) continue; if (Math.hypot(px - o.x, pz - o.z) < o.r + r) return true; }
        for (const b of stallBoxes) { const dx = px - b.x, dz = pz - b.z; if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue; const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hx + r && lz > b.z0 - r && lz < b.z1 + r) return true; }
        const t = (px - X0) * dir.x + (pz - Z0) * dir.z, off = (px - X0) * nrm.x + (pz - Z0) * nrm.z;
        return off > SW1 - 3.0 && off < RW0 + 2.5 && Math.abs(t - CT) > 3.2;                       // the road is only for the crosswalk
      };
      const plan = (ax: number, az: number, bx: number, bz: number, r: number): { x: number; z: number }[] | null => {
        let cache = caches.get(r); if (!cache) { cache = new Uint8Array(W * Hh); caches.set(r, cache); }
        const blk = (cx: number, cz: number) => { if (cx < 0 || cz < 0 || cx >= W || cz >= Hh) return true; const i = cz * W + cx; let v = cache![i]; if (!v) { v = blockedAt(r, x0 + (cx + 0.5) * NC, z0 + (cz + 0.5) * NC) ? 2 : 1; cache![i] = v; } return v === 2; };
        const clear = (p: number, q: number, u: number, v: number, skip: number) => {
          const d = Math.hypot(u - p, v - q), n = Math.max(1, Math.ceil(d / 0.5));
          for (let i = 1; i < n; i++) { const f = i / n; if (f * d < skip || (1 - f) * d < skip) continue; if (blockedAt(r, p + (u - p) * f, q + (v - q) * f)) return false; }
          return true;
        };
        if (clear(ax, az, bx, bz, 1.7)) return [];
        const free = (x: number, z: number): [number, number] | null => {
          const cx = Math.floor((x - x0) / NC), cz = Math.floor((z - z0) / NC); if (!blk(cx, cz)) return [cx, cz];
          let best: [number, number] | null = null, bd = 1e9;
          for (let rad = 1; rad <= 5 && !best; rad++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad || blk(cx + dx, cz + dz)) continue;
            const d = Math.hypot(x0 + (cx + dx + 0.5) * NC - x, z0 + (cz + dz + 0.5) * NC - z); if (d < bd) { bd = d; best = [cx + dx, cz + dz]; }
          }
          return best;
        };
        const sC = free(ax, az), gC = free(bx, bz); if (!sC || !gC) return null;
        gen++; const hid: number[] = [], hf: number[] = [];
        const push = (id: number, f: number) => { let i = hid.length; hid.push(id); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [hid[p], hid[i]] = [hid[i], hid[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p; } };
        const pop = () => { const top = hid[0], lid = hid.pop()!, lf = hf.pop()!; if (hid.length) { hid[0] = lid; hf[0] = lf; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < hid.length && hf[a] < hf[m]) m = a; if (b < hid.length && hf[b] < hf[m]) m = b; if (m === i) break; [hid[m], hid[i]] = [hid[i], hid[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m; } } return top; };
        const sId = sC[1] * W + sC[0], gId = gC[1] * W + gC[0], hh = (id: number) => { const dx = Math.abs((id % W) - gC[0]), dz = Math.abs(Math.floor(id / W) - gC[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
        gA[sId] = 0; stA[sId] = gen; cmA[sId] = -1; push(sId, hh(sId)); let found = false, guard = 0;
        while (hid.length && guard++ < 80000) {
          const id = pop(); if (clA[id] === gen) continue; clA[id] = gen; if (id === gId) { found = true; break; }
          const cx = id % W, cz = Math.floor(id / W);
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (blk(nx, nz)) continue; if (dx && dz && (blk(cx + dx, cz) || blk(cx, cz + dz))) continue;
            const nid = nz * W + nx, ng = gA[id] + (dx && dz ? 1.414 : 1); if (stA[nid] === gen && ng >= gA[nid]) continue;
            gA[nid] = ng; stA[nid] = gen; cmA[nid] = id; push(nid, ng + hh(nid));
          }
        }
        if (!found) return null;
        const cells: { x: number; z: number }[] = []; for (let id = gId; id >= 0; id = cmA[id]) cells.push({ x: x0 + ((id % W) + 0.5) * NC, z: z0 + (Math.floor(id / W) + 0.5) * NC }); cells.reverse();
        const out: { x: number; z: number }[] = []; let anchor = { x: ax, z: az };       // pull the string tight: keep only the corners that matter
        for (let i = 1; i < cells.length; i++) { if (i === cells.length - 1 || !clear(anchor.x, anchor.z, cells[i + 1].x, cells[i + 1].z, 0)) { out.push(cells[i]); anchor = cells[i]; } }
        return out;
      };
      return { plan };
    })();
    const routeTick = (k: Walker, dt: number) => {
      const slow = () => { k.speed += (0 - k.speed) * Math.min(1, dt * 3); if (k.speed < 0.05) k.speed = 0; };
      if (k.mode === "browse") {
        slow(); k.wantHeading = k.browseFace; k.browseT -= dt;
        if (k.browseT <= 0) {
          if (k.browsing >= 0) { spotTaken.delete(k.browsing); const v = vendBy.get(shopSpots[k.browsing].si); if (v && v.cust === k) v.cust = null; k.curSpot = k.browsing; k.browsing = -1; }
          k.mode = "go"; if (!k.route.length) finishRoute(k);
        }
        return;
      }
      if (k.mode === "wait") {
        slow(); k.waitT += dt;
        if (codeHalt.noCross) { k.waitT = Math.min(k.waitT, 20); k.clearT = 0; return; }   // nobody steps out while Santa is lying in the road
        if (roadClear() || k.waitT > 28) { k.clearT += dt; if (k.clearT > 0.45) { k.mode = "go"; k.cross = true; } } else k.clearT = 0;
        return;
      }
      const p = k.route[0]; if (!p) { finishRoute(k); return; }
      const detour = (r: number) => { const wp = nav.plan(k.x, k.z, p.x, p.z, r); if (wp && wp.length) { k.route.unshift(...wp.map((q) => ({ x: q.x, z: q.z, nav: true }))); return true; } return false; };
      if (!p.nav && !k.cross) { p.nav = true; if (detour(NAVR)) return; }
      const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz), stopHere = p.wait || p.browse !== undefined || k.route.length === 1;
      if (k.progP !== p) { k.progP = p; k.progBest = d; k.progT = 0; k.progTry = 0; }
      else if (d < k.progBest - 0.4) { k.progBest = d; k.progT = 0; }
      else if ((k.progT += dt) > 6) {                                      // walking on the spot: try a tighter way round, and if that fails hop to the point so nobody is ever stuck
        k.progT = 0; k.progTry++;
        if (k.progTry === 1 && !k.cross && detour(WR + 0.12)) return;
        if (stopHere) { k.x = p.x; k.z = p.z; } else { if (p.uncross) k.cross = false; k.route.shift(); return; }
      }
      // a lazy weave on the long stretches (never on the crosswalk or when arriving), so nobody walks a ruler-straight line
      const wob = !stopHere && !k.cross && d > 3 ? Math.sin(k.clock * 0.8 + k.seed * 2.1) * 0.1 * Math.min(1, d / 9) : 0, cw = Math.cos(wob), sw0 = Math.sin(wob);
      const ux = (dx / d) * cw + (dz / d) * sw0, uz = -(dx / d) * sw0 + (dz / d) * cw;
      k.wantHeading = Math.atan2(ux, uz);
      if (d < (stopHere ? 0.3 : p.nav ? 1.25 : 0.9)) {
        k.route.shift(); if (p.uncross) k.cross = false;
        if (p.wait) { k.mode = "wait"; k.waitT = 0; k.clearT = 0; k.browseFace = p.face ?? k.heading; k.wantHeading = k.browseFace; return; }
        if (p.browse !== undefined) { k.mode = "browse"; k.browseT = p.browse; k.browseFace = p.face ?? k.heading; k.browsing = p.spot ?? -1; const v = p.spot !== undefined ? vendBy.get(shopSpots[p.spot].si) : undefined; if (v) v.cust = k; return; }
        if (!k.route.length) finishRoute(k);
        return;
      }
      const top = WALK * k.pace, sp = (stopHere ? Math.min(top, d * 1.4 + 0.6) : top) * Math.max(0.2, 1 - Math.abs(wrap(k.wantHeading - k.heading)) / 1.4);   // slows down for a sharp turn
      k.speed += (sp - k.speed) * Math.min(1, dt * 1.7);
      k.x += ux * k.speed * dt; k.z += uz * k.speed * dt;
    };

    crowd.filter((k) => k.regular).forEach((k, n) => {       // regulars start out already at a stall
      const i = pickSpot(); if (i < 0) { k.w.root.visible = false; return; }
      const sp = shopSpots[i]; spotTaken.add(i); k.x = sp.x; k.z = sp.z; k.heading = k.wantHeading = sp.face; k.mode = "browse"; k.browsing = i; k.curSpot = i; k.browseFace = sp.face; k.browseT = 3 + n * 2.4;
      const v = vendBy.get(sp.si); if (v) v.cust = k; k.w.root.position.set(k.x, 0, k.z);
    });
    // keep Wobblys out of sign poles, lamp posts and stalls: anything that ends up inside one is pushed out and slides on around it, the way it was heading
    const gCentre = GROUPS.map((g) => at(g, WALK_OFF)), gHold = GROUPS.map(() => -9); let gbT = -9;
    const refreshBlocked = (t: number) => {
      if (t - gbT < 0.3 && t >= gbT) return; gbT = t;
      GROUPS.forEach((_, gi) => {
        const c = gCentre[gi]; let b = false;
        for (const a of folk) if (a.visible && Math.hypot(a.x - c.x, a.z - c.z) < 26) { b = true; break; }
        if (!b) for (const v of vehs) if (v.park && Math.hypot(v.m.g.position.x - c.x, v.m.g.position.z - c.z) < 26) { b = true; break; }
        if (b) gHold[gi] = t;
        groupBlocked[gi] = t - gHold[gi] < 4;                         // (and a few seconds after, so a spot doesn't open and close again while somebody is still at the door)
      });
    };
    const avoid = (k: Walker, dt: number) => {
      let hit = false, nx = 0, nz = 0;
      for (const o of crowd) {                                         // Wobblys give each other room: they ease apart and both step to their own right, so two walking towards each other pass instead of walking through
        if (o === k || !o.w.root.visible) continue;
        const dx = k.x - o.x, dz = k.z - o.z; if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue;
        const d = Math.hypot(dx, dz), moving = k.speed > 0.3 || o.speed > 0.3;
        if (!moving && (k.regular || o.regular)) continue;               // (people browsing at a stall stay where they are)
        const m = moving ? 5.0 : 4.0; if (d >= m) continue;              // two people just standing about also keep a little room between them
        const u = d > 1e-4 ? 1 / d : 0, pen = (m - d) / m, ex = d > 1e-4 ? dx * u : Math.cos(k.i), ez = d > 1e-4 ? dz * u : Math.sin(k.i);
        const ease = moving ? 1 : 0.3; k.x += ex * pen * 5.5 * ease * dt; k.z += ez * pen * 5.5 * ease * dt;
        if (k.speed > 0.3) { k.x += Math.cos(k.heading) * pen * 3.5 * dt; k.z -= Math.sin(k.heading) * pen * 3.5 * dt; }
      }
      for (const o of poles) {
        const dx = k.x - o.x, dz = k.z - o.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
        const d = Math.hypot(dx, dz), m = o.r + WR; if (d >= m) continue;
        const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0; k.x = o.x + ux * m; k.z = o.z + uz * m; hit = true; nx = ux; nz = uz;
      }
      for (const o of folk) {                                          // whoever is in a little scene (a courier at a door, a snowball thrower) is a fixed obstacle: the crowd walks round
        if (!o.w.root.visible) continue;
        const dx = k.x - o.x, dz = k.z - o.z; if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
        const d = Math.hypot(dx, dz), m = 2.4 + WR; if (d >= m) continue;
        const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0; k.x = o.x + ux * m; k.z = o.z + uz * m; hit = true; nx = ux; nz = uz;
      }
      for (let bi = 0; bi < stallBoxes.length + dynBoxes.length; bi++) {
        const b = bi < stallBoxes.length ? stallBoxes[bi] : dynBoxes[bi - stallBoxes.length];
        const dx = k.x - b.x, dz = k.z - b.z; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
        const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, ex = b.hx + WR, f0 = b.z0 - WR, f1 = b.z1 + WR;
        if (Math.abs(lx) >= ex || lz <= f0 || lz >= f1) continue;
        const pX = ex - Math.abs(lx), pF = f1 - lz, pB = lz - f0; let nlx = lx, nlz = lz, ax = 0, az = 0;
        if (pX <= pF && pX <= pB) { nlx = Math.sign(lx || 1) * ex; ax = Math.sign(lx || 1); } else if (pF <= pB) { nlz = f1; az = 1; } else { nlz = f0; az = -1; }
        k.x = b.x + nlx * b.c + nlz * b.s; k.z = b.z - nlx * b.s + nlz * b.c; hit = true; nx = ax * b.c + az * b.s; nz = -ax * b.s + az * b.c;
      }
      if (!k.cross) {                                                  // nobody strolls along the kerb: ease anyone who drifts near it back onto the sidewalk
        const off = (k.x - X0) * nrm.x + (k.z - Z0) * nrm.z, lim0 = SW1 - 3.0, lim1 = RW0 + 2.5;
        const push = off > lim0 && off < SW1 + 3 ? lim0 - off : off > RW0 - 3 && off < lim1 ? lim1 - off : 0;
        if (push) { const m = Math.sign(push) * Math.min(Math.abs(push), 3 * dt); k.x += nrm.x * m; k.z += nrm.z * m; }
      }
      if (hit && (k.mode === "go" || k.mode === "walk") && k.speed > 0.3) {
        const fx = Math.sin(k.heading), fz = Math.cos(k.heading); let tx = -nz, tz = nx; const dp = tx * fx + tz * fz;
        if (Math.abs(dp) < 0.12 ? k.i % 2 : dp < 0) { tx = -tx; tz = -tz; }
        k.x += tx * k.speed * dt * 0.9; k.z += tz * k.speed * dt * 0.9;
        k.heading += wrap(Math.atan2(tx, tz) - k.heading) * Math.min(1, dt * 6);
      }
    };
    const tickWalker = (k: Walker, dt: number, t: number) => {
      k.clock += dt;
      const w = k.w;
      const routed = k.mode === "go" || k.mode === "wait" || k.mode === "browse";
      if (routed) routeTick(k, dt);
      // ---- decisions
      refreshBlocked(t);
      const inWay = !routed && k.mode === "idle" && k.slot >= 0 && groupBlocked[slots[k.slot].group];   // somebody standing where a scene is happening moves on, at once
      if (inWay && k.clock <= k.until) k.until = k.clock - 0.01;
      if (!routed && k.mode === "idle" && k.clock > k.until && (moving() < MAX_MOVING || inWay) && !reduce) {
        if (k.commuter && k.trips % 3 === 0 && startTrip(k)) return tickWalker(k, 0, t);
        // wander to another slot, usually in a neighbouring group so there is somebody to chat with
        const here = slots[k.slot].group, dn = (k.trips + k.i) % 2 ? -1 : 1, g = here + dn >= 0 && here + dn < GROUPS.length ? here + dn : here - dn;
        const s = freeSlot(g) >= 0 ? freeSlot(g) : freeSlot();
        if (s >= 0) { takenSlot.delete(k.slot); takenSlot.add(s); k.target = s; k.mode = "turn"; k.clock = 0; }
        else k.until = k.clock + 3;
      }
      if (routed) { /* the route handles movement */ } else if (k.mode === "turn") {
        const tg = slots[k.target]; k.wantHeading = Math.atan2(tg.x - k.x, tg.z - k.z);
        if (Math.abs(wrap(k.wantHeading - k.heading)) < 0.08) { k.mode = "walk"; k.clock = 0; }
      } else if (k.mode === "walk") {
        const tg = slots[k.target], dx = tg.x - k.x, dz = tg.z - k.z, d = Math.hypot(dx, dz);
        const wob = d > 3 ? Math.sin(k.clock * 0.8 + k.seed * 2.1) * 0.1 * Math.min(1, d / 9) : 0, ux = (dx / d) * Math.cos(wob) + (dz / d) * Math.sin(wob), uz = -(dx / d) * Math.sin(wob) + (dz / d) * Math.cos(wob);
        k.wantHeading = Math.atan2(ux, uz);
        if (d < 0.25) { k.mode = "idle"; k.slot = k.target; k.clock = 0; k.until = rng(7, 17) / CALM; k.trips++; k.wantHeading = tg.face; k.wave = 1; }
        else {
          const sp = Math.min(WALK * k.pace, d * 1.4 + 0.5) * Math.max(0.2, 1 - Math.abs(wrap(k.wantHeading - k.heading)) / 1.4);
          k.speed += (sp - k.speed) * Math.min(1, dt * 1.7);
          k.x += ux * k.speed * dt; k.z += uz * k.speed * dt;
        }
      } else {
        k.speed += (0 - k.speed) * Math.min(1, dt * 3);
        if (k.speed < 0.05) k.speed = 0;
      }
      { const rate = k.mode === "walk" || k.mode === "go" ? 3 : 2.2, cap = 4.5 * dt; k.heading += Math.max(-cap, Math.min(cap, wrap(k.wantHeading - k.heading) * Math.min(1, dt * rate))); }   // eases round, never snaps
      avoid(k, dt);
      // ---- idle chat: turn toward whoever shares the group
      if (k.mode === "idle") {
        const sl = slots[k.slot]; k.wantHeading = sl.face;
        const mates = crowd.filter((o) => o !== k && o.mode === "idle" && slots[o.slot].group === sl.group).length;
        if (k.clock > k.lookNext) { k.lookT = 3.2; k.lookNext = k.clock + k.lookT + 9 / CALM; k.look = k.lookDir; k.lookDir = -k.lookDir; }
        if (mates > 0 && k.clock > k.gestNext) { k.gest = 1.8; k.gestNext = k.clock + 6 / CALM; }
        k.mates = mates;
      }
      // ---- pose
      const armBase = -0.32;   // arms hang angled out from the shoulders
      let hy = 0, hx = 0, a0x = 0, a0z = armBase, a1x = 0, a1z = -armBase;       // arms hang still at the sides while walking
      if (k.mode === "idle") {
        if (k.mates > 0) { hx = Math.sin(t * 3.2 + k.seed) * 0.1 + Math.max(0, Math.sin(t * 1.4 + k.seed * 3)) * 0.1; hy = Math.sin(t * 1.1 + k.seed * 2) * 0.22; }
        if (k.lookT > 0) { k.lookT -= dt; const e = Math.sin(Math.min(1, Math.max(0, k.lookT / 3.2)) * Math.PI); hy += k.look * 0.7 * e; hx -= (k.look === 0 ? 0.4 : 0.12) * e; }
        if (k.gest > 0) { k.gest -= dt; const e = Math.sin(Math.min(1, k.gest / 1.8) * Math.PI); a0x = -1.2 * e; a0z = armBase - 0.15 * e; }
      }
      if (k.wave > 0) {   // a friendly wave for a moment after arriving
        k.wave = Math.max(0, k.wave - dt / 2.6);
        const up = Math.min(1, k.wave * 6, (1 - k.wave) * 6);
        a1x = 0; a1z = -armBase + (2.7 + Math.sin(t * 7) * 0.25) * up + armBase * up;
      }
      {   // somebody standing about notices what is going on nearby (a delivery, a snowball fight, the singers) and turns his head to watch for a while
        let best: Actor | null = null, bd = 900;
        if (k.mode === "idle") for (const a of folk) { if (!a.visible) continue; const dx = a.x - k.x, dz = a.z - k.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = a; } }
        const on = best && Math.sin(t * 0.35 + k.seed * 1.9) > -0.35 ? 1 : 0; k.watch += (on - k.watch) * Math.min(1, dt * 2.5);
        if (best && k.watch > 0.01) { const want = Math.max(-1.25, Math.min(1.25, wrap(Math.atan2(best.x - k.x, best.z - k.z) - k.heading))); hy += (want - hy) * k.watch; hx += (0.06 - hx) * k.watch; }
      }
      if (k.mode === "wait") { hy = Math.sin(t * 1.5 + k.seed) * 0.9; hx = 0.03; }      // looks both ways before crossing
      if (k.mode === "browse") {                                                         // studies the stall, reaches for something now and then
        const rch = Math.max(0, Math.sin(t * 0.6 + k.seed * 2)); hx = 0.22 + Math.sin(t * 1.1 + k.seed) * 0.06; hy = Math.sin(t * 0.55 + k.seed * 3) * 0.5;
        a1x = -1.15 * rch; a1z = -armBase - 0.25 * rch; if (rch > 0.3) hx = 0.32;
      }
      // what he is asked to do (a stop, a wave, a reach for something on the stall) goes to his motion, which springs the pose towards it so nothing snaps from one pose to the next,
      // turns head first and lets the feet step round, leans into starts, stops and corners, and shifts his weight while he stands
      const m = k.m;
      m.rest(); m.arms[0] = a0x; m.arms[1] = a0z; m.arms[2] = a1x; m.arms[3] = a1z; m.head[0] = hy; m.head[1] = hx;
      m.swing = 1 - Math.min(1, k.wave * 6 + k.gest + (k.mode === "browse" ? 1 : 0));
      if (Number.isNaN(k.pYaw)) k.pYaw = k.heading;
      k.yawV += (wrap(k.heading - k.pYaw) / Math.max(dt, 1e-4) - k.yawV) * (1 - Math.exp(-dt * 14)); k.pYaw = k.heading;
      m.update(dt, t, { speed: k.speed, norm: WALK, yawErr: wrap(k.wantHeading - k.heading), yawVel: k.yawV, baseY: baseBodyY });
      w.root.position.set(k.x, sideLift((k.x - X0) * nrm.x + (k.z - Z0) * nrm.z) * SW_H, k.z);
      w.root.rotation.y = k.heading;
    };

    // ---------------- camera
    const camera = new THREE.PerspectiveCamera(58, 1, 1, 9000);
    const camBlend = { k: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 };   // a push-in for the rescue scene
    const rig = { off: 62, fov: 58, y: 21, lt: 150, ly: 12, lo: 20 };
    const resize = () => {
      const w = mount.clientWidth || window.innerWidth, h = mount.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h;
      const a = camera.aspect, k = THREE.MathUtils.clamp((1.3 - a) / 0.8, 0, 1);    // 0 = wide screen, 1 = tall phone
      const L = THREE.MathUtils.lerp; rig.fov = L(58, 66, k); rig.off = L(62, 40, k); rig.y = L(21, 15, k); rig.lt = L(150, 70, k); rig.ly = L(12, 9, k); rig.lo = L(20, 26, k);
      camera.fov = rig.fov; camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize); cleanup.push(() => window.removeEventListener("resize", resize));
    const place = (t: number) => {
      void t;                                   // the camera stays put: no drifting and no following the mouse (except for the push-in during the rescue scene)
      const p = at(-2, rig.off);
      camera.position.set(p.x, rig.y, p.z);
      const lk = at(rig.lt, rig.lo), look = new THREE.Vector3(lk.x, rig.ly, lk.z);
      let f = rig.fov;
      if (camBlend.k > 0) { camera.position.lerp(camBlend.pos, camBlend.k); look.lerp(camBlend.look, camBlend.k); f = THREE.MathUtils.lerp(rig.fov, camBlend.fov, camBlend.k); }
      if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); }
      camera.lookAt(look); camera.updateMatrixWorld();
    };

    // ---------------- environment (follows the real clock)
    const tmp = new THREE.Color(), tmp2 = new THREE.Color();
    const applyEnv = (e: Env) => {
      const n = e.night, d = e.dusk;
      tmp.copy(skyDay).lerp(skyDusk, d * 0.8).lerp(skyNight, n); (sc.background as THREE.Color).copy(tmp);
      tmp2.copy(fogDay).lerp(fogDusk, d * 0.8).lerp(fogNight, n); (sc.fog as THREE.Fog).color.copy(tmp2);
      groundMat.color.copy(gDay).lerp(gNight, n); cityMat.emissiveIntensity = 0.04 + 0.96 * n;
      hemi.intensity = THREE.MathUtils.lerp(1.2, 0.9, n); hemi.color.set(0xdcebff).lerp(new THREE.Color(0x7d93d6), n); hemi.groundColor.set(0xf3f6ff).lerp(new THREE.Color(0x3a4670), n);
      key.intensity = THREE.MathUtils.lerp(1.65, 0.7, n); key.color.set(0xfff2dd).lerp(new THREE.Color(0xffc79a), d * 0.7).lerp(new THREE.Color(0xa9bcff), n);
      starMat.opacity = Math.max(0, n * 1.2 - 0.2);
    };
    applyEnv(envNow());

    let time = 0, last = performance.now(), envClock = 0;
    const smokeTint = new THREE.Color(), cTmp = new THREE.Color(), hq = new THREE.Vector3(), hM = new THREE.Matrix4(), hS = new THREE.Vector3(5.5, 5.5, 1);
    let curEnv = envNow();
    // ---------------- things that happen every so often: a light wave down the street, a snow flurry, Santa's sleigh
    const evt = (t: number, period: number, offset: number, dur: number) => { if (t < offset) return -1; const m = (t - offset) % period; return m < dur ? m / dur : -1; };
    let waveU = -1;
    const waveAmt = (bt: number) => { if (waveU < 0) return 0; const c = -40 + waveU * 330, d = (bt - c) / 22; return Math.exp(-d * d); };
    // snow flurry
    const FLAKES = low ? 500 : 1100, fx = new Float32Array(FLAKES), fz = new Float32Array(FLAKES), fy = new Float32Array(FLAKES), fph = new Float32Array(FLAKES);
    const flakeGeo = new THREE.BufferGeometry(), fpos = new Float32Array(FLAKES * 3);
    { let r2 = 3; const q = () => ((r2 = (r2 * 16807) % 2147483647) / 2147483647); for (let i = 0; i < FLAKES; i++) { const p = at(-40 + q() * 330, 15 + q() * 150); fx[i] = p.x; fz[i] = p.z; fy[i] = q() * 55; fph[i] = q() * 6.28; } }
    flakeGeo.setAttribute("position", new THREE.BufferAttribute(fpos, 3));
    const flakeMat = new THREE.PointsMaterial({ color: 0xffffff, size: 3, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: false });
    const flakes = new THREE.Points(flakeGeo, flakeMat); flakes.frustumCulled = false; flakes.visible = false; sc.add(flakes); disposables.push(flakeGeo, flakeMat);
    // Santa: a Wobbly in a curvy sleigh pulled by three galloping reindeer. Only at night, not often, and never within 10 days of Christmas.
    const sleighMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x24160c });
    const m1 = (gs: THREE.BufferGeometry[], mat: THREE.Material = sleighMat) => { const m = new THREE.Mesh(mergeGeometries(gs)!, mat); disposables.push(m.geometry); return m; };
    const elp = (rx: number, ry: number, rz: number, x: number, y: number, z: number, c: string, rot = 0) => paint(new THREE.SphereGeometry(1, 14, 10).scale(rx, ry, rz).rotateZ(rot).translate(x, y, z), c);
    const cap = (r: number, l: number, x: number, y: number, z: number, c: string, rot = 0) => paint(new THREE.CapsuleGeometry(r, l, 4, 10).rotateZ(rot).translate(x, y, z), c);
    const tube = (pts: number[][], r: number, c: string) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 22, r, 6), c);
    disposables.push(sleighMat);
    const buildReindeer = (lead: boolean) => {
      const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), hips: THREE.Group[] = [], knees: THREE.Group[] = [], fur = "#8a5a36", pale = "#d9b48a";
      g.add(body);
      body.add(m1([elp(2.0, 1.05, 0.85, 0, 2.6, 0, fur), elp(1.6, 0.6, 0.8, 0.1, 2.15, 0, "#f0e4cf"), elp(0.45, 0.45, 0.45, -2.1, 3.0, 0, "#f6f9ff"), cap(0.5, 1.3, 1.75, 3.45, 0, fur, -0.9), paint(new THREE.TorusGeometry(1, 0.1, 6, 20).rotateY(Math.PI / 2).scale(1, 1.05, 0.85).translate(0.7, 2.6, 0), "#c23b3b"), elp(0.22, 0.22, 0.22, 0.7, 1.5, 0, "#e3b23c")]));
      const bag: THREE.BufferGeometry[] = [elp(0.9, 0.6, 0.55, 0.5, 0.35, 0, fur, -0.25), elp(0.5, 0.35, 0.38, 1.25, 0.1, 0, pale, -0.35), cap(0.18, 0.5, -0.15, 0.95, 0.5, fur, 0.4), cap(0.18, 0.5, -0.15, 0.95, -0.5, fur, 0.4)];
      for (const z of [-1, 1]) bag.push(tube([[0, 0.9, z * 0.28], [-0.3, 1.9, z * 0.55], [0.1, 2.8, z * 0.7], [0.6, 3.4, z * 0.55]], 0.09, pale), tube([[-0.25, 1.9, z * 0.55], [0.4, 2.3, z * 0.7]], 0.07, pale), tube([[0, 2.7, z * 0.7], [-0.5, 3.2, z * 0.8]], 0.07, pale));
      head.add(m1(bag)); head.position.set(2.45, 3.9, 0); body.add(head);
      if (lead) { const nose = new THREE.Mesh(paint(new THREE.SphereGeometry(0.3, 10, 8).translate(1.7, 0.02, 0), "#ff3b3b"), bas); head.add(nose); disposables.push(nose.geometry); }
      for (const [x, z] of [[1.1, 0.5], [1.1, -0.5], [-1.1, 0.5], [-1.1, -0.5]] as number[][]) {
        const hip = new THREE.Group(); hip.position.set(x, 2.1, z); hip.add(m1([cap(0.27, 0.9, 0, -0.7, 0, fur)]));
        const knee = new THREE.Group(); knee.position.set(0, -1.45, 0); knee.add(m1([cap(0.2, 0.8, 0, -0.55, 0, fur), box(0.5, 0.3, 0.55, 0.05, -1.2, 0, "#2a2a33")])); hip.add(knee); body.add(hip); hips.push(hip); knees.push(knee);
      }
      return { g, body, head, hips, knees };
    };
    const sleigh = new THREE.Group(), flyer = new THREE.Group(); sleigh.add(flyer);
    const deer = [0, 1, 2].map((i) => buildReindeer(i === 2));
    deer.forEach((d, i) => { d.g.position.set(13 + i * 9.5, 0, 0); flyer.add(d.g); });
    {
      const sh = new THREE.Shape(); sh.moveTo(-3.6, 3.7); sh.bezierCurveTo(-3.9, 2.6, -3.5, 1.3, -2.4, 1.0); sh.lineTo(2.4, 1.0); sh.bezierCurveTo(4.5, 1.0, 5.1, 2.0, 4.9, 3.2); sh.bezierCurveTo(4.4, 2.7, 3.7, 2.6, 3.0, 2.6); sh.lineTo(-2.2, 2.6); sh.bezierCurveTo(-3.0, 2.6, -3.4, 3.0, -3.6, 3.7);
      const bodyG = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -1.5);
      const gs: THREE.BufferGeometry[] = [paint(bodyG, "#c23b3b")];
      for (const z of [-1.55, 1.55]) gs.push(tube([[-3.8, 0.2, z], [2.4, 0.1, z], [4.6, 0.5, z], [5.3, 1.5, z], [4.9, 2.3, z]], 0.2, "#e3b23c"), box(0.3, 0.8, 0.3, -2, 0.6, z, "#e3b23c"), box(0.3, 0.8, 0.3, 2, 0.6, z, "#e3b23c"), tube([[-3.5, 3.6, z * 0.9], [-3.1, 2.2, z * 0.9], [-2.4, 1.1, z * 0.9]], 0.1, "#e3b23c"));
      gs.push(box(5.4, 0.35, 2.6, -0.2, 2.5, 0, "#8a2630"), elp(1.2, 1.1, 1.1, -2.7, 3.55, 0, "#8a5a36"), box(1.0, 0.8, 0.9, -2.2, 4.4, 0.4, "#2d5f9a"), box(0.8, 0.7, 0.8, -3.1, 4.5, -0.4, "#2f7d4f"), box(1.1, 0.12, 1.0, -2.2, 4.4, 0.4, "#f2c14e"));
      for (let i = 0; i < 3; i++) gs.push(tube([[4.6, 2.0 + i * 0.1, 0.0], [8 + i * 4, 2.8, 0.0], [12 + i * 9.5, 2.8, 0]], 0.06, "#5a4030"));
      const sm2 = m1(gs); flyer.add(sm2);
    }
    const santa = new Wobbly3D(SANTA);
    {
      santa.root.scale.setScalar(0.5); santa.root.rotation.y = Math.PI / 2; santa.root.position.set(0.3, 1.5, 0);
      santa.legs.forEach((l) => (l.rotation.x = -1.45));
      const wm = new THREE.MeshLambertMaterial({ color: 0xf6f9ff });
      const add2 = (geo: THREE.BufferGeometry, par: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); par.add(m); disposables.push(geo); return m; };
      add2(new THREE.SphereGeometry(1, 16, 12).scale(2.1, 1.7, 1.25), santa.head, wm, 0, 0.85, 1.75);                    // beard
      add2(new THREE.SphereGeometry(1, 12, 8).scale(1.2, 0.38, 0.5), santa.head, wm, 0, 1.75, 2.45);                    // moustache
      add2(new THREE.SphereGeometry(1, 10, 8).scale(0.34, 0.3, 0.3), santa.head, new THREE.MeshLambertMaterial({ color: 0xf2a99a }), 0, 1.95, 2.62);
      add2(new THREE.TorusGeometry(1, 0.22, 10, 44).rotateX(Math.PI / 2).scale(2.95, 1.3, 2.68), santa.head, wm, 0, 3.0, -0.05);   // white hat trim
      const blk = new THREE.MeshLambertMaterial({ color: 0x1d1d22 });
      add2(new THREE.TorusGeometry(1, 0.26, 8, 30).rotateX(Math.PI / 2).scale(2.0, 1.0, 1.78), santa.body, blk, 0, -0.7, 0);       // belt
      add2(new THREE.BoxGeometry(0.8, 0.8, 0.2), santa.body, new THREE.MeshLambertMaterial({ color: 0xe3b23c }), 0, -0.7, 1.8);
      disposables.push(wm, blk);
      flyer.add(santa.root);
    }
    sleigh.scale.setScalar(2.3); sleigh.rotation.order = "YZX"; sleigh.visible = false; sc.add(sleigh);
    const sA = at(430, 340), sB = at(30, -230), pathP = new THREE.Vector3(), pathQ = new THREE.Vector3();
    const pathAt = (u: number, out: THREE.Vector3) => { out.lerpVectors(sA, sB, u); out.y = 82 + 20 * (1 - u) + Math.sin(u * 14) * 4; out.x += Math.sin(u * 9) * 14; out.z += Math.cos(u * 9) * 8; return out; };
    const santaOk = () => !!window.__xmasSantaTest || !codeSeason();   // Santa only flies across the sky outside the five days before and after Christmas; in those days (Dec 20-30) he pays his secret-code visit instead, after dark
    const SLEIGH_PERIOD = 300, SLEIGH_OFFSET = 40, SLEIGH_DUR = 24; let sleighCycle = -2, sleighOn = false;
    const tickSleigh = (t: number, u: number) => {
      pathAt(u, pathP); pathAt(Math.min(1, u + 0.01), pathQ); const vx = pathQ.x - pathP.x, vz = pathQ.z - pathP.z, vy = pathQ.y - pathP.y;
      sleigh.position.copy(pathP); sleigh.rotation.y = -Math.atan2(vz, vx); sleigh.rotation.z = Math.atan2(vy, Math.hypot(vx, vz)) * 0.8 + Math.sin(t * 2.2) * 0.04; sleigh.rotation.x = Math.sin(t * 1.6) * 0.07;
      deer.forEach((d, i) => {
        const ph = t * 9 + i * 0.9;
        d.body.position.y = Math.sin(ph * 2) * 0.22; d.body.rotation.z = Math.sin(ph) * 0.05; d.head.rotation.z = Math.sin(ph - 1) * 0.14;
        d.hips.forEach((h, k) => { const p = ph + (k < 2 ? 0 : Math.PI) + (k % 2 ? 0.55 : 0); h.rotation.z = Math.sin(p) * 0.8; d.knees[k].rotation.z = -Math.max(0, Math.sin(p + 0.5)) * 1.0; });
      });
      flyer.position.y = Math.sin(t * 3) * 0.3;
      santa.arms[1].rotation.z = -2.7 + Math.sin(t * 6) * 0.35; santa.arms[1].rotation.x = 0; santa.arms[0].rotation.x = -0.9; santa.arms[0].rotation.z = 0.1; santa.head.rotation.y = Math.sin(t * 1.3) * 0.4;
      santa.finish(fdt);
    };

    // ---------------- the secret-code visit (Dec 20-30): Santa tumbles onto a roof with a bag, hops down the chimney, climbs out, waves, falls onto the street,
    // an ambulance drifts in, the crew loads him, and the code is on the parked ambulance
    const CODE_OFFSET = 14, CODE_PERIOD = 150, CODE_DUR = 66, CH = 1, CHX = CH % 2 === 0 ? -9 : 9, CHZ = 2.2, FLUE = H_ + 16.5, LX = CHX > 0 ? CHX + 4.5 : CHX - 4.5, LZ = 5.5, XS = LX + (CHX > 0 ? 4 : -4);
    const AT = 52, AOFF = 70;                                           // where the ambulance parks, in street coordinates: its middle, out in the dirt on the market side
    const T_TIP = 29, T_HIT = 31.2, T_SIT = 34, T_AMB = 37.5, VA = 75, D0 = 71, DB = 1.9, T_B = T_AMB + (330 - AT - D0) / VA, STOP = T_B + DB;   // T_B: where it starts to slide, STOP: when it has stopped
    const codeOn = () => !!window.__xmasCodeTest || codeSeason();
    let codeCycle = -2, codeNight = false;
    const codeM = (t: number) => {
      if (!codeOn() || t < CODE_OFFSET) return -1;
      const cyc = Math.floor((t - CODE_OFFSET) / CODE_PERIOD), m = t - CODE_OFFSET - cyc * CODE_PERIOD;
      if (cyc !== codeCycle) { codeCycle = cyc; codeNight = !!window.__xmasCodeTest || curEnv.night > 0.7; }   // Santa only comes after dark: decided when each visit is due, and a visit that has begun is played to the end
      return codeNight && m < CODE_DUR ? m : -1;
    };
    const hgC = sc.children.find((o) => o.userData.house === CH)!; hgC.updateMatrixWorld(true);
    const hax = new THREE.Vector3(1, 0, 0).transformDirection(hgC.matrixWorld), haz = new THREE.Vector3(0, 0, 1).transformDirection(hgC.matrixWorld);
    const hp = (x: number, y: number, z: number, o = new THREE.Vector3()) => o.set(x, y, z).applyMatrix4(hgC.matrixWorld);
    const roofY = (z: number) => H_ + 9.55 - 8.1 * Math.min(1, Math.abs(z) / 10.3) + 0.35;
    const headingTo = (ax: number, az: number) => { const d = hax.clone().multiplyScalar(ax).addScaledVector(haz, az); return Math.atan2(d.x, d.z); };
    const SS = WSC, SL = 2.1, AS = 1.15, MS = WSC;   // Santa's size, half his length, the ambulance's and the medics' sizes
    const lerp = THREE.MathUtils.lerp, wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    // where Santa lands on the road, and the street coordinates (t along, off across) of that spot
    const LAND = hp(CHX > 0 ? -3 : 3, 2.1, 41), tS = (LAND.x - X0) * dir.x + (LAND.z - Z0) * dir.z, offS = (LAND.x - X0) * nrm.x + (LAND.z - Z0) * nrm.z, offM = offS;
    const sPos = (t: number, off: number, y = 0, o = new THREE.Vector3()) => { const p = at(t, off); return o.set(p.x, y, p.z); };
    codeHalt.t = tS;
    const YL = 1.14;                                                    // how high his root is when he lies on his back on the road (his back then just touches it)
    const FEET = sPos(tS - SL, offS, YL), psiL = Math.atan2(-dir.x, -dir.z);   // where his feet land, and the way he faces so that he lies along the street
    // ---- the rescue's timeline, in seconds after the ambulance has stopped
    const T_BACK = 3.5, T_ST0 = 4.2, T_L0 = 4.7, T_W0 = 5.2, T_W1 = 9.0, T_S0 = 9.1, T_S1 = 10.5, T_D0 = 11.0, T_D1 = 11.9, T_GO = 15.6;   // a quick rescue: about 16 seconds from the van stopping to its pulling away
    // ---- the parked van and the stretcher's route: it starts where he lies (pointing along the street), turns the corner and ends pointing at the back doors
    const DOORS = AOFF - 8.5 * AS, STH = SL + 1.25, DST = 1.6, SLIDE = 2 * SL + 1.8, FLOOR = 3.6, RUN = 14, WALKB = 10, PHR = 10.2;   // the back face of the van (off), how far a medic stands from his middle, ...
    interface RPt { d: number; t: number; o: number; a: number; b: number }
    const route: RPt[] = [];
    { const t0 = tS, o0 = offM, t1 = AT, o1 = DOORS - DST - SL, k0 = 1.4 * (t1 - t0) + 6, k1 = 1.4 * (o1 - o0) + 6; let d = 0, pt = t0, po = o0;
      for (let i = 0; i <= 80; i++) {
        const u = i / 80, u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        const t = h00 * t0 + h10 * k0 + h01 * t1, o = h00 * o0 + h01 * o1 + h11 * k1;
        const a = 6 * u * (1 - u) * (t1 - t0) + (3 * u2 - 4 * u + 1) * k0, b = 6 * u * (1 - u) * (o1 - o0) + (3 * u2 - 2 * u) * k1;
        if (i) d += Math.hypot(t - pt, o - po);
        pt = t; po = o; const n = Math.hypot(a, b) || 1; route.push({ d, t, o, a: a / n, b: b / n });
      }
    }
    const Lp = route[route.length - 1].d;
    /** the stretcher: where his middle is (t along, o across the street), which way he points (a along, b across), how high he is held and how far the head-end medic has stepped aside */
    const STR = { t: 0, o: 0, a: 1, b: 0, ax: 0, az: 0, rise: 0, cLift: 0, aside: 0, v: 0, vS: 0, slide: 0 };
    // the carry speeds up over its first fifth, goes at a steady pace, and slows over its last fifth: where he is along the way (0..1) and how fast he goes (1 is the average pace)
    const epos = (x: number) => (x < 0.2 ? 0.2 * ((x / 0.2) ** 3 - (x / 0.2) ** 4 / 2) : x < 0.8 ? 0.1 + (x - 0.2) : 0.7 + 0.2 * (((x - 0.8) / 0.2) - ((x - 0.8) / 0.2) ** 3 + ((x - 0.8) / 0.2) ** 4 / 2)) / 0.8;
    const evel = (x: number) => sm01(0, 0.2, x) * (1 - sm01(0.8, 1, x)) / 0.8;
    const stretch = (s: number) => {
      const x = Math.min(1, Math.max(0, (s - T_W0) / (T_W1 - T_W0))), dd = Lp * epos(x);
      let i = 1; while (i < route.length - 1 && route[i].d < dd) i++;
      const p = route[i - 1], q = route[i], f = Math.min(1, Math.max(0, (dd - p.d) / Math.max(1e-6, q.d - p.d)));
      const a = lerp(p.a, q.a, f), b = lerp(p.b, q.b, f), n = Math.hypot(a, b) || 1;
      const y = Math.min(1, Math.max(0, (s - T_S0) / (T_S1 - T_S0))), slide = SLIDE * sm01(0, 1, y);
      STR.t = lerp(p.t, q.t, f); STR.o = lerp(p.o, q.o, f) + slide; STR.slide = slide; STR.a = a / n; STR.b = b / n;
      STR.ax = dir.x * STR.a + nrm.x * STR.b; STR.az = dir.z * STR.a + nrm.z * STR.b;
      STR.cLift = sm01(0, 1, (s - T_L0) / 1.0);
      STR.rise = 2.2 * STR.cLift + (FLOOR + 0.04 - 2.2) * sm01(0, 1, (dd - (Lp - 6)) / 6);       // held at hip height, then raised to the van's floor over the last few steps
      STR.aside = sm01(0, 1, (dd - (Lp - 6.5)) / 4);
      STR.v = x > 0 && x < 1 ? Lp * evel(x) / (T_W1 - T_W0) : 0; STR.vS = y > 0 && y < 1 ? SLIDE * 6 * y * (1 - y) / (T_S1 - T_S0) : 0;
    };
    // a run along a line of length L: a quick start, a steady pace, then slowing over the last few steps; [how far along it he is, how fast he goes], and how long it all takes
    const runD = (tau: number, L: number): number[] => {
      const ta = 0.3, dd = Math.min(2.6, L * 0.25), tc = (L - dd) / RUN + ta / 2, td = 2 * dd / RUN;
      if (tau < tc) return [tau < ta ? RUN * tau * tau / (2 * ta) : RUN * (tau - ta / 2), RUN * Math.min(1, tau / ta)];
      const u = Math.min(td, tau - tc); return [L - dd + RUN * (u - u * u / (2 * td)), RUN * (1 - u / td)];
    };
    const runT = (L: number) => { const dd = Math.min(2.6, L * 0.25); return (L - dd) / RUN + 0.15 + 2 * dd / RUN; };
    const walkD = (tau: number): number[] => [tau < 0.4 ? WALKB * tau * tau / 0.8 : WALKB * (tau - 0.2), WALKB * Math.min(1, tau / 0.4)];   // setting off at a brisk pace
    // the medics' walks, as lines of corners (t, off): out of the cab to Santa (the camera side medic takes his feet, the far side one his head) and back again afterwards
    const mkPoly = (pts: number[][]) => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, L: cum[cum.length - 1] }; };
    const cabC = [AT - 5.2 * AS, AOFF + 4.2 * AS], cabF = [AT + 5.2 * AS, AOFF + 4.2 * AS];       // the cab doors: the camera's side, and the far side
    const stF = [tS - STH * 1.35, offM], stH = [tS + STH * 1.35, offM];                            // where they wait beside him
    const bkF = [AT - 1.2, DOORS - 4.8], bkH = [AT + 2.6, DOORS - 4.8];                           // where they stand back from the doors once he is in
    const polyF = mkPoly([cabC, [cabC[0] - 3.8, cabC[1] - 5], stF]);
    const polyH = mkPoly([cabF, [cabF[0] + 2.8, cabF[1] - 8.8], [AT + 8, DOORS - 0.9], stH]);
    const backF = mkPoly([bkF, [AT - 7.6, DOORS - 2.2], [AT - 8.0, AOFF], cabC]);
    const backH = mkPoly([bkH, [AT + 7.6, DOORS - 2.2], [AT + 8.0, AOFF], cabF]);
    const polyAt = (P: ReturnType<typeof mkPoly>, d: number, o: THREE.Vector3): number => {   // position (y = 0) and the heading (a yaw) at distance d along the line
      const dd = Math.min(P.L, Math.max(0, d)); let i = 1; while (i < P.pts.length - 1 && P.cum[i] < dd) i++;
      const p = P.pts[i - 1], q = P.pts[i], f = (dd - P.cum[i - 1]) / Math.max(1e-6, P.cum[i] - P.cum[i - 1]);
      sPos(lerp(p[0], q[0], f), lerp(p[1], q[1], f), 0, o);
      const ht = q[0] - p[0], ho = q[1] - p[1]; return Math.atan2(dir.x * ht + nrm.x * ho, dir.z * ht + nrm.z * ho);
    };
    // ---- lying on the road: how high his root must be so that the lowest point of him (his back, his seat, his heels, his hands) just touches it.
    // The floppy tip of his hat is left out (a soft hat would squash), and the back of his head may sink a little way into the road (the road hides it).
    const lowVec = new THREE.Vector3(), lowList: { mesh: THREE.Mesh; idx: Uint32Array; skinned: boolean }[] = [];
    const groundOf = (w: Wobbly3D) => {
      if (!lowList.length) {
        const add = (mesh: THREE.Mesh, skinned: boolean) => {
          const pos = mesh.geometry.attributes.position as THREE.BufferAttribute, cand: number[] = [];
          for (let i = 0; i < pos.count; i++) { if (!skinned) { const x = pos.getX(i) / 2.92, y = (pos.getY(i) - 2.35) / 2.66, z = pos.getZ(i) / 2.62; if (x * x + y * y + z * z > 1) continue; } cand.push(i); }   // his skull only
          const st = Math.max(1, Math.floor(cand.length / (skinned ? 800 : 200))), idx: number[] = []; for (let i = 0; i < cand.length; i += st) idx.push(cand[i]);
          lowList.push({ mesh, idx: Uint32Array.from(idx), skinned });
        };
        w.root.children.forEach((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) add(o as THREE.Mesh, true); });
        w.head.children.forEach((o) => { if ((o as THREE.Mesh).isMesh) add(o as THREE.Mesh, false); });
      }
      w.root.position.y = 0; w.root.updateMatrixWorld(true); w.skeleton.update();
      let body = 1e9, head = 1e9;
      for (const e of lowList) {
        const pos = e.mesh.geometry.attributes.position as THREE.BufferAttribute; let lo = 1e9;
        for (let k = 0; k < e.idx.length; k++) { if (e.skinned) (e.mesh as THREE.SkinnedMesh).getVertexPosition(e.idx[k], lowVec); else lowVec.fromBufferAttribute(pos, e.idx[k]); lowVec.applyMatrix4(e.mesh.matrixWorld); if (lowVec.y < lo) lo = lowVec.y; }
        if (e.skinned) body = Math.min(body, lo); else head = Math.min(head, lo);
      }
      return -0.2 - Math.min(body, head + 0.3);     // his round body sinks a little into the road (it hides it), so he looks lying ON it, not hovering over it
    };
    let yLieS = YL, yLieSet = false;
    // a soft shadow on the road under him while he lies there, so he looks like he is resting on it
    const lieSh = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.6, "rgba(0,0,0,0.3)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c), m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); mesh.visible = false; mesh.renderOrder = 2; mesh.scale.set(12, 1, 9); sc.add(mesh); disposables.push(t, m, mesh.geometry); return mesh; })();
    // Santa's brown bag (on his back)
    const bag = new THREE.Group();
    { const bm = new THREE.MeshLambertMaterial({ color: 0x8a5a2e }), bt = new THREE.MeshLambertMaterial({ color: 0x5a3a1c });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(1.9, 2.4, 1.6), bm), b2 = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.9, 0.7, 0.8), bm); b2.position.y = 2.7;
      const b3 = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.22, 8, 16).rotateX(Math.PI / 2), bt); b3.position.y = 2.1;
      bag.add(b1, b2, b3); bag.position.set(0, 1.3, -2.3); bag.rotation.x = 0.25; bag.visible = false; disposables.push(bm, bt, b1.geometry, b2.geometry, b3.geometry); }
    santa.chest.add(bag);                                               // on his back, so it leans with him
    // the cracked road: a big shattered patch (broken slabs, some tilted lighter or darker, with dark gaps between them) and jagged cracks that run out of it across the whole road, on a soft dark pit with him in the middle
    const crack = new THREE.Group(), CRK = 1.0;                         // CRK: how big it is (at 1 the broken ground is about 14 across and 19 along the street, with cracks running out to 22 across and 29 along)
    { let rs = 23; const rr = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
      const CW = 768, CH = 1024, WX = 22, WZ = 29, PXU = CW / WX;      // the drawing covers WX across and WZ along the street, PXU pixels to the unit
      const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; const g = cv.getContext("2d")!;
      const px = (x: number) => CW / 2 + x * PXU, pz = (z: number) => CH / 2 + z * PXU;
      const RX = 7.3, RZ = 9.8;                                         // the heavily broken ground is this ellipse
      const segs: number[][] = [];                                       // every crack piece: x0, z0, x1, z1, width (drawn at the end, so that the light edges never lie on top of the dark gaps)
      // broken slabs: cells round seeds that are packed close in the middle and wide apart at the edge
      const seeds: number[][] = [];
      for (let k = 0; k < 800 && seeds.length < 28; k++) { const r = Math.pow(rr(), 1.0), a = rr() * Math.PI * 2, x = Math.cos(a) * r * RX * 0.95, z = Math.sin(a) * r * RZ * 0.95; if (seeds.every((s) => Math.hypot(s[0] - x, (s[1] - z) * 0.74) > 1.7 + 0.7 * r)) seeds.push([x, z]); }
      const ring: number[][] = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, k = 0.86 + rr() * 0.22; ring.push([Math.cos(a) * RX * k, Math.sin(a) * RZ * k]); }
      const clip = (poly: number[][], nx: number, nz: number, c: number) => {      // keep the part of a polygon with n.p <= c
        const out: number[][] = [];
        for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a[0] + nz * a[1] - c, db = nx * b[0] + nz * b[1] - c;
          if (da <= 0) out.push(a); if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
        return out;
      };
      const fr = (v: number) => v - Math.floor(v);
      for (let i = 0; i < seeds.length; i++) {
        let poly = ring;
        for (let j = 0; j < seeds.length && poly.length > 2; j++) if (j !== i) { const dx = seeds[j][0] - seeds[i][0], dz = seeds[j][1] - seeds[i][1]; poly = clip(poly, dx, dz, (dx * (seeds[i][0] + seeds[j][0]) + dz * (seeds[i][1] + seeds[j][1])) / 2); }
        if (poly.length < 3) continue;
        rr(); rr();                                                      // (the slabs are not filled in any more: the road keeps its own colour, only the cracks show)
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length], ra = Math.hypot(a[0] / RX, a[1] / RZ), rb = Math.hypot(b[0] / RX, b[1] / RZ);
          if (ra > 0.93 && rb > 0.93) continue;                           // no hard outline round the whole patch
          if (fr(Math.sin((a[0] + b[0]) * 127.1 + (a[1] + b[1]) * 311.7) * 43758.5453) < 0.17) continue;   // the same few edges stay unbroken for both neighbours
          segs.push([a[0], a[1], b[0], b[1], 0.34 - 0.18 * (ra + rb) / 2]);
        }
      }
      // big cracks running out of the patch: they zigzag, get thinner and fork
      const fracture = (x: number, z: number, a0: number, len: number, w: number, depth: number) => {
        const lx = Math.abs(Math.cos(a0)) > 0.01 ? (WX / 2 - 0.3 - Math.abs(x)) / Math.abs(Math.cos(a0)) : 99, lz = Math.abs(Math.sin(a0)) > 0.01 ? (WZ / 2 - 0.3 - Math.abs(z)) / Math.abs(Math.sin(a0)) : 99;
        len = Math.max(1.2, Math.min(len, lx, lz)); const n = Math.max(3, Math.round(len / 0.85)), sl = len / n; let cx = x, cz = z;
        for (let i = 0; i < n; i++) {
          const a = a0 + (rr() - 0.5) * 1.0, nx = cx + Math.cos(a) * sl, nz = cz + Math.sin(a) * sl;
          segs.push([cx, cz, nx, nz, Math.max(0.06, w * (1 - i / n) ** 1.0)]); cx = nx; cz = nz;
          if (depth > 0 && i > 0 && i < n - 1 && rr() < 0.22) fracture(cx, cz, a0 + (rr() < 0.5 ? 1 : -1) * (0.6 + rr() * 0.6), len * (0.3 + rr() * 0.2), w * 0.6, depth - 1);
        }
      };
      const NF = 7;
      for (let k = 0; k < NF; k++) { const a = (k / NF) * Math.PI * 2 + (rr() - 0.5) * 0.6; fracture(Math.cos(a) * RX * 0.8, Math.sin(a) * RZ * 0.8, a, 3.5 + rr() * 5, 0.34, 1); }
      g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = "rgba(214,221,234,0.38)";                           // the lit lip of every gap
      for (const s of segs) { g.lineWidth = (s[4] + 0.08) * PXU; g.beginPath(); g.moveTo(px(s[0]) + 1.6, pz(s[1]) + 1.6); g.lineTo(px(s[2]) + 1.6, pz(s[3]) + 1.6); g.stroke(); }
      g.strokeStyle = "rgba(8,10,15,0.97)";                               // the gaps themselves
      for (const s of segs) { g.lineWidth = Math.max(1.4, s[4] * PXU); g.beginPath(); g.moveTo(px(s[0]), pz(s[1])); g.lineTo(px(s[2]), pz(s[3])); g.stroke(); }
      for (let i = 0; i < 0; i++) {                                       // (no coloured chips and grit: only cracks)
        const r = Math.pow(rr(), 0.7), a = rr() * Math.PI * 2, x = Math.cos(a) * r * RX * 1.15, z = Math.sin(a) * r * RZ * 1.15, s = 0.06 + rr() * 0.13, rot = rr() * 3;
        g.fillStyle = rr() < 0.55 ? "rgba(226,231,240,0.55)" : "rgba(8,10,15,0.7)"; g.beginPath();
        for (let k = 0; k < 4; k++) { const aa = rot + k * 1.57 + (rr() - 0.5) * 0.7, rr2 = s * (0.7 + rr() * 0.6); g[k ? "lineTo" : "moveTo"](px(x + Math.cos(aa) * rr2), pz(z + Math.sin(aa) * rr2)); }
        g.closePath(); g.fill();
      }
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const net = new THREE.Mesh(new THREE.PlaneGeometry(WX, WZ).rotateX(-Math.PI / 2), mat); net.position.y = 0.02; crack.add(net);
      // the broken ground under him: a soft, irregular dark patch
      const cv2 = document.createElement("canvas"); cv2.width = 256; cv2.height = 256; const cx2 = cv2.getContext("2d")!;
      const grad = cx2.createRadialGradient(128, 128, 6, 128, 128, 120); grad.addColorStop(0, "rgba(8,10,14,0.86)"); grad.addColorStop(0.55, "rgba(8,10,14,0.55)"); grad.addColorStop(1, "rgba(8,10,14,0)");
      cx2.fillStyle = grad; cx2.beginPath(); for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, r = 112 * (0.8 + rr() * 0.28); cx2[i ? "lineTo" : "moveTo"](128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } cx2.closePath(); cx2.fill();
      const tex2 = new THREE.CanvasTexture(cv2); tex2.colorSpace = THREE.SRGBColorSpace;
      const pmat = new THREE.MeshBasicMaterial({ map: tex2, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const pit = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 20.5).rotateX(-Math.PI / 2), pmat); pit.position.y = 0.01; pit.visible = false; crack.add(pit);   // no darker patch under him: just cracks in the road
      crack.visible = false; crack.userData.mats = [mat, pmat]; sc.add(crack); disposables.push(mat, pmat, tex, tex2, net.geometry, pit.geometry); }
    // dust and tyre smoke
    const dustPool: { s: THREE.Sprite; born: number; vx: number; vz: number; x: number; y: number; z: number; size: number }[] = []; let dustI = 0;
    for (let i = 0; i < 36; i++) { const mt = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0, color: 0xdde3ee }); const s = new THREE.Sprite(mt); s.visible = false; sc.add(s); disposables.push(mt); dustPool.push({ s, born: -99, vx: 0, vz: 0, x: 0, y: 0, z: 0, size: 3 }); }
    const puff = (p: THREE.Vector3, t: number, vx: number, vz: number, size = 4, col = 0xdde3ee) => { const d = dustPool[dustI++ % dustPool.length]; d.born = t; d.x = p.x; d.y = p.y; d.z = p.z; d.vx = vx; d.vz = vz; d.size = size; (d.s.material as THREE.SpriteMaterial).color.setHex(col).multiplyScalar(1 - 0.55 * curEnv.night); d.s.visible = true; };
    const tickDust = (t: number) => { for (const d of dustPool) { const a = t - d.born; if (a < 0 || a > 1.6) { d.s.visible = false; continue; } const u = a / 1.6; d.s.position.set(d.x + d.vx * a, d.y + 1.2 + u * 3, d.z + d.vz * a); const sz = d.size * (0.6 + u * 1.6); d.s.scale.set(sz, sz, 1); (d.s.material as THREE.SpriteMaterial).opacity = 0.7 * (1 - u) ** 1.5; } };
    // the ambulance and its crew
    const amb = buildAmbulance(glowTex); amb.g.scale.setScalar(AS); amb.g.visible = false; sc.add(amb.g); disposables.push({ dispose: amb.dispose } as unknown as THREE.Material);
    const medics = [
      new Wobbly3D({ id: "medic1", name: "Medic", skin: "yellow", coat: { kind: "puffer", color: "#f4f6f9" }, pants: "#2b3445", boots: "#1d1d22", mittens: "#d6322e", hat: { kind: "beanie", color: "#d6322e", stripe: "#f4f6f9", pom: "#d6322e" } }),
      new Wobbly3D({ id: "medic2", name: "Medic", skin: "yellow", coat: { kind: "parka", color: "#2d9c6b" }, trim: "#f4f6fa", belt: "#e3b23c", pants: "#2b3445", boots: "#1d1d22", mittens: "#f4f6fa", hat: { kind: "earmuffs", color: "#2d9c6b" } }),
    ];
    for (const md of medics) { md.root.scale.setScalar(MS); md.root.visible = false; sc.add(md.root); md.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { disposables.push(m.geometry); const mm = m.material; (Array.isArray(mm) ? mm : [mm]).forEach((x) => disposables.push(x)); } }); }
    const vA = new THREE.Vector3(), vQ = new THREE.Quaternion(), eL = new THREE.Euler(), CE = new THREE.Vector3(), C0 = new THREE.Vector3(), C1 = new THREE.Vector3(), CL = new THREE.Vector3(0, 4.6 * SS, 0);
    let codeWas = false, santaFree = false, popT = 0, ambSpawned = false, lastDust = 0; const fs = new THREE.Vector3(), L0 = new THREE.Vector3(), SPT = new THREE.Vector3(), FL = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
    const freeSanta = () => { if (santaFree) return; santaFree = true; santa.root.getWorldPosition(fs); sc.add(santa.root); santa.root.position.copy(fs); santa.root.scale.setScalar(SS); santa.root.visible = true; santa.legs.forEach((l) => l.rotation.set(0, 0, 0)); bag.visible = true; };
    const seatSanta = () => { santaFree = false; flyer.add(santa.root); santa.root.scale.setScalar(0.5); santa.root.rotation.set(0, Math.PI / 2, 0); santa.root.position.set(0.3, 1.5, 0); santa.root.visible = true; santa.body.rotation.set(0, 0, 0); santa.legs.forEach((l) => (l.rotation.set(-1.45, 0, 0))); bag.visible = false; };
    const endCode = () => { codeWas = false; santa.resetLimit(); medics.forEach((md) => { md.resetLimit(); strideK.delete(md); }); strideK.delete(santa); camBlend.k = 0; seatSanta(); sleigh.scale.setScalar(2.3); sleigh.visible = false; amb.g.visible = false; crack.visible = false; lieSh.visible = false; codeHalt.on = false; codeHalt.noCross = false; dynBoxes.length = 0; yLieSet = false; ambSpawned = false; medics.forEach((md) => (md.root.visible = false)); amb.openDoors(0); for (const d of dustPool) d.s.visible = false; };
    const aim = (a: Wobbly3D, dx: number, dz: number) => { a.root.rotation.y = Math.atan2(dx, dz); };
    const strideK = new WeakMap<Wobbly3D, number>();                    // how hard each of them is walking, eased so that starting and stopping a walk is not a snap
    const stride = (a: Wobbly3D, ph: number, k = 1) => { const c = (strideK.get(a) ?? 0), n = c + (k - c) * (1 - Math.exp(-fdt * 8)); strideK.set(a, n); a.arms[0].rotation.set(0, 0, 0.3); a.arms[1].rotation.set(0, 0, -0.3); a.walk(ph, n); };
    const tickCode = (t: number, m: number) => {
      if (!codeWas) { santa.resetLimit(); medics.forEach((md) => md.resetLimit()); yLieSet = false; }
      codeWas = true; camBlend.k = 0; sleigh.scale.setScalar(1.0); santa.root.rotation.order = "YXZ";   // at 1.0 he is the same size in the sleigh as he is everywhere else (0.5)   // the camera stays where it is
      // ---- the sleigh: glides in, hovers while Santa slips out, then leaves
      sleigh.visible = m < 18;
      if (sleigh.visible) {
        let lx = XS, ly = 40 + Math.sin(t * 1.3) * 1.2, lz = -14, noseUp = 0;
        if (m < 6) { const u = 1 - (1 - m / 6) ** 3; lx = XS + 150 * (1 - u); ly = 40 + 17 * (1 - u); lz = -14 + 24 * (1 - u); }
        else if (m > 10.5) { const u = (m - 10.5) / 7.5; lx = XS - u * u * 240; ly = 40 + u * u * 22; noseUp = u * 0.25; }
        hp(lx, ly, lz, sleigh.position);
        sleigh.rotation.y = -Math.atan2(-hax.z, -hax.x); sleigh.rotation.z = Math.sin(t * 1.6) * 0.04 + noseUp; sleigh.rotation.x = Math.sin(t * 1.1) * 0.05;
        const fast = m < 6 || m > 10.5;
        deer.forEach((d, i) => {
          const ph = t * (fast ? 9 : 3.4) + i * 0.9;
          d.body.position.y = Math.sin(ph * 2) * 0.22; d.body.rotation.z = Math.sin(ph) * 0.05; d.head.rotation.y = 0; d.head.rotation.z = Math.sin(ph - 1) * 0.14;
          d.hips.forEach((h, k) => { const p = ph + (k < 2 ? 0 : Math.PI) + (k % 2 ? 0.55 : 0); h.rotation.z = Math.sin(p) * (fast ? 0.8 : 0.35); d.knees[k].rotation.z = -Math.max(0, Math.sin(p + 0.5)) * (fast ? 1.0 : 0.5); });
        });
        flyer.position.y = Math.sin(t * 3) * 0.3;
      }
      const S = santa.root;
      hp(LX, roofY(LZ), LZ, L0); hp(CHX, roofY(7.4), 7.4, SPT); hp(CHX, FLUE + 3, CHZ, FL);
      const hd = headingTo(CHX > LX ? 1 : -1, 0), hc = headingTo(0, -1);
      const limp = () => { santa.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * -0.5; a.rotation.x = 0; }); };
      const aw = (i: number, z: number) => (i ? 1 : -1) * z;            // arm i swung outwards/up by z (arm 0 is the negative side)
      const putAbout = (c: THREE.Vector3) => { vA.copy(CL).applyQuaternion(S.quaternion); S.position.copy(c).sub(vA); };   // place him so that his middle is at c (tumbles turn about the middle, not the feet)
      let ground = false, lift = 0;                                       // set by a pose that lies on the road: he is then put at the height where he touches it (plus `lift`)
      let after: (() => void) | null = null;                              // set by a pose that wants its own elbows or knees once finish() has filled in the rest
      santa.body.rotation.set(0, 0, 0); if (m >= 8) S.scale.setScalar(SS);
      if (m < 8) {                                                       // sitting in the sleigh, then startled
        const scared = m > 7 && m < 8 ? Math.sin((m - 7) * 40) * 0.5 : 0;
        santa.arms[1].rotation.z = 2.0 + Math.sin(t * 6) * 0.3 + scared * 0.5; santa.arms[1].rotation.x = 0; santa.arms[0].rotation.x = -0.9; santa.arms[0].rotation.z = 0.1; santa.head.rotation.y = Math.sin(t * 1.3) * 0.4;
      } else if (m < 21.5) {
        freeSanta(); S.visible = true;
        if (m < 10.4) {                                                    // he is jolted over the side of the sleigh, climbs out over the rim and tumbles down onto the roof
          const u = (m - 8) / 2.4, hu = Math.min(1, Math.max(0, (u - 0.06) / 0.74)), yS = sleigh.rotation.y + Math.PI / 2;
          S.rotation.set(-(1.2 + Math.PI * 2) * sm01(0, 1, (u - 0.3) / 0.7), yS + wrapA(hd - yS) * sm01(0, 1, u * 1.6), 0.5 * Math.sin(Math.PI * u));
          vQ.setFromEuler(eL.set(-1.2, hd, 0, "YXZ")); CE.copy(CL).applyQuaternion(vQ).add(L0); C0.copy(fs); C0.y += 2.4;
          C1.set(lerp(C0.x, CE.x, hu), lerp(C0.y, CE.y, u * u) + 3.4 * Math.sin(Math.PI * Math.min(1, u / 0.3)), lerp(C0.z, CE.z, hu)); putAbout(C1);
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 1.9 + Math.sin(t * 12 + i) * 0.35); a.rotation.x = Math.sin(t * 9 + i) * 0.7; });
          santa.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 9 + i * 2) * 1.0));
        } else if (m < 12.6) {                                             // lands on his back, bounces once and lies there dazed
          const v = Math.min(1, (m - 10.4) / 0.7), bounce = 2.4 * Math.sin(Math.PI * v) * (1 - v);
          S.rotation.set(-1.2, hd, 0); vQ.setFromEuler(S.rotation); CE.copy(CL).applyQuaternion(vQ).add(L0); CE.y += bounce; putAbout(CE);
          limp(); santa.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 5 + i) * 0.1)); santa.head.rotation.y = Math.sin(t * 5) * 0.4 * (m > 11.2 ? 1 : 0.2);
        } else if (m < 13.6) {                                             // props himself up on his hands: sits up
          const k = sm01(0, 1, m - 12.6);
          S.position.copy(L0); S.rotation.set(-1.2, hd, 0); santa.body.rotation.x = 1.2 * k;
          santa.arms.forEach((a, i) => { a.rotation.x = 0.7 * k; a.rotation.z = aw(i, 0.35); }); santa.legs.forEach((l) => (l.rotation.x = 0)); santa.head.rotation.x = 0.25 * k; santa.head.rotation.y = Math.sin(t * 4) * 0.25;
        } else if (m < 14.8) {                                             // rocks up onto his feet (his back stays straight, his hips swing up over them)
          const k = sm01(0, 1, (m - 13.6) / 1.2);
          S.position.copy(L0); S.rotation.set(-1.2 * (1 - k), hd, 0); santa.body.rotation.x = 1.2 * (1 - k);
          santa.arms.forEach((a, i) => { a.rotation.x = 0.7 * (1 - k); a.rotation.z = aw(i, 0.35 + 0.1 * k); }); santa.legs.forEach((l) => (l.rotation.x = 0)); santa.head.rotation.x = 0.25 * (1 - k);
        } else if (m < 15.4) {                                             // shakes his head
          S.position.copy(L0); S.rotation.set(0, hd, 0); santa.head.rotation.y = Math.sin((m - 14.8) * 16) * 0.6; limp(); santa.legs.forEach((l) => (l.rotation.x = 0));
        } else if (m < 18.6) {                                             // walks to the chimney with his bag
          const u = (m - 15.4) / 3.2, ph = t * 9;
          S.position.set(lerp(L0.x, SPT.x, u), lerp(L0.y, SPT.y, u), lerp(L0.z, SPT.z, u)); S.rotation.set(0, hd, 0); stride(santa, ph); santa.head.rotation.y = 0;
        } else if (m < 19.4) {                                             // turns to the chimney and bends forward to jump
          const u = sm01(0, 1, m - 18.6); S.position.copy(SPT); S.rotation.set(0, hd + wrapA(hc - hd) * Math.min(1, u * 2), 0);
          santa.body.rotation.x = 0.35 * Math.sin(Math.PI * Math.max(0, u - 0.3) / 0.7 * 0.5);
          santa.legs.forEach((l) => (l.rotation.x = 0)); santa.arms.forEach((a, i) => { a.rotation.x = -0.3 * u; a.rotation.z = aw(i, 0.35); });
        } else if (m < 20.9) {                                             // the big hop up and over the flue
          const u = (m - 19.4) / 1.5;
          S.position.set(lerp(SPT.x, FL.x, u), lerp(SPT.y, FL.y, u) + 4 * 7 * u * (1 - u), lerp(SPT.z, FL.z, u)); S.rotation.set(0, hc, 0);
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 2.1); a.rotation.x = 0; }); santa.legs.forEach((l, i) => (l.rotation.x = (i ? -1 : 1) * 0.5));
        } else {                                                           // drops feet first down the chimney (the chimney hides him as he goes in)
          const u = Math.min(1, (m - 20.9) / 0.6);
          S.position.set(FL.x, FL.y - 12 * u * u, FL.z); S.rotation.set(0, hc, 0);
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 2.1); a.rotation.x = 0; }); santa.legs.forEach((l) => (l.rotation.x = 0)); if (u >= 1) S.visible = false;
        }
      } else if (m < T_TIP + 2.2) {                                        // up out of the chimney, a wave on top, then he topples backward off the house
        S.visible = true; bag.visible = false; freeSanta();
        const top = hp(CHX, FLUE, CHZ, V1);
        if (m < 26.2) {                                                    // rises out of the chimney with his arms up
          const u = sm01(0, 1, (m - 25) / 1.2); if (m < 25) S.visible = false;
          S.position.set(top.x, top.y - 11 * (1 - u), top.z); S.rotation.set(0, hc, 0);
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 2.1); a.rotation.x = 0; }); santa.legs.forEach((l) => (l.rotation.x = 0));
        } else if (m < T_TIP) {                                            // stops at the top and shakes his arms about
          const k = (m - 26.2) / (T_TIP - 26.2);
          S.position.copy(top); S.rotation.set(-0.1 * k, hc, Math.sin(t * 5) * (0.05 + 0.16 * k));
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 2.0 + Math.sin(t * 13 + i * 3.1) * 0.25); a.rotation.x = Math.sin(t * 9 + i * 2) * 0.35; }); santa.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 7 + i * 3) * 0.12 * (1 + k * 2)));
        } else {                                                           // the fall: backward off the roof, twisting round to land on his back along the street
          const u = (m - T_TIP) / 2.2, hu = u ** 1.4;
          S.position.set(lerp(top.x, FEET.x, hu), lerp(top.y, FEET.y, u * u), lerp(top.z, FEET.z, hu)); S.rotation.set(-(Math.PI / 2) * Math.min(1, u ** 1.25 * 1.05), hc + wrapA(psiL - hc) * sm01(0, 1, u * 1.2), 0);
          santa.arms.forEach((a, i) => { a.rotation.z = aw(i, 1.9 + Math.sin(t * 11 + i) * 0.35); a.rotation.x = Math.sin(t * 8.5 + i) * 0.7; }); santa.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 9.5 + i * 2) * 0.9));
        }
      } else {
        // ---- on the road: he lies along the street (head towards the ambulance), half-sits and holds his head, lies back as the medics arrive, is lifted and carried head first round the corner and slid into the back of the van
        const s = m - STOP, sinceHit = m - T_HIT; stretch(s);
        S.visible = s < T_S1 + 0.6; S.scale.setScalar(SS); bag.visible = false;
        const sit = sm01(0, 1, (m - T_SIT) / 2.0) * (1 - sm01(0, 1, (s - T_BACK) / 0.9));
        const bounce = sinceHit < 0.7 ? 1.6 * Math.sin(Math.PI * sinceHit / 0.7) * (1 - sinceHit / 0.7) : 0;
        ground = true; lift = bounce + STR.rise + 0.1 * Math.cos(2 * t * PHR) * Math.min(1, (STR.v + STR.vS) / 5);   // held at the medics' hips, so he bobs with their steps
        sPos(STR.t, STR.o, 0, V2); V2.x -= STR.ax * SL; V2.z -= STR.az * SL;      // the root is at his feet
        S.position.set(V2.x, 0, V2.z); S.rotation.set(-Math.PI / 2, Math.atan2(-STR.ax, -STR.az), 0);
        santa.body.rotation.x = 0.95 * sit;
        const rub = Math.max(0, Math.sin(t * 0.9)) * sit, wob = Math.sin(t * 5.5) * rub;
        // ---- limp: whenever he is not holding himself up (just after the landing, lying back, on the way to the van) nothing is stiff: the arms and legs lie where they fall, the head rolls, and
        // once he is lifted the arms hang and everything follows the medics' steps a moment late. Half-sitting is the one thing he does himself.
        const wa = Math.min(1, (STR.v + STR.vS) / 5), pb = t * PHR;                       // how hard the medics are walking, and their stride phase
        const hang = sm01(0.45, 1, STR.cLift), tuck = sm01(0, 1, (STR.rise - 2.2) / 1.44);   // lifted: the arms drop and hang; level with the van's floor: they lie along him again
        const flop = sinceHit < 2.8 ? Math.exp(-3.2 * sinceHit) * Math.sin(15 * sinceHit) : 0;   // everything flops about for a moment after the landing and settles
        const swA = (k: number) => Math.sin(pb + k) * wa;
        const A0x = lerp(lerp(0.3, 1.3 + 0.2 * swA(0.9), hang), 0.12, tuck), A1x = lerp(lerp(0.1, 1.3 + 0.2 * swA(1.7), hang), 0.12, tuck);
        const A0z = lerp(lerp(-0.78 - 0.35 * flop, -0.12 - 0.07 * swA(2.6), hang), -0.3, tuck), A1z = lerp(lerp(1.8 + 0.35 * flop, 0.12 + 0.07 * swA(3.4), hang), 0.3, tuck);
        const Hx = lerp(lerp(-0.12, -0.38 + 0.1 * swA(1.2), hang), -0.1, tuck), Hy = lerp(lerp(0.85 + 0.3 * flop, 0.3 * Math.sin(pb * 0.5) * wa + 0.25, hang), 0.15, tuck), Hz = lerp(lerp(0.5 - 0.3 * flop, 0.2 + 0.1 * swA(0.3), hang), 0.1, tuck);
        santa.arms[0].rotation.x = lerp(A0x, 0.7, sit); santa.arms[0].rotation.z = lerp(A0z, -0.4, sit);                            // half-sitting: his far arm is braced behind him, straight
        santa.arms[1].rotation.x = lerp(A1x, -0.42, sit) + 0.1 * wob; santa.arms[1].rotation.z = lerp(A1z, 2.29, sit);               // the near arm comes up beside his head ...
        santa.head.rotation.set(lerp(Hx, 0.25, sit), lerp(Hy, Math.sin(t * 0.7) * 0.1, sit), lerp(Hz, 0, sit));
        { const lo = (1 - hang) * (1 - sit); santa.body.rotation.y = 0.34 * lo + 0.1 * flop * lo; santa.body.rotation.z = (0.17 + 0.12 * flop) * lo; }   // lying, the shoulders are turned and the back curves a little: nothing is held straight
        santa.legs.forEach((l, i) => { const sg = i ? 1 : -1, lz = lerp(i ? 0.36 : -0.52, sg * 0.1, hang) + sg * 0.12 * flop, lx = (i ? -0.18 : 0.12) * (1 - hang) + 0.06 * swA(0.5 + 2.2 * i) * hang; l.rotation.set(lerp(lx, 0, sit), sg * lerp(0.55, 0.4, hang) * (1 - sit), lerp(lz, sg * 0.12, sit)); });   // the legs fall apart and the toes flop outwards
        after = () => { const f0 = santa.forearms[0].rotation, f1 = santa.forearms[1].rotation; f0.x = lerp(f0.x, -0.06, sit); f1.x = lerp(f1.x, -(0.2 + 0.96 * sit) - 0.22 * wob, sit); };   // ... the elbow bent so the mitten rests on the side of his head and rubs it; limp, the elbows are left to hang
      }
      santa.limit(fdt); santa.finish(fdt);                                 // a pose that changes in one frame glides; then elbows, knees, wrists and the bend of his back follow whatever pose he is in
      if (after) after();                                                  // poses that need an elbow or knee of their own go on top
      lieSh.visible = false;
      if (ground) {                                                        // he lies ON the road: his height comes from the pose he is in, so his back (or his seat, or his heels) just touches it; frozen once he is lifted
        if (!yLieSet) { yLieSet = true; yLieS = YL; }
        if (STR.cLift < 0.01) yLieS += (groundOf(santa) - yLieS) * (1 - Math.exp(-fdt * 16));
        S.position.y = yLieS + lift;
        lieSh.visible = true; lieSh.position.set(S.position.x, 0.17, S.position.z); lieSh.rotation.y = Math.atan2(dir.x, dir.z);
      }
      // ---- the crack in the road appears when he lands: a big patch of it, long ways along the street, with him in the middle
      { const hit = m >= T_HIT && m < STOP + T_GO + 6.5; crack.visible = hit; const ck = hit ? Math.min(1, (m - T_HIT) * 8) * (1 - sm01(0, 1, (m - (STOP + T_GO + 3.5)) / 3)) : 0, cms = crack.userData.mats as THREE.MeshBasicMaterial[]; cms[0].opacity = 0.9 * ck; cms[1].opacity = ck; cms[0].color.setScalar(1 - 0.62 * curEnv.night);   // the broken road is not lit by itself: after dark it is as dim as the road round it
        sPos(tS, offM, 0.12, crack.position); crack.rotation.y = Math.atan2(dir.x, dir.z); crack.scale.setScalar(CRK * Math.min(1, 0.25 + (m - T_HIT) * 3)); }
      if (m >= T_HIT && m < T_HIT + 0.1 && t - lastDust > 1) { lastDust = t; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; puff(sPos(tS, offM, 0.3, V1), t, Math.cos(a) * 5, Math.sin(a) * 5, 5); } }
      // ---- the cars stop while he lies on the road, and nobody starts to cross it
      codeHalt.on = m >= T_TIP && m < STOP + T_W0 + 0.84 * (T_W1 - T_W0); codeHalt.noCross = true;   // the traffic moves again once the stretcher is off the road
      // ---- the ambulance races down the road, slides off it into the dirt on the market side, swings round and stops with its back to Santa and its nose pointing to the right; later it pulls away round to the right
      if (m >= T_AMB && m < STOP + T_GO + 6) {
        if (!ambSpawned) { ambSpawned = true; for (const c of vehs) if (c.dirn > 0 && c.t > tS - 20) { c.t = T_MIN - 30; c.v = 0; } }   // anyone still ahead in its lane gets out of its way
        amb.g.visible = true;
        const s = m - STOP; let ct = 330 - VA * (m - T_AMB), co = 42.5, yawE = Math.PI, speed = VA, lean = 0, brake = 0;
        if (m >= T_B && m < STOP) {
          const u = (m - T_B) / DB, k = sm01(0.3, 0.95, u);
          ct = AT + D0 * (1 - u) ** 2; co = lerp(42.5, AOFF, sm01(0.45, 1, u)); speed = 2 * D0 / DB * (1 - u);
          yawE = Math.PI * (1 + 0.5 * k); lean = 0.16 * Math.sin(Math.PI * k); brake = -0.05 * (1 - u);
        } else if (m >= STOP) {
          ct = AT; co = AOFF; yawE = 1.5 * Math.PI; speed = 0;
          if (s >= T_GO) {                                                 // pulls away: a little forward, then round to the right and off down the street towards the camera
            const a = s - T_GO, D = 7 * a * a, R = 14, d1 = 3; speed = 14 * a; brake = 0.035;
            if (D < d1) co = AOFF + D;
            else if (D < d1 + R * Math.PI / 2) { const ph = (D - d1) / R; ct = AT - R + R * Math.cos(ph); co = AOFF + d1 + R * Math.sin(ph); yawE = 1.5 * Math.PI - ph; lean = -0.1 * Math.sin(2 * ph); }
            else { ct = AT - R - (D - d1 - R * Math.PI / 2); co = AOFF + d1 + R; yawE = Math.PI; }
          }
        }
        sPos(ct, co, 0.06, amb.g.position); amb.g.rotation.y = carYaw + yawE; amb.g.updateMatrixWorld(true);
        amb.body.rotation.x = lean; amb.body.rotation.z = brake;
        for (const w of amb.wheels) w.rotation.z -= speed * 0.016 / (amb.R * AS);
        amb.flash(t, 1); amb.night(curEnv.night);
        amb.openDoors(sm01(0, 1, (s - 3.6) / 1.2) * (1 - sm01(0, 1, (s - T_D0) / (T_D1 - T_D0))));
        if (((m >= T_B && m < STOP) || (s >= T_GO && s < T_GO + 2.4)) && t - lastDust > 0.05) { lastDust = t; for (const sz of [-4.5, 4.5]) { const wp = V1.set(-4.9, 0.4, sz); amb.g.localToWorld(wp); puff(wp, t, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 5.5, co > 52 ? 0xb69d7e : 0xdde3ee); } }
        if (m >= T_B && s < T_GO + 3.0) { ambBox.x = amb.g.position.x; ambBox.z = amb.g.position.z; ambBox.s = Math.cos(amb.g.rotation.y); ambBox.c = -Math.sin(amb.g.rotation.y); if (!dynBoxes.length) dynBoxes.push(ambBox); }   // the strollers walk round it
        else dynBoxes.length = 0;
      } else { if (m >= STOP + T_GO + 6) amb.g.visible = false; dynBoxes.length = 0; }
      // ---- the crew: two medics get out of the cab, run across to Santa, lift him and carry him head first round the corner to the back of the van, slide him in, shut the doors and drive off
      {
        const s = m - STOP; stretch(s);
        const turnTo = (a: Wobbly3D, yaw: number, k = 10) => { a.root.rotation.y += wrapA(yaw - a.root.rotation.y) * (1 - Math.exp(-fdt * k)); };
        const crew = (md: Wobbly3D, side: number, t0: number, run: ReturnType<typeof mkPoly>, back: ReturnType<typeof mkPoly>, st: number[], end: number[], bk: number[]) => {
          const tArr = t0 + runT(run.L), tB0 = T_S1 + 0.9, tHome = T_D1 + 0.2 + back.L / WALKB;     // when he gets to his place beside Santa, when he has stepped back from the doors, when he is back at the cab
          if (s < t0 || s >= tHome) { md.root.visible = false; return; }
          const first = !md.root.visible; md.root.visible = true; const P = md.root.position;
          let amp = 0, ph = t * PHR, yaw = md.root.rotation.y, reach: number | null = null, k = 10;
          if (s < tArr) { const [rd, rv] = runD(s - t0, run.L); yaw = polyAt(run, rd, P); amp = Math.min(1.4, rv / 9.6); ph = t * PHR; k = 14; }
          else if (s < T_ST0) { sPos(st[0], st[1], 0, P); yaw = Math.atan2(-side * dir.x, -side * dir.z); reach = -0.6; k = 8; }
          else if (s < T_S1) {                                             // steps in beside him, takes hold and carries: the feet medic behind (looking the way they go), the head medic in front
            const stp = sm01(0, 1, (s - T_ST0) / 0.8), al = side > 0 ? lerp(STH, 1.0, STR.aside) : STH, lat = side > 0 ? 2.4 * STR.aside : 0;
            sPos(st[0], st[1], 0, V2); sPos(STR.t + side * al * STR.a + lat, STR.o - (side > 0 ? STR.slide : 0) + side * al * STR.b, 0, V1);
            P.set(lerp(V2.x, V1.x, stp), 0, lerp(V2.z, V1.z, stp)); yaw = Math.atan2(STR.ax, STR.az);
            const carry = side < 0 ? -0.9 - 0.55 * sm01(0, 1, (STR.rise - 2.2) / 1.4) : 0.8 * (1 - sm01(0.3, 1, STR.aside));
            reach = lerp(-0.6, carry, stp); amp = Math.min(1.2, (STR.v + STR.vS) / 9.6); ph = t * PHR;
          }
          else if (s < tB0) { const u = sm01(0, 1, (s - T_S1) / 0.9); sPos(lerp(end[0], bk[0], u), lerp(end[1], bk[1], u), 0, P); yaw = Math.atan2(STR.ax, STR.az); reach = side < 0 ? -0.5 : 0; amp = 0.5 * Math.sin(Math.PI * u); ph = t * PHR * 0.8; }
          else if (s < T_D1) { sPos(bk[0], bk[1], 0, P); yaw = Math.atan2(nrm.x, nrm.z); k = 8; }   // stands back while the doors swing shut
          else { const [wd, wv] = walkD(s - T_D1); yaw = polyAt(back, wd, P); amp = Math.min(1, wv / 9.6); ph = t * PHR; k = 12; }
          if (first) md.root.rotation.y = yaw; else turnTo(md, yaw, k);
          stride(md, ph, amp);
          if (reach !== null) md.arms.forEach((a, i) => { a.rotation.x = reach!; a.rotation.z = aw(i, 0.15); });
          md.limit(fdt); md.finish(fdt);
        };
        crew(medics[0], -1, 0.3, polyF, backF, stF, [AT, DOORS - DST - SL + SLIDE - STH], bkF);       // gets out on the camera's side and takes his feet
        crew(medics[1], 1, 0.8, polyH, backH, stH, [AT + 2.4, DOORS - DST - SL + 1.0], bkH);          // gets out on the far side and takes his head
      }
    };
    let fallY = 0, lastFlakeT = 0, fdt = 1 / 60;
    const updateEvents = (t: number) => {
      const w = evt(t, 40, 9, 8); waveU = w;
      const f = evt(t, 55, 30, 20), fo = f < 0 ? 0 : Math.min(1, f * 8, (1 - f) * 8);
      // it is always snowing; the flurry makes it fall faster, thicker and bigger
      fallY += Math.max(0, t - lastFlakeT) * (4.5 + 6 * fo); lastFlakeT = t; flakes.visible = true; flakeMat.opacity = 0.85 + 0.15 * fo; flakeMat.size = 3.3 + 1.5 * fo;
      { for (let i = 0; i < FLAKES; i++) { const y = ((fy[i] - fallY + 2000) % 55); fpos[i * 3] = fx[i] + Math.sin(t * 0.8 + fph[i]) * 1.6; fpos[i * 3 + 1] = y; fpos[i * 3 + 2] = fz[i] + Math.cos(t * 0.6 + fph[i]) * 1.2; } flakeGeo.attributes.position.needsUpdate = true; }
      const cyc = t < SLEIGH_OFFSET ? -1 : Math.floor((t - SLEIGH_OFFSET) / SLEIGH_PERIOD);
      if (cyc !== sleighCycle) { sleighCycle = cyc; sleighOn = cyc >= 0 && santaOk() && curEnv.night > 0.7; }
      const m = t - SLEIGH_OFFSET - cyc * SLEIGH_PERIOD, sU = sleighOn && cyc >= 0 && m < SLEIGH_DUR ? m / SLEIGH_DUR : -1;
      const cm = codeM(t);
      if (cm >= 0) tickCode(t, cm);
      else { if (codeWas) endCode(); sleigh.visible = sU >= 0; if (sU >= 0) tickSleigh(t, sU); }
    };
    const animateFestive = (t: number) => {
      const n = curEnv.night, glow = 0.5 + 0.9 * n;
      for (let k = 0; k < bulbBase.length; k++) {
        const tw = 0.62 + 0.38 * Math.sin(t * 2.6 - bulbPh[k]) + 1.2 * waveAmt(bulbT[k]);
        cTmp.copy(bulbBase[k]).multiplyScalar(glow * tw); bulbs.setColorAt(k, cTmp); halos.setColorAt(k, cTmp); hq.set(haloPos[k * 3], haloPos[k * 3 + 1], haloPos[k * 3 + 2]); hM.compose(hq, camera.quaternion, hS); halos.setMatrixAt(k, hM);
      }
      bulbs.instanceColor!.needsUpdate = true; halos.instanceColor!.needsUpdate = true; halos.instanceMatrix.needsUpdate = true; haloMat.opacity = 0.3 + n * 0.3;
      smokeTint.set("#b4bccb").lerp(new THREE.Color("#5b6486"), n);
      for (const p of puffs) {
        const u = (((t / p.life + p.ph) % 1) + 1) % 1;
        p.s.position.set(p.x + u * 9 + Math.sin(t * 0.6 + p.wob) * u * 1.8, p.y + u * 15, p.z + Math.cos(t * 0.5 + p.wob) * u * 1.2);
        const sz = 3.2 + u * 10; p.s.scale.set(sz, sz, 1);
        (p.s.material as THREE.SpriteMaterial).opacity = 0.85 * Math.min(1, u * 8) * (1 - u) ** 1.4; (p.s.material as THREE.SpriteMaterial).color.copy(smokeTint);
      }
    };
    // ---------------- the little scenes that happen every so often (a delivery, a snowball fight, carol singers ...)
    const groundAt = (x: number, z: number) => {                         // how high the ground is: the sidewalk, and the ramp, steps and stoop of a front-door path
      const dx = x - X0, dz = z - Z0, t = dx * dir.x + dz * dir.z, off = dx * nrm.x + dz * nrm.z, i = Math.round(t / SP);
      if (i >= 0 && i < houseList && Math.abs(t - i * SP) < 3.4 && off + HB < 21.6) return frontY(off + HB);
      return sideLift(off) * SW_H;
    };
    let truckCar: Car | null = null, pizzaCar: Car | null = null;
    const scenes = createScenes({
      sc, low, at, toStreet: (x, z) => ({ t: (x - X0) * dir.x + (z - Z0) * dir.z, off: (x - X0) * nrm.x + (z - Z0) * nrm.z }), alongYaw: Math.atan2(dir.x, dir.z),
      houseCount: houseList, spacing: SP, setback: HB, door: (i) => houseDoors[i], groundAt, night: () => curEnv.night, vehs, folk,
      truck: () => truckCar ??= (() => { const m = buildCar(4); disposables.push({ dispose: m.dispose } as unknown as THREE.Material); addFx(m); return m; })(),
      pizzaTruck: () => pizzaCar ??= (() => { const m = buildPizzaTruck(); disposables.push({ dispose: m.dispose } as unknown as THREE.Material); addFx(m); return m; })(),
      seatDriver: (m) => bank.swap(m), puffTex: smokeTex, glowTex, codeBusy: () => codeWas || (codeOn() && curEnv.night > 0.3), own: (d) => { disposables.push(d); },
      laneFar: LANE_FAR, crossing: CT, kerb: SW1, whiteOnRoad: () => vehs.some((v) => v.m === pool[4]), vanOnRoad: () => vehs.some((v) => v.m === pool[5]),
    }, !window.__xmasManual, reduce);
    const step = (dt: number) => {
      fdt = dt; time += dt; envClock += dt; updateEvents(time); animateFestive(time);
      if (envClock > 0.5) { envClock = 0; curEnv = envNow(); applyEnv(curEnv); }
      tickCars(dt, time);
      scenes.update(time, dt);
      for (const k of crowd) tickWalker(k, dt, time);
      for (const v of vends) tickVend(v, dt, time);
      { const on = Math.floor(time * 1.8) % 2; blink.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.set(i % 2 === on ? "#ffb020" : "#3a2a10")); }
      place(time);
    };
    const frame = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); renderer.render(sc, camera); raf = requestAnimationFrame(frame); };
    place(0);
    crowd.forEach((k) => tickWalker(k, 0.016, 0));

    if (window.__xmasManual) {
      window.__xmas = {
        step: (dt: number, n = 1) => { for (let i = 0; i < n; i++) step(dt); },
        render: () => renderer.render(sc, camera), renderWith: (c: THREE.Camera) => renderer.render(sc, c),
        setHour: (h: number) => { window.__xmasHour = h; curEnv = envNow(); applyEnv(curEnv); },
        clock: () => time, camera, crowd, vehs, pool, scenes, folk, groundAt, vends, shopSpots, poles, stallBoxes, slots, groupBlocked, WP, scene: sc, santa, medics, sleigh, amb, crack, at, codeInfo: () => ({ tS, offM, AT, AOFF, AS, SL, STOP, T_AMB, T_B, T_HIT, T_SIT, YL, Lp, FEET: FEET.toArray(), psiL, dir: dir.toArray(), nrm: nrm.toArray(), T: { T_BACK, T_ST0, T_L0, T_W0, T_W1, T_S0, T_S1, T_D0, T_D1, T_GO }, runs: [polyF.L, polyH.L, backF.L, backH.L] }),
        snap: () => crowd.map((k) => ({ i: k.i, mode: k.mode, x: +k.x.toFixed(1), z: +k.z.toFixed(1), slot: k.slot, sp: +k.speed.toFixed(2) })),
      };
    } else {
      raf = requestAnimationFrame(frame);
      const el = renderer.domElement;
      const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); };
      const back = () => { last = performance.now(); raf = requestAnimationFrame(frame); };
      el.addEventListener("webglcontextlost", lost); el.addEventListener("webglcontextrestored", back);
      cleanup.push(() => { el.removeEventListener("webglcontextlost", lost); el.removeEventListener("webglcontextrestored", back); });
    }
  } catch (e) { teardown(); throw e; }
  return teardown;
}
