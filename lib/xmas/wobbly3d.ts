// A real 3D Wobbly (rebuilt from the sprite parts) with normal winter outfits as real 3D pieces.
// Units are the old rig units (a Wobbly is ~10 tall). Faces +z, feet at y=0.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const SKIN: Record<string, string> = { red: "#f4474c", orange: "#f48247", blue: "#47b6f4", pink: "#f48ccd", purple: "#a262ea", teal: "#4cd1af", yellow: "#f4d547", green: "#4ad646" };

export type Coat = { kind: "puffer" | "parka" | "wool" | "knit"; color: string };
export type Hat =
  | { kind: "beanie"; color: string; stripe?: string; pom?: string; flat?: boolean }     // flat: a snug cap with no bobble on top
  | { kind: "earmuffs"; color: string }
  | { kind: "hood"; fur: string }
  | { kind: "elf"; color: string; trim: string; bell?: string }        // tall elf hat whose tip curls over, with a jingle bell
  | { kind: "santa"; color: string; trim: string }                     // floppy santa hat with a fluffy rim and a big pom
  | { kind: "antlers"; band: string; bell?: string }                   // reindeer antlers on a headband
  | { kind: "flaps"; color: string; stripe?: string; pom?: string };    // knit cap with ear flaps, braids and a pom
export type Outfit = {
  id: string; name: string; skin: string; coat: Coat; pants: string; boots: string; mittens: string; hat?: Hat;
  trim?: string;        // fluffy trim on the hem and cuffs
  belt?: string;        // belt colour (wool coats and parkas)
  tights?: string;      // second colour for candy-striped legs
  furBoots?: boolean;   // fluffy cuffs on the boots
};

export const WINTER: Outfit[] = [
  { id: "red-candy", name: "Red puffer, elf hat, candy stripes", skin: "yellow", coat: { kind: "puffer", color: "#d6322e" }, pants: "#f4f6fa", tights: "#d6322e", boots: "#2f6b45", furBoots: true, mittens: "#f4f6fa", hat: { kind: "elf", color: "#2c8a52", trim: "#f4f6fa", bell: "#e3b23c" } },
  { id: "green-parka", name: "Pine parka with a fluffy hem", skin: "yellow", coat: { kind: "parka", color: "#23804a" }, trim: "#f4f6fa", belt: "#d6322e", pants: "#3a3f4a", boots: "#7a4b2c", furBoots: true, mittens: "#d6322e", hat: { kind: "hood", fur: "#f4f6fa" } },
  { id: "red-knit", name: "Reindeer sweater and ear-flap cap", skin: "yellow", coat: { kind: "knit", color: "#c4303a" }, pants: "#2c8a52", tights: "#d6322e", boots: "#5a3b27", mittens: "#2c8a52", hat: { kind: "flaps", color: "#f2e8d5", stripe: "#2c8a52", pom: "#d6322e" } },
  { id: "green-knit", name: "Snowman sweater, santa hat", skin: "yellow", coat: { kind: "knit", color: "#2c8a52" }, pants: "#3b4a6c", boots: "#3a2a22", furBoots: true, mittens: "#d6322e", hat: { kind: "santa", color: "#d6322e", trim: "#f4f6fa" } },
  { id: "snow-puffer", name: "Snow puffer, red earmuffs", skin: "yellow", coat: { kind: "puffer", color: "#eef2f8" }, pants: "#d6322e", tights: "#f4f6fa", boots: "#6b4a32", mittens: "#d6322e", hat: { kind: "earmuffs", color: "#d6322e" } },
  { id: "mint-puffer", name: "Mint puffer, pink bobble hat", skin: "yellow", coat: { kind: "puffer", color: "#46c2a4" }, pants: "#f48ccd", tights: "#f4f6fa", boots: "#f4f6fa", furBoots: true, mittens: "#f48ccd", hat: { kind: "beanie", color: "#f48ccd", stripe: "#f4f6fa", pom: "#f4f6fa" } },
  { id: "wool-plum", name: "Burgundy wool coat, gold belt, gold elf hat", skin: "yellow", coat: { kind: "wool", color: "#9b2848" }, belt: "#e3b23c", pants: "#2b3445", boots: "#2b2b33", mittens: "#f4f6fa", hat: { kind: "elf", color: "#e3b23c", trim: "#f4f6fa", bell: "#d6322e" } },
  { id: "blue-knit", name: "Icy blue sweater, tree and bobble hat", skin: "yellow", coat: { kind: "knit", color: "#3f86d6" }, pants: "#d6322e", tights: "#f4f6fa", boots: "#5a3b27", furBoots: true, mittens: "#d6322e", hat: { kind: "beanie", color: "#d6322e", stripe: "#f4f6fa", pom: "#f4f6fa" } },
];

export const SANTA: Outfit = { id: "santa", name: "Santa", skin: "yellow", coat: { kind: "wool", color: "#c0272d" }, trim: "#f6f9ff", belt: "#1d1d22", pants: "#c0272d", boots: "#1d1d22", mittens: "#f6f9ff", hat: { kind: "santa", color: "#c0272d", trim: "#f6f9ff" } };

type Piece = { g: THREE.BufferGeometry; c: string; gloss?: boolean };
const pcs = (): Piece[] => [];
const X = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m); return g;
};
const ell = (rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, ay = 0) => X(new THREE.SphereGeometry(1, 28, 18), x, y, z, rx, ry, rz, ay);
const lerpTab = (tab: number[][], y: number) => {
  if (y <= tab[0][0]) return tab[0][1]; if (y >= tab[tab.length - 1][0]) return tab[tab.length - 1][1];
  for (let i = 1; i < tab.length; i++) if (y <= tab[i][0]) { const t = (y - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * t; }
  return tab[0][1];
};
/** open tube around the y axis; radius from a table, optional bumps */
function surf(y0: number, y1: number, tab: number[][], zs = 0.88, bump?: (y: number, a: number) => number, nY = 36, nA = 40) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nY; i++) { const y = y0 + ((y1 - y0) * i) / nY, r = lerpTab(tab, y);
    for (let j = 0; j <= nA; j++) { const a = (2 * Math.PI * j) / nA, b = bump ? bump(y, a) : 0; pos.push((r + b) * Math.sin(a), y, (r * zs + b) * Math.cos(a)); } }
  for (let i = 0; i < nY; i++) for (let j = 0; j < nA; j++) { const a = i * (nA + 1) + j, b = a + nA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const col = (g: THREE.BufferGeometry, c: string, band?: { c2: string; f: (x: number, y: number, z: number) => boolean }) => {
  const p = g.getAttribute("position"), a = new Float32Array(p.count * 3), c1 = new THREE.Color(c), c2 = band ? new THREE.Color(band.c2) : c1;
  for (let i = 0; i < p.count; i++) { const k = band && band.f(p.getX(i), p.getY(i), p.getZ(i)) ? c2 : c1; a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); return g;
};
const add = (L: Piece[], g: THREE.BufferGeometry, c: string, gloss = false, band?: { c2: string; f: (x: number, y: number, z: number) => boolean }) => { L.push({ g: col(g, c, band), c, gloss }); };

const matM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const matG = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x555555 });
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** smooth 0..1 ramp from e0 to e1 (e0 may be larger than e1) */
const ss = (e0: number, e1: number, x: number) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the skeleton
// bones, in the order the skinned body refers to them
const BI = { body: 0, chest: 1, leg: [2, 5], shin: [3, 6], foot: [4, 7], arm: [8, 11], fore: [9, 12], hand: [10, 13] };
type Infl = [number, number][];
/** writes the bone weights of every vertex of g (positions are in the part's own space) */
function skin(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => Infl) {
  const p = g.getAttribute("position"), n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const inf = f(p.getX(i), p.getY(i), p.getZ(i)).filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    let s = 0; for (const e of inf) s += e[1];
    inf.forEach((e, k) => { si[i * 4 + k] = e[0]; sw[i * 4 + k] = e[1] / s; });
  }
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
}
/** thigh, shin and foot. The knee sits at y -1.5 and the ankle at -2.55 (leg space, hip at the origin); `foot` pieces turn with the ankle as one stiff boot */
const legWeights = (i: number, foot: boolean) => (_x: number, y: number): Infl => {
  const wf = foot ? ss(-2.0, -2.3, y) : ss(-2.25, -2.85, y), ws = (1 - wf) * ss(-1.15, -1.85, y);
  return [[BI.leg[i], 1 - wf - ws], [BI.shin[i], ws], [BI.foot[i], wf]];
};
/** upper arm, forearm and hand: elbow at y -1.65, wrist at -2.85 (arm space, shoulder at the origin); `hand` pieces (the mitten) turn with the wrist as one */
const armWeights = (i: number, hand: boolean) => (_x: number, y: number): Infl => {
  const wh = hand ? 1 : ss(-2.6, -3.05, y), wf = (1 - wh) * ss(-1.3, -2.0, y);
  return [[BI.arm[i], 1 - wh - wf], [BI.fore[i], wf], [BI.hand[i], wh]];
};
/** the body: the waist (y 0.6) blends the pelvis into the chest, and below it the coat skirt follows the thigh on its own side, so a coat swings with every step and rides up when he sits */
const torsoWeights = (x: number, y: number): Infl => {
  const wc = ss(0.1, 1.1, y), f = 0.62 * ss(-0.15, -1.75, y) * (1 - wc), tr = ss(-0.9, 0.9, x);
  return [[BI.chest, wc], [BI.body, (1 - wc) * (1 - f)], [BI.leg[0], (1 - wc) * f * (1 - tr)], [BI.leg[1], (1 - wc) * f * tr]];
};

const indexed = (g: THREE.BufferGeometry) => { if (!g.index) { const n = g.getAttribute("position").count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); } return g; };
/** one merged geometry from the matte pieces, one from the glossy ones */
function merge(L: Piece[]): [THREE.BufferGeometry | null, THREE.BufferGeometry | null] {
  const m = (gloss: boolean) => { const gs = L.filter((p) => !!p.gloss === gloss).map((p) => indexed(p.g)); const g = gs.length ? mergeGeometries(gs, false)! : null; if (g) g.userData.shared = true; return g; };
  return [m(false), m(true)];
}
const shade = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
/** fluffy trims and poms used to be roughened with random jitter; they are smooth now (kept as a pass-through so the trims read as clean rounds) */
const jit = (g: THREE.BufferGeometry, _amt: number) => g;

/** a round tube along a curve in the XY plane (or YZ with up=X) whose thickness changes along its length: used for floppy hat tips and curly bits */
function tube(path: (u: number) => THREE.Vector3, rad: (u: number) => number, nSeg = 18, nRad = 14, up = new THREE.Vector3(0, 0, 1)) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nSeg; i++) {
    const u = i / nSeg, p = path(u), tg = path(Math.min(1, u + 0.01)).sub(path(Math.max(0, u - 0.01))).normalize(), nr = new THREE.Vector3().crossVectors(tg, up).normalize(), r = rad(u);
    for (let j = 0; j <= nRad; j++) { const a = (2 * Math.PI * j) / nRad; pos.push(p.x + nr.x * Math.cos(a) * r + up.x * Math.sin(a) * r, p.y + nr.y * Math.cos(a) * r + up.y * Math.sin(a) * r, p.z + nr.z * Math.cos(a) * r + up.z * Math.sin(a) * r); }
  }
  for (let i = 0; i < nSeg; i++) for (let j = 0; j < nRad; j++) { const a = i * (nRad + 1) + j, b = a + nRad + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const ring = (rx: number, rz: number, y: number, r: number) => { const m = (rx + rz) / 2; return X(new THREE.TorusGeometry(1, r / m, 10, 44).rotateX(Math.PI / 2), 0, y, 0, rx, m, rz); };
const fluff = (rx: number, tube2: number, rz: number, y: number, amt = 0.1, sy = 1) => jit(X(new THREE.TorusGeometry(1, tube2, 8, 40).rotateX(Math.PI / 2), 0, y, 0, rx, sy, rz), amt);


// ---------------------------------------------------------------- building the body (once per outfit: every Wobbly in the same outfit shares the geometry)
interface Built { body: [THREE.BufferGeometry | null, THREE.BufferGeometry | null]; head: [THREE.BufferGeometry | null, THREE.BufferGeometry | null] }
const CACHE = new Map<string, Built>();

function buildHead(o: Outfit, sk: string): Piece[] {
    const H = pcs(), hy = 2.35;
    const skull = ell(2.86, 2.6, 2.55, 0, hy, 0); { const p = skull.getAttribute("position"); for (let i = 0; i < p.count; i++) if (p.getY(i) < hy) p.setY(i, hy + (p.getY(i) - hy) * 0.8); skull.computeVertexNormals(); }
    add(H, skull, sk, true);
    for (const s of [-1, 1]) { add(H, ell(0.42, 0.42, 0.2, s * 1.5, hy - 0.3, 2.13, s * 0.45), "#0b0b10"); }
    const h = o.hat;
    // a snug knit cap: a ribbed cuff that hugs the head (no flared brim) under a rounded crown
    const cap = (crown: string, cuff: string, st?: { c2: string; f: (x: number, y: number, z: number) => boolean }) => {
      add(H, surf(hy + 0.22, hy + 1.02, [[hy + 0.22, 2.97], [hy + 1.02, 2.78]], 0.9, undefined, 4, 40), cuff);
      const dome = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2); X(dome, 0, hy + 1.0, -0.02, 2.78, 1.95, 2.5); add(H, dome, crown, false, st);
    };
    if (h?.kind === "beanie") {
      const st = h.stripe ? { c2: h.stripe, f: (_x: number, y: number) => Math.floor((y - hy) / 0.5) % 2 === 0 } : undefined;
      cap(h.color, h.stripe || h.color, st);
      if (!h.flat) add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), 0, hy + 3.05, 0, 1.05, 1.05, 1.05), 0.16), h.pom || h.color);
    } else if (h?.kind === "flaps") {
      // a cosy knit cap with ear flaps, little braids and a pom
      const st = h.stripe ? { c2: h.stripe, f: (_x: number, y: number) => Math.floor((y - hy) / 0.5) % 2 === 0 } : undefined;
      cap(h.color, h.stripe || "#f4f6fa", st);
      for (const s2 of [-1, 1]) {
        // a small rounded flap that sits on the ear, with its top tucked under the cuff
        add(H, ell(0.5, 0.92, 0.8, s2 * 2.7, hy - 0.3, 0.12), h.color, false, st);
        add(H, jit(X(new THREE.IcosahedronGeometry(1, 1), s2 * 2.72, hy - 1.3, 0.12, 0.4, 0.4, 0.4), 0.1), h.pom || h.color);
      }
      add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), 0, hy + 3.05, 0, 1.05, 1.05, 1.05), 0.16), h.pom || h.color);
    } else if (h?.kind === "earmuffs") {
      add(H, X(new THREE.TorusGeometry(1, 0.13, 8, 32, Math.PI), 0, hy + 0.1, 0, 3.0, 3.0, 1), "#3a3a42");
      for (const s of [-1, 1]) add(H, ell(0.6, 1.05, 1.05, s * 3.0, hy + 0.05, 0), h.color);
    } else if (h?.kind === "elf" || h?.kind === "santa") {
      // a tall hat whose tip curls over (elf) or flops down and to the side (santa), on a big fluffy rim
      const elf = h.kind === "elf", y0 = hy + 0.84, Rc = elf ? 3.4 : 3.8, th = elf ? 2.0 : 2.3, r0 = 2.92, rot = elf ? 1.45 : 1.3, Y = new THREE.Vector3(0, 1, 0);
      const path = (u: number) => new THREE.Vector3(Rc * (1 - Math.cos(u * th)) * 0.85, y0 + Rc * Math.sin(u * th), 0);
      const cone = tube(path, (u) => 0.18 + (r0 - 0.18) * Math.pow(1 - u, elf ? 1.0 : 0.85), 24, 20); X(cone, 0, 0, -0.05, 0.9, 1, 1); cone.rotateY(rot); add(H, cone, h.color);
      add(H, fluff(2.88, 0.12, 2.62, hy + 0.58, 0.04, 2.8), h.trim);
      const tip = path(1); tip.x *= 0.9; tip.applyAxisAngle(Y, rot); tip.z -= 0.05;
      if (elf) { add(H, ell(0.62, 0.62, 0.62, tip.x, tip.y - 0.35, tip.z), (h as { bell?: string }).bell || "#e3b23c", true); }
      else add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), tip.x, tip.y - 0.5, tip.z, 1.0, 1.0, 1.0), 0.16), h.trim);
    } else if (h?.kind === "antlers") {
      add(H, X(new THREE.TorusGeometry(1, 0.17, 8, 32, Math.PI), 0, hy + 0.1, 0, 3.0, 3.0, 1), h.band);
      const wood = "#9a6a43", tip2 = "#d9b98a", V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      for (const s of [-1, 1]) {
        const bx = s * 1.95, by = hy + 0.1 + 2.3, beam = new THREE.CatmullRomCurve3([V(bx, by, 0), V(bx + s * 0.35, by + 1.2, 0.1), V(bx + s * 0.95, by + 2.3, 0), V(bx + s * 0.9, by + 3.4, -0.1)]);
        add(H, new THREE.TubeGeometry(beam, 14, 0.24, 8), wood);
        for (const [u, dx, ln] of [[0.42, 1.0, 1.5], [0.72, 1.1, 1.3]] as number[][]) { const p0 = beam.getPoint(u), tn = new THREE.CatmullRomCurve3([p0.clone(), p0.clone().add(V(s * dx * 0.5, ln * 0.45, 0.05)), p0.clone().add(V(s * dx * 1.0, ln, 0.1))]); add(H, new THREE.TubeGeometry(tn, 8, 0.17, 7), wood); add(H, ell(0.2, 0.2, 0.2, tn.getPoint(1).x, tn.getPoint(1).y, tn.getPoint(1).z), tip2); }
        add(H, ell(0.22, 0.22, 0.22, beam.getPoint(1).x, beam.getPoint(1).y, beam.getPoint(1).z), tip2);
        add(H, ell(0.4, 0.4, 0.4, s * 3.0, hy + 0.05, 0.1), (h as { bell?: string }).bell || "#e3b23c", true);
      }
    } else if (h?.kind === "hood") {
      const hood = new THREE.SphereGeometry(1, 40, 20, Math.PI - 0.3, Math.PI + 0.6, 0, 2.3); X(hood, 0, hy - 0.05, -0.5, 3.12, 2.95, 3.05); add(H, hood, o.coat.color);
      const arc = Math.PI * 1.4, fr = new THREE.TorusGeometry(1, 0.27, 10, 48, arc).rotateZ(Math.PI / 2 - arc / 2);
      add(H, jit(X(fr, 0, hy - 0.05, 0.42, 3.05, 2.95, 1.9), 0.1), h.fur);
    }
    return H;
}

/** the skinned body: legs, torso with its coat, arms and mittens, all in one shared space (feet at y 0) with bone weights */
function buildBody(o: Outfit, legs: boolean): Piece[] {
  const sk = SKIN[o.skin], BODY: Piece[] = [];
  const part = (L: Piece[], at: [number, number, number], w: (x: number, y: number, z: number) => Infl) => { for (const p of L) { skin(p.g, w); p.g.translate(at[0], at[1], at[2]); BODY.push(p); } };
  // legs: pants, boots and the stiff foot
  if (legs) for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : 1, L = pcs(), F = pcs();
    add(L, surf(-2.25, 1.0, [[-3, 0.77], [1, 0.77]], 1, undefined, 22, 30), o.pants, false, o.tights ? { c2: o.tights, f: (_x, y) => Math.floor((y + 3) / 0.42) % 2 === 0 } : undefined);
    const cuff = o.coat.kind === "wool" ? 0.86 : 0.82;
    add(L, surf(-3.0, -2.2, [[-3, 0.84], [-2.4, 0.84], [-2.2, cuff + 0.08]], 1, undefined, 8, 30), o.boots);
    add(F, ell(0.82, 0.58, 1.34, 0, -2.62, 0.4), o.boots);
    if (o.furBoots) add(L, fluff(0.92, 0.26, 0.92, -2.3, 0.08), "#f4f6fa");
    if (o.coat.kind === "parka") add(L, X(new THREE.TorusGeometry(1, 0.2, 8, 24).rotateX(Math.PI / 2), 0, -2.2, 0, 0.92, 1, 0.92), "#f1ead9");
    add(F, ell(0.86, 0.22, 1.38, 0, -2.92, 0.4), "#1d1d22");
    part(L, [s * 0.85, 3.0, 0], legWeights(i, false)); part(F, [s * 0.85, 3.0, 0], legWeights(i, true));
  }
  // torso + coat
  const T = pcs(); add(T, ell(1.78, 1.98, 1.55, 0, 0.48, 0), sk);
  const k = o.coat.kind, c = o.coat.color, tr = o.trim;
  if (k === "puffer" || k === "parka") {
    // rounded, marshmallow-like: a fat belly that tapers to a rolled hem (no straight tube)
    const hemY = k === "parka" ? -2.2 : -1.55;
    const tab = k === "parka" ? [[hemY, 2.5], [-1.2, 2.28], [0, 2.1], [1.0, 2.0], [1.8, 1.7], [2.3, 1.35], [2.55, 1.15]] : [[hemY, 2.1], [-1.0, 2.1], [0, 2.2], [1.0, 2.04], [1.8, 1.64], [2.3, 1.32], [2.55, 1.15]];
    add(T, surf(hemY, 2.55, tab, 0.88, undefined, 30, 48), c);   // one smooth rounded shape, no quilting
    const hr = tab[0][1];
    if (k === "parka" && tr) add(T, jit(ring(hr * 0.97, hr * 0.86, hemY + 0.14, 0.27), 0.07), tr); else add(T, ring(hr * 0.97, hr * 0.85, hemY + 0.14, 0.26), shade(c, 0.92));
    add(T, ring(1.3, 1.18, 2.45, 0.4), c);      // chunky rolled collar
    if (k === "parka") add(T, X(new THREE.TorusGeometry(1, 0.13, 8, 40).rotateX(Math.PI / 2), 0, -0.15, 0, 2.12, 1, 1.9), o.belt || "#d9cfb8");
  } else if (k === "wool") {
    // an A-line bell coat: flares at the hem, either with a fluffy trim or a scalloped edge
    const wg = surf(-2.7, 2.5, [[-2.7, 2.85], [-1.6, 2.36], [0, 1.98], [1.0, 1.9], [1.8, 1.72], [2.3, 1.4], [2.5, 1.2]], 0.86, undefined, 30, 48);
    add(T, wg, c);
    if (tr) add(T, jit(ring(2.8, 2.46, -2.55, 0.3), 0.08), tr);
    add(T, X(new THREE.TorusGeometry(1, 0.15, 8, 40).rotateX(Math.PI / 2), 0, -0.6, 0, 2.1, 1, 1.82), o.belt || "#2a2e38");
    add(T, ell(0.5, 0.42, 0.16, 0, -0.6, 1.86), "#e3b23c", true);   // just the belt and its buckle
    if (tr) add(T, jit(ring(1.4, 1.26, 2.45, 0.3), 0.06), tr); else add(T, ring(1.3, 1.16, 2.45, 0.32), shade(c, 0.9));
  } else {
    // a plain sweater: a round belly with a rolled hem and neck
    const tab = [[-1.5, 2.1], [-0.7, 2.14], [0.4, 2.05], [1.4, 1.8], [2.0, 1.55], [2.3, 1.3], [2.55, 1.15]];
    add(T, surf(-1.5, 2.55, tab, 0.88, undefined, 30, 48), c);
    add(T, ring(1.92, 1.7, -1.38, 0.3), shade(c, 0.94));
    add(T, ring(1.28, 1.16, 2.45, 0.4), c);
  }
  for (const p of T) X(p.g, 0, 0, 0, 0.76, 1, 0.8);    // the body is a little narrower than it is deep
  part(T, [0, 3.3, 0], torsoWeights);
  // a shoulder yoke: one wide, flat ellipsoid across the upper chest in the coat colour. It runs from the collar down to the top of each sleeve, so the shoulders grow out of the body in one smooth slope instead of a ball stuck on the side
  const Y = pcs(); add(Y, ell(1.98, 0.9, 0.95, 0, 1.62, 0), c); part(Y, [0, 3.3, 0], torsoWeights);
  // arms: sleeve + cuff with the skin showing at the wrist, and the mitten that turns with the wrist
  for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : 1, A = pcs(), M = pcs();
    add(A, new THREE.CapsuleGeometry(0.46, 2.9, 5, 12, 10).translate(0, -1.85, 0), sk);
    const puff = k === "puffer" || k === "parka", rS = puff ? 0.62 : 0.57, sh = -0.34;
    // the sleeve tube ends exactly at the equator of the shoulder cap, so the top is one rounded shape (no open rim, no flat top); the cap sits low and close to the body so the shoulder slopes down from the neck instead of standing up like a pad
    add(A, surf(-2.7, sh, [[-2.7, rS - 0.08], [-1.7, rS + 0.02], [sh, rS]], 1, undefined, 20, 28), c);
    add(A, ell(rS, rS * 0.95, rS, 0, sh, 0), c);
    if (tr) add(A, jit(ring(0.62, 0.62, -2.62, 0.2), 0.05), tr); else add(A, ring(0.6, 0.6, -2.65, 0.18), k === "knit" ? shade(c, 0.94) : "#2a2e38");
    add(M, ring(0.55, 0.55, -2.95, 0.13), shade(o.mittens, 0.8)); add(M, ell(0.64, 0.84, 0.6, 0, -3.4, 0), o.mittens); add(M, ell(0.24, 0.38, 0.24, -s * 0.5, -3.05, 0.22), o.mittens);
    part(A, [s * 1.62, 5.2, 0], armWeights(i, false)); part(M, [s * 1.62, 5.2, 0], armWeights(i, true));
  }
  return BODY;
}

function buildOutfit(o: Outfit, legs: boolean): Built {
  const body = merge(buildBody(o, legs)), head = merge(buildHead(o, SKIN[o.skin]));
  for (const g of body) if (g) { g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 10); g.boundingBox = new THREE.Box3(new THREE.Vector3(-8, -1, -8), new THREE.Vector3(8, 11, 8)); }
  return { body, head };
}

// ---------------------------------------------------------------- the Wobbly
export class Wobbly3D {
  root = new THREE.Group();
  /** the whole figure is hung from `hips`: walk() lowers it a little so the foot that is down stays on the ground */
  hips!: THREE.Bone;
  /** `body` is the pelvis (the old rig's body: its position and rotation still move everything above the hips), `chest` bends at the waist */
  body!: THREE.Bone; chest!: THREE.Bone; head!: THREE.Bone;
  arms: THREE.Bone[] = []; forearms: THREE.Bone[] = []; hands: THREE.Bone[] = [];
  legs: THREE.Bone[] = []; shins: THREE.Bone[] = []; feet: THREE.Bone[] = [];
  tail: THREE.Group[] = [];
  skeleton!: THREE.Skeleton;
  /** finish() fills in the elbows, wrists, knees, ankles and the bend of the spine from the joints that were set by hand; switch a group off to pose it yourself */
  autoArms = true; autoLegs = true; autoSpine = true;
  private gait = false; private twistT = 0;
  private S = { init: false, ax: [0, 0], az: [0, 0], lx: [0, 0], vax: [0, 0], vaz: [0, 0], vlx: [0, 0], c: [0, 0, 0] };

  /** `legs: false` leaves the legs out of the mesh (a driver whose legs are hidden inside the car) */
  constructor(public o: Outfit, opts: { legs?: boolean } = {}) {
    const R = this.root, legs = opts.legs !== false, key = JSON.stringify([o, legs]);
    let built = CACHE.get(key); if (!built) { built = buildOutfit(o, legs); CACHE.set(key, built); }
    const bone = (parent: THREE.Object3D, x: number, y: number) => { const b = new THREE.Bone(); b.position.set(x, y, 0); parent.add(b); return b; };
    this.hips = bone(R, 0, 0); this.body = bone(this.hips, 0, 3.3); this.chest = bone(this.body, 0, 0.6);
    for (const s of [-1, 1]) { const leg = bone(this.hips, s * 0.85, 3.0), shin = bone(leg, 0, -1.5), foot = bone(shin, 0, -1.05); this.legs.push(leg); this.shins.push(shin); this.feet.push(foot); }
    for (const s of [-1, 1]) { const arm = bone(this.chest, s * 1.62, 1.3), fore = bone(arm, 0, -1.65), hand = bone(fore, 0, -1.2); this.arms.push(arm); this.forearms.push(fore); this.hands.push(hand); }
    this.head = bone(this.chest, 0, 1.3);
    const L = this.legs, S = this.shins, F = this.feet, A = this.arms, E = this.forearms, H = this.hands;
    this.skeleton = new THREE.Skeleton([this.body, this.chest, L[0], S[0], F[0], L[1], S[1], F[1], A[0], E[0], H[0], A[1], E[1], H[1]]);   // the order BI refers to
    R.updateMatrixWorld(true);
    this.skeleton.calculateInverses();
    ([[built.body[0], matM], [built.body[1], matG]] as [THREE.BufferGeometry | null, THREE.Material][]).forEach(([g, m]) => {
      if (!g) return; const sm = new THREE.SkinnedMesh(g, m); R.add(sm); sm.updateMatrixWorld(true); sm.bind(this.skeleton, sm.matrixWorld);
    });
    ([[built.head[0], matM], [built.head[1], matG]] as [THREE.BufferGeometry | null, THREE.Material][]).forEach(([g, m]) => { if (g) this.head.add(new THREE.Mesh(g, m)); });
  }

  /** simple standing pose */
  stand(t = 0, arm = -0.32) {   // a negative angle swings each hand away from the body: the arms hang from the shoulders angled outwards
    this.arms[0].rotation.set(0, 0, arm); this.arms[1].rotation.set(0, 0, -arm); this.legs.forEach((l) => (l.rotation.x = 0)); this.hips.position.y = 0;
  }

  /** One walking stride. `ph` is the phase (a full 2π is a right and a left step), `amt` 0..1 how strongly he walks.
   *  Sets the thighs, knees and ankles, lowers the hips so the foot that is down stays on the ground, turns the hips against the shoulders and swings the arms
   *  (`arms` 0..1 is how much of the arm swing is wanted: the caller sets any gesture first). Call it before finish(). */
  walk(ph: number, amt: number, arms = 1) {
    const A = 0.62 * amt, TWO = Math.PI * 2, kmax = 1.1 * Math.pow(amt, 0.85);
    let need = 0;
    for (let i = 0; i < 2; i++) {
      const p = ph + (i ? Math.PI : 0), phi = A * Math.sin(p);
      // the knee bends through the swing (while the leg comes forward) and straightens again before the heel lands
      const u = ((((p - Math.PI / 2 + 0.35) % TWO) + TWO) % TWO) / (Math.PI + 0.1);
      const kap = u < 1 ? kmax * Math.pow(Math.sin(Math.PI * u), 1.1) : 0;
      const rel = clamp(-(phi + kap) * 0.9, -0.45, 0.55);          // the ankle keeps the sole close to flat, the heel lifts as he pushes off
      this.legs[i].rotation.x = phi; this.shins[i].rotation.x = kap; this.feet[i].rotation.x = rel;
      // lowest point of the sole, from where the hip is (heel and toe)
      const a2 = phi + kap, a3 = a2 + rel, ay = -1.5 * Math.cos(phi) - 1.05 * Math.cos(a2);
      let low = 0; for (const [py, pz] of [[-0.5, 1.45], [-0.5, -0.65]]) low = Math.min(low, ay + py * Math.cos(a3) - pz * Math.sin(a3));
      need = Math.max(need, -low);
    }
    this.hips.position.y = need - 3.05;   // 3.05 is the hip-to-sole height when he stands straight
    this.body.rotation.y = -0.1 * amt * Math.sin(ph);         // the hips lead with the leg that is coming forward ...
    this.body.rotation.z = 0.045 * amt * Math.cos(ph);        // ... and sway over the foot that is down
    this.twistT = 0.15 * amt * Math.sin(ph);                  // ... while the shoulders turn the other way
    if (arms > 0) { this.arms[0].rotation.x += -0.62 * amt * Math.sin(ph) * arms; this.arms[1].rotation.x += 0.62 * amt * Math.sin(ph) * arms; }
    this.gait = true;
  }

  private LIM: number[] | null = null; private LIM2: number[] | null = null; private limOn = false; private limStep = 0;
  /** A pose that changes in a single frame (sitting -> tumbling, lying -> sitting up) would snap; call this once a frame after the pose is set and before finish() and every
   *  shoulder, hip, pelvis and head angle is only allowed to move `rate` radians a second, so a jump glides instead. Ordinary motion is far slower than that and passes untouched. */
  limit(dt = 1 / 60, rate = 14) {
    const J = [this.body, this.head, this.arms[0], this.arms[1], this.legs[0], this.legs[1]], step = rate * clamp(dt, 0.001, 0.1);
    this.limOn = true; this.limStep = step;
    if (!this.LIM) { this.LIM = []; for (const b of J) this.LIM.push(b.rotation.x, b.rotation.y, b.rotation.z); return; }
    const L = this.LIM;
    J.forEach((b, i) => { const r = b.rotation; L[i * 3] += clamp(r.x - L[i * 3], -step, step); L[i * 3 + 1] += clamp(r.y - L[i * 3 + 1], -step, step); L[i * 3 + 2] += clamp(r.z - L[i * 3 + 2], -step, step); r.set(L[i * 3], L[i * 3 + 1], L[i * 3 + 2]); });
  }
  /** forget the last pose (after the figure was put somewhere else on purpose) */
  resetLimit() { this.LIM = null; this.LIM2 = null; }

  /** Call once a frame after every joint you want has been set by hand (and after walk()). It bends the elbows, wrists, knees, ankles and the spine to suit,
   *  and adds a little follow-through: forearms and hands trail a swinging arm, the chest lags a turning body. */
  finish(dt = 1 / 60) {
    dt = clamp(dt, 0.001, 0.1);
    const S = this.S, first = !S.init, kv = 1 - Math.exp(-dt * 16); S.init = true;
    for (let i = 0; i < 2; i++) {
      const a = this.arms[i].rotation, l = this.legs[i].rotation;
      if (first) { S.ax[i] = a.x; S.az[i] = a.z; S.lx[i] = l.x; }
      S.vax[i] += (clamp((a.x - S.ax[i]) / dt, -16, 16) - S.vax[i]) * kv; S.ax[i] = a.x;
      S.vaz[i] += (clamp((a.z - S.az[i]) / dt, -16, 16) - S.vaz[i]) * kv; S.az[i] = a.z;
      S.vlx[i] += (clamp((l.x - S.lx[i]) / dt, -16, 16) - S.vlx[i]) * kv; S.lx[i] = l.x;
    }
    if (this.autoArms) for (let i = 0; i < 2; i++) {
      const a = this.arms[i].rotation, vx = S.vax[i], vz = S.vaz[i];
      const fwd = clamp(-a.x, 0, 1.7), lat = clamp(Math.abs(a.z) - 0.9, 0, 1.3);
      const flex = Math.max(0.05, 0.14 + 0.28 * fwd + 0.22 * lat + 0.3 * clamp(-vx / 4, -0.45, 1));
      this.forearms[i].rotation.set(-flex, 0, clamp(-0.04 * vz, -0.4, 0.4));
      this.hands[i].rotation.set(clamp(-0.05 * vx, -0.5, 0.5) - 0.15 * flex, 0, clamp(-0.03 * vz, -0.35, 0.35));
    }
    if (this.autoLegs && !this.gait) for (let i = 0; i < 2; i++) {
      const phi = this.legs[i].rotation.x, v = S.vlx[i];
      const sit = ss(-0.9, -1.35, phi) * Math.max(0, -phi - 0.1);              // thigh raised: the shin hangs down
      const swing = 1.05 * clamp(-v / 5, 0, 1) * (1 - ss(-0.55, -0.95, phi));   // thigh coming forward: the knee bends
      const trail = 0.4 * ss(0.15, 0.8, phi);                                   // leg trailing behind: the heel lifts
      const kap = Math.max(0.04, sit, swing, trail);
      this.shins[i].rotation.x = kap; this.feet[i].rotation.x = clamp(-(phi + kap) * 0.9, -0.45, 0.55);
    }
    if (!this.gait) this.hips.position.y = 0;
    if (this.autoSpine) {
      // the back takes its share of any lean (forward/back and sideways) that was set on the pelvis, so a lean bends the whole spine instead of tipping a stiff block
      const b = this.body.rotation, kc = first ? 1 : 1 - Math.exp(-dt * 12), bx = b.x, bz = b.z;
      b.x = bx / 1.3; b.z = bz / 1.55;
      const tx = bx - b.x, ty = this.twistT, tz = bz - b.z;
      S.c[0] += (tx - S.c[0]) * kc; S.c[1] += (ty - S.c[1]) * kc; S.c[2] += (tz - S.c[2]) * kc;
      this.chest.rotation.set(S.c[0], S.c[1], S.c[2]);
    }
    this.twistT = 0;
    this.gait = false;
    if (this.limOn) {   // the elbows, wrists, knees and ankles that were just worked out also glide when a rule switches on or off (sitting -> standing folds the knee away over a moment, not in a frame)
      this.limOn = false;
      const J = [this.forearms[0], this.forearms[1], this.hands[0], this.hands[1], this.shins[0], this.shins[1], this.feet[0], this.feet[1]], step = this.limStep * 1.3;
      if (!this.LIM2) this.LIM2 = J.map((b) => b.rotation.x);
      else { const L = this.LIM2; J.forEach((b, i) => { L[i] += clamp(b.rotation.x - L[i], -step, step); b.rotation.x = L[i]; }); }
    }
  }
}
