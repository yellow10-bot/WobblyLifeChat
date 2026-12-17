// A little Wobbly at the wheel. Every street car gets one: only the shoulders and head show above the sill line, framed by the
// glass, and the arms reach forward to the steering wheel. The driver sits on the right-hand side (+z), like the steering wheels in the models.
// The traffic swaps in a different driver every time a car comes round again (see DriverBank), so nobody drives twice in a row.
import * as THREE from "three";
import { Wobbly3D, WINTER, type Outfit } from "./wobbly3d";

export interface DriverSpec {
  x: number;       // where the driver's back sits along the car (cars face +x)
  z: number;       // side to side; positive is the car's right-hand side
  sill: number;    // height of the bottom edge of the side windows: the shoulders come up to here
  s: number;       // size of the Wobbly (a walker on the street is 0.5); set smaller by the car if the winter hats would not clear the roof
  roof?: number;   // height of the roof, when the car has one: the driver is sized so even a santa hat fits underneath
  wx: number; wy: number;   // the middle of the steering wheel, so the arms know where to reach
  outfit: number;  // which WINTER outfit
}

// body-space heights in the Wobbly rig: the yoke across the shoulders is at 4.92 above the ground, the pivot of the arms at 5.2
const SHOULDER_Y = 4.92, ARM_Y = 5.2;

/** the real thing: one of the Wobblys' own winter outfits, hat and all */
const driverOutfit = (i: number): Outfit => WINTER[i % WINTER.length];
export const TALLEST_HAT = 8.7;   // how far the tip of the tallest winter hat (the santa hat) rises above the shoulders, in Wobbly units
const SINK = 0.3;                 // drivers sit a little low, so more of the body is behind the door and the hat clears the roof

/** what a car needs from its driver: somewhere to put him and a way to swap him */
export interface Seated { body: THREE.Group; dispose: () => void; driver?: Wobbly3D; seat?: (w: Wobbly3D) => void }

/** the size of the driver: as specified, or smaller if there is a roof that the tallest hat would go through */
export const fit = (d: DriverSpec) => (d.roof === undefined ? d.s : Math.min(d.s, (d.roof - 0.08 - (d.sill + 0.1 - SINK)) / TALLEST_HAT));
const place = (w: Wobbly3D, d: DriverSpec) => {
  w.root.rotation.y = Math.PI / 2;                       // a Wobbly faces +z, a car faces +x
  const sz = fit(d); w.root.scale.setScalar(sz);
  w.root.position.set(d.x, d.sill + 0.1 - SINK - SHOULDER_Y * sz, d.z);
  // seated: legs forward under the dash (hidden by the body, so they are not drawn at all)
  w.legs.forEach((l) => { l.rotation.x = -1.45; l.visible = false; });
  // both hands on the wheel: swing each arm forward and down from the shoulder to the middle of the wheel
  const sx = d.x + 0.02, sy = d.sill + 0.1 - SINK + (ARM_Y - SHOULDER_Y) * sz;
  const reach = Math.atan2(Math.max(0.2, d.wx - sx), Math.max(0.2, sy - d.wy));
  w.arms[0].rotation.set(-reach, 0, -0.04); w.arms[1].rotation.set(-reach, 0, 0.04);
};
const free = (w: Wobbly3D) => w.root.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); });

export function addDriver(car: Seated, d: DriverSpec): Wobbly3D {
  const w = new Wobbly3D(driverOutfit(d.outfit));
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
  constructor(n = WINTER.length) { for (let i = 0; i < n; i++) this.all.push(new Wobbly3D(driverOutfit(i))); }
  /** put a random free driver at the wheel of `car`, handing the old one back */
  swap(car: Seated) {
    if (!car.seat) return;
    const old = car.driver, ok = this.all.filter((w) => !this.busy.has(w)); if (!ok.length) return;
    const w = ok[Math.floor(Math.random() * ok.length)];
    if (old) this.busy.delete(old);
    this.busy.add(w); car.seat(w);
  }
  dispose() { this.all.forEach(free); }
}
