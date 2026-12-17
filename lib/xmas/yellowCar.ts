// The yellow hatchback for the winter street: the user's own 3D model (see yellowCarData.ts) rather than a hand-built one.
// It plugs into the same Car shape as the other cars, so the traffic code treats it the same way: four wheels that spin, a body that
// pitches under braking, and head/tail light positions that get the soft night-time glow.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "./cars";
import { YELLOW_CAR } from "./yellowCarData";

// colour slots used by the data: body, sill grey, black, glass, trim, headlight, light grey, tail light, dark cabin lining
const PAL = ["#f2b92e", "#767b84", "#16171b", "#a8d4ec", "#dca72a", "#f6edcf", "#b9bec8", "#ff3b2e", "#34373f"];
const GLASS = 3, HEAD = 5, TAIL = 7;
const L = 12.5, W = 6.8, R = 0.75, TYRE = 0.74;      // bumper to bumper, body width, wheel radius, tyre width (street units)

const bytes = (s: string) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

export function buildYellowHatch(): Car {
  const D = YELLOW_CAR, p = new Int16Array(bytes(D.p)), f = new Uint16Array(bytes(D.f)), c = new Uint8Array(bytes(D.c));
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
  const gBody = part((s) => s !== GLASS && s !== HEAD && s !== TAIL, true), gGlass = part((s) => s === GLASS, false), gLights = part((s) => s === HEAD || s === TAIL, false);

  // the rear window pane sticks out over the pillar and the roof edge at its top corner (a translucent slanted patch over the yellow paint): sink it into the opening, along the slope of the window
  { const pa = gGlass.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i + 2 < pa.count; i += 3) { if ((pa.getX(i) + pa.getX(i + 1) + pa.getX(i + 2)) / 3 > -4.4) continue;
    const e1 = [pa.getX(i + 1) - pa.getX(i), pa.getY(i + 1) - pa.getY(i), pa.getZ(i + 1) - pa.getZ(i)], e2 = [pa.getX(i + 2) - pa.getX(i), pa.getY(i + 2) - pa.getY(i), pa.getZ(i + 2) - pa.getZ(i)];
    const nz = e1[0] * e2[1] - e1[1] * e2[0], nl = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], nz) || 1;
    if (Math.abs(nz) / nl > 0.3) { for (let j = 1; j < 3; j++) pa.setXYZ(i + j, pa.getX(i), pa.getY(i), pa.getZ(i)); continue; }   // the thin side lip of the pane goes (it only showed as a stray line over the roof)
    for (let j = 0; j < 3; j++) { pa.setX(i + j, pa.getX(i + j) + 0.2); pa.setY(i + j, pa.getY(i + j) - 0.21); } } pa.needsUpdate = true; }
  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x555a62 });
  // real transparency: the seats behind the glass stay visible; flat shading keeps each flat pane one steady tone instead of a crinkled sun-glare
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.3, depthWrite: false, shininess: 60, specular: 0x6688aa });
  // the model is a solid with the hidden faces trimmed away, so from the inside you would see straight through the walls: draw the same body
  // again with only its back faces, flat dark, to line the cabin (from outside it is always hidden behind the real panels)
  const mLining = new THREE.MeshPhongMaterial({ color: "#34373f", side: THREE.BackSide, flatShading: true, shininess: 5 });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });                            // unlit, so the lamps stay bright when the street dims
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 25, specular: 0x222222 });

  // ---- inside: two front seats, a rear bench and a floor, so there is something to see through the glass (the model's cabin is an empty shell)
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
  const seatAt = (x: number, z: number, wide: number, heads: number[]) => [box(1.45, 0.5, wide, x, 1.2, z), box(0.36, 2.0, wide, x - 0.62, 2.35, z, 0.14), ...heads.map((hz) => box(0.3, 0.6, 0.78, x - 0.9, 3.65, z + hz, 0.14))];
  // a steering wheel on the right-hand side for the driver: a tilted ring on a column that runs forward and down into the scuttle
  const wheelAt = (x: number, y: number, z: number) => [new THREE.TorusGeometry(0.6, 0.09, 8, 22).rotateY(Math.PI / 2).rotateZ(0.5).translate(x, y, z), box(0.14, 1.3, 0.14, x + 0.33, y - 0.5, z, 0.58)];
  const gSeats = mergeGeometries([...seatAt(0.5, -1.45, 1.3, [0]), ...seatAt(0.5, 1.45, 1.3, [0]), ...seatAt(-2.7, 0, 3.6, [-1.0, 1.0]), ...wheelAt(1.75, 3.0, 1.45)].map((q) => q.toNonIndexed()).map((q) => { q.deleteAttribute("uv"); return q; }), false)!;
  const gFloor = mergeGeometries([box(8.4, 0.1, 5.8, -1.6, 0.9, 0), box(5.0, 0.1, 4.4, -3.4, 0.9, 0)].map((q) => { const n = q.toNonIndexed(); n.deleteAttribute("uv"); return n; }), false)!;
  const mSeat = new THREE.MeshPhongMaterial({ color: "#454a55", flatShading: true, shininess: 12, specular: 0x222222 }), mFloor = new THREE.MeshPhongMaterial({ color: "#26282e", flatShading: true, shininess: 5 });
  const body = new THREE.Group(), g = new THREE.Group(); g.add(body);
  body.add(new THREE.Mesh(gBody, mBody), new THREE.Mesh(gBody, mLining), new THREE.Mesh(gGlass, mLining), new THREE.Mesh(gGlass, mGlass), new THREE.Mesh(gLights, mLight), new THREE.Mesh(gSeats, mSeat), new THREE.Mesh(gFloor, mFloor));

  // ---- wheels: black tyre, grey hub, dark cap (same recipe as the other cars) so they can spin on their own
  const disc = (r: number, h: number, hex: string, seg: number) => {
    const d = new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2).toNonIndexed(), k = new THREE.Color(hex), n = d.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    d.deleteAttribute("uv"); d.setAttribute("color", new THREE.BufferAttribute(a, 3)); return d;
  };
  const wGeo = mergeGeometries([disc(R, TYRE, "#17181c", 14), disc(R * 0.56, TYRE + 0.08, "#b9bec8", 12), disc(R * 0.22, TYRE + 0.14, "#4a4e58", 8)], false)!;
  const wheels: THREE.Mesh[] = [];
  for (const x of [3.59, -3.69]) for (const z of [-2.86, 2.86]) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, z); g.add(w); wheels.push(w); }

  const heads = [-1, 1].map((s) => new THREE.Vector3(L / 2 + 0.45, 2.03, s * 2.8)), tails = [-1, 1].map((s) => new THREE.Vector3(-L / 2 - 0.4, 2.09, s * 2.06));
  return { g, body, wheels, R, L, W, heads, tails, dispose: () => { [gBody, gGlass, gLights, gSeats, gFloor, wGeo].forEach((x) => x.dispose()); [mBody, mGlass, mLining, mLight, mSeat, mFloor, mWheel].forEach((m) => m.dispose()); } };
}
