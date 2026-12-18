// The white flatbed pickup for the winter street: the user's own 3D model (see whitePickupData.ts) rather than a hand-built one.
// Same Car shape as the other cars, so the traffic code treats it the same way: four wheels that spin, a body that pitches under
// braking, and head/tail light positions that get the soft night-time glow. The glass is real see-through glass, and inside the cab
// there are two seats, a dashboard and a steering wheel on the right-hand side (all part of the model).
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "./cars";
import { GONE, patchFaces, type FaceInfo } from "./modelCar";
import { WHITE_PICKUP } from "./whitePickupData";

// colour slots used by the data: white paint, wooden bed, black, grey, tan, glass, headlight cream
const PAL = ["#e3e5e8", "#7b4c2d", "#17181c", "#6f767c", "#8f867b", "#a8d4ec", "#f7e6cf"];
const GLASS = 5, HEAD = 6;
const L = 15, W = 6.4, R = 0.84, TYRE = 0.85;      // bumper to bumper, body width, wheel radius, tyre width (street units)
const DROP = 0.35;                                  // the body sits this much lower on its wheels than the model has it (the wheel tops tuck up behind the fender arches)

/** touch-ups to the model */
const fix = (f: FaceInfo): number | undefined => {
  if (f.slot === 2 && f.x < -6.3) return GONE;                                                      // the black bumper bar, its two legs and the plate behind the bed
  if (f.slot !== 1 && f.x0 < -6.6 && f.y < 1.95 && !(f.ny < -0.9 && f.area > 0.12)) return GONE;      // and the long thin slivers of frame that poked out behind the bed (the bed's own underside stays)
  if (f.slot === 2 && f.x > 4 && f.x < 5.3 && f.y < 1.5 && f.z > 2.9 && f.z < 3.1) return GONE;     // a leftover wheel disc beside the front right wheel, which would sink into the road now the body is lower
  return undefined;
};

const bytes = (s: string) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

export function buildWhitePickup(): Car {
  const D = WHITE_PICKUP, p = new Int16Array(bytes(D.p)), f = new Uint16Array(bytes(D.f)), c = new Uint8Array(bytes(D.c));
  patchFaces(c, p, f, D.q, fix);
  const col = PAL.map((h) => new THREE.Color(h));
  /** every face whose colour slot passes `pick`, as one non-indexed mesh with per-vertex colour */
  const part = (pick: (slot: number) => boolean, smooth: boolean) => {
    const idx: number[] = []; for (let i = 0; i < c.length; i++) if (c[i] !== 255 && pick(c[i])) idx.push(i);
    const pos = new Float32Array(idx.length * 9), clr = new Float32Array(idx.length * 9);
    idx.forEach((fi, k) => {
      const kc = col[c[fi]];
      for (let j = 0; j < 3; j++) {
        const v = f[fi * 3 + j];
        for (let a = 0; a < 3; a++) pos[k * 9 + j * 3 + a] = p[v * 3 + a] / D.q;
        clr[k * 9 + j * 3] = kc.r; clr[k * 9 + j * 3 + 1] = kc.g; clr[k * 9 + j * 3 + 2] = kc.b;
      }
    });
    let g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (smooth) g = toCreasedNormals(g, 0.6);              // soft shading across gentle bends, crisp edges where the shape really turns
    g.setAttribute("color", new THREE.BufferAttribute(clr, 3));
    return g;
  };
  const gBody = part((s) => s !== GLASS && s !== HEAD, true), gGlass = part((s) => s === GLASS, false), gHead = part((s) => s === HEAD, false);

  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x555a62 });
  // real transparency: the seats and the steering wheel behind the glass stay visible; flat shading keeps each flat pane one steady tone
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.3, depthWrite: false, shininess: 60, specular: 0x6688aa });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });                            // unlit, so the lamps stay bright when the street dims
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 25, specular: 0x222222 });
  const body = new THREE.Group(), g = new THREE.Group(); body.position.y = -DROP; g.add(body);
  body.add(new THREE.Mesh(gBody, mBody), new THREE.Mesh(gGlass, mGlass), new THREE.Mesh(gHead, mLight));

  // ---- wheels: black tyre, tan hub, dark cap, so they can spin on their own
  const disc = (r: number, h: number, hex: string, seg: number) => {
    const d = new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2).toNonIndexed(), k = new THREE.Color(hex), n = d.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    d.deleteAttribute("uv"); d.setAttribute("color", new THREE.BufferAttribute(a, 3)); return d;
  };
  const wGeo = mergeGeometries([disc(R, TYRE, "#17181c", 16), disc(R * 0.62, TYRE + 0.05, "#8f867b", 14), disc(R * 0.3, TYRE + 0.09, "#b9bec8", 10), disc(R * 0.12, TYRE + 0.13, "#4a4e58", 8)], false)!;
  const wheels: THREE.Mesh[] = [];
  for (const [x, zl, zr] of [[4.76, -2.6, 2.5], [-3.43, -2.46, 2.38]]) for (const z of [zl, zr]) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, z); g.add(w); wheels.push(w); }

  const heads = [-2.62, 2.7].map((z) => new THREE.Vector3(L / 2 - 0.2, 2.61 - DROP, z)), tails: THREE.Vector3[] = [];   // no rear lamps: nothing glows at the back
  return { g, body, wheels, R, L, W, lift: -DROP, heads, tails, dispose: () => { [gBody, gGlass, gHead, wGeo].forEach((x) => x.dispose()); [mBody, mGlass, mLight, mWheel].forEach((m) => m.dispose()); } };
}
