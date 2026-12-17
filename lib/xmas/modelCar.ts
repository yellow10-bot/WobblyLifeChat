// Builds a street car from one of the user's own 3D models (the teal sedan, the red pickup, the van and the three-wheeler, see tealCar.ts and so on).
// Same Car shape as the other cars, so the traffic code treats it the same way: wheels that spin, a body that pitches under braking,
// head and tail light positions for the night glow. The glass is real see-through glass, and behind it there are seats, a dashboard and a
// steering wheel on the right-hand side (built here, since most of these models are solid bodies with the windows only painted on; a model
// that is already a hollow shell with its own interior says so with `hollow` and gets nothing added).
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Car } from "./cars";

export interface ModelData { q: number; p: string; f: string; c: string }
export interface SeatSpec { x: number; z: number; wide: number; heads: number[] }
export interface ModelCfg {
  data: ModelData;
  pal: string[];           // one colour per colour slot in the data
  glass: number;           // the slot that becomes see-through glass
  lamps: number[];         // slots drawn unlit, so they stay bright when the street dims
  L: number; W: number;    // bumper to bumper and body width (street units)
  R: number; tyre: number; hub: string;   // wheel radius, tyre width, hub colour
  wheelX?: number[]; wheelZ?: number[];   // axle positions and side positions: a wheel at every combination (four wheels) ...
  wheelPos?: [number, number][];          // ... or an explicit list of [x, z] wheel spots (a three-wheeler)
  hollow?: boolean;        // the model is a real hollow shell with its own seats, dashboard and steering wheel: nothing is built inside it and no dark lining is drawn
  // everything below is only needed when the model is not hollow
  sill?: number;           // height of the bottom edge of the side windows: the seat backs come up to here
  floor?: number;          // height of the cabin floor
  cabin?: { x0: number; x1: number; w: number };   // front/back of the floor slab and its width
  seats?: SeatSpec[];
  wheel?: { x: number; y: number; z: number };     // the middle of the steering wheel
  dash?: { x: number; y: number; w: number; h: number; d: number };   // a dark block under the windscreen
  heads: [number, number, number][]; tails: [number, number, number][];
  tubs?: { x: number; y: number; z: number; r: number; len: number; flat: number; color: string }[];   // rounded wheel tubs over the wheel openings in a pickup bed (a cylinder along z, flattened to `flat` of its height)
  plates?: { x: number; y: number; z: number; w: number; h: number; d: number; color: string }[];   // flat boxes in body colours that fill holes in the model (the floor around a bed's wheel tubs)
  lift?: number;           // how far the whole body (not the wheels) sits above where the model has it: bigger wheels need the car raised by the difference
  lampBoxes?: { x: number; y: number; z: number; w: number; h: number; d: number; color: string }[];   // extra unlit lamps (tail lights) added on top of the model
}

const bytes = (s: string) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

export function buildModelCar(cfg: ModelCfg): Car {
  const D = cfg.data, p = new Int16Array(bytes(D.p)), f = new Uint16Array(bytes(D.f)), c = new Uint8Array(bytes(D.c));
  const col = cfg.pal.map((h) => new THREE.Color(h));
  const lamp = new Set(cfg.lamps);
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
  const gBody = part((s) => s !== cfg.glass && !lamp.has(s), true), gGlass = part((s) => s === cfg.glass, false);
  const boxLamps = (cfg.lampBoxes ?? []).map((b) => {
    const q = new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.y, b.z).toNonIndexed(), k = new THREE.Color(b.color), n = q.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    q.deleteAttribute("uv"); q.deleteAttribute("normal"); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q;
  });
  const gLamps = mergeGeometries([part((s) => lamp.has(s), false), ...boxLamps], false)!;

  const mBody = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x555a62 });
  // real transparency: the seats behind the glass stay visible; flat shading keeps each flat pane one steady tone instead of a crinkled sun-glare
  const mGlass = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.3, depthWrite: false, shininess: 60, specular: 0x6688aa });
  // the model is a solid with the hidden faces trimmed away, so from the inside you would see straight through the walls: draw the same body
  // again with only its back faces, flat dark, to line the cabin (from outside it is always hidden behind the real panels)
  const mLining = new THREE.MeshPhongMaterial({ color: "#34373f", side: THREE.BackSide, flatShading: true, shininess: 5 });
  const mLight = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mWheel = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 25, specular: 0x222222 });

  // ---- inside: seats, a floor, a dashboard and a steering wheel on the right-hand side, so there is something to see through the glass
  const strip = (q: THREE.BufferGeometry) => { const n = q.toNonIndexed(); n.deleteAttribute("uv"); return n; };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
  const inside = cfg.hollow ? null : (() => {
    const floor = cfg.floor!, sill = cfg.sill!, wh = cfg.wheel!, cb = cfg.cabin!, ds = cfg.dash!;
    const seatTop = floor + 0.55, backTop = sill - 0.05, backH = backTop - seatTop;
    const seatAt = (s: SeatSpec) => [box(1.45, 0.5, s.wide, s.x, floor + 0.3, s.z), box(0.36, backH, s.wide, s.x - 0.62, seatTop + backH / 2, s.z, 0.14), ...s.heads.map((hz) => box(0.3, 0.6, 0.78, s.x - 0.9, backTop + 0.3, s.z + hz, 0.14))];
    const steer = [new THREE.TorusGeometry(0.6, 0.09, 8, 22).rotateY(Math.PI / 2).rotateZ(0.5).translate(wh.x, wh.y, wh.z), box(0.14, 1.3, 0.14, wh.x + 0.33, wh.y - 0.5, wh.z, 0.58)];
    return {
      gSeats: mergeGeometries([...cfg.seats!.flatMap(seatAt), ...steer].map(strip), false)!,
      gFloor: mergeGeometries([box(cb.x1 - cb.x0, 0.1, cb.w, (cb.x0 + cb.x1) / 2, floor - 0.05, 0), box(ds.w, ds.h, ds.d, ds.x, ds.y, 0)].map(strip), false)!,
    };
  })();
  const mSeat = new THREE.MeshPhongMaterial({ color: "#454a55", flatShading: true, shininess: 12, specular: 0x222222 }), mFloor = new THREE.MeshPhongMaterial({ color: "#26282e", flatShading: true, shininess: 5 });
  const body = new THREE.Group(), g = new THREE.Group(), lift = cfg.lift ?? 0; body.position.y = lift; g.add(body);
  const tubGeos = (cfg.tubs ?? []).map((t) => {
    const q = new THREE.CylinderGeometry(t.r, t.r, t.len, 16).rotateX(Math.PI / 2).scale(1, t.flat, 1).translate(t.x, t.y, t.z).toNonIndexed(), k = new THREE.Color(t.color), n = q.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    q.deleteAttribute("uv"); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q;
  });
  const plateGeos = (cfg.plates ?? []).map((b) => {
    const q = new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.y, b.z).toNonIndexed(), k = new THREE.Color(b.color), n = q.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    q.deleteAttribute("uv"); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q;
  });
  const gTubs = tubGeos.length || plateGeos.length ? mergeGeometries([...tubGeos, ...plateGeos], false)! : null;
  const mBodyMesh = new THREE.Mesh(gBody, mBody), mLiningMesh = new THREE.Mesh(gBody, mLining), mGlassMesh = new THREE.Mesh(gGlass, mGlass);
  mGlassMesh.renderOrder = 2;
  body.add(mBodyMesh, mGlassMesh, new THREE.Mesh(gLamps, mLight));
  if (inside) body.add(mLiningMesh, new THREE.Mesh(gGlass, mLining), new THREE.Mesh(inside.gSeats, mSeat), new THREE.Mesh(inside.gFloor, mFloor));
  if (gTubs) body.add(new THREE.Mesh(gTubs, mBody));

  // ---- wheels: black tyre, light hub, dark cap, so they can spin on their own
  const disc = (r: number, h: number, hex: string, seg: number) => {
    const d = new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2).toNonIndexed(), k = new THREE.Color(hex), n = d.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
    d.deleteAttribute("uv"); d.setAttribute("color", new THREE.BufferAttribute(a, 3)); return d;
  };
  const { R, tyre } = cfg;
  const wGeo = mergeGeometries([disc(R, tyre, "#17181c", 14), disc(R * 0.62, tyre + 0.08, cfg.hub, 12), disc(R * 0.24, tyre + 0.14, "#4a4e58", 8)], false)!;
  const wheels: THREE.Mesh[] = [];
  const spots: [number, number][] = cfg.wheelPos ?? (cfg.wheelX ?? []).flatMap((x) => (cfg.wheelZ ?? []).map((z) => [x, z] as [number, number]));
  for (const [x, z] of spots) { const w = new THREE.Mesh(wGeo, mWheel); w.position.set(x, R, z); g.add(w); wheels.push(w); }

  const v3 = (a: [number, number, number]) => new THREE.Vector3(a[0], a[1] + lift, a[2]);
  return {
    g, body, wheels, R, L: cfg.L, W: cfg.W, lift, heads: cfg.heads.map(v3), tails: cfg.tails.map(v3),
    dispose: () => { [gBody, gGlass, gLamps, wGeo, ...(inside ? [inside.gSeats, inside.gFloor] : []), ...(gTubs ? [gTubs] : [])].forEach((x) => x.dispose()); [mBody, mGlass, mLining, mLight, mSeat, mFloor, mWheel].forEach((m) => m.dispose()); },
  };
}
