// A little Wobbly at the wheel. Every street car gets one: only the shoulders and head show above the sill line, framed by the
// glass, and the arms reach forward to the steering wheel. The driver sits on the right-hand side (+z), like the steering wheels in the models.
// The traffic swaps in a different driver every time a car comes round again (see DriverBank), so nobody drives twice in a row.
import * as THREE from "three";
import { Wobbly3D, WINTER, type Outfit } from "./wobbly3d";

export interface DriverSpec {
  x: number;       // where the driver's back sits along the car (cars face +x)
  z: number;       // side to side; positive is the car's right-hand side
  sill: number;    // height of the bottom edge of the side windows: the shoulders come up to here
  s: number;       // size of the Wobbly (a walker on the street is 0.5): drivers are never shrunk and their hats are never cut off
  roof?: number;   // height of the roof, when the car has one: only outfits whose hat fits underneath are put at the wheel
  wx: number; wy: number;   // the middle of the steering wheel, so the arms know where to reach
  outfit: number;  // which WINTER outfit
}

// body-space heights in the Wobbly rig: the yoke across the shoulders is at 4.92 above the ground, the pivot of the arms at 5.2
const SHOULDER_Y = 4.92, ARM_Y = 5.2;

/** the real thing: one of the Wobblys' own winter outfits, hat and all */
const driverOutfit = (i: number): Outfit => WINTER[i % WINTER.length];
const SINK_ROOF = 0.55;                // drivers in a car with a roof sit a little low, so more of the body is behind the door and a hat has room under the roof

/** what a car needs from its driver: somewhere to put him and a way to swap him */
export interface Seated { body: THREE.Group; dispose: () => void; driver?: Wobbly3D; seat?: (w: Wobbly3D) => void; fits?: (outfit: number) => boolean }

/** how far the top of each winter outfit's hat rises above the shoulders, in Wobbly units (measured from the rig: elf, hood, flaps, santa, earmuffs, beanie, gold elf, beanie) */
const HAT_H = [7.85, 6.35, 6.72, 8.63, 6.14, 6.72, 7.85, 6.72];
/** does this outfit's hat fit under the car's roof at the driver's full size? (cars without a roof take everybody) */
const sink = (d: DriverSpec) => (d.roof === undefined ? 0 : SINK_ROOF);
export const hatFits = (outfit: number, d: DriverSpec) => d.roof === undefined || HAT_H[outfit % HAT_H.length] * d.s <= d.roof - 0.08 - (d.sill + 0.1 - sink(d));
const place = (w: Wobbly3D, d: DriverSpec) => {
  w.root.rotation.y = Math.PI / 2;                       // a Wobbly faces +z, a car faces +x
  const sz = d.s; w.root.scale.setScalar(sz);
  w.root.position.set(d.x, d.sill + 0.1 - sink(d) - SHOULDER_Y * sz, d.z);
  // seated: the thighs go forward under the dash (the drivers are built without legs: they are hidden by the car's body anyway), so the coat skirt rides up the way it does when you sit
  w.legs.forEach((l) => { l.rotation.x = -1.45; });
  // both hands on the wheel: swing each arm forward and down from the shoulder to the middle of the wheel
  const sx = d.x + 0.02, sy = d.sill + 0.1 - sink(d) + (ARM_Y - SHOULDER_Y) * sz;
  const reach = Math.atan2(Math.max(0.2, d.wx - sx), Math.max(0.2, sy - d.wy));
  w.arms[0].rotation.set(-reach, 0, -0.04); w.arms[1].rotation.set(-reach, 0, 0.04);
};
const free = (w: Wobbly3D) => { w.skeleton.dispose(); w.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); }); };   // the body geometry is shared by every Wobbly in the same outfit

export function addDriver(car: Seated, d: DriverSpec): Wobbly3D {
  let first = d.outfit; while (!hatFits(first, d)) first = (first + 1) % WINTER.length;   // the first outfit (from the one asked for on) whose hat fits under this roof
  const w = new Wobbly3D(driverOutfit(first), { legs: false });
  car.fits = (o) => hatFits(o, d);
  place(w, d); car.body.add(w.root); car.driver = w;
  let owned: Wobbly3D | null = w;                         // the first driver is built for this car alone; swapped-in ones belong to the bank
  car.seat = (nw) => {
    if (car.driver) { car.body.remove(car.driver.root); if (car.driver === owned) { free(owned); owned = null; } }
    place(nw, d); car.body.add(nw.root); car.driver = nw;
  };
  const was = car.dispose;
  car.dispose = () => { if (owned) free(owned); was(); };
  return w;
}

/** a crew of different drivers built once: each of the Wobblys' winter outfits. swap() hands out one at random that is not already at a wheel. */
export class DriverBank {
  all: Wobbly3D[] = []; busy = new Set<Wobbly3D>();
  constructor(n = WINTER.length) { for (let i = 0; i < n; i++) this.all.push(new Wobbly3D(driverOutfit(i), { legs: false })); }
  /** put a random free driver at the wheel of `car`, handing the old one back */
  swap(car: Seated) {
    if (!car.seat) return;
    const old = car.driver, ok = this.all.filter((w, i) => !this.busy.has(w) && (car.fits?.(i) ?? true)); if (!ok.length) return;
    const w = ok[Math.floor(Math.random() * ok.length)];
    if (old) this.busy.delete(old);
    this.busy.add(w); car.seat(w);
  }
  dispose() { this.all.forEach(free); }
}
