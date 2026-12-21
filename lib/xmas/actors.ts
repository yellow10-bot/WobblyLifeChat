// Scripted Wobblys for the street's little scenes (a delivery, a snowball fight, carol singers ...).
// An Actor is one Wobbly3D that moves exactly like the strolling crowd (see motion.ts: sprung poses, a turn that starts with the head, leaning starts and stops); a Track is its script:
// walk here, stand there, do this for a few seconds. A track is a pure function of the scene clock, so a scene can be jumped to any moment, and every pose is sprung so nothing snaps from one thing to the next.
import * as THREE from "three";
import { Wobbly3D, type Outfit } from "./wobbly3d";
import { FigureMotion, wrapA, sstep, type Arms, type V2 } from "./motion";

export { wrapA, sstep };
export type { Arms, V2 };
/** every Wobbly on the street is this size (the crowd's WSC) */
export const ACTOR_SCALE = 0.5;
/** the stroll the crowd walks at, in street units per second; a walk's speed is measured against it for the size of the stride */
export const STROLL = 5.6;
const clamp = THREE.MathUtils.clamp;

export const ARMS = {
  hang: [0, -0.32, 0, 0.32] as Arms,
  carry: [-1.08, -0.06, -1.08, 0.06] as Arms,      // both arms forward, hands at the sides of a box held in front of the chest
};

export type Ground = (x: number, z: number) => number;
/** what a segment's pose does each frame: `u` is how far through the segment it is (0..1), `s` the seconds since it began */
export type PoseFn = (u: number, s: number, a: Actor) => void;

export class Actor {
  readonly w: Wobbly3D;
  readonly m: FigureMotion;
  x = 0; z = 0; y = 0; heading = 0; wantHeading = 0; speed = 0; turnRate = 6;
  /** how far he has jumped off the ground (street units): a startled hop, a cheer */
  hop = 0;
  constructor(outfit: Outfit, public ground: Ground) {
    this.w = new Wobbly3D(outfit); this.w.root.scale.setScalar(ACTOR_SCALE); this.w.root.visible = false;
    this.m = new FigureMotion(this.w);
  }
  // what the current pose asks for (a segment's pose function sets these every frame; they are sprung into the pose he really takes)
  get arms(): Arms { return this.m.arms; } set arms(v: Arms) { for (let i = 0; i < 4; i++) this.m.arms[i] = v[i]; }
  get head(): V2 { return this.m.head; } set head(v: V2) { this.m.head[0] = v[0]; this.m.head[1] = v[1]; }
  get lean() { return this.m.lean; } set lean(v: number) { this.m.lean = v; }
  get crouch() { return this.m.crouch; } set crouch(v: number) { this.m.crouch = v; }
  get twist() { return this.m.twist; } set twist(v: number) { this.m.twist = v; }
  get swing() { return this.m.swing; } set swing(v: number) { this.m.swing = v; }
  /** a lunge: one foot forward and one back (positive: his right foot forward), 0..1 deep */
  get lunge() { return this.m.lunge; } set lunge(v: number) { this.m.lunge = v; }
  /** the pelvis tipped sideways (radians) */
  get roll() { return this.m.roll; } set roll(v: number) { this.m.roll = v; }
  get armRate() { return this.m.armRate; } set armRate(v: number) { this.m.armRate = v; }
  /** 1 stops the arms dead on target, about 0.55 lets them overshoot a little (a throw, a knock) */
  get zeta() { return this.m.zeta; } set zeta(v: number) { this.m.zeta = v; }
  /** the pose as it really is this frame (the targets above, sprung) */
  get eased() { return this.m.cu; }
  get phase() { return this.m.phase; }
  get walkAmt() { return this.m.walkAmt; }
  get visible() { return this.w.root.visible; }
  set visible(v: boolean) { this.w.root.visible = v; }
  /** put him down somewhere, facing somewhere, with no pose history */
  place(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = this.wantHeading = heading; this.y = this.ground(x, z); this.speed = 0; this.m.settle(); this.w.resetLimit();
  }
  /** back to a plain standing pose (the track calls this before every segment's pose function) */
  rest() { this.m.rest(); this.turnRate = 6; this.hop = 0; }
  /** where the front of his chest is, a little way in front of him: `fwd` ahead, `up` high (street units). Used to hold a box against him. */
  front(fwd: number, up: number, side = 0, out = new THREE.Vector3()) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return out.set(this.x + s * fwd + c * side, this.y + up, this.z + c * fwd - s * side);
  }
  /** one frame: turn, spring the pose, run the walk cycle, then bend the elbows and knees to suit */
  update(dt: number, t: number) {
    dt = clamp(dt, 0.0005, 0.1);
    const m = this.m;
    this.heading = m.turn(dt, this.heading, this.wantHeading, this.turnRate);   // the heading eases round with a smooth turning speed, never snaps
    m.update(dt, t, { speed: this.speed, norm: STROLL, yawErr: wrapA(this.wantHeading - this.heading), yawVel: m.yawVel, baseY: 3.3 });
    this.y += (this.ground(this.x, this.z) - this.y) * Math.min(1, dt * 16);
    this.w.root.position.set(this.x, this.y + this.hop, this.z); this.w.root.rotation.y = this.heading;
  }
  /** where his hand is in the world (the middle of the mitten), as of the last time his pose was set */
  hand(i: 0 | 1, out = new THREE.Vector3()) {
    this.w.root.updateMatrixWorld(true);
    return this.w.hands[i].localToWorld(out.set(0, -0.6, 0.15));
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
