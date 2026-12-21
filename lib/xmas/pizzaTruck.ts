// The "Wobbly Life Pizza" van for the pizza delivery scene: the street's purple van model, repainted pizza red, with a big pizza-slice sign on the roof and the shop's name
// along both sides and across the back. Only the pizza scene uses it, so it is built the first time that scene is staged (see scenePizza.ts).
// The pizza guy at its wheel is the same Wobbly who later walks the pizza to the door.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildCar, type Car } from "./cars";
import { Wobbly3D, type Outfit } from "./wobbly3d";
import { bx, paint, propMat } from "./sceneProps";

export const PIZZA_RED = "#d8312b";
/** the pizza guy: a red jacket, a snug red cap with a white stripe, dark trousers and boots, white mittens */
export const PIZZA_GUY: Outfit = {
  id: "pizza-guy", name: "Pizza delivery", skin: "yellow", coat: { kind: "puffer", color: "#d8312b" }, pants: "#2b3445", boots: "#2b2b33", mittens: "#f4f6fa",
  hat: { kind: "beanie", color: "#d8312b", stripe: "#f4f6fa", flat: true },
};

/** the van's own measurements (its body frame: faces +x, the driver is on the +z side) */
export const VAN = { roof: 5.7, signX: -1.7, sideX: -2.5, sideY: 2.62, sideZ: 3.37, rearX: -7.04 };

const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
};
/** a flat pizza slice icon, tip down, centred on (cx, cy) and `s` tall */
function sliceIcon(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const w = s * 0.9, top = cy - s / 2, tip = cy + s / 2;
  c.save(); c.lineJoin = "round";
  c.beginPath(); c.moveTo(cx, tip); c.lineTo(cx - w / 2, top + s * 0.18); c.quadraticCurveTo(cx, top - s * 0.02, cx + w / 2, top + s * 0.18); c.closePath();
  c.fillStyle = "#f3b73b"; c.fill(); c.lineWidth = s * 0.05; c.strokeStyle = "#a8641d"; c.stroke();
  c.beginPath(); c.moveTo(cx - w / 2 - s * 0.02, top + s * 0.2); c.quadraticCurveTo(cx, top - s * 0.12, cx + w / 2 + s * 0.02, top + s * 0.2); c.lineWidth = s * 0.17; c.lineCap = "round"; c.strokeStyle = "#c98a3c"; c.stroke();
  c.fillStyle = "#b5251f";
  for (const [x, y, r] of [[-0.14, 0.14, 0.085], [0.15, 0.3, 0.075], [-0.02, 0.5, 0.07]]) { c.beginPath(); c.arc(cx + x * s, top + y * s + s * 0.12, r * s, 0, Math.PI * 2); c.fill(); }
  c.restore();
}
/** the lettering that goes on the van: a cream plate with a dark red edge, the slice icon, and the name in red and green */
function decalTexture(w: number, h: number, icon: boolean, words: [string, string][]): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const c = cv.getContext("2d")!;
  rr(c, 4, 4, w - 8, h - 8, h * 0.23); c.fillStyle = "#fbf3df"; c.fill(); c.lineWidth = 8; c.strokeStyle = "#8f1d18"; c.stroke();
  const x0 = icon ? h * 1.0 : h * 0.22, avail = w - x0 - h * 0.28;
  if (icon) sliceIcon(c, h * 0.55, h * 0.5, h * 0.74);
  let size = h * 0.62; const font = (s: number) => `900 ${s}px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif`;
  const width = (s: number) => { c.font = font(s); return words.reduce((a, [t]) => a + c.measureText(t).width, 0); };
  while (width(size) > avail && size > 20) size -= 3;
  c.font = font(size); c.textAlign = "left"; c.textBaseline = "middle";
  let x = x0 + Math.max(0, (avail - width(size)) / 2);
  for (const [t, col] of words) { c.fillStyle = col; c.fillText(t, x, h * 0.54); x += c.measureText(t).width; }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}

/** the pizza-slice sign for the roof: cheese, crust and pepperoni, on a small stand. Unlit, so it glows at night. Its tip is at y = 0. */
function buildSign(): { g: THREE.Group; mat: THREE.MeshBasicMaterial } {
  const W = 2.3, H = 2.6, parts: THREE.BufferGeometry[] = [];
  const ex = (s: THREE.Shape, depth: number, bevel: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 }).translate(0, 0, -depth / 2);
  const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(-W / 2, H * 0.84); tri.quadraticCurveTo(0, H * 1.0, W / 2, H * 0.84); tri.lineTo(0, 0);
  parts.push(paint(ex(tri, 0.26, 0.05), "#f3b73b"));
  const crust = new THREE.Shape(); crust.moveTo(-W / 2 - 0.1, H * 0.74); crust.quadraticCurveTo(0, H * 1.22, W / 2 + 0.1, H * 0.74); crust.lineTo(W / 2 - 0.05, H * 0.8); crust.quadraticCurveTo(0, H * 0.96, -W / 2 + 0.05, H * 0.8); crust.lineTo(-W / 2 - 0.1, H * 0.74);
  parts.push(paint(ex(crust, 0.4, 0.07), "#c98a3c"));
  for (const [x, y, r] of [[-0.38, 1.85, 0.3], [0.45, 1.5, 0.27], [-0.05, 1.0, 0.25], [0.1, 0.42, 0.14]]) {
    for (const s of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(r, r, 0.07, 14).rotateX(Math.PI / 2).translate(x, y, s * 0.2), "#b5251f"));
  }
  parts.push(bx(0.34, 0.55, 0.34, 0, -0.1, 0, "#2b2e36"));                       // the stand
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true }), g = new THREE.Group();
  const geo = mergeGeometries(parts, false)!; g.add(new THREE.Mesh(geo, mat)); g.userData.geo = geo;
  return { g, mat };
}

/** a stack of pizza boxes (flat, cream cardboard, a red and yellow badge on the lid). The base of the bottom box is at y = 0, the middle of the stack on x = z = 0. */
export const PIZZA_BOX = { w: 1.7, h: 0.2 };
export function buildPizzaStack(n = 3): THREE.Group {
  const g = new THREE.Group(), { w, h } = PIZZA_BOX;
  for (let i = 0; i < n; i++) {
    const parts = [bx(w, h, w, 0, h / 2, 0, "#efe6d2"), bx(w + 0.02, 0.035, w + 0.02, 0, h - 0.045, 0, "#d9cdb2")];
    if (i === n - 1) parts.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 20).translate(0, h + 0.005, 0), "#d8312b"), paint(new THREE.CylinderGeometry(0.33, 0.33, 0.026, 20).translate(0, h + 0.012, 0), "#f3b73b"));
    const m = new THREE.Mesh(mergeGeometries(parts, false)!, propMat); m.position.set(((i * 7) % 3 - 1) * 0.03, i * h, ((i * 5) % 3 - 1) * 0.03); m.rotation.y = (i - 1) * 0.06; g.add(m);
  }
  return g;
}

/** the van, ready for the road. `car.g.userData.pizza` holds the sign's material, so the scene can make it glow at night. */
export function buildPizzaTruck(): Car {
  const car = buildCar(5);
  car.recolor?.(PIZZA_RED);
  car.seat?.(new Wobbly3D(PIZZA_GUY, { legs: false }));                         // the pizza guy drives it himself
  const own: { dispose(): void }[] = [];
  const sign = buildSign(); sign.g.position.set(VAN.signX, VAN.roof + 0.55, 0); sign.g.rotation.y = -Math.PI / 4; car.body.add(sign.g);   // turned half-way round, so it shows from the front as well as from the sides
  own.push(sign.mat, sign.g.userData.geo as THREE.BufferGeometry);
  const side = decalTexture(1024, 190, true, [["WOBBLY LIFE ", "#c0281f"], ["PIZZA", "#1f7a3a"]]), back = decalTexture(512, 190, true, [["PIZZA", "#1f7a3a"]]);
  const mk = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 1; car.body.add(m); own.push(m.geometry, m.material as THREE.Material);
  };
  const sw = 7.4, sh = sw * 190 / 1024;
  mk(side, sw, sh, VAN.sideX, VAN.sideY, VAN.sideZ, 0); mk(side, sw, sh, VAN.sideX, VAN.sideY, -VAN.sideZ, Math.PI);
  mk(back, 3.6, 3.6 * 190 / 512, VAN.rearX, VAN.sideY + 0.2, 0, -Math.PI / 2);
  own.push(side, back);
  car.g.userData.pizza = { signMat: sign.mat };
  const was = car.dispose; car.dispose = () => { own.forEach((d) => d.dispose()); was(); };
  return car;
}
