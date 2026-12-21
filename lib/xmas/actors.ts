// Scripted Wobblys for the street's little scenes (a delivery, a snowball fight, carol singers ...).
// An Actor is one Wobbly3D with the same walk cycle and posing the strolling crowd uses; a Track is its script: walk here, stand there, do this for a few seconds.
// A track is a pure function of the scene clock, so a scene can be jumped to any moment, and every pose is eased so nothing snaps from one thing to the next.
import * as THREE from "three";
import { Wobbly3D, type Outfit } from "./wobbly3d";

/** every Wobbly on the street is this size (the crowd's WSC) */
export const ACTOR_SCALE = 0.5;
/** the stroll the crowd walks at, in street units per second; a walk's speed is measured against it for the size of the stride */
export const STROLL = 5.6;
export type V2 = [number, number];
export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const TWO_PI = Math.PI * 2;
export const sstep = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** arm targets: [right arm forward, right arm sideways, left arm forward, left arm sideways]. A negative forward angle swings the hand forward and up; his right arm is arms[0] */
export type Arms = [number, number, number, number];
export const ARMS = {
  hang: [0, -0.32, 0, 0.32] as Arms,
  carry: [-1.08, -0.06, -1.08, 0.06] as Arms,      // both arms forward, hands at the sides of a box held in front of the chest
};

export type Ground = (x: number, z: number) => number;
/** what a segment's pose does each frame: `u` is how far through the segment it is (0..1), `s` the seconds since it began */
export type PoseFn = (u: number, s: number, a: Actor) => void;

export class Actor {
  readonly w: Wobbly3D;
  x = 0; z = 0; y = 0; heading = 0; wantHeading = 0; speed = 0; phase = Math.random() * TWO_PI;
  walkAmt = 0;
  // what the current pose asks for (a segment's pose function sets these every frame; they are eased into `cur`)
  arms: Arms = [...ARMS.hang]; head: V2 = [0, 0]; lean = 0; crouch = 0; twist = 0; swing = 1; armRate = 11; turnRate = 6;
  /** the pose as it really is this frame (the targets above, eased) */
  readonly eased = { arms: [...ARMS.hang] as Arms, head: [0, 0] as V2, lean: 0, crouch: 0, twist: 0, swing: 1 };
  private seed = Math.random() * 10;
  constructor(outfit: Outfit, public ground: Ground) {
    this.w = new Wobbly3D(outfit); this.w.root.scale.setScalar(ACTOR_SCALE); this.w.root.visible = false;
  }
  get visible() { return this.w.root.visible; }
  set visible(v: boolean) { this.w.root.visible = v; }
  /** put him down somewhere, facing somewhere, with no pose history */
  place(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = this.wantHeading = heading; this.y = this.ground(x, z); this.speed = 0; this.walkAmt = 0; this.w.resetLimit();
  }
  /** back to a plain standing pose (the track calls this before every segment's pose function) */
  rest() { this.arms[0] = 0; this.arms[1] = -0.32; this.arms[2] = 0; this.arms[3] = 0.32; this.head[0] = 0; this.head[1] = 0; this.lean = 0; this.crouch = 0; this.twist = 0; this.swing = 1; this.armRate = 11; this.turnRate = 6; }
  /** where the front of his chest is, a little way in front of him: `fwd` ahead, `up` high (street units). Used to hold a box against him. */
  front(fwd: number, up: number, side = 0, out = new THREE.Vector3()) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return out.set(this.x + s * fwd + c * side, this.y + up, this.z + c * fwd - s * side);
  }
  /** one frame: ease the pose, run the walk cycle, then bend the elbows and knees to suit */
  update(dt: number, t: number) {
    dt = clamp(dt, 0.0005, 0.1);
    const w = this.w, cu = this.eased, ke = 1 - Math.exp(-dt * this.armRate), kl = 1 - Math.exp(-dt * 8);
    for (let i = 0; i < 4; i++) cu.arms[i] += (this.arms[i] - cu.arms[i]) * ke;
    cu.head[0] += (this.head[0] - cu.head[0]) * kl; cu.head[1] += (this.head[1] - cu.head[1]) * kl;
    cu.lean += (this.lean - cu.lean) * kl; cu.crouch += (this.crouch - cu.crouch) * kl; cu.twist += (this.twist - cu.twist) * kl; cu.swing += (this.swing - cu.swing) * (1 - Math.exp(-dt * 9));
    // heading eases round, never snaps
    this.heading += clamp(wrapA(this.wantHeading - this.heading) * Math.min(1, dt * this.turnRate), -6 * dt, 6 * dt);
    this.phase += this.speed * dt * 1.5;
    this.walkAmt += (Math.min(1, this.speed / STROLL) - this.walkAmt) * (1 - Math.exp(-dt * 9));
    const breath = Math.sin(t * 1.6 + this.seed) * 0.5 + 0.5, wa = this.walkAmt;
    w.stand(t + this.seed, -0.32);
    w.arms[0].rotation.set(cu.arms[0], 0, cu.arms[1]); w.arms[1].rotation.set(cu.arms[2], 0, cu.arms[3]);
    w.head.rotation.y = cu.head[0]; w.head.rotation.x = cu.head[1];
    w.body.position.y = 3.3 + breath * 0.1 * (1 - wa);
    w.body.rotation.x = 0.04 * wa + this.speed * 0.006 + cu.lean;
    w.walk(this.phase, wa, cu.swing);
    w.body.rotation.y += cu.twist;
    w.head.rotation.y -= w.body.rotation.y * 0.8;
    if (cu.crouch > 0.002) this.squat(cu.crouch);
    w.finish(dt);
    this.y += (this.ground(this.x, this.z) - this.y) * Math.min(1, dt * 16);
    w.root.position.set(this.x, this.y, this.z); w.root.rotation.y = this.heading;
  }
  /** knees bent and hips lowered so the soles stay on the ground (the same sums walk() does for a stride) */
  private squat(c: number) {
    const w = this.w;
    for (let i = 0; i < 2; i++) {
      const phi = lerp(w.legs[i].rotation.x, -0.98, c), kap = lerp(w.shins[i].rotation.x, 1.7, c), a2 = phi + kap, rel = clamp(-(a2) * 0.9, -0.45, 0.55);
      w.legs[i].rotation.x = phi; w.shins[i].rotation.x = kap; w.feet[i].rotation.x = rel;
    }
    const phi = -0.98, kap = 1.7, a2 = phi + kap, rel = clamp(-a2 * 0.9, -0.45, 0.55), a3 = a2 + rel, ay = -1.5 * Math.cos(phi) - 1.05 * Math.cos(a2);
    let low = 0; for (const [py, pz] of [[-0.5, 1.45], [-0.5, -0.65]]) low = Math.min(low, ay + py * Math.cos(a3) - pz * Math.sin(a3));
    w.hips.position.y = lerp(w.hips.position.y, -low - 3.05, c);
  }
}

// ------------------------------------------------------------------------------------------------ tracks
interface Seg {
  t0: number; t1: number;
  x: number; z: number; face?: number;                      // a stand: where, and the way he faces (undefined: keep facing the way he was)
  curve?: THREE.Curve<THREE.Vector3>; L?: number; vmax?: number; ta?: number;   // a walk along a curve
  pose?: PoseFn; carry?: boolean;
}
export class Track {
  private segs: Seg[] = []; private cx: number; private cz: number; private ch: number; private idx = 0;
  private shows: [number, boolean][] = [];
  end = 0;
  constructor(x: number, z: number, heading = 0) { this.cx = x; this.cz = z; this.ch = heading; }
  get at() { return { x: this.cx, z: this.cz, heading: this.ch }; }
  /** be visible from time `t` on (or from `t` on, hidden) */
  show(t: number, on = true) { this.shows.push([t, on]); this.shows.sort((a, b) => a[0] - b[0]); return this; }
  /** stand still for `dur` seconds facing `face` (an angle, or a point to look at), doing `pose` */
  stand(dur: number, face?: number | V2, pose?: PoseFn) {
    const f = face === undefined ? undefined : typeof face === "number" ? face : Math.atan2(face[0] - this.cx, face[1] - this.cz);
    if (f !== undefined) this.ch = f;
    this.segs.push({ t0: this.end, t1: this.end + dur, x: this.cx, z: this.cz, face: f, pose }); this.end += dur; return this;
  }
  /** jump to another spot (used to step out of a car); takes no time */
  warp(x: number, z: number, heading?: number) { this.cx = x; this.cz = z; if (heading !== undefined) this.ch = heading; return this; }
  /** walk through the points (a smooth curve) at about `speed`, starting and stopping gently */
  walk(pts: V2[], o: { speed?: number; carry?: boolean; pose?: PoseFn } = {}) {
    const vmax = o.speed ?? STROLL * 1.1, P = [new THREE.Vector3(this.cx, 0, this.cz), ...pts.map((p) => new THREE.Vector3(p[0], 0, p[1]))];
    if (P.length === 2 && P[0].distanceTo(P[1]) < 0.02) return this.stand(0);
    const curve = P.length === 2 ? new THREE.LineCurve3(P[0], P[1]) : new THREE.CatmullRomCurve3(P, false, "centripetal");
    const L = curve.getLength(), ta = Math.min(0.5, L / vmax / 3), T = L / vmax + ta;
    this.segs.push({ t0: this.end, t1: this.end + T, x: P[P.length - 1].x, z: P[P.length - 1].z, curve, L, vmax, ta, pose: o.pose, carry: o.carry });
    this.end += T; const l = P[P.length - 1]; this.cx = l.x; this.cz = l.z;
    const tan = curve.getTangentAt(1); this.ch = Math.atan2(tan.x, tan.z); return this;
  }
  /** the actor's state at scene time `t`; call once a frame */
  tick(a: Actor, t: number, dt: number) {
    let vis = this.shows.length ? false : true; for (const [ts, on] of this.shows) if (ts <= t) vis = on;
    a.visible = vis;
    a.rest();
    const S = this.segs; if (!S.length) { a.update(dt, t); return; }
    while (this.idx > 0 && t < S[this.idx].t0) this.idx--;
    while (this.idx < S.length - 1 && t >= S[this.idx].t1) this.idx++;
    const s = S[this.idx], u = s.t1 > s.t0 ? clamp((t - s.t0) / (s.t1 - s.t0), 0, 1) : 1;
    if (s.curve) {
      const tau = clamp(t - s.t0, 0, s.t1 - s.t0), T = s.t1 - s.t0, ta = s.ta!, vm = s.vmax!, L = s.L!;
      let d: number, v: number;
      if (tau < ta) { d = vm * tau * tau / (2 * ta); v = vm * tau / ta; } else if (tau > T - ta) { const r = T - tau; d = L - vm * r * r / (2 * ta); v = vm * r / ta; } else { d = vm * (tau - ta / 2); v = vm; }
      const k = clamp(d / L, 0, 1), p = s.curve.getPointAt(k), tg = s.curve.getTangentAt(k);
      a.x = p.x; a.z = p.z; a.speed = t >= s.t1 ? 0 : v; a.wantHeading = Math.atan2(tg.x, tg.z);
      if (s.carry) { a.arms[0] = ARMS.carry[0]; a.arms[1] = ARMS.carry[1]; a.arms[2] = ARMS.carry[2]; a.arms[3] = ARMS.carry[3]; a.swing = 0; a.lean = -0.07; }
    } else {
      a.x = s.x; a.z = s.z; a.speed = 0; if (s.face !== undefined) a.wantHeading = s.face;
    }
    if (s.pose) s.pose(u, t - s.t0, a);
    a.update(dt, t);
  }
}
