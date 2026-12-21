// The delivery: a white pickup full of parcels comes down the street, parks beside a house, the driver steps out, reaches a parcel over the side of the truck,
// carries it up the path to the front door, puts it down on the stoop and knocks. The door opens, the resident bends down for the parcel, thanks him and goes in;
// the driver gets back in and the truck drives off. Everything is a function of the scene clock, measured from the moment the truck stopped.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Actor, Track, ARMS, sstep, wrapA, type V2 } from "./actors";
import { WINTER } from "./wobbly3d";
import { boxGeo, giftGeo, buildParcel, KRAFT, WRAP, propMat } from "./sceneProps";
import { setDoor, type Scene, type SceneCtx, type Vehicle } from "./sceneKit";

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
/** the truck's floor, the top of its side walls and the spot the parcel waits on, in the truck's own frame (the model's units, before the body is lowered) */
const BED = { floor: 2.2, wallTop: 3.85, x: -3.4, z: 2.1 };
const PARK_LANE = 33.3;                       // the truck stops a little nearer the kerb than the traffic runs
const STAND_OFF = 28.2;                       // where the driver stands on the sidewalk to reach over the wall

/** the parcels piled in the back of the truck (everything except the one that gets delivered) */
function buildLoad(low: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cols = [-5.2, -3.4, -1.6, 0.2], rows = [2.0, 0.2, -1.6];
  for (const x of cols) for (const z of rows) {
    if (x === -3.4 && z === 2.0) continue;                          // the parcel that is going to the door sits here
    if (low && rnd() < 0.4) continue;
    const w = 1.1 + rnd() * 0.5, d = 1.05 + rnd() * 0.4, h = 0.7 + rnd() * 0.45, gift = rnd() < 0.28;
    const g = gift ? giftGeo(w, h, d, WRAP[Math.floor(rnd() * WRAP.length)][0], WRAP[Math.floor(rnd() * WRAP.length)][1]) : boxGeo(w, h, d, KRAFT[Math.floor(rnd() * KRAFT.length)]);
    g.rotateY((rnd() - 0.5) * 0.3); g.translate(x + (rnd() - 0.5) * 0.15, BED.floor, z + (rnd() - 0.5) * 0.15); parts.push(g);
    if (rnd() < 0.4) { const g2 = boxGeo(w * 0.75, 0.55 + rnd() * 0.25, d * 0.75, KRAFT[Math.floor(rnd() * KRAFT.length)]); g2.rotateY(rnd() * 0.6); g2.translate(x, BED.floor + h, z); parts.push(g2); }
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false)!;
}

export function startDelivery(ctx: SceneCtx, opt: { house?: number } = {}): Scene | null {
  const SP = ctx.spacing, A = ctx.alongYaw, H_ALONG = A, H_STREET = A - Math.PI / 2, H_HOUSE = A + Math.PI / 2;
  const hi = opt.house ?? (Math.random() < 0.82 ? 1 : 2);                  // mostly the green house, the big one in front, where it can be seen
  const door = ctx.door(hi); if (!door) return null;
  // house-local (x along the street, zl across it) to world, and the heading that points along a house-local direction
  const L = (lx: number, zl: number): V2 => { const p = ctx.at(hi * SP + lx, zl - ctx.setback); return [p.x, p.z]; };
  const hdg = (dx: number, dz: number) => Math.atan2(dx * Math.sin(A) - dz * Math.cos(A), dx * Math.cos(A) + dz * Math.sin(A));
  const S = (t: number, off: number): V2 => { const p = ctx.at(t, off); return [p.x, p.z]; };

  // ---- the truck
  const car = ctx.truck(); ctx.seatDriver(car);
  const tDoor = hi * SP;
  const T = hi === 1 ? 56 : tDoor - 3.4;                               // where the truck stops: its parcel lined up with the path (or, at the green house, beyond the zebra crossing)
  const spawn = T + 175 + Math.random() * 25;
  const veh: Vehicle = { m: car, t: spawn, v: 15, vPrev: 15, dirn: -1, lane: PARK_LANE, vMax: 16.5, ph: Math.random() * 6, park: { t: T, state: "go" }, once: true };
  const driver = car.driver!, outfit = driver.o;
  car.g.visible = true; ctx.vehs.push(veh);
  const bedT = T - BED.x, bedOff = PARK_LANE - BED.z, cabT = T - 2.6, cabOff = PARK_LANE - 4.4;
  const load = car.g.userData.load as THREE.Mesh | undefined ?? (() => { const m = new THREE.Mesh(buildLoad(ctx.low), propMat); car.body.add(m); car.g.userData.load = m; ctx.own(m.geometry); return m; })();
  load.visible = true;
  const hazards = (car.g.userData.hazard as THREE.Sprite[] | undefined) ?? (() => {
    const hs: THREE.Sprite[] = [];
    for (const [x, y, z] of [[7.3, 2.7, 2.8], [7.3, 2.7, -2.8], [-7.35, 3.0, 3.05], [-7.35, 3.0, -3.05]]) {
      const m = new THREE.SpriteMaterial({ map: ctx.glowTex, color: 0xffa21a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const sp = new THREE.Sprite(m); sp.scale.set(2.6, 2.6, 1); sp.position.set(x, y, z); car.body.add(sp); hs.push(sp); ctx.own(m);
    }
    car.g.userData.hazard = hs; return hs;
  })();

  // ---- the people
  const courier = new Actor(outfit, ctx.groundAt);
  const others = WINTER.filter((o) => o !== outfit && o.id !== outfit.id);
  const resident = new Actor(others[Math.floor(Math.random() * others.length)], ctx.groundAt);
  ctx.folk.push(courier, resident);
  for (const a of [courier, resident]) ctx.sc.add(a.w.root);
  const parcel = buildParcel(); parcel.visible = false; ctx.sc.add(parcel);

  // ---- where things happen
  const REST = { lx: 1.5, zl: 11.25 };                                 // the parcel on the stoop
  const SET = { lx: 1.5, zl: REST.zl + 1.55 };                         // where the driver stands to put it down
  const KNOCK = { lx: -0.9, zl: 11.6 };
  const SILL = { lx: 0.45, zl: 10.2 };                                 // where the resident stands in the doorway to take it
  const restY = 1.06;

  // ---- the courier's script, in seconds from the moment the truck has stopped
  const C = new Track(...S(cabT, cabOff), H_STREET); const mk: Record<string, number> = {};
  const T_EXIT = 1.0;
  C.show(T_EXIT).stand(T_EXIT);
  C.stand(0.9, undefined, (u, s, a) => { a.head[0] = Math.sin(u * 3.1) * 0.5; });
  C.walk([S(bedT + 1.2, 29.0), S(bedT, STAND_OFF)], { speed: 4.6 });
  C.stand(0.45, H_STREET);
  mk.reach0 = C.end;
  const T_REACH = 2.1;
  C.stand(T_REACH, H_STREET, (u, s, a) => {
    const up = sstep(0.0, 0.7, s), lift = sstep(1.0, 1.9, s);
    a.arms[0] = -1.35 - 0.2 * up - 0.45 * lift; a.arms[2] = a.arms[0]; a.arms[1] = -0.12; a.arms[3] = 0.12; a.lean = 0.32 * up * (1 - 0.7 * lift); a.armRate = 9;
  });
  mk.lift1 = C.end;
  // walks away from the truck with the parcel, along the sidewalk and up the path
  const toPath: V2[] = hi === 1 ? [S(bedT - 3, 26.2), S(tDoor + 8, 24.6), S(tDoor + 2.5, 22.5), L(0.9, 19.5)] : [S(bedT - 0.8, 25.0), L(0.5, 19.5)];
  C.walk([...toPath, L(0.8, 15.2), L(SET.lx, SET.zl)], { speed: 4.3, carry: true });
  mk.arrive = C.end;
  // puts the parcel down (crouching), stands up, steps across to the door and knocks
  const T_DOWN = 1.5;
  C.stand(T_DOWN, H_HOUSE, (u, s, a) => {
    const k = sstep(0.0, 0.55, s) * (1 - sstep(0.95, 1.45, s));
    a.arms[0] = a.arms[2] = -1.08 + 0.3 * k; a.arms[1] = -0.06; a.arms[3] = 0.06; a.lean = -0.07 + 0.55 * k; a.crouch = 0.62 * k; a.swing = 0;
    if (s > 1.0) { a.arms[0] = a.arms[2] = lerp(-0.5, 0, sstep(1.0, 1.4, s)); a.arms[1] = -0.32; a.arms[3] = 0.32; }
  });
  mk.set1 = C.end;
  C.walk([L(0.5, 13.1), L(KNOCK.lx, KNOCK.zl)], { speed: 3.6 });
  C.stand(0.35, H_HOUSE);
  mk.knock0 = C.end;
  C.stand(1.7, H_HOUSE, (u, s, a) => {
    const raise = sstep(0, 0.3, s) * (1 - sstep(1.45, 1.7, s)), hit = Math.max(0, Math.sin(s * 11)) * (s > 0.3 && s < 1.5 ? 1 : 0);
    a.arms[0] = lerp(0, -1.3 - 0.1 * hit, raise); a.arms[1] = lerp(-0.32, -0.04, raise); a.lean = 0.07 * raise; a.head[1] = 0.05 * raise; a.armRate = 16; a.zeta = 0.55;
  });
  mk.knock1 = C.end;
  // the door opens: he waits a moment, steps back and waves, and goes
  C.stand(1.1, H_HOUSE);
  C.walk([L(-0.7, 12.8)], { speed: 2.6 });
  mk.wave0 = C.end;
  C.stand(1.6, H_HOUSE, (u, s, a) => {
    const k = sstep(0, 0.35, s) * (1 - sstep(1.3, 1.6, s));
    a.arms[0] = lerp(0, -0.35, k); a.arms[1] = lerp(-0.32, -2.6 - Math.sin(s * 8) * 0.28, k); a.head[0] = 0.12 * k; a.armRate = 14; a.zeta = 0.6;
  });
  const back: V2[] = hi === 1 ? [L(0.4, 17.5), S(tDoor + 2.5, 22.5), S(tDoor + 8, 24.6), S(bedT - 2, 25.6), S(cabT + 2.4, cabOff + 0.4)] : [L(0.4, 17.5), S(cabT + 4, 25.6), S(cabT + 2.0, cabOff + 0.4)];
  C.walk([...back, S(cabT, cabOff)], { speed: 5.4 });
  mk.cab = C.end;
  C.stand(0.6, H_STREET + 0.4);
  const tEnter = C.end; C.show(tEnter, false);

  // ---- the resident's script
  const t0r = mk.knock1 + 0.35;                                         // the door starts to open
  const R = new Track(...L(0.1, 5.6), H_STREET);
  R.show(t0r + 0.5).stand(t0r + 0.5);
  R.walk([L(0.3, 8.0), L(SILL.lx, SILL.zl)], { speed: 3.8 });
  const rHere = R.end;
  const dxp = REST.lx - SILL.lx, dzp = REST.zl - SILL.zl, faceP = hdg(dxp, dzp);
  R.stand(0.8, faceP, (u, s, a) => { const k = sstep(0, 0.3, s) * (1 - sstep(0.55, 0.8, s)); a.arms[1] = lerp(-0.32, -0.9, k); a.arms[3] = lerp(0.32, 0.9, k); a.head[1] = 0.1 * k; });   // a cheerful hello
  mk.pick0 = R.end;
  R.stand(1.7, faceP, (u, s, a) => {
    const k = sstep(0.0, 0.5, s) * (1 - sstep(1.1, 1.65, s));
    a.arms[0] = a.arms[2] = -0.8 * k - (1 - k) * (s > 1 ? 1.08 : 0); a.arms[1] = -0.05; a.arms[3] = 0.05; a.lean = 0.5 * k - 0.07 * (1 - k) * (s > 1 ? 1 : 0); a.crouch = 0.65 * k; a.swing = 0;
  });
  mk.pick1 = R.end;
  R.walk([L(0.2, 8.6), L(-0.2, 6.4)], { speed: 3.4, carry: true });
  const tHide = R.end; R.show(tHide, false);
  const tClose0 = mk.pick1 + 0.5;

  // ---- the parcel
  const bedPos = new THREE.Vector3(), restPos = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpH = new THREE.Vector3();
  /** the middle between both of somebody's hands, with the parcel's foot a little below it: the parcel is held there, so it goes wherever the arms go */
  const mid = (a: Actor, out: THREE.Vector3) => { a.hand(0, out); a.hand(1, tmpH); return out.add(tmpH).multiplyScalar(0.5).setY(out.y - 0.4); };
  const turnTo = (a: number, b: number, k: number) => a + wrapA(b - a) * k;
  const bedWorld = () => { const p = ctx.at(bedT, bedOff); return bedPos.set(p.x, car.g.position.y + (car.body.position.y) + BED.floor, p.z); };
  { const p = L(REST.lx, REST.zl); restPos.set(p[0], restY, p[1]); }
  const parcelAt = (s: number) => {
    const o = parcel.position, g = parcel;
    if (s < mk.reach0 + 0.75) { bedWorld(); o.copy(bedPos); g.rotation.y = H_STREET; return; }
    if (s < mk.lift1 + 0.3) {                                           // up and out over the wall: straight up first, then in towards him
      const u = (s - (mk.reach0 + 0.75)) / (mk.lift1 + 0.3 - mk.reach0 - 0.75), a = sstep(0, 0.55, u), b = sstep(0.45, 1, u);
      bedWorld(); mid(courier, tmpB);
      o.set(lerp(bedPos.x, tmpB.x, b), lerp(bedPos.y, tmpB.y, a), lerp(bedPos.z, tmpB.z, b)); g.rotation.y = H_STREET; return;
    }
    if (s < mk.set1 - 0.0) {                                            // carried in his arms, and lowered to the stoop when he gets there
      const a = s - mk.arrive;
      if (a < 0) { mid(courier, o); g.rotation.y = courier.heading; return; }
      const d = sstep(0.55, 1.2, a);
      mid(courier, o); o.lerp(restPos, d); g.rotation.y = turnTo(courier.heading, H_STREET + 0.25, d); return;
    }
    if (s < mk.pick0 + 0.4) { o.copy(restPos); g.rotation.y = H_STREET + 0.25; return; }
    // the resident picks it up, then carries it in
    const k = sstep(mk.pick0 + 0.4, mk.pick0 + 1.3, s);
    mid(resident, tmpA); o.lerpVectors(restPos, tmpA, k); g.rotation.y = turnTo(H_STREET + 0.25, resident.heading, k);
  };

  let parked = false, sP = 0, done = false, left = false, over = false;
  const dispose = () => {
    for (const a of [courier, resident]) { ctx.sc.remove(a.w.root); a.w.skeleton.dispose(); const i = ctx.folk.indexOf(a); if (i >= 0) ctx.folk.splice(i, 1); }
    ctx.sc.remove(parcel); parcel.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) g.dispose(); });
    setDoor(door, 0); for (const h of hazards) (h.material as THREE.SpriteMaterial).opacity = 0;
    load.visible = false; driver.root.visible = true;
  };
  return {
    name: "delivery", marks: { ...mk, tExit: T_EXIT, tEnter, t0r, tHide, tClose0 },
    update(s, dt) {
      if (done) return false;
      if (!parked) {
        if (veh.park?.state === "parked") { parked = true; sP = s; }
        else if (s > 90 && !over) { over = true; if (veh.park) veh.park.state = "leave"; }
        if (!parked) { if (veh.dead) { done = true; return false; } return true; }
      }
      const p = s - sP;
      for (const h of hazards) (h.material as THREE.SpriteMaterial).opacity = veh.park?.state === "parked" ? (Math.floor(p * 2.8) % 2 ? 0.0 : 0.9) : 0;
      driver.root.visible = !(p >= T_EXIT && p < tEnter);
      C.tick(courier, p, dt); R.tick(resident, p, dt); parcel.visible = p >= 0 && p < tHide - 0.2; if (parcel.visible) parcelAt(p);
      setDoor(door, sstep(t0r, t0r + 1.0, p) - sstep(tClose0, tClose0 + 0.9, p));
      if (!left && p > tEnter + 0.8) { left = true; if (veh.park) veh.park.state = "leave"; }
      if (veh.dead) { done = true; return false; }
      return true;
    },
    stop() { dispose(); if (!veh.dead) { veh.park = undefined; veh.vMax = 16; } },
  };
}
export { wrapA, clamp, ARMS };
