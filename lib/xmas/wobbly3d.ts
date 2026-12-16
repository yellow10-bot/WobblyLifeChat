// A real 3D Wobbly (rebuilt from the sprite parts) with normal winter outfits as real 3D pieces.
// Units are the old rig units (a Wobbly is ~10 tall). Faces +z, feet at y=0.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const SKIN: Record<string, string> = { red: "#f4474c", orange: "#f48247", blue: "#47b6f4", pink: "#f48ccd", purple: "#a262ea", teal: "#4cd1af", yellow: "#f4d547", green: "#4ad646" };

export type Coat = { kind: "puffer" | "parka" | "wool" | "knit"; color: string };
export type Hat =
  | { kind: "beanie"; color: string; stripe?: string; pom?: string }
  | { kind: "earmuffs"; color: string }
  | { kind: "hood"; fur: string }
  | { kind: "elf"; color: string; trim: string; bell?: string }        // tall elf hat whose tip curls over, with a jingle bell
  | { kind: "santa"; color: string; trim: string }                     // floppy santa hat with a fluffy rim and a big pom
  | { kind: "antlers"; band: string; bell?: string }                   // reindeer antlers on a headband
  | { kind: "flaps"; color: string; stripe?: string; pom?: string };    // knit cap with ear flaps, braids and a pom
export type Outfit = {
  motif?: "tree" | "snow" | "star" | "wreath" | "snowman" | "reindeer" | "candy"; motifC?: string; holly?: boolean; id: string; name: string; skin: string; coat: Coat; pants: string; boots: string; mittens: string; hat?: Hat; scarf?: { color: string; stripe?: string };
  trim?: string;        // fluffy trim on the hem and cuffs
  belt?: string;        // belt colour (wool coats and parkas)
  tights?: string;      // second colour for candy-striped legs
  furBoots?: boolean;   // fluffy cuffs on the boots
};

export const WINTER: Outfit[] = [
  { motif: "candy", id: "red-candy", name: "Red puffer, elf hat, candy stripes", skin: "yellow", coat: { kind: "puffer", color: "#d6322e" }, pants: "#f4f6fa", tights: "#d6322e", boots: "#2f6b45", furBoots: true, mittens: "#f4f6fa", hat: { kind: "elf", color: "#2c8a52", trim: "#f4f6fa", bell: "#e3b23c" }, scarf: { color: "#d6322e", stripe: "#f4f6fa" } },
  { motif: "star", id: "green-parka", name: "Pine parka with a fluffy hem", skin: "yellow", coat: { kind: "parka", color: "#23804a" }, trim: "#f4f6fa", belt: "#d6322e", pants: "#3a3f4a", boots: "#7a4b2c", furBoots: true, mittens: "#d6322e", hat: { kind: "hood", fur: "#f4f6fa" } },
  { motif: "reindeer", id: "red-knit", name: "Reindeer sweater and ear-flap cap", skin: "yellow", coat: { kind: "knit", color: "#c4303a" }, pants: "#2c8a52", tights: "#d6322e", boots: "#5a3b27", mittens: "#2c8a52", hat: { kind: "flaps", color: "#f2e8d5", stripe: "#2c8a52", pom: "#d6322e" }, scarf: { color: "#2c8a52", stripe: "#f4f6fa" } },
  { motif: "snowman", id: "green-knit", name: "Snowman sweater, santa hat", skin: "yellow", coat: { kind: "knit", color: "#2c8a52" }, pants: "#3b4a6c", boots: "#3a2a22", furBoots: true, mittens: "#d6322e", hat: { kind: "santa", color: "#d6322e", trim: "#f4f6fa" }, scarf: { color: "#f4f6fa" } },
  { motif: "wreath", holly: true, id: "snow-puffer", name: "Snow puffer, red earmuffs", skin: "yellow", coat: { kind: "puffer", color: "#eef2f8" }, pants: "#d6322e", tights: "#f4f6fa", boots: "#6b4a32", mittens: "#d6322e", hat: { kind: "earmuffs", color: "#d6322e" }, scarf: { color: "#2c8a52", stripe: "#d6322e" } },
  { motif: "snow", id: "mint-puffer", name: "Mint puffer, pink bobble hat", skin: "yellow", coat: { kind: "puffer", color: "#46c2a4" }, pants: "#f48ccd", tights: "#f4f6fa", boots: "#f4f6fa", furBoots: true, mittens: "#f48ccd", hat: { kind: "beanie", color: "#f48ccd", stripe: "#f4f6fa", pom: "#f4f6fa" }, scarf: { color: "#f48ccd", stripe: "#f4f6fa" } },
  { motif: "star", id: "wool-plum", name: "Burgundy wool coat, gold belt, gold elf hat", skin: "yellow", coat: { kind: "wool", color: "#9b2848" }, belt: "#e3b23c", pants: "#2b3445", boots: "#2b2b33", mittens: "#f4f6fa", hat: { kind: "elf", color: "#e3b23c", trim: "#f4f6fa", bell: "#d6322e" }, scarf: { color: "#f4f6fa", stripe: "#2c8a52" } },
  { motif: "tree", id: "blue-knit", name: "Icy blue sweater, tree and bobble hat", skin: "yellow", coat: { kind: "knit", color: "#3f86d6" }, pants: "#d6322e", tights: "#f4f6fa", boots: "#5a3b27", furBoots: true, mittens: "#d6322e", hat: { kind: "beanie", color: "#d6322e", stripe: "#f4f6fa", pom: "#f4f6fa" }, scarf: { color: "#e3b23c", stripe: "#d6322e" } },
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
function mesh(L: Piece[]): THREE.Group {
  const out = new THREE.Group();
  for (const gloss of [false, true]) {
    const gs = L.filter((p) => !!p.gloss === gloss).map((p) => (p.g.index ? p.g.toNonIndexed() : p.g));
    if (gs.length) out.add(new THREE.Mesh(mergeGeometries(gs, false)!, gloss ? matG : matM));
  }
  return out;
}
const shade = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
const ribs = (g: THREE.BufferGeometry, n: number, a: number, y0 = -1e9) => { const p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { if (p.getY(i) < y0) continue; const az = Math.atan2(p.getX(i), p.getZ(i)), f = 1 + a * Math.sin(az * n); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } g.computeVertexNormals(); return g; };
const jit = (g: THREE.BufferGeometry, amt: number) => { const p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const s = Math.sin(i * 12.9898) * 43758.5453; p.setXYZ(i, p.getX(i) + (s - Math.floor(s) - 0.5) * amt, p.getY(i) + ((s * 7) % 1 - 0.5) * amt * 0.5, p.getZ(i) + ((s * 13) % 1 - 0.5) * amt); } g.computeVertexNormals(); return g; };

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
const fluff = (rx: number, tube2: number, rz: number, y: number, amt = 0.1, sy = 1) => jit(X(new THREE.TorusGeometry(1, tube2, 8, 40).rotateX(Math.PI / 2), 0, y, 0, rx, sy, rz), amt);

export class Wobbly3D {
  root = new THREE.Group(); body = new THREE.Group(); head = new THREE.Group();
  arms: THREE.Group[] = []; legs: THREE.Group[] = []; tail: THREE.Group[] = [];
  constructor(public o: Outfit) {
    const sk = SKIN[o.skin], R = this.root;
    // legs
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 1.1, 3.0, 0);
      const L = pcs(); add(L, new THREE.CapsuleGeometry(0.73, 2.61, 6, 14).translate(0, -1.03, 0), sk);
      add(L, surf(-2.25, 1.0, [[-3, 0.93], [1, 0.93]], 1), o.pants, false, o.tights ? { c2: o.tights, f: (_x, y) => Math.floor((y + 3) / 0.42) % 2 === 0 } : undefined);
      const cuff = o.coat.kind === "wool" ? 1.04 : 1.0;
      add(L, surf(-3.0, -2.2, [[-3, 1.0], [-2.4, 1.0], [-2.2, cuff + 0.08]], 1), o.boots);
      add(L, ell(0.98, 0.62, 1.5, 0, -2.62, 0.45), o.boots);
      if (o.furBoots) add(L, fluff(1.12, 0.26, 1.12, -2.3, 0.08), "#f4f6fa");
      for (const ly of [-2.45, -2.7, -2.95]) add(L, ell(0.34, 0.07, 0.07, 0, -2.27 + (ly + 2.45) * 0.5, 0.95 + (ly + 2.45) * -0.4), "#e9e4d8");
      if (o.coat.kind === "parka") add(L, X(new THREE.TorusGeometry(1, 0.2, 8, 24).rotateX(Math.PI / 2), 0, -2.2, 0, 1.08, 1, 1.08), "#f1ead9"); add(L, ell(1.02, 0.22, 1.56, 0, -2.92, 0.45), "#1d1d22");
      g.add(mesh(L)); R.add(g); this.legs.push(g);
    }
    R.add(this.body); this.body.position.set(0, 3.3, 0);
    // torso + coat
    const T = pcs(); add(T, ell(1.78, 1.98, 1.55, 0, 0.48, 0), sk);
    const k = o.coat.kind, c = o.coat.color, tr = o.trim;
    if (k === "puffer" || k === "parka") {
      // rounded, marshmallow-like: a fat belly that tapers to a rolled hem (no straight tube)
      const hemY = k === "parka" ? -2.2 : -1.55;
      const tab = k === "parka" ? [[hemY, 2.5], [-1.2, 2.28], [0, 2.1], [1.0, 2.0], [1.8, 1.7], [2.3, 1.35], [2.55, 1.15]] : [[hemY, 1.55], [-1.0, 2.03], [0, 2.24], [1.0, 2.04], [1.8, 1.64], [2.3, 1.32], [2.55, 1.15]];
      add(T, surf(hemY, 2.55, tab, 0.88, (y, a2) => 0.2 * Math.pow(Math.abs(Math.sin((Math.PI * (y - hemY)) / 0.9)), 0.55) * (0.75 + 0.25 * Math.pow(Math.abs(Math.sin(a2 * 6)), 0.5)), 44, 60), c);
      const hr = tab[0][1];
      if (k === "parka" && tr) add(T, fluff(hr * 1.0, 0.36, hr * 0.88, hemY + 0.12, 0.12), tr); else add(T, X(new THREE.TorusGeometry(1, 0.34, 10, 44).rotateX(Math.PI / 2), 0, hemY + 0.12, 0, hr * 0.98, 1, hr * 0.86), shade(c, 0.92));
      add(T, X(new THREE.CapsuleGeometry(0.07, 3.3, 4, 8), 0, 0.45, 1.98 * 0.88 + 0.16), "#161a22");
      add(T, ell(0.2, 0.34, 0.12, 0.0, 2.25, 1.98 * 0.88 + 0.2), "#e3b23c", true);
      add(T, X(new THREE.TorusGeometry(1, 0.42, 12, 40).rotateX(Math.PI / 2), 0, 2.45, 0, 1.4, 1, 1.28), c);      // chunky rolled collar
      for (const s2 of [-1, 1]) add(T, ell(0.66, 0.54, 0.22, s2 * 1.1, -0.55, 1.78 * 0.88 + 0.14, s2 * -0.35), shade(c, 0.82));
      if (k === "parka") { add(T, X(new THREE.TorusGeometry(1, 0.13, 8, 40).rotateX(Math.PI / 2), 0, -0.15, 0, 2.12, 1, 1.9), o.belt || "#d9cfb8"); add(T, ell(0.34, 0.3, 0.14, 0, -0.15, 1.9 * 0.88 + 0.28), "#e3b23c", true); }
    } else if (k === "wool") {
      // an A-line bell coat: flares at the hem, either with a fluffy trim or a scalloped edge
      const wg = surf(-2.7, 2.5, [[-2.7, 2.85], [-1.6, 2.36], [0, 1.98], [1.0, 1.9], [1.8, 1.72], [2.3, 1.4], [2.5, 1.2]], 0.86, undefined, 40, 72);
      if (!tr) { const p = wg.getAttribute("position"); for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -1.95) { const az = Math.atan2(p.getX(i), p.getZ(i)); p.setY(i, y + ((-1.95 - y) / 0.75) * 0.34 * (0.5 + 0.5 * Math.cos(az * 6))); } } wg.computeVertexNormals(); }
      add(T, wg, c);
      if (tr) add(T, fluff(2.8, 0.38, 2.46, -2.55, 0.12), tr);
      add(T, X(new THREE.TorusGeometry(1, 0.15, 8, 40).rotateX(Math.PI / 2), 0, -0.6, 0, 2.1, 1, 1.82), o.belt || "#2a2e38");
      add(T, ell(0.5, 0.42, 0.16, 0, -0.6, 1.86), "#e3b23c", true); add(T, ell(0.26, 0.2, 0.1, 0, -0.6, 1.98), shade(c, 0.7));
      for (const y of [1.2, 0.5]) for (const sx of [-0.42, 0.42]) add(T, ell(0.19, 0.19, 0.12, sx, y, 1.78), "#e3b23c", true);
      for (const s2 of [-1, 1]) add(T, new THREE.SphereGeometry(1, 16, 12).scale(0.52, 0.9, 0.15).rotateZ(s2 * 0.35).translate(s2 * 0.8, 1.5, 1.7), shade(c, 0.85));      // round lapels
      if (tr) add(T, fluff(1.5, 0.3, 1.34, 2.45, 0.1), tr); else add(T, X(new THREE.TorusGeometry(1, 0.34, 10, 36).rotateX(Math.PI / 2), 0, 2.45, 0, 1.36, 1, 1.22), shade(c, 0.9));
      for (const s2 of [-1, 1]) add(T, ell(0.62, 0.14, 0.36, s2 * 1.15, -1.05, 1.7), shade(c, 0.8));
    } else {
      // chunky knit: a round belly, thick rolled hem and neck, a cosy band across the chest
      const tab = [[-1.5, 1.82], [-0.7, 2.12], [0.4, 2.08], [1.4, 1.8], [2.0, 1.55], [2.3, 1.3], [2.55, 1.15]];
      const yoke = c === "#efe2c6" ? "#c9302c" : "#f2e8d5";
      add(T, surf(-1.5, 2.55, tab, 0.88, (y, a2) => 0.09 * Math.sin(a2 * 14) + 0.06 * Math.sin(y * 9), 44, 56), c, false, { c2: yoke, f: (_x, y) => (y > 1.0 && y < 1.22) || (y > 1.5 && y < 1.62) });
      add(T, X(new THREE.TorusGeometry(1, 0.34, 10, 40).rotateX(Math.PI / 2), 0, -1.38, 0, 1.92, 1, 1.7), shade(c, 0.94));
      add(T, X(new THREE.TorusGeometry(1, 0.42, 12, 40).rotateX(Math.PI / 2), 0, 2.45, 0, 1.38, 1, 1.26), c);
      for (let q = 0; q < 8; q++) { const an = (q / 8) * Math.PI * 2; add(T, ell(0.12, 0.12, 0.12, Math.sin(an) * 2.1, -0.2, Math.cos(an) * 1.85), "#f6f9ff"); }   // little bobbles round the middle
    }
    if (o.motif) {
      const flat = k === "knit", zf = k === "knit" ? 1.85 : k === "wool" ? 1.84 : 2.02, mx = flat ? 0 : -0.95, ms = flat ? 1 : 0.62, my = k === "knit" ? (o.motif === "snowman" ? 0.15 : o.motif === "reindeer" ? 0.55 : 0.4) : 0.7, wht = o.motifC || "#f6f9ff";
      const M: [THREE.BufferGeometry, string][] = [], ball = (r: number, x: number, y: number, z: number, zs = 1) => new THREE.SphereGeometry(1, 14, 10).scale(r, r, r * zs).translate(x, y, z);
      if (o.motif === "tree") {
        for (const [y, sx, sy, c] of [[1.0, 0.55, 0.7, "#2f7a4f"], [0.45, 0.78, 0.8, "#25683f"], [-0.15, 1.0, 0.9, "#2f7a4f"]] as [number, number, number, string][]) M.push([new THREE.SphereGeometry(1, 14, 10).scale(sx * 0.85, sy * 0.62, 0.16).translate(0, y, 0), c]);
        M.push([new THREE.CylinderGeometry(0.17, 0.2, 0.35, 10).translate(0, -0.78, 0), "#5a4030"], [ball(0.2, 0, 1.52, 0.03, 0.55), "#ffd24a"]);
        for (const [x, y, c] of [[-0.3, 0.3, "#d63a4d"], [0.3, -0.05, "#ffd24a"], [0, 0.7, "#d63a4d"], [-0.4, -0.4, "#ffd24a"], [0.4, 0.4, "#f6f9ff"]] as [number, number, string][]) M.push([ball(0.1, x, y, 0.1, 0.8), c]);
      } else if (o.motif === "snow") {
        const arm = (an: number, len: number, w: number, x = 0, y = 0) => new THREE.CapsuleGeometry(w, len, 4, 8).rotateZ(an).scale(1, 1, 0.9).translate(x, y, 0);
        for (let a2 = 0; a2 < 3; a2++) M.push([arm((a2 * Math.PI) / 3, 1.3, 0.08), wht]);
        for (let a2 = 0; a2 < 6; a2++) { const an = (a2 * Math.PI) / 3; M.push([arm(an + 0.6 + Math.PI / 2, 0.22, 0.06, Math.cos(an) * 0.5, Math.sin(an) * 0.5), wht], [arm(an - 0.6 + Math.PI / 2, 0.22, 0.06, Math.cos(an) * 0.5, Math.sin(an) * 0.5), wht], [ball(0.1, Math.cos(an) * 0.82, Math.sin(an) * 0.82, 0.02, 0.8), wht]); }
        M.push([ball(0.14, 0, 0, 0.02, 0.8), "#cfe3f7"]);
      } else if (o.motif === "star") {
        const st = new THREE.Shape(); for (let q = 0; q < 10; q++) { const an = Math.PI / 2 + (q * Math.PI) / 5, r = q % 2 ? 0.34 : 0.78; q ? st.lineTo(Math.cos(an) * r, Math.sin(an) * r) : st.moveTo(Math.cos(an) * r, Math.sin(an) * r); } st.closePath();
        M.push([new THREE.ExtrudeGeometry(st, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3 }).translate(0, 0, -0.04), "#ffd24a"], [ball(0.17, 0, 0, 0.17, 0.6), "#fff1b0"]);
      } else if (o.motif === "snowman") {
        M.push([ball(0.58, 0, -0.52, 0, 0.42), "#f6f9ff"], [ball(0.44, 0, 0.12, 0.02, 0.5), "#f6f9ff"], [ball(0.32, 0, 0.62, 0.04, 0.6), "#f6f9ff"]);
        M.push([new THREE.ConeGeometry(0.07, 0.42, 8).rotateX(Math.PI / 2).translate(0, 0.62, 0.3), "#ff8a2a"], [ball(0.05, -0.11, 0.7, 0.2), "#15151c"], [ball(0.05, 0.11, 0.7, 0.2), "#15151c"], [ball(0.06, 0, 0.14, 0.22), "#15151c"], [ball(0.06, 0, -0.14, 0.24), "#15151c"], [ball(0.07, 0, -0.5, 0.25), "#15151c"]);
        M.push([new THREE.TorusGeometry(0.27, 0.07, 8, 16).rotateX(Math.PI / 2).translate(0, 0.38, 0.02), "#d63a4d"], [new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14).translate(0, 0.9, 0.04), "#2a2e38"], [new THREE.CylinderGeometry(0.2, 0.2, 0.28, 14).translate(0, 1.04, 0.04), "#2a2e38"]);
      } else if (o.motif === "reindeer") {
        for (const s2 of [-1, 1]) {
          M.push([new THREE.CapsuleGeometry(0.06, 0.6, 3, 6).rotateZ(-s2 * 0.45).translate(s2 * 0.42, 0.72, 0), "#d9b98a"], [new THREE.CapsuleGeometry(0.05, 0.3, 3, 6).rotateZ(-s2 * 1.1).translate(s2 * 0.62, 0.78, 0), "#d9b98a"]);
          M.push([ball(0.2, s2 * 0.5, 0.18, -0.02, 0.4), "#8a5a3a"], [ball(0.07, s2 * 0.21, 0.08, 0.2, 0.8), "#15151c"]);
        }
        M.push([ball(0.55, 0, -0.08, 0, 0.4), "#8a5a3a"], [ball(0.3, 0, -0.3, 0.12, 0.5), "#a9774f"], [ball(0.16, 0, -0.34, 0.3, 0.7), "#e32f3c"], [ball(0.28, 0, -1.15, 0.0, 0.3), "#f6f9ff"]);
      } else if (o.motif === "candy") {
        M.push([new THREE.CapsuleGeometry(0.13, 1.2, 4, 10).translate(0, -0.1, 0), "#f6f9ff"], [new THREE.TorusGeometry(0.3, 0.13, 8, 18, Math.PI).translate(-0.3, 0.6, 0), "#f6f9ff"]);
        for (let q = 0; q < 4; q++) M.push([new THREE.CylinderGeometry(0.15, 0.15, 0.16, 12).translate(0, -0.62 + q * 0.34, 0), "#d63a4d"]);
        M.push([new THREE.CylinderGeometry(0.15, 0.15, 0.16, 12).rotateZ(Math.PI / 2).translate(-0.58, 0.55, 0), "#d63a4d"]);
      } else {
        M.push([new THREE.TorusGeometry(0.6, 0.19, 8, 22), "#2f7a4f"], [ball(0.3, -0.18, -0.55, 0.1, 0.4), "#d63a4d"], [ball(0.3, 0.18, -0.55, 0.1, 0.4), "#d63a4d"], [ball(0.14, 0, -0.52, 0.12, 0.7), "#b02a3a"]);
        for (let a2 = 0; a2 < 5; a2++) M.push([ball(0.08, Math.cos(a2 * 1.3) * 0.6, Math.sin(a2 * 1.3) * 0.6, 0.16, 0.75), "#d63a4d"]);
      }
      for (const [g, c] of M) add(T, g.scale(ms, ms, 1).translate(mx, my, zf), c);
    }
    this.body.add(mesh(T));
    // arms (+ sleeves + mittens)
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 2.0, 1.9, 0);
      const A = pcs(); add(A, new THREE.CapsuleGeometry(0.72, 3.06, 6, 14).translate(0, -1.55, 0), sk);
      const puff = k === "puffer" || k === "parka";
      add(A, surf(-2.7, 0.75, [[-2.7, puff ? 0.84 : 0.78], [-1.7, puff ? 1.06 : 0.94], [0.75, puff ? 0.98 : 0.9]], 1, puff ? (y) => 0.17 * Math.pow(Math.abs(Math.sin((Math.PI * (y + 2.7)) / 0.9)), 0.6) : undefined), c);
      add(A, ell(puff ? 1.0 : 0.92, 0.85, puff ? 1.0 : 0.92, 0, 0.0, 0), c);   // shoulder cap so no skin shows at the top of the sleeve
      if (tr) add(A, fluff(1.0, 0.27, 1.0, -2.62, 0.07), tr); else add(A, X(new THREE.TorusGeometry(1, 0.24, 8, 24).rotateX(Math.PI / 2), 0, -2.65, 0, 0.92, 1, 0.92), k === "knit" ? shade(c, 0.94) : "#2a2e38");
      add(A, X(new THREE.TorusGeometry(1, 0.2, 8, 24).rotateX(Math.PI / 2), 0, -2.95, 0, 0.88, 1, 0.88), shade(o.mittens, 0.8)); add(A, ell(0.95, 1.05, 0.9, 0, -3.4, 0), o.mittens); add(A, ell(0.34, 0.5, 0.34, -s * 0.78, -3.05, 0.3), o.mittens);
      g.add(mesh(A)); this.body.add(g); this.arms.push(g);
    }
    // head + face + hat
    this.head.position.set(0, 1.9, 0); this.body.add(this.head);
    const H = pcs(), hy = 2.35;
    const skull = ell(2.86, 2.6, 2.55, 0, hy, 0); { const p = skull.getAttribute("position"); for (let i = 0; i < p.count; i++) if (p.getY(i) < hy) p.setY(i, hy + (p.getY(i) - hy) * 0.8); skull.computeVertexNormals(); }
    add(H, skull, sk, true);
    for (const s of [-1, 1]) { add(H, ell(0.42, 0.42, 0.2, s * 1.5, hy - 0.3, 2.13, s * 0.45), "#0b0b10"); }
    const h = o.hat;
    // a snug knit cap: a ribbed cuff that hugs the head (no flared brim) under a rounded crown
    const cap = (crown: string, cuff: string, st?: { c2: string; f: (x: number, y: number, z: number) => boolean }) => {
      add(H, surf(hy + 0.22, hy + 1.02, [[hy + 0.22, 2.97], [hy + 1.02, 2.78]], 0.9, (_y, a2) => 0.06 * Math.sin(a2 * 26), 8, 56), cuff);
      const dome = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); ribs(dome, 32, 0.02); X(dome, 0, hy + 1.0, -0.02, 2.78, 1.95, 2.5); add(H, dome, crown, false, st);
    };
    if (h?.kind === "beanie") {
      const st = h.stripe ? { c2: h.stripe, f: (_x: number, y: number) => Math.floor((y - hy) / 0.5) % 2 === 0 } : undefined;
      cap(h.color, h.stripe || h.color, st);
      add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), 0, hy + 3.05, 0, 1.05, 1.05, 1.05), 0.16), h.pom || h.color);
      if (o.holly) {
        for (const s2 of [-1, 1]) add(H, X(new THREE.SphereGeometry(1, 10, 6), s2 * 0.5, hy + 0.75, 2.56, 0.55, 0.2, 0.1, s2 * 0.5), "#2f7a4f");
        for (const [x, y] of [[-0.12, 0.7], [0.14, 0.72], [0.0, 0.85]] as number[][]) add(H, X(new THREE.SphereGeometry(1, 8, 6), x, hy + y, 2.68, 0.18, 0.18, 0.16), "#d63a4d");
      }
    } else if (h?.kind === "flaps") {
      // a cosy knit cap with ear flaps, little braids and a pom
      const st = h.stripe ? { c2: h.stripe, f: (_x: number, y: number) => Math.floor((y - hy) / 0.5) % 2 === 0 } : undefined;
      cap(h.color, h.stripe || "#f4f6fa", st);
      for (const s2 of [-1, 1]) {
        // a small rounded flap that sits on the ear, with its top tucked under the cuff
        add(H, ell(0.5, 1.15, 0.82, s2 * 2.7, hy - 0.5, 0.12), h.color, false, st);
        add(H, jit(X(new THREE.IcosahedronGeometry(1, 1), s2 * 2.72, hy - 1.75, 0.12, 0.46, 0.46, 0.46), 0.1), h.pom || h.color);
      }
      add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), 0, hy + 3.05, 0, 1.05, 1.05, 1.05), 0.16), h.pom || h.color);
    } else if (h?.kind === "earmuffs") {
      add(H, X(new THREE.TorusGeometry(1, 0.13, 8, 32, Math.PI), 0, hy + 0.1, 0, 3.0, 3.0, 1), "#3a3a42");
      for (const s of [-1, 1]) add(H, ell(0.6, 1.05, 1.05, s * 3.0, hy + 0.05, 0), h.color);
    } else if (h?.kind === "elf" || h?.kind === "santa") {
      // a tall hat whose tip curls over (elf) or flops down and to the side (santa), on a big fluffy rim
      const elf = h.kind === "elf", y0 = hy + 0.84, Rc = elf ? 3.4 : 3.8, th = elf ? 2.0 : 2.3, r0 = 2.72, rot = elf ? 1.45 : 1.3, Y = new THREE.Vector3(0, 1, 0);
      const path = (u: number) => new THREE.Vector3(Rc * (1 - Math.cos(u * th)) * 0.85, y0 + Rc * Math.sin(u * th), 0);
      const cone = tube(path, (u) => 0.18 + (r0 - 0.18) * Math.pow(1 - u, elf ? 1.0 : 0.85), 24, 20); X(cone, 0, 0, -0.05, 1, 1, 1); cone.rotateY(rot); add(H, cone, h.color);
      add(H, fluff(2.6, 0.13, 2.4, hy + 0.58, 0.04, 2.8), h.trim);
      const tip = path(1).applyAxisAngle(Y, rot); tip.z -= 0.05;
      if (elf) { add(H, ell(0.62, 0.62, 0.62, tip.x, tip.y - 0.35, tip.z), (h as { bell?: string }).bell || "#e3b23c", true); add(H, ell(0.2, 0.06, 0.06, tip.x, tip.y - 0.55, tip.z + 0.5), "#7a5a1c"); }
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
      const hood = new THREE.SphereGeometry(1, 40, 20, Math.PI - 0.3, Math.PI + 0.6, 0, 2.1); X(hood, 0, hy - 0.05, -0.5, 3.12, 2.95, 3.05); add(H, hood, o.coat.color);
      const arc = Math.PI * 1.4, fr = new THREE.TorusGeometry(1, 0.36, 10, 48, arc).rotateZ(Math.PI / 2 - arc / 2);
      add(H, jit(X(fr, 0, hy - 0.05, 0.42, 3.05, 2.95, 1.9), 0.1), h.fur);
    }
    this.head.add(mesh(H));
    // scarf
    if (o.scarf) {
      const S = pcs(), sc = o.scarf, bd = sc.stripe ? { c2: sc.stripe, f: (x: number, y: number, z: number) => Math.floor((Math.atan2(x, z) + Math.PI) / 0.5) % 2 === 0 } : undefined;
      add(S, X(new THREE.TorusGeometry(1, 0.3, 12, 40).rotateX(Math.PI / 2), 0, 1.95, 0.05, 1.8, 1.7, 1.55), sc.color, false, bd);
      add(S, X(new THREE.TorusGeometry(1, 0.26, 12, 40).rotateX(Math.PI / 2), 0, 1.55, 0.1, 1.95, 1.5, 1.7), sc.color, false, bd);
      add(S, ell(0.6, 0.55, 0.5, 0.95, 1.7, 1.45), sc.color);
      this.body.add(mesh(S));
      let parent: THREE.Object3D = this.body; const st = sc.stripe;
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Group(); t.position.set(i === 0 ? 0.95 : 0, i === 0 ? 1.55 : -1.05, i === 0 ? 1.5 : 0);
        const P = pcs(), w = 0.78 - i * 0.04;
        add(P, new THREE.CapsuleGeometry(w / 2, 0.45, 4, 10).translate(0, -0.5, 0).scale(1, 1, 0.32), i % 2 && st ? st : sc.color);
        if (i === 2) for (let f = 0; f < 3; f++) add(P, ell(0.17, 0.17, 0.17, -0.26 + f * 0.26, -1.15, 0), f % 2 && st ? st : sc.color);
        t.add(mesh(P)); parent.add(t); parent = t; this.tail.push(t);
      }
    }
  }
  /** simple standing pose; sway lets the scarf tail swing */
  stand(t = 0, arm = 0.08) {
    this.arms[0].rotation.z = arm; this.arms[1].rotation.z = -arm; this.legs.forEach((l) => (l.rotation.x = 0));
    this.tail.forEach((s, i) => { s.rotation.x = 0.06 + Math.sin(t * 1.3 + i) * 0.04; });
  }
}
