// The cars on the winter street. All seven are the user's own 3D models (see pinkCar.ts, yellowCar.ts, wagonTruck.ts, tealCar.ts, whitePickup.ts, purpleVan.ts and blueTrike.ts);
// nothing is built by hand any more. Cars face +x, up is +y, width runs along z.
// Every car can be repainted in any colour (car.recolor) and can have a different driver put at the wheel (car.seat), so the traffic
// swaps both each time a car comes round again.
import * as THREE from "three";
import { buildYellowHatch } from "./yellowCar";
import { buildPinkConvertible } from "./pinkCar";
import { buildWhitePickup } from "./whitePickup";
import { buildTealCar } from "./tealCar";
import { buildWagonTruck } from "./wagonTruck";
import { buildPurpleVan } from "./purpleVan";
import { buildBlueTrike, TRIKE_SCALE } from "./blueTrike";
import { addDriver, type DriverSpec } from "./driver";
import type { Wobbly3D } from "./wobbly3d";

export interface Car {
  g: THREE.Group; body: THREE.Group; wheels: THREE.Mesh[]; R: number; L: number; W: number;
  heads: THREE.Vector3[]; tails: THREE.Vector3[]; dispose: () => void;
  lift?: number;                            // how far the body sits above the ground line (cars with bigger wheels ride higher)
  recolor?: (hex: string) => void;          // repaint the bodywork; glass, tyres, lights and trim keep their colours
  driver?: Wobbly3D; seat?: (w: Wobbly3D) => void; fits?: (outfit: number) => boolean;   // whoever is at the wheel, a way to put somebody else there, and whether an outfit's hat fits under the roof
}
export const CAR_KINDS = 7;   // 0 pink convertible, 1 yellow hatchback, 2 red pickup, 3 teal sedan, 4 white pickup, 5 purple van, 6 blue three-wheeler

// where each driver sits (in the body's own frame, so a raised body carries its driver with it): back position, side, window sill, size, and the middle of the steering wheel
const DRIVERS: Record<number, DriverSpec> = {
  0: { x: 0.05, z: 1.42, sill: 3.26, s: 0.4, wx: 1.5, wy: 2.8, outfit: 4 },
  1: { x: 0.3, z: 1.45, sill: 3.41, s: 0.33, wx: 1.75, wy: 3.0, outfit: 2 },
  2: { x: 1.3, z: 1.6, sill: 3.56, s: 0.37, wx: 2.75, wy: 3.05, outfit: 1 },
  3: { x: 1.3, z: 1.6, sill: 3.39, s: 0.31, wx: 2.75, wy: 3.0, outfit: 0 },
  4: { x: 2.95, z: 1.38, sill: 3.89, s: 0.32, wx: 4.24, wy: 3.33, outfit: 6 },
  5: { x: 1.0, z: 1.65, sill: 3.5, s: 0.34, wx: 2.5, wy: 3.0, outfit: 4 },
  6: { x: -1.15 * TRIKE_SCALE[0], z: 1.8 * TRIKE_SCALE[2], sill: 4.12 * TRIKE_SCALE[1], s: 0.34, wx: -0.29 * TRIKE_SCALE[0], wy: 4.3 * TRIKE_SCALE[1], outfit: 5 },   // the three-wheeler is shrunk, the driver is not
};
// the body-paint colours of each model (its main colour first, then the lighter and darker shades of it). Everything else stays as it is.
const PAINT: Record<number, string[] | undefined> = {
  0: ["#bf4cd6", "#9b76b4", "#5a2468"],
  1: ["#f2b92e", "#dca72a"],
  2: ["#7a0f0c", "#5a2420"],
  3: ["#79dfd0", "#6daca7", "#5d7d7f", "#313f40"],
  5: ["#6c34af"],
  6: ["#659ac7", "#436b8b", "#374f63"],
};
/** the colours the traffic picks from: a mix of bright, plain and dark car paints */
export const CAR_COLOURS = ["#d6322e", "#2f6fd6", "#2c9a5a", "#f2b92e", "#ff8a2a", "#7a3cd8", "#1fb5a6", "#e3e5e8", "#2a2d35", "#98a1ab", "#8a1f3d", "#6fa8e0", "#a9d24a"];

/** finds every vertex in the car's body meshes that has one of the paint colours and lets `recolor` swap them in place */
function makePaintable(car: Car, hexes: string[]) {
  const ref = hexes.map((h) => new THREE.Color(h)), hsl = ref.map((c) => c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace));
  const seen = new Set<THREE.BufferGeometry>(), groups: { a: THREE.BufferAttribute; ids: number[]; slot: number }[] = [];
  car.body.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (!g || seen.has(g)) return; seen.add(g);
    const a = g.getAttribute("color") as THREE.BufferAttribute | undefined; if (!a) return;
    const per = ref.map(() => [] as number[]);
    for (let i = 0; i < a.count; i++) { const r = a.getX(i), gg = a.getY(i), b = a.getZ(i); for (let s = 0; s < ref.length; s++) if (Math.abs(r - ref[s].r) < 1e-3 && Math.abs(gg - ref[s].g) < 1e-3 && Math.abs(b - ref[s].b) < 1e-3) { per[s].push(i); break; } }
    per.forEach((ids, slot) => { if (ids.length) groups.push({ a, ids, slot }); });
  });
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  car.recolor = (hex) => {
    const t = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace), r0 = hsl[0];
    // every shade keeps its lightness (and a little of its saturation) relative to the main colour, so the car stays shaded and detailed
    const out = hsl.map((h) => new THREE.Color().setHSL(t.h, r0.s > 0.05 ? clamp(t.s * clamp(h.s / r0.s, 0.5, 1.3), 0, 1) : t.s, clamp(t.l * (h.l / r0.l), 0.03, 0.93), THREE.SRGBColorSpace));
    for (const { a, ids, slot } of groups) { const c = out[slot]; for (const i of ids) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; }
  };
}

export function buildCar(kind: number): Car {
  const car = [buildPinkConvertible, buildYellowHatch, buildWagonTruck, buildTealCar, buildWhitePickup, buildPurpleVan, buildBlueTrike][kind % CAR_KINDS]();
  const spec = { ...DRIVERS[kind % CAR_KINDS] };
  if (kind % CAR_KINDS !== 0) { car.body.updateMatrixWorld(true); spec.roof = new THREE.Box3().setFromObject(car.body).max.y - (car.lift ?? 0); }   // everything but the convertible has a roof (measured before the driver is added; the driver is placed in the body's own frame)
  addDriver(car, spec);
  if (kind % CAR_KINDS !== 4) makePaintable(car, PAINT[kind % CAR_KINDS]!);   // the big white pickup stays white
  return car;
}
