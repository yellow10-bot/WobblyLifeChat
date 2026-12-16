// A real 3D Wobbly (rebuilt from the sprite parts) with normal winter outfits as real 3D pieces.
// Units are the old rig units (a Wobbly is ~10 tall). Faces +z, feet at y=0.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const SKIN: Record<string, string> = { red: "#f4474c", orange: "#f48247", blue: "#47b6f4", pink: "#f48ccd", purple: "#a262ea", teal: "#4cd1af", yellow: "#f4d547", green: "#4ad646" };

export type Coat = { kind: "puffer" | "parka" | "wool" | "knit"; color: string };
export type Hat = { kind: "beanie"; color: string; stripe?: string; pom?: string } | { kind: "earmuffs"; color: string } | { kind: "hood"; fur: string };
export type Outfit = { motif?: "tree" | "snow" | "star" | "wreath"; motifC?: string; holly?: boolean; id: string; name: string; skin: string; coat: Coat; pants: string; boots: string; mittens: string; hat?: Hat; scarf?: { color: string; stripe?: string } };

export const WINTER: Outfit[] = [
  { motif: "snow", holly: true, id: "red-candy", name: "Red puffer, candy-cane scarf", skin: "yellow", coat: { kind: "puffer", color: "#c9302c" }, pants: "#2b3445", boots: "#3a2a22", mittens: "#f4f6fa", hat: { kind: "beanie", color: "#1f6b3f", stripe: "#f4f6fa", pom: "#f4f6fa" }, scarf: { color: "#c9302c", stripe: "#f4f6fa" } },
  { motif: "star", id: "green-parka", name: "Pine parka", skin: "yellow", coat: { kind: "parka", color: "#1f6b3f" }, pants: "#3a3f4a", boots: "#5a3b27", mittens: "#c9302c", hat: { kind: "hood", fur: "#f4f6fa" } },
  { motif: "tree", holly: true, id: "red-knit", name: "Red sweater", skin: "yellow", coat: { kind: "knit", color: "#b92b32" }, pants: "#2b3445", boots: "#5a3b27", mittens: "#1f6b3f", hat: { kind: "beanie", color: "#f4f6fa", stripe: "#c9302c", pom: "#c9302c" }, scarf: { color: "#1f6b3f", stripe: "#f4f6fa" } },
  { motif: "snow", holly: true, id: "green-knit", name: "Green sweater", skin: "yellow", coat: { kind: "knit", color: "#2c7a4b" }, pants: "#3b4a6c", boots: "#3a2a22", mittens: "#c9302c", hat: { kind: "beanie", color: "#c9302c", stripe: "#f4f6fa", pom: "#f4f6fa" }, scarf: { color: "#f4f6fa" } },
  { motif: "wreath", id: "snow-puffer", name: "Snow puffer, red earmuffs", skin: "yellow", coat: { kind: "puffer", color: "#eef2f8" }, pants: "#3a3f4a", boots: "#6b4a32", mittens: "#c9302c", hat: { kind: "earmuffs", color: "#c9302c" }, scarf: { color: "#1f6b3f", stripe: "#c9302c" } },
  { motif: "star", holly: true, id: "gold-green", name: "Gold-trim green puffer", skin: "yellow", coat: { kind: "puffer", color: "#25623c" }, pants: "#2b3445", boots: "#2b2b33", mittens: "#e3b23c", hat: { kind: "beanie", color: "#e3b23c", stripe: "#25623c", pom: "#f4f6fa" }, scarf: { color: "#c9302c" } },
  { motif: "wreath", holly: true, id: "wool-red", name: "Red wool coat", skin: "yellow", coat: { kind: "wool", color: "#a82430" }, pants: "#2b3445", boots: "#2b2b33", mittens: "#f4f6fa", hat: { kind: "beanie", color: "#1f6b3f", pom: "#f4f6fa" }, scarf: { color: "#f4f6fa", stripe: "#1f6b3f" } },
  { motif: "snow", motifC: "#c9302c", holly: true, id: "cream-knit", name: "Cream cable sweater", skin: "yellow", coat: { kind: "knit", color: "#efe2c6" }, pants: "#3b4a6c", boots: "#6b4a32", mittens: "#c9302c", hat: { kind: "beanie", color: "#c9302c", stripe: "#1f6b3f", pom: "#f4f6fa" }, scarf: { color: "#c9302c", stripe: "#e3b23c" } },
];

export const SANTA: Outfit = { id: "santa", name: "Santa", skin: "yellow", coat: { kind: "wool", color: "#c0272d" }, pants: "#c0272d", boots: "#1d1d22", mittens: "#f6f9ff", hat: { kind: "beanie", color: "#c0272d", pom: "#f6f9ff" } };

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

export class Wobbly3D {
  root = new THREE.Group(); body = new THREE.Group(); head = new THREE.Group();
  arms: THREE.Group[] = []; legs: THREE.Group[] = []; tail: THREE.Group[] = [];
  constructor(public o: Outfit) {
    const sk = SKIN[o.skin], R = this.root;
    // legs
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 1.1, 3.0, 0);
      const L = pcs(); add(L, new THREE.CapsuleGeometry(0.73, 2.61, 6, 14).translate(0, -1.03, 0), sk);
      add(L, surf(-2.25, 1.0, [[-3, 0.93], [1, 0.93]], 1), o.pants);
      const cuff = o.coat.kind === "wool" ? 1.04 : 1.0;
      add(L, surf(-3.0, -2.2, [[-3, 1.0], [-2.4, 1.0], [-2.2, cuff + 0.08]], 1), o.boots);
      add(L, ell(0.98, 0.62, 1.5, 0, -2.62, 0.45), o.boots);
      for (const ly of [-2.45, -2.7, -2.95]) add(L, ell(0.34, 0.07, 0.07, 0, -2.27 + (ly + 2.45) * 0.5, 0.95 + (ly + 2.45) * -0.4), "#e9e4d8");
      if (o.coat.kind === "parka") add(L, X(new THREE.TorusGeometry(1, 0.2, 8, 24).rotateX(Math.PI / 2), 0, -2.2, 0, 1.08, 1, 1.08), "#f1ead9"); add(L, ell(1.02, 0.22, 1.56, 0, -2.92, 0.45), "#1d1d22");
      g.add(mesh(L)); R.add(g); this.legs.push(g);
    }
    R.add(this.body); this.body.position.set(0, 3.3, 0);
    // torso + coat
    const T = pcs(); add(T, ell(1.78, 1.98, 1.55, 0, 0.48, 0), sk);
    const k = o.coat.kind, c = o.coat.color;
    if (k === "puffer" || k === "parka") {
      const hemY = k === "parka" ? -2.2 : -1.55, tab = [[hemY, k === "parka" ? 2.3 : 1.95], [-1.0, 2.05], [0, 2.05], [1.0, 2.0], [1.8, 1.7], [2.3, 1.35], [2.55, 1.15]];
      add(T, surf(hemY, 2.55, tab, 0.88, (y, a) => 0.13 * Math.pow(Math.abs(Math.sin((Math.PI * (y - hemY)) / 0.85)), 0.6) * (0.7 + 0.3 * Math.pow(Math.abs(Math.sin(a * 6)), 0.5)), 44, 60), c);
      add(T, new THREE.BoxGeometry(0.1, 3.6, 0.14).translate(0, 0.45, 1.98 * 0.88 + 0.16), "#161a22");
      add(T, ell(0.14, 0.3, 0.1, 0.0, 2.25, 1.98 * 0.88 + 0.2), "#c9ced8", true);
      add(T, surf(2.0, 3.0, [[2, 1.3], [2.5, 1.38], [3, 1.3]], 0.92, (y, a) => 0.1 * Math.pow(Math.abs(Math.sin(a * 5)), 0.6)), c);
      for (const s2 of [-1, 1]) add(T, ell(0.62, 0.5, 0.2, s2 * 1.1, -0.55, 1.78 * 0.88 + 0.12, s2 * -0.35), shade(c, 0.82));
      if (k === "parka") add(T, X(new THREE.TorusGeometry(1, 0.1, 8, 40).rotateX(Math.PI / 2), 0, -0.15, 0, 2.08, 1, 1.86), "#d9cfb8");
    } else if (k === "wool") {
      add(T, surf(-2.7, 2.5, [[-2.7, 2.45], [-1, 2.15], [0.4, 1.95], [1.6, 1.8], [2.3, 1.4], [2.5, 1.2]], 0.86), c);
      for (const y of [0.5, -0.4, -1.3]) for (const sx of [-0.4, 0.4]) add(T, ell(0.17, 0.17, 0.1, sx, y, 1.78), "#1d1d22", true);
      for (const s2 of [-1, 1]) add(T, X(new THREE.BoxGeometry(0.9, 1.6, 0.1).translate(0, 0, 0), s2 * 0.75, 1.5, 1.72, 1, 1, 1, s2 * 0.12), shade(c, 0.85));
      for (const s2 of [-1, 1]) add(T, ell(0.6, 0.12, 0.35, s2 * 1.15, -0.95, 1.7), shade(c, 0.8));
    } else {
      const tab = [[-1.5, 1.95], [-0.8, 2.0], [0.5, 1.92], [1.6, 1.78], [2.3, 1.3], [2.55, 1.15]];
      const yoke = c === "#e6d5b8" ? "#b08a5a" : "#f2e8d5";
      add(T, surf(-1.5, 2.55, tab, 0.88, (y, a) => 0.07 * Math.sin(a * (c === "#e6d5b8" ? 14 : 30)), 44, 56), c, false, { c2: yoke, f: (_x, y) => (y > 0.95 && y < 1.2) || (y > 1.45 && y < 1.6) });
      add(T, X(new THREE.TorusGeometry(1, 0.16, 8, 40).rotateX(Math.PI / 2), 0, -1.45, 0, 1.95, 1, 1.72), c);
      add(T, surf(2.0, 3.0, [[2, 1.22], [3, 1.12]], 0.9, (y, a) => 0.06 * Math.sin(a * 22)), c);
    }
    if (o.motif) {
      const flat = k === "knit", zf = k === "knit" ? 1.8 : k === "wool" ? 1.82 : 2.02, mx = flat ? 0 : -0.95, ms = flat ? 1 : 0.62, my = k === "knit" ? 0.5 : 0.7, wht = o.motifC || "#f6f9ff";
      const M: [THREE.BufferGeometry, string][] = [];
      if (o.motif === "tree") {
        for (const [y, sx, sy, c] of [[1.0, 0.55, 0.7, "#2f7a4f"], [0.45, 0.75, 0.8, "#25683f"], [-0.15, 0.95, 0.9, "#2f7a4f"]] as [number, number, number, string][]) M.push([new THREE.ConeGeometry(1, 1, 3).scale(sx, sy, 0.14).translate(0, y, 0), c]);
        M.push([new THREE.BoxGeometry(0.3, 0.35, 0.12).translate(0, -0.78, 0), "#5a4030"], [new THREE.SphereGeometry(1, 10, 8).scale(0.17, 0.17, 0.1).translate(0, 1.5, 0.03), "#ffd24a"]);
        for (const [x, y, c] of [[-0.3, 0.3, "#d63a4d"], [0.3, -0.05, "#ffd24a"], [0, 0.7, "#d63a4d"], [-0.4, -0.4, "#ffd24a"], [0.4, 0.4, "#f6f9ff"]] as [number, number, string][]) M.push([new THREE.SphereGeometry(1, 8, 6).scale(0.1, 0.1, 0.08).translate(x, y, 0.1), c]);
      } else if (o.motif === "snow") {
        for (let a = 0; a < 3; a++) M.push([new THREE.BoxGeometry(1.6, 0.14, 0.1).rotateZ((a * Math.PI) / 3), wht]);
        for (let a = 0; a < 6; a++) { const an = (a * Math.PI) / 3; M.push([new THREE.BoxGeometry(0.4, 0.1, 0.1).rotateZ(an + 0.6).translate(Math.cos(an) * 0.5, Math.sin(an) * 0.5, 0), wht], [new THREE.BoxGeometry(0.4, 0.1, 0.1).rotateZ(an - 0.6).translate(Math.cos(an) * 0.5, Math.sin(an) * 0.5, 0), wht]); }
      } else if (o.motif === "star") {
        M.push([new THREE.BoxGeometry(0.95, 0.95, 0.1), "#ffd24a"], [new THREE.BoxGeometry(0.95, 0.95, 0.1).rotateZ(Math.PI / 4), "#ffd24a"], [new THREE.SphereGeometry(1, 10, 8).scale(0.22, 0.22, 0.12).translate(0, 0, 0.05), "#fff1b0"]);
      } else {
        M.push([new THREE.TorusGeometry(0.6, 0.19, 8, 22), "#2f7a4f"], [new THREE.BoxGeometry(0.62, 0.22, 0.1).rotateZ(0.5).translate(-0.18, -0.55, 0.1), "#d63a4d"], [new THREE.BoxGeometry(0.62, 0.22, 0.1).rotateZ(-0.5).translate(0.18, -0.55, 0.1), "#d63a4d"], [new THREE.SphereGeometry(1, 8, 6).scale(0.14, 0.14, 0.1).translate(0, -0.52, 0.12), "#b02a3a"]);
        for (let a = 0; a < 5; a++) M.push([new THREE.SphereGeometry(1, 6, 5).scale(0.08, 0.08, 0.06).translate(Math.cos(a * 1.3) * 0.6, Math.sin(a * 1.3) * 0.6, 0.16), "#d63a4d"]);
      }
      for (const [g, c] of M) add(T, g.scale(ms, ms, 1).translate(mx, my, zf), c);
    }
    this.body.add(mesh(T));
    // arms (+ sleeves + mittens)
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 2.0, 1.9, 0);
      const A = pcs(); add(A, new THREE.CapsuleGeometry(0.72, 3.06, 6, 14).translate(0, -1.55, 0), sk);
      const puff = k === "puffer" || k === "parka";
      add(A, surf(-2.7, 0.75, [[-2.7, puff ? 0.86 : 0.8], [-2.0, puff ? 1.0 : 0.88], [0.75, puff ? 0.98 : 0.9]], 1, puff ? (y) => 0.12 * Math.pow(Math.abs(Math.sin((Math.PI * (y + 2.7)) / 0.9)), 0.6) : undefined), c);
      add(A, ell(puff ? 1.0 : 0.92, 0.85, puff ? 1.0 : 0.92, 0, 0.0, 0), c);   // shoulder cap so no skin shows at the top of the sleeve
      add(A, X(new THREE.TorusGeometry(1, 0.17, 8, 24).rotateX(Math.PI / 2), 0, -2.65, 0, 0.9, 1, 0.9), k === "knit" ? c : "#2a2e38");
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
    if (h?.kind === "beanie") {
      const st = h.stripe ? { c2: h.stripe, f: (_x: number, y: number) => Math.floor((y - hy) / 0.5) % 2 === 0 } : undefined;
      const dome = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, 1.2); ribs(dome, 32, 0.022); X(dome, 0, hy + 0.1, -0.05, 3.0, 2.8, 2.72); add(H, dome, h.color, false, st);
      for (const dy of [3.3, 3.62]) add(H, X(new THREE.TorusGeometry(1, 0.17, 10, 44).rotateX(Math.PI / 2), 0, dy, -0.05, 2.9, 1.25, 2.64), h.color, false, h.stripe ? { c2: h.stripe, f: () => false } : undefined);
      add(H, jit(X(new THREE.IcosahedronGeometry(1, 2), 0, hy + 0.1 + 2.8 + 0.3, 0, 0.85, 0.85, 0.85), 0.14), h.pom || h.color);
      if (o.holly) {
        for (const s2 of [-1, 1]) add(H, X(new THREE.SphereGeometry(1, 10, 6), s2 * 0.5, 3.46, 2.66, 0.55, 0.2, 0.1, s2 * 0.5), "#2f7a4f");
        for (const [x, y] of [[-0.12, 3.4], [0.14, 3.42], [0.0, 3.55]] as number[][]) add(H, X(new THREE.SphereGeometry(1, 8, 6), x, y, 2.78, 0.18, 0.18, 0.16), "#d63a4d");
      }
    } else if (h?.kind === "earmuffs") {
      add(H, X(new THREE.TorusGeometry(1, 0.13, 8, 32, Math.PI), 0, hy + 0.1, 0, 3.0, 3.0, 1), "#3a3a42");
      for (const s of [-1, 1]) add(H, ell(0.6, 1.05, 1.05, s * 3.0, hy + 0.05, 0), h.color);
    } else if (h?.kind === "hood") {
      const hood = new THREE.SphereGeometry(1, 32, 18, Math.PI, Math.PI); X(hood, 0, hy + 0.05, -0.2, 3.08, 3.0, 2.95); add(H, hood, o.coat.color);
      add(H, jit(X(new THREE.TorusGeometry(1, 0.28, 10, 44).rotateX(0), 0, hy + 0.05, -0.12, 3.0, 2.9, 1.2), 0.12), h.fur);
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
        add(P, new THREE.BoxGeometry(w, 1.1, 0.26).translate(0, -0.5, 0), i % 2 && st ? st : sc.color);
        if (i === 2) for (let f = 0; f < 5; f++) add(P, new THREE.BoxGeometry(0.1, 0.35, 0.1).translate(-0.3 + f * 0.15, -1.2, 0), sc.color);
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
