// The Wobblys of the Christmas village: 3D walking, a pose engine and a little director
// that hands out things to do (gifts, ornaments, snowball fights, snowman, skating, ...).
import * as THREE from "three";
import { PW, PH, FEET, S, ARMREST, loadRig, makeLook, drawPuppet, restPose, OUTFIT_IDS, OUTFITS, type Look, type Pose, type Rig, type Gift, type Hold, type OutfitId } from "./puppet";
import type { World, V2 } from "./world";

// ------------------------------------------------------------------ tuning
const K = 0.34;            // world units per puppet unit (a Wobbly is ~10 puppet units tall)
const WALK = 3.0, RUN = 5.4, STRIDE = 2.5;
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const REST0 = ARMREST[0], REST1 = ARMREST[1];

let rng: () => number = Math.random;
export function seedKids(seed: number) {
  let a = seed >>> 0;
  rng = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rnd = (a: number, b: number) => a + rng() * (b - a);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const wrapPi = (a: number) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
/** rises over the first `a` of the span, falls over the last `b` */
const env = (u: number, a: number, b: number) => smooth(clamp(u / a, 0, 1)) * (1 - smooth(clamp((u - (1 - b)) / b, 0, 1)));

const GIFT_COLS = ["#e53935", "#1e88e5", "#2e7d32", "#8e24aa", "#fb8c00", "#d81b60", "#00897b"];
const NUM: (keyof Pose)[] = ["by", "leg0", "leg1", "lift0", "lift1", "arm0", "arm1", "lean", "roll", "bob", "sy", "rot", "swing", "flap"];
const RATE: Partial<Record<keyof Pose, number>> = { leg0: 30, leg1: 30, lift0: 30, lift1: 30, arm0: 20, arm1: 20, by: 11, sy: 22, bob: 24, lean: 16, roll: 16, rot: 13, swing: 9, flap: 8 };

// ------------------------------------------------------------------ types
interface AD { dir?: number; first?: number; reach?: boolean; ax?: number; az?: number; fs?: number; fall?: boolean }
type Step =
  | { k: "go"; x: number; z: number; run?: boolean; tol: number }
  | { k: "face"; to: number | V2 }
  | { k: "do"; a: string; dur: number; d: AD; at: [number, (k: Kid) => void][] }
  | { k: "wait"; dur: number }
  | { k: "sync"; key: string }
  | { k: "fn"; fn: (k: Kid) => void }
  | { k: "skate"; dur: number; th0: number; dir: number };

interface Skate { t: number; sx: number; sz: number; th: number; twT: number; nextTw: number; pr: number }
interface Kid {
  id: number; look: Look; outfit: OutfitId;
  cvs: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; spr: THREE.Sprite; shadow: THREE.Mesh;
  x: number; z: number; y: number; ox: number; vx: number; vz: number; speed: number;
  faceDir: number; phase: number; stepD: number; foot: number; byRate: number; lookUp: boolean;
  pose: Pose; tgt: Pose; hold: Hold;
  script: Step[]; si: number; st: number; init: boolean;
  anim: string; animT: number; animDur: number; animData: AD; fired: number;
  dest: { x: number; z: number; spd: number; tol: number } | null; goT: number; avoid: Map<number, number>;
  cool: number; busy: string; busyT: number; last: string;
  syncT: number; syncKey: string;
  free: boolean; sk: Skate | null; tmp: number;
}
interface Ball { spr: THREE.Sprite; on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; T: number; stopAtTarget: boolean }

// ------------------------------------------------------------------ small animation helpers
const fsOf = (p: Pose) => (p.by >= 0 ? 1 : -1);
const setArm = (p: Pose, i: number, a: number) => { if (i) p.arm1 = a; else p.arm0 = a; };
const faceCam = (k: Kid, p: Pose) => { k.faceDir = 0; p.by = 0; };
function headFor(by: number, up: boolean): string {
  const a = Math.abs(by), sg = by >= 0 ? "" : "-";
  if (a < 30) return up ? "head_0_10" : "head_0_0";
  if (a < 71) return `head_${sg}67_-3`;
  if (a < 79) return `head_${sg}75_-3`;
  return `head_${sg}83_-3`;
}
/** one hop: crouch, flight, landing squash. v is 0..1 */
function hopFx(k: Kid, p: Pose, v: number, H: number) {
  v = clamp(v, 0, 1);
  const crouch = v < 0.16 ? Math.sin(Math.PI * v / 0.16) : 0;
  const land = v > 0.84 ? Math.sin(Math.PI * (v - 0.84) / 0.16) : 0;
  const air = v >= 0.16 && v <= 0.84 ? Math.sin(Math.PI * (v - 0.16) / 0.68) : 0;
  k.y = H * air;
  p.sy = 1 - 0.2 * crouch - 0.16 * land + 0.1 * air;
  p.lift0 = p.lift1 = Math.max(p.lift0, 0.9 * air);
  p.leg0 = lerp(p.leg0, 14 * air, 0.8); p.leg1 = lerp(p.leg1, -14 * air, 0.8);
}
const bendFx = (p: Pose, fs: number, b: number, depth = 0.55) => { p.lean = fs * depth * b; p.sy = 1 - 0.12 * b; };

type AnimFn = (k: Kid, u: number, p: Pose, d: AD, T: number, dt: number) => void;
const ANIMS: Record<string, AnimFn> = {
  wave(k, u, p, d, T) {
    faceCam(k, p);
    const up = env(u, 0.14, 0.14);
    p.arm1 = lerp(p.arm1, 148 + 16 * Math.sin(T * 15), up);
    p.roll += 0.07 * up; p.bob += 0.12 * up; p.lean += -0.03 * up;
  },
  cheer(k, u, p, d, T) {
    faceCam(k, p);
    hopFx(k, p, (u * 2) % 1, 1.0);
    p.arm0 = -148 - 12 * Math.sin(T * 17); p.arm1 = 148 + 12 * Math.sin(T * 17 + 1.3);
    p.roll = 0.09 * Math.sin(T * 8.5);
  },
  look(k, u, p, d, T) { p.by = 38 * Math.sin(T * 1.3 + k.id); p.roll += 0.05 * Math.sin(T * 2.1); },
  dance(k, u, p, d, T) {
    faceCam(k, p);
    const b = (T * TAU) / 0.52, e = env(u, 0.07, 0.08), sw = Math.sin(b);
    k.y = 0.2 * Math.abs(sw) * e;
    p.sy = 1 + 0.06 * Math.cos(b * 2) * e;
    p.arm0 = lerp(p.arm0, -105 - 50 * sw, e); p.arm1 = lerp(p.arm1, 105 + 50 * Math.sin(b + 1.6), e);
    p.lift0 = 0.55 * Math.max(0, sw) * e; p.lift1 = 0.55 * Math.max(0, -sw) * e;
    p.lean = 0.12 * Math.sin(b / 2) * e; p.roll = 0.13 * Math.sin(b / 2 + 1) * e;
    const tw = T % 3.4;
    if (tw > 2.5 && T > 1.2 && u < 0.92) { // a quick twirl
      const q = (tw - 2.5) / 0.9; k.byRate = 40;
      p.by = 83 * Math.sin(q * TAU * 1.5); p.arm0 = -150; p.arm1 = 150; k.y = 0.3 * Math.sin(Math.PI * q);
    }
  },
  flakes(k, u, p, d, T) {
    const e = env(u, 0.15, 0.15);
    p.by = 44 * Math.sin(T * 1.1); k.lookUp = true;
    p.arm0 = lerp(p.arm0, -76 + 8 * Math.sin(T * 2), e); p.arm1 = lerp(p.arm1, 76 + 8 * Math.sin(T * 2 + 1), e);
    p.lean = -0.1 * e; p.bob += 0.1 * e;
  },
  pickup(k, u, p) { const fs = fsOf(p), b = Math.sin(Math.PI * clamp(u / 0.85, 0, 1)); bendFx(p, fs, b, 0.5); setArm(p, fs > 0 ? 0 : 1, fs * (20 + 35 * b)); setArm(p, fs > 0 ? 1 : 0, -fs * (15 + 25 * b)); },
  place(k, u, p) { const fs = fsOf(p), b = Math.sin(Math.PI * clamp(u / 0.85, 0, 1)); bendFx(p, fs, b, 0.5); setArm(p, fs > 0 ? 0 : 1, fs * (30 + 30 * b)); setArm(p, fs > 0 ? 1 : 0, fs * (30 + 30 * b) * 0.9); if (u > 0.7) { p.bob += 0.08; } },
  hang(k, u, p, d, T) {
    const fs = fsOf(p), reach = env(u, 0.28, 0.3);
    setArm(p, fs > 0 ? 0 : 1, lerp(fs > 0 ? p.arm0 : p.arm1, fs * 160, reach)); setArm(p, fs > 0 ? 1 : 0, lerp(fs > 0 ? p.arm1 : p.arm0, fs * 138, reach));
    p.lift0 = p.lift1 = 0.45 * reach; p.lean = fs * 0.08 * reach;
    if (u > 0.26 && u < 0.64) hopFx(k, p, (u - 0.26) / 0.38, 0.95);
    if (u > 0.68) { const a = env((u - 0.68) / 0.32, 0.4, 0.5); p.roll = -fs * 0.12 * a; p.bob += 0.08 * a; }
  },
  scoop(k, u, p) { const fs = fsOf(p), b = Math.sin(Math.PI * clamp(u / 0.8, 0, 1)); bendFx(p, fs, b, 0.55); setArm(p, fs > 0 ? 0 : 1, fs * (24 + 40 * b)); },
  taunt(k, u, p, d, T) {
    const fs = fsOf(p), e = env(u, 0.2, 0.2);
    setArm(p, fs > 0 ? 0 : 1, lerp(fs > 0 ? p.arm0 : p.arm1, fs * (112 + 22 * Math.sin(T * 12)), e));
    p.bob += 0.16 * Math.abs(Math.sin(T * 6)) * e; p.lean = fs * 0.05 * e;
  },
  throw(k, u, p) {
    const fs = fsOf(p), fa = fs > 0 ? 0 : 1;
    const restF = fs > 0 ? REST0 : -REST1, restBackF = fs > 0 ? REST1 : -REST0;
    const wind = smooth(clamp(u / 0.4, 0, 1)), sw = easeOut(clamp((u - 0.4) / 0.16, 0, 1)), rec = smooth(clamp((u - 0.64) / 0.36, 0, 1));
    let a: number, lean: number;
    if (u < 0.4) { a = lerp(restF, -135, wind); lean = lerp(0, -0.22, wind); }
    else if (u < 0.56) { a = lerp(-135, -255, sw); lean = lerp(-0.22, 0.3, sw); }
    else { a = lerp(105, restF, rec); lean = lerp(0.3, 0, rec); }
    setArm(p, fa, fs * a);
    setArm(p, 1 - fa, fs * lerp(restBackF, 58, wind * (1 - rec)));
    p.lean = fs * lean; k.y = 0.14 * Math.sin(Math.PI * clamp((u - 0.38) / 0.3, 0, 1));
    p.leg0 = lerp(p.leg0, -fs * 10 * sw, 0.8); p.leg1 = lerp(p.leg1, fs * 14 * sw, 0.8);
  },
  hit(k, u, p, d, T, dt) {
    const fs = d.fs ?? fsOf(p), fall = !!d.fall;
    const a = smooth(clamp(u / (fall ? 0.08 : 0.18), 0, 1)) * (1 - smooth(clamp((u - (fall ? 0.14 : 0.3)) / (fall ? 0.12 : 0.7), 0, 1)));
    p.lean = -fs * 0.5 * a; p.arm0 = lerp(p.arm0, -125, a); p.arm1 = lerp(p.arm1, 125, a);
    p.roll = fs * 0.22 * a * Math.cos(T * 22); p.sy *= 1 - 0.08 * a;
    const lim = fall ? 0.2 : 0.45, sh = u < lim ? 3.4 * (1 - u / lim) : 0;
    k.x += (d.ax ?? 0) * sh * dt; k.z += (d.az ?? 0) * sh * dt;
    if (fall) {
      const down = smooth(clamp((u - 0.12) / 0.14, 0, 1)), up = smooth(clamp((u - 0.62) / 0.22, 0, 1)), lie = down * (1 - up);
      p.rot = -fs * 1.5 * lie; k.y = 0.45 * lie; p.lean *= 1 - lie;
      if (lie > 0.85) { p.leg0 = 24 * Math.sin(T * 13); p.leg1 = -24 * Math.sin(T * 13 + 1); p.arm0 = -168; p.arm1 = 168; }
      if (u > 0.86) { p.roll += 0.12 * Math.sin(T * 14) * (1 - (u - 0.86) / 0.14); }
    }
  },
  dodge(k, u, p, d) {
    const fs = d.fs ?? fsOf(p);
    hopFx(k, p, clamp((u - 0.05) / 0.7, 0, 1), 1.5);
    p.arm0 = lerp(p.arm0, -108, 0.9); p.arm1 = lerp(p.arm1, 108, 0.9); p.lean = -fs * 0.1;
  },
  duck(k, u, p, d) {
    const fs = d.fs ?? fsOf(p), c = env(u, 0.25, 0.4);
    p.sy = 1 - 0.36 * c; p.lean = fs * 0.28 * c; p.arm0 = lerp(p.arm0, -150, c); p.arm1 = lerp(p.arm1, 150, c);
  },
  build(k, u, p, d, T) {
    const fs = fsOf(p), w = env(u, 0.1, 0.14);
    if (d.reach) {
      setArm(p, 0, lerp(p.arm0, fs * (150 + 10 * Math.sin(T * 9)), w)); setArm(p, 1, lerp(p.arm1, fs * (135 + 10 * Math.sin(T * 9 + 2)), w));
      p.lift0 = p.lift1 = 0.4 * w; p.lean = fs * 0.1 * w;
      if (u > 0.3 && u < 0.7) hopFx(k, p, (u - 0.3) / 0.4, 0.8);
    } else {
      p.lean = fs * 0.34 * w; p.sy = 1 - 0.1 * w;
      p.arm0 = lerp(p.arm0, fs * (72 + 24 * Math.sin(T * 10)), w); p.arm1 = lerp(p.arm1, fs * (60 + 24 * Math.sin(T * 10 + Math.PI)), w);
    }
    if (u > 0.9) { hopFx(k, p, (u - 0.9) / 0.1, 0.35); }
  },
  angel(k, u, p, d, T) {
    const dir = d.dir ?? 1;
    faceCam(k, p);
    const down = smooth(clamp(u / 0.13, 0, 1)), up = smooth(clamp((u - 0.8) / 0.18, 0, 1)), lie = down * (1 - up);
    p.rot = dir * 1.5 * lie; k.y = 0.45 * lie; k.ox = -dir * 1.6 * lie;
    if (lie > 0.5) {
      const f = 0.5 + 0.5 * Math.sin(T * 7.5), m = smooth((lie - 0.5) / 0.5);
      p.arm0 = lerp(p.arm0, -(20 + 140 * f), m); p.arm1 = lerp(p.arm1, 20 + 140 * f, m);
      p.leg0 = lerp(0, 8 + 18 * f, m); p.leg1 = lerp(0, -(8 + 18 * f), m);
    }
    if (u > 0.96) p.sy = 1 - 0.12 * Math.sin(Math.PI * (u - 0.96) / 0.04);
  },
  skate(k, u, p, d, T) {
    const fs = fsOf(p), sk = k.sk;
    if (sk && sk.twT > 0) {
      const q = 1 - sk.twT / 1.0; k.byRate = 40;
      p.by = 83 * Math.sin(q * TAU * 2); p.arm0 = -150; p.arm1 = 150; k.y = 0.33 * Math.sin(Math.PI * q); p.sy = 1 + 0.08 * Math.sin(Math.PI * q); p.lean = 0; p.leg0 = 8; p.leg1 = -8; p.lift0 = p.lift1 = 0.5 * Math.sin(Math.PI * q);
    } else {
      const push = Math.sin(T * 2.2), fa = fs > 0 ? 0 : 1;
      p.leg0 = -fs * 12; p.leg1 = fs * (24 + 8 * push); p.lift1 = 0.35 + 0.3 * Math.max(0, push); p.lift0 = 0;
      setArm(p, fa, fs * 78); setArm(p, 1 - fa, -fs * 70);
      p.lean = fs * (0.22 + 0.03 * push); p.bob += 0.04; p.roll = -fs * 0.04;
    }
  },
  talk(k, u, p, d, T) {
    const fs = fsOf(p), speaking = (u < 0.5) === ((d.first ?? 1) === 1), fa = fs > 0 ? 0 : 1;
    if (speaking) {
      p.roll = 0.07 * Math.sin(T * 7); p.bob += 0.08 * Math.abs(Math.sin(T * 7));
      setArm(p, fa, fs * (72 + 36 * Math.sin(T * 4.5))); p.lean = fs * 0.04;
    } else { p.roll = -fs * 0.1; p.bob += 0.1 * Math.max(0, Math.sin(T * 3.1)); }
  },
  knock(k, u, p, d, T) {
    const fs = fsOf(p), e = env(u, 0.12, 0.12);
    setArm(p, fs > 0 ? 0 : 1, lerp(fs > 0 ? p.arm0 : p.arm1, fs * (88 + 15 * Math.sin(T * 14)), e)); p.lean = fs * 0.06 * e;
  },
};

// ------------------------------------------------------------------ the kids
export class Kids {
  list: Kid[] = [];
  ready = false;
  readonly rig: Rig;
  private sync = new Map<string, number>();
  private seq = 1;
  private balls: Ball[] = [];
  private ballTex: THREE.Texture;
  private time = 0;
  private snowDone = 0;
  private angelSpots: V2[] = [];
  private tmp = new THREE.Vector3();
  private scale = new THREE.Vector3();
  private light = new THREE.Color();
  private warm = new THREE.Color(1, 0.94, 0.82);
  private shGeo: THREE.BufferGeometry;
  private sc = 1;
  private disposables: { dispose(): void }[] = [];
  private onReady: (() => void)[] = [];

  constructor(private world: World, private camera: THREE.PerspectiveCamera, private count: number, private res = 0.6) {
    const ids = [...OUTFIT_IDS].sort(() => rng() - 0.5).slice(0, count);
    this.rig = loadRig(ids.map((i) => OUTFITS[i].color));
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const g = c.getContext("2d")!; const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.7, "#ffffff"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.ballTex = new THREE.CanvasTexture(c); this.ballTex.colorSpace = THREE.SRGBColorSpace; this.disposables.push(this.ballTex);
    this.shGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2); this.disposables.push(this.shGeo);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.SpriteMaterial({ map: this.ballTex, transparent: true, depthWrite: false }); this.disposables.push(m);
      const spr = new THREE.Sprite(m); spr.visible = false; spr.scale.set(0.62, 0.62, 1); world.scene.add(spr);
      this.balls.push({ spr, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, T: 1, stopAtTarget: true });
    }
    this.rig.ready.then(() => { this.init(ids); this.ready = true; this.onReady.forEach((f) => f()); });
  }
  setScale(v: number) { this.sc = v; }
  whenReady(f: () => void) { if (this.ready) f(); else this.onReady.push(f); }

  private init(ids: OutfitId[]) {
    const w = Math.round(PW * this.res), h = Math.round(PH * this.res);
    ids.forEach((id, i) => {
      const cvs = document.createElement("canvas"); cvs.width = w; cvs.height = h;
      const ctx = cvs.getContext("2d")!;
      const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const spr = new THREE.Sprite(mat); spr.center.set(0.5, (PH - FEET) / PH); spr.scale.set((PW / S) * K, (PH / S) * K, 1);
      const sm = new THREE.MeshBasicMaterial({ color: 0x1d2c5c, transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const shadow = new THREE.Mesh(this.shGeo, sm); shadow.renderOrder = -1;
      this.world.scene.add(spr, shadow); this.disposables.push(tex, mat, sm);
      const pose = restPose(), tgt = restPose();
      const kid: Kid = {
        id: i, look: makeLook(this.rig, id, i), outfit: id, cvs, ctx, tex, spr, shadow,
        x: 0, z: 0, y: 0, ox: 0, vx: 0, vz: 0, speed: 0, faceDir: 0, phase: rnd(0, TAU), stepD: 0, foot: 0, byRate: 11, lookUp: false,
        pose, tgt, hold: null, script: [], si: 0, st: 0, init: false,
        anim: "", animT: 0, animDur: 1, animData: {}, fired: 0, dest: null, goT: 0, avoid: new Map(),
        cool: 0.2 + i * 0.5, busy: "", busyT: 0, last: "", syncT: 0, syncKey: "", free: false, sk: null, tmp: -1,
      };
      this.list.push(kid);
    });
    // spread them over the plaza
    this.list.forEach((k, i) => {
      for (let t = 0; t < 40; t++) {
        const x = rnd(-12, 12), z = rnd(-1, 6.5);
        if (this.spotFree(x, z, 1.6, k) && this.visible(x, z, 0.8)) { k.x = x; k.z = z; break; }
      }
      k.faceDir = rnd(-0.6, 0.6); k.spr.visible = false; k.shadow.visible = false;
      void i;
    });
  }

  // ---------------------------------------------------------------- world queries
  visible(x: number, z: number, mx = 0.84): boolean {
    this.camera.updateMatrixWorld();
    this.tmp.set(x, 1.4, z).project(this.camera);
    return Math.abs(this.tmp.x) < mx && this.tmp.y > -0.5 && this.tmp.y < 0.22 && this.tmp.z < 1;
  }
  private spotFree(x: number, z: number, r: number, self?: Kid): boolean {
    for (const o of this.world.obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + r) return false;
    for (const k of this.list) if (k !== self && Math.hypot(x - k.x, z - k.z) < 1.8) return false;
    const T = this.world.tree; if (Math.abs(x - T.x) < 8 && z < T.z + 1.5) return false; // never behind the big tree
    return true;
  }
  private findSpot(x0: number, x1: number, z0: number, z1: number, r = 1.6, self?: Kid): V2 | null {
    for (let t = 0; t < 60; t++) {
      const x = rnd(x0, x1), z = rnd(z0, z1);
      if (this.spotFree(x, z, r, self) && this.visible(x, z)) return { x, z };
    }
    return null;
  }
  private count_(name: string) { return this.list.filter((k) => k.busy === name).length; }
  private idleOthers(k: Kid) { return this.list.filter((o) => o !== k && o.si >= o.script.length && o.busy === "" && !o.dest); }

  // ---------------------------------------------------------------- script plumbing
  private go = (x: number, z: number, run = false, tol = 0.35): Step => ({ k: "go", x, z, run, tol });
  private face = (to: number | V2): Step => ({ k: "face", to });
  private act = (a: string, dur: number, d: AD = {}, at: [number, (k: Kid) => void][] = []): Step => ({ k: "do", a, dur, d, at });
  private wait = (dur: number): Step => ({ k: "wait", dur });
  private syn = (key: string): Step => ({ k: "sync", key });
  private fn = (f: (k: Kid) => void): Step => ({ k: "fn", fn: f });
  private assign(k: Kid, name: string, steps: Step[]) {
    k.script = steps; k.si = 0; k.init = false; k.busy = name; k.busyT = 0; k.last = name; k.cool = 0; k.avoid.clear();
  }
  abort(k: Kid) {
    k.script = []; k.si = 0; k.init = false; k.hold = null; k.anim = ""; k.dest = null; k.busy = ""; k.cool = 1; k.free = false; k.sk = null; k.y = 0;
  }
  private next(k: Kid) { k.si++; k.init = false; k.st = 0; k.dest = null; }

  private runScript(k: Kid, dt: number) {
    k.lookUp = false; k.byRate = 11;
    const s = k.script[k.si];
    if (!s) {
      if (k.busy) { k.busy = ""; k.cool = rnd(0.7, 2.4); }
      k.anim = ""; k.dest = null; k.free = false; k.cool -= dt;
      return;
    }
    k.busyT += dt;
    if (k.busyT > 140) { this.abort(k); return; }
    k.st += dt;
    switch (s.k) {
      case "go": {
        if (!k.init) { k.init = true; k.goT = 0; k.avoid.clear(); k.anim = ""; }
        k.goT += dt;
        k.dest = { x: s.x, z: s.z, spd: s.run ? RUN : WALK, tol: s.tol };
        const d = Math.hypot(s.x - k.x, s.z - k.z);
        if (d < s.tol) this.next(k);
        else if (k.goT > 6 + d * 0.9) { if (d < 3) this.next(k); else this.abort(k); }
        break;
      }
      case "face": {
        k.faceDir = typeof s.to === "number" ? s.to : Math.atan2(s.to.x - k.x, s.to.z - k.z);
        this.next(k); break;
      }
      case "wait": { k.anim = ""; if (k.st >= s.dur) this.next(k); break; }
      case "fn": { s.fn(k); this.next(k); break; }
      case "sync": {
        if (!k.init) { k.init = true; k.syncT = 0; k.syncKey = s.key; this.sync.set(s.key, (this.sync.get(s.key) ?? 0) + 1); k.anim = ""; }
        k.syncT += dt;
        if ((this.sync.get(s.key) ?? 0) >= 2 || k.syncT > 14) this.next(k);
        break;
      }
      case "do": {
        if (!k.init) { k.init = true; k.anim = s.a; k.animT = 0; k.animDur = s.dur; k.animData = s.d; k.fired = 0; }
        k.animT += dt;
        for (let i = 0; i < s.at.length; i++) if (!(k.fired & (1 << i)) && k.animT / s.dur >= s.at[i][0]) { k.fired |= 1 << i; s.at[i][1](k); }
        if (k.animT >= s.dur) { k.anim = ""; this.next(k); }
        break;
      }
      case "skate": this.skateStep(k, s, dt); break;
    }
  }

  private skateStep(k: Kid, s: Extract<Step, { k: "skate" }>, dt: number) {
    const P = this.world.pond;
    if (!k.init) {
      k.init = true; k.free = true; k.anim = "skate"; k.animT = 0; k.animDur = s.dur; k.animData = {}; k.fired = 0;
      k.sk = { t: 0, sx: k.x, sz: k.z, th: s.th0, twT: 0, nextTw: rnd(2.5, 4.5), pr: 0 };
    }
    const sk = k.sk!; sk.t += dt; k.animT = sk.t; sk.th += 0.8 * s.dir * dt;
    const px = P.x + P.rx * 0.72 * Math.cos(sk.th), pz = P.z + P.rz * 0.72 * Math.sin(sk.th), b = smooth(clamp(sk.t / 1.3, 0, 1));
    const nx = lerp(sk.sx, px, b), nz = lerp(sk.sz, pz, b);
    k.vx = (nx - k.x) / dt; k.vz = (nz - k.z) / dt; k.x = nx; k.z = nz;
    if (sk.twT > 0) sk.twT -= dt; else if (sk.t > sk.nextTw && sk.t < s.dur - 2) { sk.twT = 1.0; sk.nextTw = sk.t + rnd(3.2, 5.5); }
    sk.pr += dt; if (sk.pr > 0.09) { sk.pr = 0; this.world.addPrint(k.x, k.z, Math.atan2(k.vx, k.vz), 0.5, true); }
    if (sk.t >= s.dur) { k.anim = ""; k.free = false; k.sk = null; this.next(k); }
  }

  // ---------------------------------------------------------------- movement
  private steer(k: Kid, ux: number, uz: number): [number, number] {
    const d = k.dest!; let ox = ux, oz = uz;
    const obs = this.world.obstacles;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i], rx = k.x - o.x, rz = k.z - o.z, dd = Math.max(0.01, Math.hypot(rx, rz)), gap = dd - o.r - 0.45;
      if (gap > 2.4) continue;
      const toward = -(rx * ux + rz * uz) / dd;
      if (toward <= 0.05) continue;
      if (Math.hypot(d.x - o.x, d.z - o.z) < o.r + 0.9) continue; // we're going in on purpose
      const t1x = -rz / dd, t1z = rx / dd;
      let sg = k.avoid.get(i);
      if (sg === undefined) { sg = t1x * ux + t1z * uz >= 0 ? 1 : -1; k.avoid.set(i, sg); }
      const w = clamp(1 - gap / 2.4, 0, 1) * clamp(toward * 1.8, 0, 1);
      ox = ox * (1 - w) + t1x * sg * w + (rx / dd) * 0.3 * w; oz = oz * (1 - w) + t1z * sg * w + (rz / dd) * 0.3 * w;
    }
    const l = Math.hypot(ox, oz) || 1; return [ox / l, oz / l];
  }

  private integrate(k: Kid, dt: number) {
    const px = k.x, pz = k.z;
    if (!k.free) {
      let tx = 0, tz = 0, want = 0;
      if (k.dest) {
        const dx = k.dest.x - k.x, dz = k.dest.z - k.z, d = Math.hypot(dx, dz);
        if (d > 0.02) { const [ux, uz] = this.steer(k, dx / d, dz / d); want = Math.min(k.dest.spd, 0.9 + d * 2.6); tx = ux * want; tz = uz * want; }
      }
      const a = 1 - Math.exp(-dt * (want > 0 ? 7 : 12));
      k.vx += (tx - k.vx) * a; k.vz += (tz - k.vz) * a;
      // keep a little personal space
      for (const o of this.list) {
        if (o === k || o.free) continue;
        const dx = k.x - o.x, dz = k.z - o.z, d = Math.hypot(dx, dz);
        if (d < 1.5 && d > 0.001) { const push = (1.5 - d) * 2.2 * dt; k.x += (dx / d) * push; k.z += (dz / d) * push; }
      }
      k.x += k.vx * dt; k.z += k.vz * dt;
      for (const o of this.world.obstacles) {
        const dx = k.x - o.x, dz = k.z - o.z, d = Math.hypot(dx, dz), m = o.r + 0.4;
        if (d < m && d > 0.001) { k.x = o.x + (dx / d) * m; k.z = o.z + (dz / d) * m; }
      }
      k.x = clamp(k.x, -44, 44); k.z = clamp(k.z, -30, 13);
    }
    const sp = Math.hypot(k.x - px, k.z - pz) / Math.max(dt, 1e-4);
    k.speed += (sp - k.speed) * (1 - Math.exp(-dt * 14));
    if (k.speed > 0.4 && !k.free) k.faceDir += wrapPi(Math.atan2(k.vx, k.vz) - k.faceDir) * (1 - Math.exp(-dt * 12));
    else if (k.free && k.speed > 0.4) k.faceDir += wrapPi(Math.atan2(k.vx, k.vz) - k.faceDir) * (1 - Math.exp(-dt * 12));
    if (!k.anim || k.anim === "skate") k.phase += k.speed * dt * (TAU / STRIDE) * (k.speed > WALK * 1.2 ? 0.8 : 1);
    if (k.speed > 0.8 && !k.free && k.y < 0.05) {
      k.stepD += k.speed * dt;
      if (k.stepD > 1.15) { k.stepD = 0; k.foot ^= 1; const h = Math.atan2(k.vx, k.vz), sd = k.foot ? 1 : -1; this.world.addPrint(k.x + Math.cos(h) * 0.2 * sd, k.z - Math.sin(h) * 0.2 * sd, h, 0.5); }
    }
  }

  // ---------------------------------------------------------------- pose
  private poseKid(k: Kid, dt: number, t: number) {
    const p = k.tgt;
    k.y = 0; k.ox = 0; // anims set these again if they jump / lie down
    const by = clamp(wrapPi(k.faceDir) / DEG, -83, 83);
    const sideW = Math.min(1, Math.abs(by) / 41), fs = by >= 0 ? 1 : -1;
    const wk = clamp(k.speed / 1.0, 0, 1), run = clamp((k.speed - WALK) / (RUN - WALK), 0, 1);
    const s = Math.sin(k.phase), c = Math.cos(k.phase), id = k.id * 1.7, br = Math.sin(t * 1.7 + id);
    const A = lerp(24, 38, run), B = lerp(30, 55, run);
    const carry = k.hold && k.hold.kind === "gift";
    const a0b = lerp(REST0, 0, 0.7 * sideW), a1b = lerp(REST1, 0, 0.7 * sideW);
    const w = {
      leg0: -fs * A * s * sideW + 7 * s * (1 - sideW), leg1: fs * A * s * sideW - 7 * s * (1 - sideW),
      lift0: lerp(1.0, 0.35, sideW) * (1 + 0.5 * run) * Math.max(0, s), lift1: lerp(1.0, 0.35, sideW) * (1 + 0.5 * run) * Math.max(0, -s),
      arm0: a0b - fs * B * s * sideW - (1 - sideW) * 7 * s, arm1: a1b + fs * B * s * sideW - (1 - sideW) * 7 * s,
      lean: fs * (0.05 + 0.07 * run) * sideW + 0.035 * s * (1 - sideW), roll: 0.05 * s * (1 - sideW),
      bob: 0.3 * (1 + 0.7 * run) * Math.abs(c), sy: 1,
    };
    const i0 = { leg0: 0, leg1: 0, lift0: 0, lift1: 0, arm0: REST0 + 1.8 * Math.sin(t * 1.1 + id), arm1: REST1 + 1.8 * Math.sin(t * 1.1 + id + 2), lean: 0.012 * br, roll: 0.03 * Math.sin(t * 0.6 + id * 2), bob: 0.05 * (br + 1), sy: 1 + 0.008 * br };
    p.by = by;
    for (const key of ["leg0", "leg1", "lift0", "lift1", "arm0", "arm1", "lean", "roll", "bob", "sy"] as const) p[key] = lerp(i0[key], w[key], wk);
    if (carry) { p.arm0 = lerp(p.arm0, -16, 0.9); p.arm1 = lerp(p.arm1, 16, 0.9); }
    p.rot = 0; p.flap = 0.1 + 0.3 * wk;
    p.swing = clamp(-k.vx * 0.12, -1, 1) * 0.8 + 0.25 * Math.sin(k.phase * 2 - 1) * wk + 0.1 * Math.sin(t * 1.3 + id) * (1 - wk);

    if (k.anim) {
      const f = ANIMS[k.anim];
      if (f) f(k, clamp(k.animT / k.animDur, 0, 1), p, k.animData, k.animT, dt);
    }
    p.hold = k.hold; p.head = headFor(p.by, k.lookUp && Math.abs(p.by) < 30);

    // ease the visible pose toward the target
    const c0 = k.pose;
    for (const key of NUM) {
      const rate = key === "by" ? k.byRate : RATE[key] ?? 14;
      (c0[key] as number) += ((p[key] as number) - (c0[key] as number)) * (1 - Math.exp(-dt * rate));
    }
    c0.head = p.head; c0.hold = p.hold;
  }

  // ---------------------------------------------------------------- drawing
  private draw(k: Kid, t: number, tint: THREE.Color) {
    const g = k.ctx; g.setTransform(this.res, 0, 0, this.res, 0, 0);
    drawPuppet(g, this.rig, k.look, k.pose, t);
    k.tex.needsUpdate = true;
    k.spr.position.set(k.x + k.ox, k.y, k.z); k.spr.visible = true;
    k.spr.scale.set((PW / S) * K * this.sc, (PH / S) * K * this.sc, 1);
    // warm light near the tree and lamps at night
    const T = this.world.tree, n = this.world.envNow.night;
    let lit = clamp(1 - Math.hypot(k.x - T.x, k.z - T.z) / 15, 0, 1);
    for (const l of this.world.lampPos) lit = Math.max(lit, clamp(1 - Math.hypot(k.x - l.x, k.z - l.z) / 6, 0, 1) * 0.8);
    this.light.copy(tint).lerp(this.warm, 0.55 * lit * n);
    (k.spr.material as THREE.SpriteMaterial).color.copy(this.light);
    const h = Math.max(0, k.y), sh = k.shadow;
    const sr = Math.sin(k.pose.rot), lie = Math.abs(sr);
    sh.visible = true; sh.position.set(k.x + k.ox + sr * 1.7 + 0.15 + h * 0.12, 0.07, k.z + 0.05); sh.scale.set(((1.0 + 1.5 * lie) / (1 + h * 0.28)) * this.sc, 1, (0.62 / (1 + h * 0.28)) * this.sc);
    (sh.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - 0.4 * n) / (1 + h * 0.5);
  }

  // ---------------------------------------------------------------- snowballs
  private launch(from: Kid, to: Kid, kind: "hit" | "dodge" | "duck", T: number) {
    const b = this.balls.find((q) => !q.on); if (!b) return;
    const fs = Math.sin(from.faceDir) >= 0 ? 1 : -1;
    const x0 = from.x + fs * 0.9, y0 = 2.3 + from.y, z0 = from.z;
    const ty = kind === "hit" ? 1.9 : kind === "dodge" ? 0.75 : 3.7;
    const g = 9;
    b.on = true; b.t = 0; b.T = T; b.stopAtTarget = kind === "hit";
    b.x = x0; b.y = y0; b.z = z0;
    b.vx = (to.x - x0) / T; b.vz = (to.z - z0) / T; b.vy = (ty - y0 + 0.5 * g * T * T) / T;
    b.spr.visible = true; b.spr.position.set(x0, y0, z0);
  }
  private updateBalls(dt: number, tint: THREE.Color) {
    for (const b of this.balls) {
      if (!b.on) continue;
      b.t += dt; b.x += b.vx * dt; b.z += b.vz * dt; b.vy -= 9 * dt; b.y += b.vy * dt;
      b.spr.position.set(b.x, b.y, b.z); (b.spr.material as THREE.SpriteMaterial).color.copy(tint);
      if ((b.stopAtTarget && b.t >= b.T) || b.y < 0.15 || b.t > 3) { this.world.puff(b.x, Math.max(b.y, 0.3), b.z, b.stopAtTarget ? 7 : 4, 1.3, 0.45); b.on = false; b.spr.visible = false; }
    }
  }

  // ---------------------------------------------------------------- activities
  private tryAssign(k: Kid) {
    const opts: [string, number, () => boolean][] = [
      ["gift", 3, () => this.actGift(k)], ["ornament", 2.6, () => this.actOrnament(k)], ["snowball", 3.2, () => this.actSnowball(k)],
      ["snowman", 2.2, () => this.actSnowman(k)], ["skate", 2.6, () => this.actSkate(k)], ["angel", 1.5, () => this.actAngel(k)],
      ["dance", 2.1, () => this.actDance(k)], ["chat", 1.6, () => this.actChat(k)], ["flakes", 0.8, () => this.actFlakes(k)],
      ["visit", 1.0, () => this.actVisit(k)], ["wander", 1.1, () => this.actWander(k)],
    ];
    const pool = opts.map(([n, w, f]) => ({ n, w: n === k.last ? w * 0.15 : w, f }));
    while (pool.length) {
      const tot = pool.reduce((a, o) => a + o.w, 0); let r = rng() * tot, i = 0;
      for (; i < pool.length - 1; i++) { r -= pool[i].w; if (r <= 0) break; }
      const o = pool.splice(i, 1)[0];
      if (o.f()) return;
    }
    k.cool = 1;
  }

  private actGift(k: Kid): boolean {
    if (this.count_("gift") >= 2) return false;
    const W = this.world, T = W.tree;
    const srcs: { x: number; z: number; hx: number; hz: number }[] = [];
    if (this.visible(W.stash.x, W.stash.z, 0.9)) srcs.push({ x: W.stash.x, z: W.stash.z, hx: 22, hz: -6 });
    for (const d of W.houseDoors) if (this.visible(d.x, d.z, 0.72)) srcs.push(d);
    if (!srcs.length) return false;
    const src = pick(srcs);
    let slot: V2 | null = null, a = 0, r = 0;
    for (let t = 0; t < 16 && !slot; t++) {
      a = rnd(0.12, 0.88) * Math.PI; r = rnd(3.4, 5.4);
      const sx = T.x + r * Math.cos(a), sz = T.z + r * Math.sin(a);
      if (!W.giftNear(sx, sz, 1.5) && this.visible(sx, sz)) slot = { x: sx, z: sz };
    }
    if (!slot) return false;
    const stand = { x: T.x + (r + 1.7) * Math.cos(a), z: T.z + (r + 1.7) * Math.sin(a) };
    const gf: Gift = { c1: pick(GIFT_COLS), c2: pick(["#ffd54f", "#ffffff"]) };
    const s = slot;
    this.assign(k, "gift", [
      this.go(src.x, src.z), this.face({ x: src.hx, z: src.hz }),
      this.act("pickup", 1.1, {}, [[0.5, (q) => { q.hold = { kind: "gift", arm: 0, g: gf }; }]]),
      this.go(stand.x, stand.z), this.face(s),
      this.act("place", 1.2, {}, [[0.5, (q) => { q.hold = null; W.addGift(s.x, s.z, gf, rnd(0.75, 1.0)); W.puff(s.x, 0.5, s.z, 5, 0.9, 0.35); }]]),
      this.act(rng() < 0.5 ? "cheer" : "wave", 1.6),
    ]);
    return true;
  }

  private actOrnament(k: Kid): boolean {
    if (this.count_("ornament") >= 2) return false;
    const W = this.world, T = W.tree, steps: Step[] = [];
    let a = rnd(0.3, 0.7) * Math.PI; const n = 2 + (rng() < 0.5 ? 1 : 0);
    const stand0 = { x: T.x + 5.9 * Math.cos(a), z: T.z + 5.9 * Math.sin(a) };
    if (!this.visible(stand0.x, stand0.z)) return false;
    for (let i = 0; i < n; i++) {
      const sx = T.x + 5.9 * Math.cos(a), sz = T.z + 5.9 * Math.sin(a);
      steps.push(this.go(sx, sz), this.face({ x: T.x, z: T.z }),
        this.act("hang", 2.1, {}, [
          [0.0, (q) => { let i2 = W.pickOrnament(q.x, q.z); if (i2 < 0) { W.clearOrnaments(); i2 = W.pickOrnament(q.x, q.z); } q.tmp = i2; if (i2 >= 0) q.hold = { kind: "orn", arm: Math.sin(q.faceDir) >= 0 ? 0 : 1, col: "#" + W.ornamentColor(i2).getHexString() }; }],
          [0.46, (q) => { if (q.tmp >= 0) W.hangOrnament(q.tmp); q.hold = null; }],
        ]));
      a = clamp(a + (rng() < 0.5 ? 1 : -1) * rnd(0.2, 0.35), 0.22 * Math.PI, 0.78 * Math.PI);
    }
    steps.push(this.act(rng() < 0.5 ? "wave" : "cheer", 1.5));
    this.assign(k, "ornament", steps); return true;
  }

  private actSnowball(k: Kid): boolean {
    if (this.count_("snowball") >= 2) return false;
    const partners = this.idleOthers(k); if (!partners.length) return false;
    const o = pick(partners);
    for (let t = 0; t < 30; t++) {
      const cx = rnd(-10, 10), cz = rnd(0, 5.5), dz = rnd(-0.8, 0.8);
      const pA = { x: cx - 3.8, z: cz }, pB = { x: cx + 3.8, z: cz + dz };
      if (![pA, pB].every((q) => this.spotFree(q.x, q.z, 1.2) && this.visible(q.x, q.z, 0.8))) continue;
      this.fight(k, o, pA, pB, 4 + Math.floor(rng() * 3)); return true;
    }
    return false;
  }
  private fight(A: Kid, B: Kid, pA: V2, pB: V2, rounds: number) {
    const id = `f${this.seq++}`;
    const sa: Step[] = [this.go(pA.x, pA.z, true), this.face(pB), this.syn(`${id}:rdy`)];
    const sb: Step[] = [this.go(pB.x, pB.z, true), this.face(pA), this.syn(`${id}:rdy`)];
    let th = A, vi = B, ts = sa, vs = sb;
    const dist = Math.hypot(pA.x - pB.x, pA.z - pB.z), flight = clamp(dist / 12, 0.45, 0.7);
    for (let r = 0; r < rounds; r++) {
      const roll = rng(), kind: "hit" | "dodge" | "duck" = roll < 0.45 ? "hit" : roll < 0.78 ? "dodge" : "duck", fall = kind === "hit" && rng() < 0.4;
      const key = `${id}:${r}`, THR = th, VIC = vi;
      ts.push(this.act("scoop", 0.8, {}, [[0.5, (q) => { q.hold = { kind: "ball", arm: Math.sin(q.faceDir) >= 0 ? 0 : 1 }; }]]), this.syn(`${key}:p`));
      vs.push(this.act("taunt", 0.8), this.syn(`${key}:p`));
      ts.push(this.act("throw", 0.95, {}, [[0.52, (q) => { q.hold = null; this.launch(THR, VIC, kind, flight); }]]));
      const tHit = 0.52 * 0.95 + flight;
      const away = (() => { const dx = VIC.x - THR.x, dz = VIC.z - THR.z, l = Math.hypot(dx, dz) || 1; return { ax: dx / l, az: dz / l }; })();
      const vfs = Math.sin(vi.faceDir) >= 0 ? 1 : -1;
      if (kind === "hit") vs.push(this.wait(tHit), this.act(fall ? "hit" : "hit", fall ? 2.3 : 1.0, { ...away, fs: vfs, fall }, [[0, (q) => this.world.puff(q.x, 1.8, q.z, 8, 1.4, 0.5)]]));
      else if (kind === "dodge") vs.push(this.wait(Math.max(0, tHit - 0.32)), this.act("dodge", 0.8, { fs: vfs }));
      else vs.push(this.wait(Math.max(0, tHit - 0.35)), this.act("duck", 0.9, { fs: vfs }));
      ts.push(this.syn(`${key}:e`)); vs.push(this.syn(`${key}:e`));
      [th, vi, ts, vs] = [vi, th, vs, ts];
    }
    sa.push(this.act(rng() < 0.5 ? "cheer" : "wave", 1.6)); sb.push(this.act(rng() < 0.5 ? "wave" : "cheer", 1.6));
    this.assign(A, "snowball", sa); this.assign(B, "snowball", sb);
  }

  private actSnowman(k: Kid): boolean {
    if (this.count_("snowman") >= 1) return false;
    const W = this.world, S0 = W.snowmanSpot;
    if (!this.visible(S0.x, S0.z, 0.9)) return false;
    const stage = W.snowmanStage, stand = { x: S0.x - 2.7, z: S0.z + 1.8 };
    const steps: Step[] = [this.go(stand.x, stand.z), this.face(S0)];
    if (stage >= 4) steps.push(this.act("cheer", 1.6), this.act("wave", 1.4));
    else for (let st = stage + 1; st <= 4; st++) steps.push(this.act("build", st >= 3 ? 2.8 : 2.4, { reach: st >= 3 }, [[0.8, () => { W.setSnowman(st); if (st === 4) this.snowDone = this.time; }]]));
    if (stage < 4) steps.push(this.act("cheer", 2.0));
    this.assign(k, "snowman", steps); return true;
  }

  private actSkate(k: Kid): boolean {
    if (this.count_("skate") >= 2) return false;
    const P = this.world.pond;
    if (!this.visible(P.x, P.z, 0.9)) return false;
    const th0 = rnd(0, TAU), dir = this.list.some((o) => o.busy === "skate") ? 1 : pick([-1, 1]);
    const ex = P.x + (P.rx + 1.5) * Math.cos(th0), ez = P.z + (P.rz + 1.3) * Math.sin(th0);
    if (!this.spotFree(ex, ez, 0.6, k) && Math.hypot(ex - P.x, ez - P.z) > Math.max(P.rx, P.rz)) return false;
    const exit = { x: P.x + (P.rx + 1.8) * Math.cos(th0 + 2.2), z: P.z + (P.rz + 1.6) * Math.sin(th0 + 2.2) };
    this.assign(k, "skate", [this.go(ex, ez), { k: "skate", dur: rnd(11, 17), th0, dir }, this.go(exit.x, exit.z), this.act("cheer", 1.3)]);
    return true;
  }

  private actAngel(k: Kid): boolean {
    if (this.count_("angel") >= 1) return false;
    const spot = this.findSpot(-8, 9, 2.5, 6.5, 3.2, k); if (!spot) return false;
    if (this.angelSpots.some((a) => Math.hypot(a.x - spot.x, a.z - spot.z) < 3.2)) return false;
    const dir = pick([-1, 1]), W = this.world;
    this.assign(k, "angel", [
      this.go(spot.x, spot.z), this.face(0),
      this.act("angel", 4.6, { dir }, [[0.16, () => { W.addAngel(spot.x, spot.z - 0.2, 0); W.puff(spot.x, 0.4, spot.z, 6, 1.4, 0.5); this.angelSpots.push(spot); if (this.angelSpots.length > 5) this.angelSpots.shift(); }]]),
      this.act("wave", 1.5),
    ]);
    return true;
  }

  private actDance(k: Kid): boolean {
    if (this.count_("dance") >= 3) return false;
    const T = this.world.tree, others = this.idleOthers(k).filter(() => rng() < 0.55).slice(0, 2);
    const group = [k, ...others], n = group.length, id = `d${this.seq++}`, dur = rnd(7, 10);
    const a0 = rnd(0.35, 0.65) * Math.PI, R = 8.6, spots: V2[] = [];
    for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.36; spots.push({ x: T.x + R * Math.cos(a), z: T.z + R * Math.sin(a) }); }
    if (!spots.every((s) => this.visible(s.x, s.z, 0.85) && this.spotFree(s.x, s.z, 0.8))) return n > 1 ? false : false;
    group.forEach((q, i) => this.assign(q, "dance", [this.go(spots[i].x, spots[i].z), this.face(0), this.syn(`${id}:s`), this.act("dance", dur), this.act(rng() < 0.5 ? "cheer" : "wave", 1.4)]));
    // a solo dancer shouldn't wait for a partner forever
    if (n === 1) { k.script.splice(2, 1); }
    else group.forEach((q) => { const sy = q.script[2]; if (sy && sy.k === "sync") (sy as { key: string }).key = `${id}:s`; });
    return true;
  }

  private actChat(k: Kid): boolean {
    const partners = this.idleOthers(k); if (!partners.length) return false;
    const o = pick(partners), id = `c${this.seq++}`;
    const mid = { x: clamp((k.x + o.x) / 2, -12, 12), z: clamp((k.z + o.z) / 2, 0.5, 5.5) };
    const sp = this.findSpot(mid.x - 3, mid.x + 3, mid.z - 1.5, mid.z + 1.5, 1.4); if (!sp) return false;
    const pa = { x: sp.x - 1.4, z: sp.z }, pb = { x: sp.x + 1.4, z: sp.z };
    if (!this.spotFree(pa.x, pa.z, 0.8) || !this.spotFree(pb.x, pb.z, 0.8)) return false;
    this.assign(k, "chat", [this.go(pa.x, pa.z), this.face(pb), this.syn(`${id}:s`), this.act("talk", 5.5, { first: 1 }), this.act("wave", 1.5)]);
    this.assign(o, "chat", [this.go(pb.x, pb.z), this.face(pa), this.syn(`${id}:s`), this.act("talk", 5.5, { first: 0 }), this.act("wave", 1.5)]);
    return true;
  }

  private actFlakes(k: Kid): boolean {
    const sp = this.findSpot(-12, 12, -1, 6, 1.6, k); if (!sp) return false;
    this.assign(k, "flakes", [this.go(sp.x, sp.z), this.act("flakes", 4.2)]); return true;
  }
  private actWander(k: Kid): boolean {
    const sp = this.findSpot(-18, 18, -9, 6.5, 1.6, k); if (!sp) return false;
    this.assign(k, "wander", [this.go(sp.x, sp.z, rng() < 0.3), this.act("look", rnd(1.5, 3))]); return true;
  }
  private actVisit(k: Kid): boolean {
    const doors = this.world.houseDoors.filter((d) => this.visible(d.x, d.z, 0.72)); if (!doors.length) return false;
    const d = pick(doors);
    this.assign(k, "visit", [this.go(d.x, d.z), this.face({ x: d.hx, z: d.hz }), this.act("knock", 1.8), this.wait(1.0), this.act("wave", 1.5)]); return true;
  }

  // ---------------------------------------------------------------- frame
  update(dt: number, tint: THREE.Color) {
    if (!this.ready) return;
    this.time += dt;
    for (const k of this.list) {
      if (k.si >= k.script.length && k.cool <= 0 && !k.busy) this.tryAssign(k);
      this.runScript(k, dt);
      this.integrate(k, dt);
      this.poseKid(k, dt, this.time);
      this.draw(k, this.time, tint);
    }
    this.updateBalls(dt, tint);
    // the finished snowman melts after a while so it can be rebuilt
    if (this.world.snowmanStage >= 4 && this.time - this.snowDone > 60 && this.count_("snowman") === 0) {
      const S0 = this.world.snowmanSpot; this.world.setSnowman(0); this.world.puff(S0.x, 2.2, S0.z, 14, 2.2, 0.9);
    }
  }

  dispose() {
    for (const k of this.list) { this.world.scene.remove(k.spr, k.shadow); }
    for (const b of this.balls) this.world.scene.remove(b.spr);
    this.disposables.forEach((d) => { try { d.dispose(); } catch { /* ignore */ } });
  }
}
