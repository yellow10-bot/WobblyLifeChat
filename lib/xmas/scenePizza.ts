// The pizza delivery: a red "Wobbly Life Pizza" van with a pizza-slice sign on the roof pulls up beside a house, the pizza guy climbs out, takes a stack of hot pizza boxes from the seat
// and carries them up the path to the front door, where he knocks (the stack on his left arm). The door opens, he steps back and hands the pizza over, the customer takes it, has a happy sniff,
// and thanks him; he waves, trots back to the van and drives off. Everything is a function of the scene clock, measured from the moment the van stopped.
import * as THREE from "three";
import { Actor, Track, sstep, wrapA, type V2 } from "./actors";
import { WINTER } from "./wobbly3d";
import { PIZZA_GUY, VAN, buildPizzaStack } from "./pizzaTruck";
import { setDoor, type Kit, type Scene, type Vehicle } from "./sceneKit";

const lerp = THREE.MathUtils.lerp;
const PARK_LANE = 33.3;                       // the van stops a little nearer the kerb than the traffic runs
const DOOR_X = 1.8;                           // the driver's door, measured forward from the middle of the van (the van's roof sign sits at -1.7)

export function startPizza(ctx: Kit, opt: { house?: number } = {}): Scene | null {
  const SP = ctx.spacing, A = ctx.alongYaw, H_STREET = A - Math.PI / 2, H_HOUSE = A + Math.PI / 2;
  const hi = opt.house ?? (Math.random() < 0.65 ? 1 : 2);                  // mostly the green house, the big one in front, where it can be seen
  const door = ctx.door(hi); if (!door) return null;
  const L = (lx: number, zl: number): V2 => { const p = ctx.at(hi * SP + lx, zl - ctx.setback); return [p.x, p.z]; };
  const hdg = (dx: number, dz: number) => Math.atan2(dx * Math.sin(A) - dz * Math.cos(A), dx * Math.cos(A) + dz * Math.sin(A));
  const S = (t: number, off: number): V2 => { const p = ctx.at(t, off); return [p.x, p.z]; };

  // ---- the van, with the pizza guy at the wheel
  const car = ctx.pizzaTruck();
  const tDoor = hi * SP;
  const T = hi === 1 ? 56 : tDoor - 3.4;                               // where the van stops: at the green house, a little before the zebra crossing; at the next house, level with its door
  const spawn = T + 175 + Math.random() * 25;
  const veh: Vehicle = { m: car, t: spawn, v: 15, vPrev: 15, dirn: -1, lane: PARK_LANE, vMax: 16.5, ph: Math.random() * 6, park: { t: T, state: "go" }, once: true };
  const driver = car.driver!;
  car.g.visible = true; ctx.vehs.push(veh);
  const cabT = T - DOOR_X, cabOff = PARK_LANE - 4.4;
  const pz = car.g.userData.pizza as { signMat: THREE.MeshBasicMaterial };
  const lamps = (car.g.userData.pizzaLamps as THREE.Sprite[] | undefined) ?? (() => {
    const hs: THREE.Sprite[] = [];
    const mk = (x: number, y: number, z: number, size: number, color: number) => {
      const m = new THREE.SpriteMaterial({ map: ctx.glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const sp = new THREE.Sprite(m);
      sp.scale.set(size, size, 1); sp.position.set(x, y, z); car.body.add(sp); hs.push(sp); ctx.own(m);
    };
    for (const [x, y, z] of [[7.0, 2.6, 2.7], [7.0, 2.6, -2.7], [-7.1, 2.0, 3.0], [-7.1, 2.0, -3.0]]) mk(x, y, z, 2.6, 0xffa21a);       // the four hazard lights (they blink while it is parked)
    mk(VAN.signX, VAN.roof + 0.55 + 1.5, 0, 7.5, 0xffd36a);                                                                                        // the glow round the roof sign (night only)
    car.g.userData.pizzaLamps = hs; return hs;
  })();
  const hazards = lamps.slice(0, 4), glow = lamps[4];

  // ---- the people
  const courier = new Actor(PIZZA_GUY, ctx.groundAt);
  const others = WINTER.slice();
  const resident = new Actor(others[Math.floor(Math.random() * others.length)], ctx.groundAt);
  ctx.folk.push(courier, resident);
  for (const a of [courier, resident]) ctx.sc.add(a.w.root);
  const stack = buildPizzaStack(3); stack.visible = false; ctx.sc.add(stack);

  // ---- where things happen (a house's own frame: x along the street, zl across it, the front wall at zl 10)
  const KNOCK = { lx: 0.0, zl: 11.6 };                                 // close enough to reach the door
  const HAND = { lx: 0.1, zl: 12.55 };                                 // where he steps back to when the door opens
  const SILL = { lx: 0.1, zl: 10.15 };                                 // where the customer stands in the doorway

  // poses
  const holdBoth = (a: Actor, k = 1) => { a.arms[0] = a.arms[2] = lerp(0, -1.08, k); a.arms[1] = lerp(-0.32, -0.06, k); a.arms[3] = lerp(0.32, 0.06, k); a.lean = -0.07 * k; a.swing = 0; };

  // ---- the courier's script, in seconds from the moment the van has stopped
  const C = new Track(...S(cabT, cabOff), H_STREET); const mk: Record<string, number> = {};
  const T_EXIT = 1.0;
  C.show(T_EXIT).stand(T_EXIT);
  C.stand(0.8, undefined, (u, s, a) => { a.head[0] = Math.sin(u * 3.1) * 0.5; });                               // steps out and has a look up and down the street
  mk.reach0 = C.end;
  const T_REACH = 1.5;
  C.stand(T_REACH, H_STREET, (u, s, a) => {                                                                     // reaches back in for the pizzas
    const up = sstep(0.0, 0.55, s), out = sstep(0.8, 1.5, s);
    a.arms[0] = a.arms[2] = lerp(-0.2, -0.92, up) + (-1.08 + 0.92) * out; a.arms[1] = -0.1; a.arms[3] = 0.1; a.lean = 0.32 * up * (1 - out) - 0.07 * out; a.armRate = 9; a.swing = 0;
  });
  mk.grab = C.end;
  const toPath: V2[] = hi === 1 ? [S(cabT - 1.2, 26.6), S(tDoor + 8, 24.6), S(tDoor + 2.5, 22.5), L(0.9, 19.5)] : [S(cabT + 3.0, 25.8), L(0.5, 19.5)];
  C.walk([...toPath, L(0.7, 15.2), L(HAND.lx, HAND.zl), L(KNOCK.lx, KNOCK.zl)], { speed: 4.3, carry: true });
  mk.arrive = C.end;
  C.stand(0.6, H_HOUSE, (u, s, a) => { holdBoth(a); a.head[1] = 0.06 * sstep(0, 0.4, s); });                       // a breath, and a look at the door
  mk.knock0 = C.end;
  const T_KNOCK = 1.7;
  C.stand(T_KNOCK, H_HOUSE, (u, s, a) => {                                                                       // the stack on his left arm, the right hand knocks
    const hold = sstep(0.0, 0.4, s) * (1 - sstep(1.45, 1.7, s));
    const raise = sstep(0.25, 0.55, s) * (1 - sstep(1.45, 1.7, s)), hit = Math.max(0, Math.sin((s - 0.3) * 11)) * (s > 0.3 && s < 1.5 ? 1 : 0);
    holdBoth(a, 1 - hold); a.arms[2] = lerp(a.arms[2], -1.2, hold); a.arms[3] = lerp(a.arms[3], -0.22, hold);
    a.arms[0] = lerp(a.arms[0], -1.3 - 0.1 * hit, raise); a.arms[1] = lerp(a.arms[1], -0.04, raise); a.lean = lerp(-0.07 * (1 - hold), 0.07, raise); a.armRate = 16; a.zeta = 0.55;
  });
  mk.knock1 = C.end;

  // ---- the customer's script: the door opens a moment after the knock, she walks to the doorway
  const t0r = mk.knock1 + 0.35;
  const R = new Track(...L(0.1, 5.6), H_STREET);
  R.show(t0r + 0.5).stand(t0r + 0.5);
  R.walk([L(0.1, 8.0), L(SILL.lx, SILL.zl)], { speed: 3.8 });
  const rHere = R.end;

  // ---- back to the courier: he waits for the door, steps back, and hands the pizza over
  C.stand(Math.max(0.4, rHere - 0.7 - C.end), H_HOUSE, (u, s, a) => { holdBoth(a); a.head[1] = 0.04; });
  C.walk([L(HAND.lx, HAND.zl)], { speed: 2.4, carry: true });                                                     // a step back as the door swings open
  const g0 = Math.max(C.end, rHere - 0.1); if (g0 > C.end) C.stand(g0 - C.end, H_HOUSE, (u, s, a) => holdBoth(a));
  mk.give0 = C.end;
  const T_GIVE = 1.7;
  C.stand(T_GIVE, H_HOUSE, (u, s, a) => {
    const out = sstep(0.0, 0.5, s) * (1 - sstep(1.0, 1.45, s)), done = sstep(0.95, 1.5, s);
    a.arms[0] = a.arms[2] = lerp(-1.08, -1.32, out) * (1 - done) + 0 * done; a.arms[1] = lerp(-0.06, -0.14, out) * (1 - done) + -0.32 * done; a.arms[3] = lerp(0.06, 0.14, out) * (1 - done) + 0.32 * done;
    a.lean = lerp(-0.07, 0.1, out) * (1 - done); a.swing = 0; a.armRate = 10;
  });
  mk.give1 = C.end;
  const T_WAVE = 1.7;
  C.stand(T_WAVE, H_HOUSE, (u, s, a) => {                                                                        // "enjoy!": a wave and a little nod
    const k = sstep(0, 0.35, s) * (1 - sstep(1.4, 1.7, s));
    a.arms[0] = lerp(0, -0.35, k); a.arms[1] = lerp(-0.32, -2.6 - Math.sin(s * 8) * 0.28, k); a.head[0] = 0.1 * k; a.head[1] = 0.12 * Math.sin(s * 2.4) * k; a.armRate = 14; a.zeta = 0.6;
  });
  mk.wave1 = C.end;
  const back: V2[] = hi === 1 ? [L(0.4, 17.5), S(tDoor + 2.5, 22.5), S(tDoor + 8, 24.6), S(cabT + 1.5, 26.6), S(cabT + 0.2, cabOff + 0.4)] : [L(0.4, 17.5), S(cabT + 3.5, 25.8), S(cabT + 1.0, cabOff + 0.4)];
  C.walk([...back, S(cabT, cabOff)], { speed: 5.6 });
  mk.cab = C.end;
  C.stand(0.6, H_STREET + 0.4);
  const tEnter = C.end; C.show(tEnter, false);

  // ---- the customer, after the handover
  const faceC = hdg(HAND.lx - SILL.lx, HAND.zl - SILL.zl);
  R.stand(Math.max(0.01, mk.give0 + 0.2 - R.end), faceC, (u, s, a) => { a.arms[1] = lerp(-0.32, -0.9, sstep(0, 0.4, s)); a.arms[3] = lerp(0.32, 0.9, sstep(0, 0.4, s)); });   // arms out: "oh, hi!"
  mk.take0 = R.end;
  const T_TAKE = 0.9;
  R.stand(T_TAKE, faceC, (u, s, a) => {                                                                          // reaches out for the boxes
    const k = sstep(0, 0.4, s), done = sstep(0.55, 0.9, s);
    a.arms[0] = a.arms[2] = lerp(-0.4, -1.3, k) * (1 - done) + -1.08 * done; a.arms[1] = lerp(-0.9, -0.14, k) * (1 - done) + -0.06 * done; a.arms[3] = lerp(0.9, 0.14, k) * (1 - done) + 0.06 * done; a.lean = 0.06 * k; a.swing = 0; a.armRate = 11;
  });
  mk.sniff0 = R.end;
  const T_SNIFF = 1.5;
  R.stand(T_SNIFF, faceC, (u, s, a) => {                                                                         // a happy sniff of the hot pizza
    holdBoth(a); const k = sstep(0, 0.35, s) * (1 - sstep(1.1, 1.5, s));
    a.lean = -0.07 - 0.1 * k; a.head[1] = -0.3 * k; a.head[0] = 0.08 * Math.sin(s * 3) * k; a.arms[0] = a.arms[2] = -1.08 - 0.28 * k;
  });
  mk.thanks0 = R.end;
  const T_THANKS = 0.9;
  R.stand(T_THANKS, faceC, (u, s, a) => {                                                                        // "thank you!" with a wave
    holdBoth(a); const k = sstep(0, 0.3, s) * (1 - sstep(0.65, 0.9, s));
    a.arms[0] = lerp(-1.08, -0.35, k); a.arms[1] = lerp(-0.06, -2.5 - Math.sin(s * 9) * 0.25, k); a.head[0] = 0.1 * k; a.zeta = 0.6;
  });
  mk.in0 = R.end;
  R.walk([L(0.2, 8.6), L(-0.2, 6.4)], { speed: 3.4, carry: true });
  const tHide = R.end; R.show(tHide, false);
  const tClose0 = mk.in0 + 0.8;

  // ---- the pizza boxes: in the van, then in his arms, on his left arm at the door, passed across, in hers, and gone indoors with her
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpH = new THREE.Vector3();
  /** the middle between both of somebody's hands: the boxes sit there, so they go wherever the arms go */
  const mid = (a: Actor, out: THREE.Vector3, up = 0.12) => { a.hand(0, out); a.hand(1, tmpH); return out.add(tmpH).multiplyScalar(0.5).setY(out.y + up); };
  const stackAt = (s: number) => {
    const o = stack.position;
    if (s < mk.grab - 0.75) { stack.visible = false; return; }
    stack.visible = true;
    if (s < mk.grab) { const k = sstep(mk.grab - 0.75, mk.grab, s); courier.front(2.0, 1.2, 0, tmpA); mid(courier, tmpB); o.lerpVectors(tmpA, tmpB, k); stack.rotation.y = courier.heading; return; }   // lifted out of the van into his hands
    if (s < mk.give0 + 1.2) {
      const hold = sstep(mk.knock0, mk.knock0 + 0.4, s) * (1 - sstep(mk.knock1 - 0.25, mk.knock1 + 0.15, s));                // on his left forearm while he knocks
      mid(courier, tmpA);
      if (hold > 0) { courier.hand(1, tmpB); courier.front(0.12, 0, 0.0, tmpH); tmpB.y += 0.3; tmpB.x += (tmpH.x - courier.x); tmpB.z += (tmpH.z - courier.z); tmpA.lerp(tmpB, hold); }
      const x = sstep(mk.give0 + 0.45, mk.give0 + 1.1, s);                                                                      // across to her
      mid(resident, tmpB); o.lerpVectors(tmpA, tmpB, x); stack.rotation.y = courier.heading + wrapA(resident.heading - courier.heading) * x; return;
    }
    if (s < tHide - 0.2) { mid(resident, o, 0.12); stack.rotation.y = resident.heading; return; }                               // in her arms (lifted a little for the sniff, because her arms are)
    stack.visible = false;
  };

  let parked = false, sP = 0, done = false, left = false, over = false, lastSteam = -9;
  const dispose = () => {
    for (const a of [courier, resident]) { ctx.sc.remove(a.w.root); a.w.skeleton.dispose(); const i = ctx.folk.indexOf(a); if (i >= 0) ctx.folk.splice(i, 1); }
    ctx.sc.remove(stack); stack.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) g.dispose(); });
    setDoor(door, 0); for (const h of lamps) (h.material as THREE.SpriteMaterial).opacity = 0; pz.signMat.color.setScalar(1);
    driver.root.visible = true;
  };
  return {
    name: "pizza", marks: { ...mk, tExit: T_EXIT, tEnter, t0r, tHide, tClose0, rHere },
    update(s, dt) {
      if (done) return false;
      if (!parked) {
        if (veh.park?.state === "parked") { parked = true; sP = s; }
        else if (s > 90 && !over) { over = true; if (veh.park) veh.park.state = "leave"; }
        if (!parked) { if (veh.dead) { done = true; return false; } return true; }
      }
      const p = s - sP, night = ctx.night();
      for (const h of hazards) (h.material as THREE.SpriteMaterial).opacity = veh.park?.state === "parked" ? (Math.floor(p * 2.8) % 2 ? 0.0 : 0.9) : 0;
      (glow.material as THREE.SpriteMaterial).opacity = 0.75 * night; pz.signMat.color.setScalar(lerp(0.8, 1, night));
      driver.root.visible = !(p >= T_EXIT && p < tEnter);
      C.tick(courier, p, dt); R.tick(resident, p, dt); stackAt(p);
      if (stack.visible && p - lastSteam > 0.4) {                                                                      // hot pizza: a wisp of steam now and then
        lastSteam = p; tmpA.set(stack.position.x + (Math.random() - 0.5) * 0.7, stack.position.y + 0.8, stack.position.z + (Math.random() - 0.5) * 0.7);
        ctx.puffs.emit(tmpA, (Math.random() - 0.5) * 0.3, 0.9, (Math.random() - 0.5) * 0.3, 0.5, 1.4, 0xffffff, 2.4, 0.4);
      }
      setDoor(door, sstep(t0r, t0r + 1.0, p) - sstep(tClose0, tClose0 + 0.9, p));
      if (!left && p > tEnter + 0.8) { left = true; if (veh.park) veh.park.state = "leave"; }
      if (veh.dead) { done = true; return false; }
      return true;
    },
    stop() { dispose(); if (!veh.dead) { veh.park = undefined; veh.vMax = 16; } },
  };
}
