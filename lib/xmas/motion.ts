// How a Wobbly moves. Every pose channel (arms, head, lean, crouch, twist, a lunge) follows its target on a spring, so a gesture starts and ends smoothly and can overshoot a
// little, instead of jumping to full speed on the first frame. A turn starts with the head, then the shoulders, and the feet step round last. Starts and stops lean the body,
// a corner banks it, and somebody standing still shifts his weight and breathes. Both the strolling crowd and the scripted scene actors run on this.
import * as THREE from "three";
import type { Wobbly3D } from "./wobbly3d";

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
export type V2 = [number, number];
/** arm targets: [right arm forward, right arm sideways, left arm forward, left arm sideways]. A negative forward angle swings the hand forward and up; his right arm is arms[0] */
export type Arms = [number, number, number, number];
export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const sstep = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** a damped spring: `x` chases a target with natural frequency `w` (rad/s); `z` is the damping (1: no overshoot, 0.6: a little bounce). Velocity is continuous, so nothing starts or stops with a jerk */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, dt: number, w: number, z = 1): number {
    const n = Math.max(1, Math.ceil((w * dt) / 0.3)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (w * w * (target - this.x) - 2 * z * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  reset(x = 0) { this.x = x; this.v = 0; }
}

/** lowers (or raises) the hips until the lower of the two soles just touches the floor, whatever the legs are doing */
export function groundFeet(w: Wobbly3D) {
  let need = 0;
  for (let i = 0; i < 2; i++) {
    const phi = w.legs[i].rotation.x, a2 = phi + w.shins[i].rotation.x, a3 = a2 + w.feet[i].rotation.x, ay = -1.5 * Math.cos(phi) - 1.05 * Math.cos(a2);
    let low = 0; for (const [py, pz] of [[-0.5, 1.45], [-0.5, -0.65]]) low = Math.min(low, ay + py * Math.cos(a3) - pz * Math.sin(a3));
    need = Math.max(need, -low);
  }
  w.hips.position.y = need - 3.05;   // 3.05 is the hip-to-sole height when he stands straight
}

export interface MoveIn {
  /** how fast he is travelling (street units a second), and the speed that counts as a full stroll */
  speed: number; norm: number;
  /** how far round he still has to turn (radians) and how fast his body is turning now (radians a second) */
  yawErr: number; yawVel: number;
  /** where the pelvis sits when he stands (the rig's rest height) */
  baseY: number;
}

export class FigureMotion {
  // what the pose asks for: the caller sets these every frame (after rest()); they are eased into `cu`
  arms: Arms = [0, -0.32, 0, 0.32]; head: V2 = [0, 0]; lean = 0; crouch = 0; twist = 0; swing = 1;
  /** the pelvis tipped sideways (a sway to a song, a flinch away from a snowball) */
  roll = 0;
  /** a lunge: one foot forward, the other back, knees bent. The sign picks the foot (positive: his right foot forward), the size how deep (0..1) */
  lunge = 0;
  /** how fast the arms chase their targets (a bigger number is snappier) and how springy they are (1 stops dead on target, 0.55 overshoots a little) */
  armRate = 11; zeta = 0.8;
  /** the pose as it really is this frame (the targets above, sprung) */
  readonly cu = { arms: [0, -0.32, 0, 0.32] as Arms, head: [0, 0] as V2, lean: 0, crouch: 0, twist: 0, swing: 1, lunge: 0, roll: 0 };
  phase: number; walkAmt = 0; yawVel = 0;
  private sa = [new Spring(0), new Spring(-0.32), new Spring(0), new Spring(0.32)]; private sh = [new Spring(), new Spring()];
  private sl = new Spring(); private sc = new Spring(); private st = new Spring(); private ss = new Spring(1); private sg = new Spring(); private sr = new Spring();
  private pSpeed = 0; private accS = 0; private first = true;
  constructor(public w: Wobbly3D, public seed = Math.random() * 10) { this.phase = Math.random() * Math.PI * 2; }

  /** back to a plain standing pose (the caller does this before every pose function) */
  rest() {
    const a = this.arms; a[0] = 0; a[1] = -0.32; a[2] = 0; a[3] = 0.32; this.head[0] = 0; this.head[1] = 0;
    this.lean = 0; this.crouch = 0; this.twist = 0; this.swing = 1; this.lunge = 0; this.roll = 0; this.armRate = 11; this.zeta = 0.8;
  }
  /** snap every spring to the current targets (he was put down somewhere with no pose history) */
  settle() {
    this.sa.forEach((s, i) => s.reset(this.arms[i])); this.sh[0].reset(this.head[0]); this.sh[1].reset(this.head[1]);
    this.sl.reset(this.lean); this.sc.reset(this.crouch); this.st.reset(this.twist); this.ss.reset(this.swing); this.sg.reset(this.lunge); this.sr.reset(this.roll);
    this.yawVel = 0; this.accS = 0; this.first = true; this.walkAmt = 0;
  }
  /** a body that turns with a smooth angular speed (it eases in and out instead of jumping to full speed). Returns the new heading */
  turn(dt: number, heading: number, want: number, rate: number, maxRate = 6.5, acc = 26): number {
    const des = clamp(wrapA(want - heading) * rate, -maxRate, maxRate);
    this.yawVel += clamp(des - this.yawVel, -acc * dt, acc * dt);
    return heading + this.yawVel * dt;
  }

  update(dt: number, t: number, o: MoveIn) {
    dt = clamp(dt, 0.0005, 0.1);
    const w = this.w, cu = this.cu, wa8 = this.armRate * 1.5;
    for (let i = 0; i < 4; i++) cu.arms[i] = this.sa[i].step(this.arms[i], dt, wa8, this.zeta);
    cu.head[0] = this.sh[0].step(this.head[0], dt, 11, 0.9); cu.head[1] = this.sh[1].step(this.head[1], dt, 11, 0.9);
    cu.lean = this.sl.step(this.lean, dt, 10, 0.85); cu.crouch = this.sc.step(this.crouch, dt, 10, 0.95); cu.twist = this.st.step(this.twist, dt, 11, 0.85);
    cu.swing = this.ss.step(this.swing, dt, 11, 1); cu.lunge = this.sg.step(this.lunge, dt, 10, 0.9); cu.roll = this.sr.step(this.roll, dt, 10, 0.8);

    // ---- walking, and turning on the spot (a little stepping, arms still)
    const stand = 1 - sstep(1.2, 3.2, o.speed), turning = stand * sstep(0.7, 2.4, Math.abs(o.yawVel));
    this.walkAmt += (Math.max(Math.min(1, o.speed / o.norm), 0.5 * turning) - this.walkAmt) * (1 - Math.exp(-dt * 9));
    const wa = this.walkAmt;
    this.phase += o.speed * dt * 1.5 + Math.abs(o.yawVel) * dt * 1.9 * turning;
    // starts lean him forward, stops lean him back, and a corner banks him into the turn
    if (this.first) { this.pSpeed = o.speed; this.first = false; }
    this.accS += ((o.speed - this.pSpeed) / dt - this.accS) * (1 - Math.exp(-dt * 6)); this.pSpeed = o.speed;
    const accLean = clamp(this.accS * 0.02, -0.1, 0.12), bank = clamp(-o.yawVel * o.speed * 0.01, -0.12, 0.12) * (1 - stand);

    const breath = Math.sin(t * 1.6 + this.seed) * 0.5 + 0.5, lead = clamp(o.yawErr, -1.3, 1.3) * stand;
    w.stand(t + this.seed, -0.32);
    w.arms[0].rotation.set(cu.arms[0], 0, cu.arms[1]); w.arms[1].rotation.set(cu.arms[2], 0, cu.arms[3]);
    w.head.rotation.y = cu.head[0]; w.head.rotation.x = cu.head[1];
    w.body.position.y = o.baseY + breath * 0.1 * (1 - wa);
    w.body.rotation.x = 0.04 * wa + o.speed * 0.006 + cu.lean + accLean;
    w.walk(this.phase, wa, cu.swing * (1 - 0.85 * turning));
    w.body.rotation.y += cu.twist;
    w.body.rotation.z += bank + cu.roll;
    w.head.rotation.y -= w.body.rotation.y * 0.8;               // the head stays calmer than the hips and shoulders ...
    w.body.rotation.y += 0.3 * lead; w.head.rotation.y += 0.45 * lead;   // ... except when he turns round: the head looks first, the shoulders follow, and the feet step round last
    if (cu.crouch > 0.002) this.squat(cu.crouch);
    if (Math.abs(cu.lunge) > 0.002) this.lungeNow(cu.lunge);
    // standing: weight shifts slowly from one foot to the other
    const idle = (1 - wa) * (1 - turning) * (1 - clamp(cu.crouch * 2 + Math.abs(cu.lunge) * 2, 0, 1)), sw = Math.sin(t * 0.55 + this.seed * 2.3);
    w.body.rotation.z += -0.03 * sw * idle;
    w.finish(dt);
    w.hips.position.x = 0.16 * sw * idle;
    w.chest.rotation.x += (breath - 0.5) * 0.03 * (1 - wa);
  }

  /** knees bent and hips lowered so the soles stay on the ground */
  private squat(c: number) {
    const w = this.w;
    for (let i = 0; i < 2; i++) {
      const phi = lerp(w.legs[i].rotation.x, -0.98, c), kap = lerp(w.shins[i].rotation.x, 1.7, c);
      w.legs[i].rotation.x = phi; w.shins[i].rotation.x = kap; w.feet[i].rotation.x = clamp(-(phi + kap) * 0.9, -0.45, 0.55);
    }
    groundFeet(w);
  }
  /** one foot forward and one back with both knees soft, hips dropped to suit */
  private lungeNow(c: number) {
    const w = this.w, d = Math.min(1, Math.abs(c)), f = c > 0 ? 0 : 1, b = 1 - f;
    const set = (i: number, phi: number, kap: number) => {
      const P = lerp(w.legs[i].rotation.x, phi, d), K = lerp(w.shins[i].rotation.x, kap, d);
      w.legs[i].rotation.x = P; w.shins[i].rotation.x = K; w.feet[i].rotation.x = clamp(-(P + K) * 0.9, -0.45, 0.55);
    };
    set(f, -0.62, 0.72); set(b, 0.5, 0.3);
    groundFeet(w);
  }
}
