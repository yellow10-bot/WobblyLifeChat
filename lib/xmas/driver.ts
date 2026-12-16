// A little Wobbly at the wheel. Every street car gets one: only the shoulders and head show above the sill line, framed by the
// glass, and the arms reach forward to the steering wheel. The driver sits on the right-hand side (+z), like the steering wheels in the models.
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
function driverOutfit(i: number): Outfit {
  return { ...WINTER[i % WINTER.length], hat: { kind: "beanie", color: CAPS[i % CAPS.length], flat: true } };
}

export function addDriver(car: { body: THREE.Group; dispose: () => void }, d: DriverSpec): Wobbly3D {
  const w = new Wobbly3D(driverOutfit(d.outfit));
  w.root.rotation.y = Math.PI / 2;                       // a Wobbly faces +z, a car faces +x
  w.root.scale.setScalar(d.s);
  w.root.position.set(d.x, d.sill + 0.1 - SHOULDER_Y * d.s, d.z);
  // seated: legs forward under the dash (hidden by the body, so they are not drawn at all)
  w.legs.forEach((l) => { l.rotation.x = -1.45; l.visible = false; });
  // both hands on the wheel: swing each arm forward and down from the shoulder to the middle of the wheel
  const sx = d.x + 0.02, sy = d.sill + 0.1 + (ARM_Y - SHOULDER_Y) * d.s;
  const reach = Math.atan2(Math.max(0.2, d.wx - sx), Math.max(0.2, sy - d.wy));
  w.arms[0].rotation.set(-reach, 0, -0.04); w.arms[1].rotation.set(-reach, 0, 0.04);
  car.body.add(w.root);
  const was = car.dispose;
  car.dispose = () => { w.root.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); was(); };
  return w;
}
