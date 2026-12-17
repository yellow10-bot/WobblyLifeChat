// A little Wobbly at the wheel. Every street car gets one: only the shoulders and head show above the sill line, framed by the
// glass, and the arms reach forward to the steering wheel. The driver sits on the right-hand side (+z), like the steering wheels in the models.
// The traffic swaps in a different driver every time a car comes round again (see DriverBank), so nobody drives twice in a row.
import * as THREE from "three";
import { Wobbly3D, WINTER, type Outfit } from "./wobbly3d";

export interface DriverSpec {
  x: number;       // where the driver's back sits along the car (cars face +x)
  z: number;       // side to side; positive is the car's right-hand side
  sill: number;    // height of the bottom edge of the side windows: the shoulders come up to here
  s: number;       // size of the Wobbly (a walker on the street is 0.5)
  wx: number; wy: number;   // the middle of the steering wheel, so the arms know where to reach
  outfit: number;  // which WINTER outfit
}

// body-space heights in the Wobbly rig: the yoke across the shoulders is at 4.92 above the ground, the pivot of the arms at 5.2
const SHOULDER_Y = 4.92, ARM_Y = 5.2;

const CAPS = ["#d6322e", "#2c8a52", "#3f86d6", "#f48ccd", "#f4f6fa", "#7a3cd8", "#ff8a2a"];
/** a low hat only: a tall elf or santa hat would stick through the roof, so every driver wears a snug knit cap with no bobble (cap colours stay clear of the yellow skin) */
function driverOutfit(i: number, skin = "yellow", cap = CAPS[i % CAPS.length]): Outfit {
  return { ...WINTER[i % WINTER.length], skin, hat: { kind: "beanie", color: cap, flat: true } };
}

/** what a car needs from its driver: somewhere to put him and a way to swap him */
export interface Seated { body: THREE.Group; dispose: () => void; driver?: Wobbly3D; seat?: (w: Wobbly3D) => void }

const place = (w: Wobbly3D, d: DriverSpec) => {
  w.root.rotation.y = Math.PI / 2;                       // a Wobbly faces +z, a car faces +x
  w.root.scale.setScalar(d.s);
  w.root.position.set(d.x, d.sill + 0.1 - SHOULDER_Y * d.s, d.z);
  // seated: legs forward under the dash (hidden by the body, so they are not drawn at all)
  w.legs.forEach((l) => { l.rotation.x = -1.45; l.visible = false; });
  // both hands on the wheel: swing each arm forward and down from the shoulder to the middle of the wheel
  const sx = d.x + 0.02, sy = d.sill + 0.1 + (ARM_Y - SHOULDER_Y) * d.s;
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

/** a crew of different drivers built once: every winter outfit, each with a cap colour that suits it (they all keep the usual yellow Wobbly colour). take() hands out one at random that is not already at a wheel. */
const CREW: [number, string][] = [
  [0, "#d6322e"], [1, "#f4f6fa"], [2, "#2c8a52"], [3, "#d6322e"], [4, "#3f86d6"], [5, "#f48ccd"], [6, "#7a3cd8"], [7, "#ff8a2a"],
  [2, "#3f86d6"], [5, "#2c8a52"], [1, "#d6322e"], [3, "#f4f6fa"],
];
export class DriverBank {
  all: Wobbly3D[] = []; busy = new Set<Wobbly3D>();
  constructor(n = CREW.length) { for (let i = 0; i < n; i++) { const [o, cap] = CREW[i % CREW.length]; this.all.push(new Wobbly3D(driverOutfit(o, "yellow", cap))); } }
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
