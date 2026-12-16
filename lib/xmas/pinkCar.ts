// The pink convertible for the winter street: the user's own 3D model (see pinkCarData.ts) rather than a hand-built one.
// Same Car shape as the other cars, so the traffic code treats it the same way: four wheels that spin, a body that pitches under
// braking, and head/tail light positions that get the soft night-time glow. The windscreen is real see-through glass, so the seats
// and the steering wheel show through it, and the folding top is black.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "./cars";
import { PINK_CAR } from "./pinkCarData";

// colour slots used by the data: body pink, black, sill grey, lilac trim, glass, dark purple bonnet, steel blue, near-black, silver, headlight cream
const PAL = ["#bf4cd6", "#17181c", "#8a8591", "#9b76b4", "#a8d4ec", "#5a2468", "#6f7ba6", "#2d2336", "#b9bec8", "#f7e6cf"];
const GLASS = 4, HEAD = 9;
const L = 13, W = 6.8, R = 0.73, TYRE = 0.77;      // bumper to bumper, body width, wheel radius, tyre width (street units)

const bytes = (s: string) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

export function buildPinkConvertible(): Car {
  const D = PINK_CAR, p = new Int16Array(bytes(D.p)), f = new Uint16Array(bytes(D.f)), c = new Uint8Array(bytes(D.c));
  const col = PAL.map((h) => new THREE.Color(h));
  /** every face whose colour slot passes `pick`, as one non-indexed mesh with per-vertex colour */
  const part = (pick: (slot: number) => boolean, smooth: boolean) => {
    const idx: number[] = []; for (let i = 0; i < c.length; i++) if (pick(c[i])) idx.push(i);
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

  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x555a62 });
  // real transparency: the seats and the wheel behind the screen stay visible; flat shading keeps the flat pane one steady tone
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.3, depthWrite: false, shininess: 60, specular: 0x6688aa });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });                            // unlit, so the lamps stay bright when the street dims
  const mTail = new THREE.MeshBasicMaterial({ color: "#ff3b2e" });
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 25, specular: 0x222222 });
  const mSnow = new THREE.MeshPhongMaterial({ color: "#f6f9ff", flatShading: true, shininess: 20, specular: 0x333333 }), gSnow = new THREE.BoxGeometry(2.3, 0.14, 4.4).translate(-4.15, 3.78, 0);   // a snow cap on the folded top like the roofs of the other cars
  const gTail = new THREE.BoxGeometry(0.12, 0.5, 1.0);
  const body = new THREE.Group(), g = new THREE.Group(); g.add(body);
  body.add(new THREE.Mesh(gBody, mBody), new THREE.Mesh(gGlass, mGlass), new THREE.Mesh(gHead, mLight), new THREE.Mesh(gSnow, mSnow));
  for (const s of [-1, 1]) { const t = new THREE.Mesh(gTail, mTail); t.position.set(-6.15, 2.28, s * 2.47); body.add(t); }   // the model has no tail lamps, so two red pads sit on the rear panel

  // ---- wheels: black tyre, grey ring, silver hub, dark cap, so they can spin on their own
  const disc = (r: number, h: number, hex: string, seg: number) => {
    const d = new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2).toNonIndexed(), k = new THREE.Color(hex), n = d.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    d.deleteAttribute("uv"); d.setAttribute("color", new THREE.BufferAttribute(a, 3)); return d;
  };
  const wGeo = mergeGeometries([disc(R, TYRE, "#17181c", 16), disc(R * 0.7, TYRE + 0.05, "#8a8591", 14), disc(R * 0.44, TYRE + 0.09, "#b9bec8", 12), disc(R * 0.17, TYRE + 0.13, "#4a4e58", 8)], false)!;
  const wheels: THREE.Mesh[] = [];
  for (const x of [3.59, -3.76]) for (const z of [-3.06, 3.06]) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, z); g.add(w); wheels.push(w); }

  const heads = [-1, 1].map((s) => new THREE.Vector3(L / 2 + 0.1, 1.85, s * 2.87)), tails = [-1, 1].map((s) => new THREE.Vector3(-L / 2 - 0.05, 2.28, s * 2.47));
  return { g, body, wheels, R, L, W, heads, tails, dispose: () => { [gBody, gGlass, gHead, gSnow, gTail, wGeo].forEach((x) => x.dispose()); [mBody, mGlass, mLight, mTail, mSnow, mWheel].forEach((m) => m.dispose()); } };
}
