// What the street's little scenes share: the shape of a vehicle on the road, what a scene is given to work with, a few particles, and
// the ground under a front-door path (steps, stoop and ramp) so a Wobbly walking up to a door really climbs it.
import * as THREE from "three";
import type { Car } from "./cars";
import type { Actor, Ground } from "./actors";

/** a car, truck or van on the road. `park` makes it brake to a stop at street position `park.t` and stay there until it is told to "leave"; `once` cars are taken off the road when they drive out of the far end */
export interface Vehicle {
  m: Car; t: number; v: number; vPrev: number; dirn: 1 | -1; lane: number; vMax: number; ph: number;
  park?: { t: number; state: "go" | "parked" | "leave" };
  once?: boolean; dead?: boolean;
  /** how the engine is pulling (u/s^2, smoothed so there is no jerk) and how the body is pitching on its springs (angle and its speed) */
  acc?: number; pitch?: number; pitchV?: number;
}

export interface SceneCtx {
  sc: THREE.Scene;
  low: boolean;
  /** the street frame: `t` runs along the street, `off` across it (houses at the small end) */
  at(t: number, off: number): THREE.Vector3;
  toStreet(x: number, z: number): { t: number; off: number };
  /** the heading (a Wobbly's yaw) that faces along the street, towards bigger t */
  alongYaw: number;
  /** how many houses stand, the spacing between them, and where each front door's leaf is */
  houseCount: number; spacing: number; setback: number;
  door(i: number): THREE.Group | undefined;
  groundAt: Ground;
  night(): number;
  vehs: Vehicle[];
  /** the one white delivery pickup (built the first time it is asked for) */
  truck(): Car;
  /** put a different random driver at the wheel */
  seatDriver(car: Car): void;
  /** Wobblys that are part of a scene: the strolling crowd steps round them */
  folk: Actor[];
  /** a soft round sprite texture for steam and snow puffs, and a glow texture for lamps */
  puffTex: THREE.Texture; glowTex: THREE.Texture;
  /** is the secret-code visit on (or about to be)? nothing else is staged then */
  codeBusy(): boolean;
  /** free things when the street is torn down */
  own(d: { dispose(): void }): void;
  /** is the traffic's own big white pickup on the road right now? (the delivery truck is the same model, so it waits) */
  whiteOnRoad(): boolean;
  /** the one red "Wobbly Life Pizza" van (built the first time it is asked for; it is the van model, so the traffic's own van keeps off the road while it is out) */
  pizzaTruck(): Car;
  /** is the traffic's own van on the road right now? (the pizza van is the same model, so the pizza scene waits) */
  vanOnRoad(): boolean;
  /** the lane the delivery truck stops in, kerb side */
  laneFar: number;
  /** street position of the crosswalk, and the kerb (where the road meets the sidewalk) */
  crossing: number; kerb: number;
}

/** what a scene is given: the street, plus the shared puffs of snow and steam */
export type Kit = SceneCtx & { puffs: Puffs };

export interface Scene {
  name: string;
  /** the key moments of the script, in seconds (for tests) */
  marks?: Record<string, number>;
  /** called every frame with the seconds since the scene began; false when it has finished */
  update(s: number, dt: number): boolean;
  /** hide everything and hand back what was borrowed (also called if the scene is cut short) */
  stop(): void;
}

// ---------------------------------------------------------------------------------------------------------------- the ground at a front door
// in a house's own frame: x along the street, zl across it (the front wall is at zl = 10, the sidewalk starts at zl = 20.5)
const rawFront = (zl: number) => (zl >= 20.5 ? 0.4 : zl >= 15.5 ? 0.15 + ((zl - 15.4) / 5.1) * 0.25 : zl >= 14.35 ? 0.4 : zl >= 13.2 ? 0.74 : zl >= 9.3 ? 1.06 : 1.18);
/** how high the walk to a front door is at `zl`, with the risers eased so a Wobbly glides up them */
export const frontY = (zl: number) => { let s = 0; for (const d of [-0.3, -0.15, 0, 0.15, 0.3]) s += rawFront(zl + d); return s / 5; };

// ---------------------------------------------------------------------------------------------------------------- puffs
/** a few soft sprites that rise and fade: snow thrown up when a snowball lands, steam from a cold engine, breath */
export class Puffs {
  /** 0 by day, 1 at night: puffs are dimmed with the street */
  night = 0;
  private items: { s: THREE.Sprite; born: number; life: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; grow: number; a: number }[] = [];
  private i = 0; private now = 0;
  constructor(private sc: THREE.Scene, tex: THREE.Texture, n: number, own: (d: { dispose(): void }) => void) {
    for (let k = 0; k < n; k++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff }), s = new THREE.Sprite(m); s.visible = false; sc.add(s); own(m);
      this.items.push({ s, born: -99, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 1, a: 0.7 });
    }
  }
  emit(p: THREE.Vector3, vx: number, vy: number, vz: number, size: number, life: number, hex = 0xffffff, grow = 1.5, alpha = 0.75) {
    const d = this.items[this.i++ % this.items.length]; d.born = this.now; d.life = life; d.x = p.x; d.y = p.y; d.z = p.z; d.vx = vx; d.vy = vy; d.vz = vz; d.size = size; d.grow = grow; d.a = alpha;
    (d.s.material as THREE.SpriteMaterial).color.setHex(hex).multiplyScalar(1 - 0.55 * this.night); d.s.visible = true;
  }
  tick(dt: number) {
    this.now += dt;
    for (const d of this.items) {
      const a = this.now - d.born; if (a < 0 || a > d.life) { d.s.visible = false; continue; }
      const u = a / d.life, m = d.s.material as THREE.SpriteMaterial;
      d.s.position.set(d.x + d.vx * a, d.y + d.vy * a, d.z + d.vz * a);
      const sz = d.size * (1 + (d.grow - 1) * Math.sqrt(u)); d.s.scale.set(sz, sz, 1);
      m.opacity = d.a * Math.min(1, u * 10) * (1 - u) ** 1.3;
    }
  }
  clear() { for (const d of this.items) { d.s.visible = false; d.born = -99; } }
  dispose() { for (const d of this.items) this.sc.remove(d.s); }
}

// ---------------------------------------------------------------------------------------------------------------- doors
/** swing a house's front door: 0 shut, 1 wide open (it opens inward, about 100 degrees) */
export const setDoor = (door: THREE.Group | undefined, k: number) => { if (door) door.rotation.y = THREE.MathUtils.clamp(k, 0, 1) * 1.75; };
