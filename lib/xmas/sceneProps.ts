// Things the street's little scenes carry and throw: cardboard parcels and gift boxes, snowballs, songbooks, music notes.
// Everything is built from flat-shaded coloured boxes so it sits in the same world as the houses and the cars.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const paint = (g0: THREE.BufferGeometry, c: string) => {
  const g = g0.index ? g0.toNonIndexed() : g0;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  g.clearGroups();
  const k = new THREE.Color(c), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
export const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

export const KRAFT = ["#b98a55", "#a87a48", "#c49a63", "#b08050", "#caa56f"];
export const WRAP = [["#c1272d", "#f0d37a"], ["#1f7a4a", "#f4f6fa"], ["#2f5fa8", "#f0d37a"], ["#8a3fa8", "#f4f6fa"], ["#e3b23c", "#c1272d"]];

/** a cardboard box: kraft board, a strip of tape over the top and down the sides, a little white label. Sits on y = 0, centred on x and z. */
export function boxGeo(w: number, h: number, d: number, kraft = KRAFT[0]): THREE.BufferGeometry {
  const t = 0.07, tw = Math.min(0.3, w * 0.22);
  return mergeGeometries([
    bx(w, h, d, 0, h / 2, 0, kraft),
    bx(tw, t, d + 0.02, 0, h + t / 2 - 0.005, 0, "#efe3c4"),                         // tape over the top
    bx(tw, h + 0.02, t, 0, h / 2, d / 2 + t / 2 - 0.005, "#efe3c4"), bx(tw, h + 0.02, t, 0, h / 2, -d / 2 - t / 2 + 0.005, "#efe3c4"),   // ... and down the two ends
    bx(Math.min(0.55, w * 0.3), Math.min(0.4, h * 0.4), 0.03, w * 0.22, h * 0.6, d / 2 + 0.015, "#f4f1ea"),   // the label
  ])!;
}
/** a gift in bright paper with a ribbon round it and a bow on top */
export function giftGeo(w: number, h: number, d: number, paper: string, ribbon: string): THREE.BufferGeometry {
  const t = 0.06;
  const parts = [
    bx(w, h, d, 0, h / 2, 0, paper),
    bx(0.22, h + t, d + t, 0, h / 2, 0, ribbon), bx(w + t, h + t, 0.22, 0, h / 2, 0, ribbon),
    paint(new THREE.SphereGeometry(0.2, 8, 6).scale(1.5, 0.8, 0.9).rotateY(0.6).translate(-0.17, h + 0.12, 0.0), ribbon),
    paint(new THREE.SphereGeometry(0.2, 8, 6).scale(1.5, 0.8, 0.9).rotateY(-0.6).translate(0.17, h + 0.12, 0.0), ribbon),
    paint(new THREE.SphereGeometry(0.1, 6, 5).translate(0, h + 0.1, 0), shade(ribbon, 0.8)),
  ];
  return mergeGeometries(parts)!;
}
const shade = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();

/** the parcel a courier brings to a door: a big cardboard box with a wrapped gift on top. About 1.5 wide, 1.7 tall; its base is at y = 0. */
export const PARCEL = { w: 1.5, d: 1.25, h: 1.7 };
export function buildParcel(): THREE.Group {
  const g = new THREE.Group();
  const big = new THREE.Mesh(boxGeo(1.5, 1.0, 1.25, KRAFT[2]), propMat), top = new THREE.Mesh(giftGeo(1.0, 0.62, 0.8, WRAP[0][0], WRAP[0][1]), propMat);
  top.position.y = 1.0; top.rotation.y = 0.15; g.add(big, top); return g;
}
/** a white snowball about the size of a fist in a Wobbly's mitten */
export const snowballGeo = new THREE.SphereGeometry(0.3, 8, 6);
export const snowballMat = new THREE.MeshLambertMaterial({ color: "#f8fbff" });
/** a little songbook: cream pages, a red cover */
export function songbookGeo(): THREE.BufferGeometry {
  return mergeGeometries([bx(0.8, 1.0, 0.12, 0, 0, 0, "#b8302e"), bx(0.72, 0.92, 0.1, 0.02, 0, 0.0, "#f6efdc"), bx(0.06, 1.0, 0.16, -0.4, 0, 0, "#7d1f1f")])!;
}

/** a music note, drawn with canvas paths so it does not depend on any font */
export function noteTexture(kind: 0 | 1): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const c = cv.getContext("2d")!;
  c.fillStyle = c.strokeStyle = "#ffffff"; c.lineCap = "round"; c.lineJoin = "round";
  const head = (x: number, y: number) => { c.beginPath(); c.ellipse(x, y, 8.5, 6.5, -0.45, 0, Math.PI * 2); c.fill(); };
  if (kind === 0) {   // one eighth note
    head(24, 48); c.lineWidth = 4.5; c.beginPath(); c.moveTo(31, 46); c.lineTo(31, 12); c.stroke();
    c.beginPath(); c.moveTo(31, 12); c.bezierCurveTo(42, 16, 50, 24, 44, 38); c.lineWidth = 5; c.stroke();
  } else {            // two notes joined by a beam
    head(16, 50); head(42, 44); c.lineWidth = 4.5; c.beginPath(); c.moveTo(23, 48); c.lineTo(23, 14); c.moveTo(49, 42); c.lineTo(49, 8); c.stroke();
    c.beginPath(); c.moveTo(23, 14); c.lineTo(49, 8); c.lineWidth = 8; c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
