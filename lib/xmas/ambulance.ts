// The ambulance for Santa's rescue: a boxy white van with a red stripe and cross, a flashing light bar, rear doors that swing open,
// and the secret code stencilled small on both sides. It faces +x (like every street car), right-hand side is +z.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SECRET_CODE } from "./secret";

const lam = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const paint = (g0: THREE.BufferGeometry, c: string) => {
  const g = g0.index ? g0.toNonIndexed() : g0;
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  const k = new THREE.Color(c), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: string) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

export const AMB_L = 17, AMB_W = 8;
const FRONT = 8.5, REAR = -8.5;

/** the code as it is stencilled on the van: XM7Q-4KRZ */
export const CODE_SHOWN = SECRET_CODE.replace(/^(.{4})/, "$1-");

export function buildAmbulance(glow: THREE.Texture) {
  const dispose: { dispose(): void }[] = [];
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const W = "#f4f6f9", R = "#d6322e", G = "#26364d";
  const B: THREE.BufferGeometry[] = [
    box(17, 1.3, 8, 0, 2.3, 0, "#b9c0cb"),                       // lower rail / bumpers
    box(11.4, 6.6, 8, -2.8, 6.2, 0, W),                          // the box at the back
    box(5.6, 4.6, 7.8, 5.7, 5.1, 0, W),                          // cab
    box(2.0, 2.4, 7.6, 7.6, 4.0, 0, W),                          // low nose
    box(0.15, 2.3, 6.6, 8.52, 6.3, 0, G),                        // windscreen
    box(0.15, 1.2, 6.4, 8.52, 4.2, 0, "#2b2f3a"),                // grille
    box(17.2, 0.9, 8.2, 0, 4.6, 0, R),                           // red stripe all round
    box(11.5, 0.5, 8.1, -2.8, 9.55, 0, "#e8ecf2"),               // roof lip
    box(0.25, 5.8, 6.6, REAR - 0.04, 6.1, 0, "#23262f"),         // the dark inside, seen when the doors are open
  ];
  for (const s of [-1, 1]) {
    B.push(box(3.4, 2.1, 0.15, 5.6, 6.4, s * 3.95, G));                               // cab side windows
    B.push(box(0.6, 2.1, 0.14, -7.5, 7.3, s * 4.04, R), box(2.1, 0.6, 0.14, -7.5, 7.3, s * 4.04, R));   // red cross
    B.push(box(0.5, 0.9, 0.5, 8.6, 3.6, s * 2.9, "#fff1c0"));                          // head lamps
    B.push(box(0.4, 0.9, 0.6, REAR - 0.1, 3.6, s * 3.3, "#d6322e"));                   // tail lamps
  }
  body.add(new THREE.Mesh(mergeGeometries(B)!, lam)); dispose.push(...B);
  // wheels
  const wheels: THREE.Mesh[] = [], wg = new THREE.CylinderGeometry(1.6, 1.6, 1.4, 18).rotateX(Math.PI / 2), wm = new THREE.MeshLambertMaterial({ color: 0x1c1d22 });
  const hm = new THREE.MeshLambertMaterial({ color: 0xc8ced8 }), hg = new THREE.CylinderGeometry(0.8, 0.8, 1.5, 12).rotateX(Math.PI / 2);
  for (const [x, z] of [[5.6, 3.6], [5.6, -3.6], [-4.9, 3.6], [-4.9, -3.6]] as number[][]) {
    const w = new THREE.Mesh(wg, wm); w.position.set(x, 1.6, z); const h = new THREE.Mesh(hg, hm); w.add(h); g.add(w); wheels.push(w);
  }
  dispose.push(wg, wm, hm, hg);
  // rear doors on hinges at the back corners
  const dg = new THREE.BoxGeometry(0.25, 5.9, 3.95).translate(0, 0, 0), dm = new THREE.MeshLambertMaterial({ color: 0xf4f6f9 }), dx = new THREE.MeshLambertMaterial({ color: 0xd6322e });
  const doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(REAR - 0.12, 6.1, s * 3.98);
    const d = new THREE.Mesh(dg, dm); d.position.set(0, 0, -s * 1.98); piv.add(d);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.7, 3.8), dx); st.position.set(-0.02, -1.2, -s * 1.98); piv.add(st);
    g.add(piv); doors.push(piv);
  }
  dispose.push(dg, dm, dx);
  // light bar: red and blue lenses with glows that alternate
  const redM = new THREE.MeshBasicMaterial({ color: 0xff2a2a }), blueM = new THREE.MeshBasicMaterial({ color: 0x2a6bff });
  const lg = new THREE.BoxGeometry(1.6, 0.8, 1.9);
  const lr = new THREE.Mesh(lg, redM); lr.position.set(5.2, 7.9, 1.2); const lb = new THREE.Mesh(lg, blueM); lb.position.set(5.2, 7.9, -1.2);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 5.4), new THREE.MeshLambertMaterial({ color: 0x23262f })); bar.position.set(5.2, 7.6, 0);
  g.add(lr, lb, bar);
  const gl = (c: number, x: number, z: number) => { const m = new THREE.SpriteMaterial({ map: glow, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const s = new THREE.Sprite(m); s.position.set(x, 8.3, z); s.scale.set(11, 11, 1); g.add(s); dispose.push(m); return m; };
  const gr = gl(0xff3030, 5.2, 1.2), gb = gl(0x3070ff, 5.2, -1.2);
  dispose.push(lg, redM, blueM, bar.geometry, bar.material as THREE.Material);
  // the code: stencilled in two lines in the white above the red stripe, like a unit number
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; const c2 = cv.getContext("2d")!;
  c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillStyle = "#5a6578"; c2.font = "bold 112px monospace";
  const half = Math.floor(CODE_SHOWN.length / 2) + 0; const l1 = CODE_SHOWN.slice(0, 4), l2 = CODE_SHOWN.slice(5);
  void half; c2.fillText(l1, 256, 68); c2.fillText(l2, 256, 190);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const tm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), tg = new THREE.PlaneGeometry(8.2, 4.1);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(tg, tm); p.position.set(-1.9, 7.4, s * 4.06); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  dispose.push(tex, tm, tg);
  /** flash the lights: on = 0..1 strength */
  const flash = (t: number, on: number) => {
    const a = Math.sin(t * 14) > 0;
    redM.color.set(a ? 0xff2a2a : 0x4a1010); blueM.color.set(a ? 0x10204a : 0x2a6bff);
    gr.opacity = on * (a ? 0.9 : 0.1); gb.opacity = on * (a ? 0.1 : 0.9);
  };
  /** 0 = closed, 1 = wide open (swung right round so that they lie along the sides of the van) */
  const openDoors = (k: number) => { doors[0].rotation.y = -2.9 * k; doors[1].rotation.y = 2.9 * k; };
  /** the stencil is not lit like the paint around it, so after dark it is darkened with the night (0..1) to stay as easy to read as it is by day */
  const night = (n: number) => { tm.color.setScalar(1 - 0.6 * n); };
  return { g, body, wheels, doors, flash, openDoors, night, R: 1.6, L: AMB_L, W: AMB_W, dispose: () => { for (const d of dispose) d.dispose(); } };
}
export type Ambulance = ReturnType<typeof buildAmbulance>;
