import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Gift } from "./puppet";

export interface Env { night: number; dusk: number; hour: number }
export interface Obstacle { x: number; z: number; r: number }
export type V2 = { x: number; z: number };

const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
const lerpC = (a: string, b: string, t: number) => C(a).lerp(C(b), t);
const rand = (() => { let s = 12345; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();

// ---------------------------------------------------------------- geometry helpers
function prismGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const x0 = -w / 2, x1 = w / 2, zf = d / 2, zb = -d / 2;
  const A = [x0, 0, zb], B = [x0, 0, zf], Cc = [x0, h, 0], A2 = [x1, 0, zb], B2 = [x1, 0, zf], C2 = [x1, h, 0];
  const tris = [B, B2, C2, B, C2, Cc, A2, A, Cc, A2, Cc, C2, A, B, Cc, A2, C2, B2];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

class Builder {
  geos: THREE.BufferGeometry[] = [];
  m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  push(x: number, y: number, z: number, ry = 0) {
    this.stack.push(this.m.clone());
    const l = new THREE.Matrix4().makeRotationY(ry); l.setPosition(x, y, z);
    this.m = this.m.clone().multiply(l);
  }
  pop() { this.m = this.stack.pop()!; }
  put(g0: THREE.BufferGeometry, color: THREE.ColorRepresentation, local?: THREE.Matrix4) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (local) g.applyMatrix4(local);
    g.applyMatrix4(this.m);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = C(color);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    this.geos.push(g);
  }
  private loc(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s?: [number, number, number]) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    if (s) m.scale(new THREE.Vector3(...s));
    m.setPosition(x, y, z);
    return m;
  }
  box(color: THREE.ColorRepresentation, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.put(new THREE.BoxGeometry(w, h, d), color, this.loc(x, y, z, rx, ry, rz));
  }
  /** cone with its base at y */
  cone(color: THREE.ColorRepresentation, r: number, h: number, seg: number, x: number, y: number, z: number, ry = 0) {
    this.put(new THREE.ConeGeometry(r, h, seg), color, this.loc(x, y + h / 2, z, 0, ry, 0));
  }
  cyl(color: THREE.ColorRepresentation, rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.put(new THREE.CylinderGeometry(rt, rb, h, seg), color, this.loc(x, y, z, rx, ry, rz));
  }
  sph(color: THREE.ColorRepresentation, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 8, hs = 6) {
    this.put(new THREE.SphereGeometry(r, ws, hs), color, this.loc(x, y, z, 0, 0, 0, [sx, sy, sz]));
  }
  prism(color: THREE.ColorRepresentation, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    this.put(prismGeo(w, h, d), color, this.loc(x, y, z, 0, ry, 0));
  }
  torus(color: THREE.ColorRepresentation, r: number, tube: number, x: number, y: number, z: number, rx = 0, ry = 0) {
    this.put(new THREE.TorusGeometry(r, tube, 6, 14), color, this.loc(x, y, z, rx, ry, 0));
  }
  geometry(): THREE.BufferGeometry | null {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false);
    this.geos.forEach((x) => x.dispose());
    return g;
  }
  /** world position of a local point under the current transform */
  at(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
}

const softTex = (inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)", size = 64) => {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.45, inner.replace(/[\d.]+\)$/, "0.55)")); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

// ---------------------------------------------------------------- the world
export class World {
  scene = new THREE.Scene();
  obstacles: Obstacle[] = [];
  tree: Obstacle & { baseR: number } = { x: 0, z: -3, r: 4.6, baseR: 5.3 };
  pond = { x: -11.5, z: 6, rx: 5.6, rz: 3.7 };
  stash: V2 = { x: 21.2, z: -2.6 };
  snowmanSpot: V2 = { x: 10, z: 6.5 };
  houseDoors: { x: number; z: number; hx: number; hz: number }[] = [];
  lampPos: V2[] = [];

  private sky!: THREE.Mesh; private skyCols!: THREE.BufferAttribute;
  private stars!: THREE.Points; private sun!: THREE.Sprite; private moon!: THREE.Sprite; private moonHalo!: THREE.Sprite;
  private clouds: { s: THREE.Sprite; az: number; el: number; sp: number }[] = [];
  private hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private key = new THREE.DirectionalLight(0xffffff, 1);
  private pts: THREE.PointLight[] = [];
  private mStatic!: THREE.MeshLambertMaterial; private mWin!: THREE.MeshBasicMaterial; private mLamp!: THREE.MeshBasicMaterial;
  private mIce!: THREE.MeshLambertMaterial; private mStar!: THREE.MeshBasicMaterial;
  private glows: { s: THREE.Sprite; base: number }[] = [];
  private deer: { g: THREE.Group; ph: number; next: number; nose: THREE.Vector3 }[] = [];
  private star: THREE.Mesh | null = null;
  private smoke: { s: THREE.Sprite; x: number; y: number; z: number; t: number; sp: number }[] = [];
  private snowPts!: THREE.Points; private snowV: Float32Array = new Float32Array(0);
  private bulbs!: THREE.InstancedMesh; private bulbBase: THREE.Color[] = []; private bulbPhase: number[] = [];
  private treeBulbs!: THREE.InstancedMesh; private tbBase: THREE.Color[] = []; private tbPhase: number[] = [];
  private orn!: THREE.InstancedMesh; private ornSlots: { p: THREE.Vector3; col: THREE.Color; on: number; t: number; k: number }[] = [];
  private prints!: THREE.InstancedMesh; private printData: { x: number; z: number; a: number; s: number; t: number; ice: boolean }[] = [];
  private printN = 0;
  private gifts: { g: THREE.Group; t: number; die: number }[] = [];
  private giftMats = new Map<string, THREE.MeshLambertMaterial>();
  private puffs: { s: THREE.Sprite; t: number; vx: number; vy: number; vz: number; life: number; r: number }[] = [];
  private puffTex!: THREE.Texture; private glowTex!: THREE.Texture;
  private snowman = new THREE.Group(); private smParts: { m: THREE.Object3D; at: number }[] = []; smBuilt = 0; private smTarget = 0;
  private angels: { m: THREE.Mesh; t: number }[] = [];
  private tintSprites: { s: THREE.Sprite | THREE.Points; kind: "smoke" | "cloud" | "snow" }[] = [];
  private env: Env = { night: 0, dusk: 0, hour: 12 };
  private _m = new THREE.Matrix4(); private _q = new THREE.Quaternion(); private _e = new THREE.Euler(); private _v = new THREE.Vector3(); private _p = new THREE.Vector3(); private _c = new THREE.Color();
  private _snowC = new THREE.Color(); private _iceC = new THREE.Color(); private _dark = new THREE.Color("#9fb4d8"); private _white = new THREE.Color("#ffffff");
  private time = 0;
  private disposables: { dispose(): void }[] = [];
  starCount = 0;

  constructor(private quality: "high" | "low" = "high") {
    const sc = this.scene;
    this.mStatic = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    this.mWin = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    this.mLamp = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
    this.mIce = new THREE.MeshLambertMaterial({ color: 0xbfe6f5 });
    this.mStar = new THREE.MeshBasicMaterial({ color: 0xffe28a });
    this.puffTex = softTex();
    this.glowTex = softTex("rgba(255,224,160,1)", "rgba(255,224,160,0)", 128);
    this.disposables.push(this.mStatic, this.mWin, this.mLamp, this.mIce, this.mStar, this.puffTex, this.glowTex);
    sc.fog = new THREE.Fog(0xdcecf8, 80, 210);

    sc.add(this.hemi, this.key);
    this.key.position.set(-26, 46, 30);
    for (let i = 0; i < 3; i++) { const p = new THREE.PointLight(0xffd9a0, 0, 22, 2); this.pts.push(p); sc.add(p); }

    this.buildSky();
    this.buildGround();
    this.buildVillage();
    this.buildSnow();
    this.buildSnowman();
    this.buildPools();
    this.setEnv({ night: 0, dusk: 0, hour: 12 }, true);
  }

  // ------------------------------------------------------------ sky
  private buildSky() {
    const g = new THREE.SphereGeometry(900, 28, 18);
    const n = g.attributes.position.count;
    this.skyCols = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute("color", this.skyCols);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    this.sky = new THREE.Mesh(g, mat); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky); this.disposables.push(g, mat);

    // stars
    const sp: number[] = [];
    const ns = this.quality === "high" ? 520 : 260;
    for (let i = 0; i < ns; i++) {
      const az = (rand() - 0.5) * 2.4, el = 0.02 + rand() * 0.5, r = 850;
      sp.push(Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(az) * Math.cos(el) * r);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    const sm = new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(sg, sm); this.stars.frustumCulled = false; this.stars.renderOrder = -9;
    this.scene.add(this.stars); this.disposables.push(sg, sm);

    const disc = (inner: string, mid: string, size: number, crescent = false) => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g2 = c.getContext("2d")!;
      const gr = g2.createRadialGradient(64, 64, 4, 64, 64, 64);
      if (crescent) { gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128); g2.fillStyle = mid; g2.beginPath(); g2.arc(64, 64, 34, 0, 7); g2.fill(); g2.globalCompositeOperation = "destination-out"; g2.beginPath(); g2.arc(80, 54, 30, 0, 7); g2.fill(); }
      else { gr.addColorStop(0, inner); gr.addColorStop(0.28, mid); gr.addColorStop(0.34, "rgba(255,255,255,0.18)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, transparent: true });
      const s = new THREE.Sprite(m); s.scale.set(size, size, 1); s.renderOrder = -8; s.frustumCulled = false;
      this.scene.add(s); this.disposables.push(t, m); return s;
    };
    this.sun = disc("rgba(255,250,225,1)", "rgba(255,228,150,1)", 170);
    this.moon = disc("rgba(250,250,240,1)", "#eef2ff", 120, true);
    {
      const hm = new THREE.SpriteMaterial({ map: softTex("rgba(190,205,255,1)", "rgba(190,205,255,0)", 128), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 });
      this.moonHalo = new THREE.Sprite(hm); this.moonHalo.scale.set(260, 260, 1); this.moonHalo.renderOrder = -9; this.moonHalo.frustumCulled = false;
      this.scene.add(this.moonHalo); this.disposables.push(hm, hm.map!);
    }

    const ct = (() => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 96;
      const g2 = c.getContext("2d")!;
      for (const [x, y, r] of [[60, 58, 34], [100, 44, 42], [146, 50, 40], [190, 60, 32], [120, 66, 40]] as number[][]) {
        const gr = g2.createRadialGradient(x, y, 2, x, y, r);
        gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g2.fillStyle = gr; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.fill();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.disposables.push(ct);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.SpriteMaterial({ map: ct, fog: false, depthWrite: false, transparent: true, opacity: 0.85 });
      const s = new THREE.Sprite(m); s.scale.set(190 + rand() * 120, 64 + rand() * 30, 1); s.renderOrder = -7; s.frustumCulled = false;
      this.scene.add(s); this.disposables.push(m);
      this.clouds.push({ s, az: (i / 7) * 2.6 - 1.3 + rand() * 0.2, el: 0.07 + rand() * 0.1, sp: 0.004 + rand() * 0.004 });
      this.tintSprites.push({ s, kind: "cloud" });
    }
  }

  // ------------------------------------------------------------ ground & far hills
  private heightAt(x: number, z: number) {
    const r = Math.hypot(x, z + 4), k = THREE.MathUtils.smoothstep(r, 42, 95);
    if (k <= 0) return 0;
    return k * (5 * Math.sin(x * 0.04 + 1.3) * Math.cos(z * 0.045) + 3.5 * Math.sin(x * 0.1 + z * 0.06)) + k * k * 7;
  }
  private buildGround() {
    const g = new THREE.PlaneGeometry(460, 460, 100, 100);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, -110);
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, this.heightAt(x, z));
      const t = 0.96 + 0.04 * Math.sin(x * 0.2) * Math.cos(z * 0.23);
      col[i * 3] = 0.97 * t; col[i * 3 + 1] = 0.985 * t; col[i * 3 + 2] = 1.0 * t;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(g, m); this.scene.add(mesh); this.disposables.push(g, m);

    // faraway mountains
    const b = new Builder();
    for (let i = 0; i < 15; i++) {
      const x = -230 + i * 33 + (rand() - 0.5) * 20, z = -175 - rand() * 55, r = 36 + rand() * 26, h = 16 + rand() * 12;
      b.cone("#8da0c4", r, h, 6, x, -2, z, rand() * 3);
      b.cone("#f4f8ff", r * 0.5, h * 0.46, 6, x, h * 0.54 - 2, z, rand() * 3);
    }
    const mg = b.geometry()!; const mm = new THREE.Mesh(mg, this.mStatic); this.scene.add(mm); this.disposables.push(mg);
  }

  // ------------------------------------------------------------ village
  private buildVillage() {
    const b = new Builder(), glow = new Builder(), lampG = new Builder();
    const bulbPos: THREE.Vector3[] = []; const chimneys: THREE.Vector3[] = [];

    // trodden-snow paths: ring around the tree and spokes to the houses
    const pathCol = "#e3ebf6";
    b.push(this.tree.x, 0.03, this.tree.z);
    b.put(new THREE.RingGeometry(7.4, 10.2, 40).rotateX(-Math.PI / 2), pathCol);
    b.pop();

    const houses: Array<[number, number, number, number, number, string, string, string, number, boolean]> = [
      [-36, -13, 7, 5.5, 3.8, "#d9a066", "#6a3b2b", "#2f5d8a", 1, true],
      [-24, -21, 6.5, 5, 6.2, "#c75b4a", "#3d4a63", "#f2e2c4", 2, true],
      [-11, -25, 8, 5.5, 3.6, "#e9d5a4", "#7a2e2e", "#2e6b4f", 1, true],
      [11, -25, 7, 5.5, 4.2, "#7fa8c9", "#4a2f4a", "#b83b3b", 1, true],
      [24, -21, 6, 5, 6.2, "#8fbf8a", "#6b3b2b", "#2f4f7a", 2, false],
      [36, -13, 8, 5.5, 3.8, "#d98c7a", "#3b4a5c", "#f2e2c4", 1, true],
      [-27, -3, 6, 5, 3.6, "#b9c7e6", "#7a3b3b", "#c0392b", 1, true],
      [34, -4, 6, 5, 3.8, "#e6c2d0", "#4a5a3b", "#2f5d8a", 1, false],
    ];
    for (const [x, z, w, d, h, wall, roof, door, floors, chim] of houses) {
      const fx = this.tree.x - x, fz = this.tree.z - z, ry = Math.atan2(fx, fz);
      b.push(x, 0, z, ry); glow.push(x, 0, z, ry);
      this.house(b, glow, bulbPos, chimneys, w, d, h, wall, roof, door, floors, chim);
      const door0 = b.at(0, 0, d / 2 + 2.1); this.houseDoors.push({ x: door0.x, z: door0.z, hx: x, hz: z });
      // yard fence
      const fw = w + 1.6;
      for (let fxp = -fw / 2; fxp <= fw / 2 + 0.01; fxp += 0.55) { if (Math.abs(fxp) < 1.1) continue; b.box("#f6f1e6", 0.18, 0.85, 0.12, fxp, 0.45, d / 2 + 2.4); b.cone("#ffffff", 0.14, 0.14, 4, fxp, 0.88, d / 2 + 2.4); }
      b.box("#f6f1e6", fw / 2 - 0.9, 0.12, 0.1, -fw / 4 - 0.55, 0.62, d / 2 + 2.4); b.box("#f6f1e6", fw / 2 - 0.9, 0.12, 0.1, fw / 4 + 0.55, 0.62, d / 2 + 2.4);
      b.pop(); glow.pop();
      this.obstacles.push({ x, z, r: Math.max(w, d) * 0.5 + 0.2 });
    }

    // church with a clock tower, behind the big tree
    { const cy = Math.atan2(this.tree.x - 19, this.tree.z + 39); b.push(19, 0, -39, cy); glow.push(19, 0, -39, cy); this.church(b, glow); b.pop(); glow.pop(); }

    // lamp posts
    const lamps: V2[] = [{ x: -17, z: -5 }, { x: -13, z: -12 }, { x: -6, z: -14 }, { x: 6, z: -14 }, { x: 13, z: -12 }, { x: 18, z: -9 }, { x: -6, z: 5.5 }, { x: 5.5, z: 4.5 }, { x: 16, z: 2 }];
    this.lampPos = lamps;
    const glowPts: THREE.Vector3[] = [];
    for (const l of lamps) {
      b.cyl("#2b303c", 0.1, 0.15, 3.7, 6, l.x, 1.85, l.z); b.cyl("#2b303c", 0.28, 0.34, 0.3, 6, l.x, 0.15, l.z);
      b.cone("#2b303c", 0.55, 0.4, 4, l.x, 4.15, l.z, Math.PI / 4); b.cone("#ffffff", 0.32, 0.22, 4, l.x, 4.5, l.z, Math.PI / 4);
      b.torus("#2e7d32", 0.28, 0.06, l.x, 3.05, l.z, Math.PI / 2); // little wreath
      lampG.box("#ffffff", 0.5, 0.65, 0.5, l.x, 3.82, l.z);
      glowPts.push(new THREE.Vector3(l.x, 3.85, l.z));
      this.obstacles.push({ x: l.x, z: l.z, r: 0.55 });
      // candy cane stripe base
      for (let k = 0; k < 4; k++) b.cyl(k % 2 ? "#e53935" : "#ffffff", 0.12, 0.12, 0.35, 6, l.x, 0.6 + k * 0.35, l.z);
    }

    // pond with a snowy bank and a bench
    const P = this.pond;
    b.push(P.x, 0, P.z);
    b.put(new THREE.RingGeometry(0.97, 1.28, 40).rotateX(-Math.PI / 2), "#ffffff", new THREE.Matrix4().makeScale(P.rx, 1, P.rz).setPosition(0, 0.1, 0));
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.2; b.sph("#ffffff", 0.7 + rand() * 0.5, Math.cos(a) * P.rx * 1.12, 0.1, Math.sin(a) * P.rz * 1.15, 1, 0.45, 1); }
    b.box("#8a5a2b", 2.2, 0.14, 0.6, 0.5, 0.55, P.rz + 2.1); b.box("#8a5a2b", 2.2, 0.55, 0.12, 0.5, 0.9, P.rz + 2.4);
    b.box("#5b3b1b", 0.12, 0.55, 0.5, -0.5, 0.28, P.rz + 2.1); b.box("#5b3b1b", 0.12, 0.55, 0.5, 1.5, 0.28, P.rz + 2.1);
    b.pop();
    this.obstacles.push({ x: P.x, z: P.z, r: Math.max(P.rx, P.rz) * 0.82 });
    const iceG = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    const ice = new THREE.Mesh(iceG, this.mIce); ice.scale.set(P.rx * 0.98, 1, P.rz * 0.98); ice.position.set(P.x, 0.08, P.z);
    this.scene.add(ice); this.disposables.push(iceG);

    // the big Christmas tree
    this.bigTree(b);

    // sleigh, presents and reindeer
    this.sleigh(b, 22, -6);

    // scattered pines
    const pineSpots: [number, number, number][] = [];
    for (let i = 0; i < 40; i++) { const x = -130 + i * 6.8 + (rand() - 0.5) * 4; pineSpots.push([x, -48 - rand() * 55, 1.1 + rand() * 1.1]); }
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; pineSpots.push([side * (31 + rand() * 40), -6 - rand() * 36, 1 + rand() * 1.2]); }
    for (const [x, z, s] of [[-31, 6, 1], [32, 5, 1.05], [-35, -4, 1.1], [38, -2, 1.0], [-24, 13.5, 2.0], [24.5, 14.5, 1.9], [-30, 8, 1.5], [31, 9, 1.4]] as [number, number, number][]) pineSpots.push([x, z, s]);
    this.pines(pineSpots);

    // gentle snow drifts at the edges (smooth shaded, kept clear of where the Wobblys play)
    {
      const d = new Builder();
      for (let i = 0; i < 60; i++) {
        const side = i % 2 ? 1 : -1, x = side * (30 + rand() * 34), z = -14 + rand() * 40;
        if (Math.hypot(x - this.pond.x, z - this.pond.z) < 12) continue;
        d.sph("#f8fbff", 1.6 + rand() * 1.8, x, 0, z, 1.4 + rand(), 0.13 + rand() * 0.1, 1 + rand() * 0.7, 10, 6);
      }
      const dg = d.geometry(); if (dg) { const dm = new THREE.MeshLambertMaterial({ vertexColors: true }); this.disposables.push(dg, dm); this.scene.add(new THREE.Mesh(dg, dm)); }
    }

    // build
    const sg = b.geometry()!; const mesh = new THREE.Mesh(sg, this.mStatic); this.scene.add(mesh); this.disposables.push(sg);
    const wg = glow.geometry()!; const wmesh = new THREE.Mesh(wg, this.mWin); this.scene.add(wmesh); this.disposables.push(wg);
    const lg = lampG.geometry()!; const lmesh = new THREE.Mesh(lg, this.mLamp); this.scene.add(lmesh); this.disposables.push(lg);

    // glow halos at lamps (and the tree)
    for (const p of glowPts) this.addGlow(p, 3.6, 0.36);
    // real light pools near the plaza
    this.pts[0].position.set(this.tree.x, 5.5, this.tree.z + 2);
    this.pts[1].position.set(-5, 4.2, 5); this.pts[2].position.set(5.5, 4.2, 4);

    // eave lights (twinkling)
    const bg = new THREE.SphereGeometry(0.11, 6, 4);
    const bm = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.disposables.push(bg, bm);
    this.bulbs = new THREE.InstancedMesh(bg, bm, bulbPos.length); this.bulbs.frustumCulled = false;
    const pal = ["#ff4d4d", "#ffd23f", "#4dd2ff", "#7dff7d", "#ff7ae0"].map((c) => C(c));
    bulbPos.forEach((p, i) => { this.bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(p)); const c = pal[i % pal.length]; this.bulbBase.push(c); this.bulbs.setColorAt(i, c); this.bulbPhase.push(rand() * 6.28); });
    this.scene.add(this.bulbs);

    // chimney smoke
    for (const c of chimneys) for (let k = 0; k < 5; k++) {
      const m = new THREE.SpriteMaterial({ map: this.puffTex, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m); this.scene.add(s); this.disposables.push(m);
      this.smoke.push({ s, x: c.x, y: c.y, z: c.z, t: (k / 5) * 4, sp: 0.8 + rand() * 0.4 });
      this.tintSprites.push({ s, kind: "smoke" });
    }
  }

  private addGlow(p: THREE.Vector3, size: number, base: number) {
    const m = new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const s = new THREE.Sprite(m); s.position.copy(p); s.scale.set(size, size, 1); this.scene.add(s); this.disposables.push(m);
    this.glows.push({ s, base });
  }

  private house(b: Builder, glow: Builder, bulbs: THREE.Vector3[], chim: THREE.Vector3[], w: number, d: number, h: number, wall: string, roof: string, door: string, floors: number, chimney: boolean) {
    const base = 0.35;
    b.box("#8d93a3", w + 0.3, base, d + 0.3, 0, base / 2, 0);
    b.box(wall, w, h, d, 0, base + h / 2, 0);
    b.box("#f4ecd9", w + 0.12, 0.16, d + 0.12, 0, base + 0.08, 0);
    if (floors > 1) b.box("#f4ecd9", w + 0.14, 0.2, d + 0.14, 0, base + h * 0.5, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box("#f4ecd9", 0.22, h, 0.22, sx * (w / 2), base + h / 2, sz * (d / 2));
    const rh = d * 0.48 + 0.5, top = base + h;
    b.prism(roof, w + 1.0, rh, d + 1.3, 0, top, 0);
    b.prism("#f7fbff", w + 0.8, rh * 0.96, d + 1.05, 0, top + 0.2, 0);
    b.box(roof, w + 1.0, 0.18, 0.2, 0, top + rh - 0.02, 0);
    if (chimney) {
      const cx = w * 0.27, cz = -d * 0.1, ch = rh + 1.3;
      b.box("#9a4b3c", 0.95, ch, 0.95, cx, top + ch / 2 - 0.3, cz);
      b.box("#ffffff", 1.15, 0.22, 1.15, cx, top + ch - 0.2, cz);
      chim.push(b.at(cx, top + ch + 0.1, cz));
    }
    // door
    b.box("#f4ecd9", 1.75, 2.5, 0.12, 0, base + 1.25, d / 2 + 0.03);
    b.box(door, 1.4, 2.3, 0.16, 0, base + 1.15, d / 2 + 0.06);
    b.sph("#f2c230", 0.08, 0.45, base + 1.1, d / 2 + 0.17);
    b.torus("#2e7d32", 0.36, 0.1, 0, base + 1.7, d / 2 + 0.17);
    b.sph("#e53935", 0.14, 0, base + 1.33, d / 2 + 0.2, 1.4, 0.8, 0.5);
    b.box("#dfe6f1", 2.0, 0.2, 0.85, 0, base + 0.1, d / 2 + 0.55);
    b.box("#f7fbff", 1.9, 0.12, 0.9, 0, base + 0.26, d / 2 + 0.55);
    // windows
    const win = (x: number, y: number, z: number, ry: number) => {
      b.push(x, y, z, ry);
      b.box("#f4ecd9", 1.5, 1.6, 0.14, 0, 0, 0.02);
      glow.push(x, y, z, ry); glow.box("#ffffff", 1.12, 1.22, 0.16, 0, 0, 0.06); glow.pop();
      b.box("#f4ecd9", 0.07, 1.22, 0.2, 0, 0, 0.1); b.box("#f4ecd9", 1.12, 0.07, 0.2, 0, 0, 0.1);
      b.box("#f7fbff", 1.7, 0.16, 0.42, 0, -0.86, 0.14);
      b.box(roof, 0.34, 1.4, 0.1, -0.95, 0, 0.1); b.box(roof, 0.34, 1.4, 0.1, 0.95, 0, 0.1);
      b.pop();
    };
    const rows = floors > 1 ? [base + h * 0.25 + 0.35, base + h * 0.75] : [base + h * 0.6];
    for (const y of rows) {
      if (floors === 1 || y > base + h * 0.5) { win(-w * 0.3, y, d / 2 + 0.02, 0); win(w * 0.3, y, d / 2 + 0.02, 0); }
      else { win(-w * 0.3, y, d / 2 + 0.02, 0); win(w * 0.3, y, d / 2 + 0.02, 0); }
      win(w / 2 + 0.02, y, 0, Math.PI / 2); win(-w / 2 - 0.02, y, 0, -Math.PI / 2);
    }
    // string lights + icicles along the front eave
    const ey = top - 0.02, ez = (d + 1.3) / 2 + 0.04;
    for (let x = -(w + 1) / 2; x <= (w + 1) / 2 + 0.01; x += 0.5) {
      bulbs.push(b.at(x, ey - 0.12 - 0.12 * Math.sin(((x + w / 2) / (w + 1)) * 12), ez));
      if (Math.round(x * 2) % 2 === 0) b.put(new THREE.ConeGeometry(0.06, 0.4, 4), "#eaf6ff", new THREE.Matrix4().makeRotationX(Math.PI).setPosition(x + 0.25, ey - 0.25, ez - 0.02));
    }
  }

  private church(b: Builder, glow: Builder) {
    b.box("#b9a58a", 7, 6.5, 10, 0, 3.25, 0); b.box("#8d93a3", 7.4, 0.5, 10.4, 0, 0.25, 0);
    b.prism("#5a3b4a", 8, 3.6, 11, 0, 6.5, 0); b.prism("#f7fbff", 7.8, 3.45, 10.8, 0, 6.7, 0);
    b.box("#c9b79b", 3.6, 8, 3.6, 0, 4, 5.4); b.cone("#4a3550", 2.9, 6, 4, 0, 8, 5.4, Math.PI / 4); b.cone("#f7fbff", 1.7, 3.2, 4, 0, 10.8, 5.4, Math.PI / 4);
    b.cyl("#f2c230", 0.06, 0.06, 1.4, 5, 0, 15.2, 5.4); b.box("#f2c230", 0.7, 0.12, 0.12, 0, 15.5, 5.4);
    b.box("#f4ecd9", 1.9, 1.9, 0.18, 0, 6.6, 7.25); glow.box("#ffffff", 1.6, 1.6, 0.2, 0, 6.6, 7.27);
    b.box("#f4ecd9", 0.1, 1.6, 0.22, 0, 6.6, 7.3); b.box("#f4ecd9", 1.6, 0.1, 0.22, 0, 6.6, 7.3);
    b.box("#5a3a1f", 1.7, 2.8, 0.2, 0, 1.4, 7.28); b.cyl("#5a3a1f", 0.85, 0.85, 0.2, 12, 0, 2.8, 7.28, Math.PI / 2);
    for (const x of [-2.6, 2.6]) { b.box("#f4ecd9", 1.2, 2.2, 0.16, x, 3.4, 5.02); glow.box("#ffffff", 0.9, 1.9, 0.18, x, 3.4, 5.04); }
    this.obstacles.push({ x: 19, z: -39, r: 8 });
  }

  private pines(spots: [number, number, number][]) {
    const b = new Builder();
    b.cyl("#6b4a2b", 0.22, 0.3, 1.1, 6, 0, 0.55, 0);
    const tiers: [number, number, number][] = [[2.0, 2.3, 0.9], [1.55, 2.1, 2.3], [1.1, 1.9, 3.6]];
    for (const [r, h, y] of tiers) { b.cone("#1f6b45", r, h, 7, 0, y, 0); b.cone("#f7fbff", r * 0.72, h * 0.5, 7, 0, y + h * 0.5, 0); }
    const g = b.geometry()!; this.disposables.push(g);
    const inst = new THREE.InstancedMesh(g, this.mStatic, spots.length); inst.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach(([x, z, s], i) => {
      q.setFromEuler(e.set(0, rand() * 6.28, 0)); m.compose(new THREE.Vector3(x, this.heightAt(x, z), z), q, new THREE.Vector3(s, s * (0.9 + rand() * 0.4), s));
      inst.setMatrixAt(i, m); const k = 0.85 + rand() * 0.3; inst.setColorAt(i, new THREE.Color(k, k, k));
      if (Math.abs(x) < 34 && z > -24 && z < 14) this.obstacles.push({ x, z, r: 1.1 * s });
    });
    this.scene.add(inst);
  }

  private bigTree(b: Builder) {
    const T = this.tree; b.push(T.x, 0, T.z);
    b.cyl("#6b4a2b", 0.55, 0.8, 2.2, 8, 0, 1.1, 0);
    b.cyl("#e9eef7", 3.4, 3.7, 0.3, 14, 0, 0.12, 0); // snowy mound base
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const r = 4.5 * (1 - i * 0.145), h = 3.4, y = 1.4 + i * 2.05;
      b.cone(i % 2 ? "#1a6040" : "#1f6b45", r, h, 11, 0, y, 0);
      b.cone("#f7fbff", r * 0.66, h * 0.42, 11, 0, y + h * 0.5, 0);
    }
    b.cone("#1f6b45", 0.6, 1.2, 8, 0, 13.0, 0);
    // garland swag around the middle tiers
    for (let k = 0; k < 3; k++) { const y = 3.2 + k * 2.6, rr = 3.6 - k * 0.65; b.torus(k % 2 ? "#e8c64a" : "#d9d9e6", rr * 0.92, 0.07, 0, y, 0, Math.PI / 2); }
    b.pop();
    // star on top (emissive)
    const sg = new THREE.OctahedronGeometry(0.95, 0); const star = new THREE.Mesh(sg, this.mStar); star.scale.set(1, 1.15, 0.45); star.position.set(T.x, 14.2, T.z);
    this.scene.add(star); this.star = star; this.disposables.push(sg); this.addGlow(new THREE.Vector3(T.x, 14.2, T.z), 7, 1);
    this.addGlow(new THREE.Vector3(T.x, 7, T.z + 3.2), 18, 0.28);
    this.obstacles.push({ x: T.x, z: T.z, r: T.r });

    // light bulbs on the tree
    const nb = this.quality === "high" ? 170 : 90;
    const bg = new THREE.SphereGeometry(0.15, 6, 4), bm = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.disposables.push(bg, bm);
    this.treeBulbs = new THREE.InstancedMesh(bg, bm, nb); this.treeBulbs.frustumCulled = false;
    const pal = ["#ff4d4d", "#ffd23f", "#4dd2ff", "#7dff7d", "#ff7ae0", "#ffffff"].map((c) => C(c));
    for (let i = 0; i < nb; i++) {
      const hf = rand(), y = 1.9 + hf * 10.2, R = 4.5 * (1 - (y - 1.4) / 13.8) * 0.92 + 0.1, a = rand() * 6.283;
      this.treeBulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(T.x + Math.cos(a) * R, y, T.z + Math.sin(a) * R));
      const c = pal[i % pal.length]; this.tbBase.push(c); this.treeBulbs.setColorAt(i, c); this.tbPhase.push(rand() * 6.28);
    }
    this.scene.add(this.treeBulbs);

    // ornaments that Wobblys hang one by one
    const og = new THREE.SphereGeometry(0.28, 8, 6), om = new THREE.MeshLambertMaterial({ color: 0xffffff }); this.disposables.push(og, om);
    const no = 44; this.orn = new THREE.InstancedMesh(og, om, no); this.orn.frustumCulled = false;
    const opal = ["#e53935", "#1e88e5", "#f2c230", "#8e24aa", "#ffffff", "#2e7d32"].map((c) => C(c));
    for (let i = 0; i < no; i++) {
      const y = 1.8 + (i / no) * 5.6 + rand() * 0.4, R = 4.5 * (1 - (y - 1.4) / 13.8) * 0.88 + 0.2, a = i * 2.399;
      const p = new THREE.Vector3(T.x + Math.cos(a) * R, y, T.z + Math.sin(a) * R);
      this.ornSlots.push({ p, col: opal[i % opal.length], on: 0, t: 0, k: 0.0001 });
      this.orn.setColorAt(i, opal[i % opal.length]);
      this.orn.setMatrixAt(i, new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001).setPosition(p));
    }
    this.scene.add(this.orn);

    // a few presents already under the tree
    const pre: [number, number, number][] = [[-3.4, 3.8, 0.9], [2.8, 4.4, 0.8], [4.4, 1.6, 1.0], [-4.5, 0.4, 0.8], [0.6, 5.0, 0.7], [-1.8, 4.9, 0.6]];
    pre.forEach(([dx, dz, s], i) => this.addGift(T.x + dx, T.z + dz, { c1: ["#e53935", "#1e88e5", "#2e7d32", "#8e24aa", "#fb8c00", "#e53935"][i], c2: ["#ffd54f", "#ffffff", "#ffd54f", "#ffffff", "#ffffff", "#ffffff"][i] }, s, true));
  }

  private sleigh(b: Builder, x: number, z: number) {
    b.push(x, 0, z, Math.PI + 0.1);
    b.box("#b3261e", 3.6, 0.7, 1.9, 0, 1.0, 0); b.box("#8e1f19", 3.8, 0.25, 2.1, 0, 0.62, 0);
    b.box("#b3261e", 0.3, 1.5, 1.9, -1.75, 1.7, 0); b.box("#b3261e", 0.3, 0.9, 1.9, 1.7, 1.45, 0);
    b.box("#e8c64a", 3.9, 0.12, 0.14, 0, 0.35, 0.95); b.box("#e8c64a", 3.9, 0.12, 0.14, 0, 0.35, -0.95);
    b.box("#e8c64a", 0.9, 0.12, 0.14, 2.2, 0.62, 0.95, 0, 0, 0.7); b.box("#e8c64a", 0.9, 0.12, 0.14, 2.2, 0.62, -0.95, 0, 0, 0.7);
    for (const sz of [-0.9, 0.9]) for (const sx of [-1.3, 1.3]) b.box("#e8c64a", 0.1, 0.45, 0.1, sx, 0.55, sz);
    b.box("#f7fbff", 3.4, 0.3, 1.8, 0, 1.42, 0);
    const cols = ["#e53935", "#1e88e5", "#2e7d32", "#8e24aa", "#fb8c00"], rib = ["#ffd54f", "#ffffff"];
    for (let i = 0; i < 7; i++) { const sx = -1.3 + (i % 4) * 0.8, sy = 1.9 + Math.floor(i / 4) * 0.7, s = 0.7 + rand() * 0.3; b.box(cols[i % 5], s, s, s, sx, sy, (rand() - 0.5) * 0.8); b.box(rib[i % 2], s * 0.16, s * 1.02, s * 1.02, sx, sy, 0); }
    // reins to the first reindeer
    b.box("#5a3a1f", 2.2, 0.07, 0.07, 3.6, 1.5, 0.5); b.box("#5a3a1f", 2.2, 0.07, 0.07, 3.6, 1.5, -0.5);
    b.pop();
    this.obstacles.push({ x, z, r: 2.3 });
    // two reindeer pulling it (the sleigh points toward -x); their heads are separate so they can nod
    const PV = { x: 1.0, y: 2.2 };
    for (const [dx, lead] of [[5.6, false], [9.4, true]] as [number, boolean][]) {
      b.push(x - dx, 0, z, Math.PI);
      b.box("#8b5a2b", 2.1, 1.0, 0.9, 0, 1.75, 0); b.box("#f1dfc2", 1.2, 0.5, 0.92, 0.2, 1.4, 0);
      for (const lx of [-0.75, 0.75]) for (const lz of [-0.28, 0.28]) b.box("#6b3f1d", 0.22, 1.3, 0.22, lx, 0.7, lz);
      b.box("#f7fbff", 0.3, 0.3, 0.3, -1.1, 2.05, 0);
      b.box("#c62828", 0.25, 1.05, 0.95, 0.4, 1.75, 0);
      b.sph("#f2c230", 0.16, 0.9, 2.2, 0.5); // bell
      if (!lead) b.box("#5a3a1f", 2.0, 0.07, 0.07, 2.0, 1.5, 0.35);
      b.pop();
      const hb = new Builder();
      hb.box("#8b5a2b", 0.6, 1.1, 0.55, 1.15 - PV.x, 2.5 - PV.y, 0, 0, 0, -0.4); hb.box("#8b5a2b", 0.95, 0.65, 0.6, 1.55 - PV.x, 3.05 - PV.y, 0);
      hb.box("#f1dfc2", 0.4, 0.45, 0.5, 2.0 - PV.x, 2.95 - PV.y, 0); hb.box(lead ? "#ff2d2d" : "#2a2a2a", 0.22, 0.22, 0.22, 2.2 - PV.x, 3.0 - PV.y, 0);
      for (const az of [-0.25, 0.25]) { hb.box("#6b3f1d", 0.1, 0.9, 0.1, 1.45 - PV.x, 3.9 - PV.y, az, 0, 0, 0.2); hb.box("#6b3f1d", 0.1, 0.5, 0.1, 1.15 - PV.x, 4.0 - PV.y, az, 0, 0, 0.9); hb.box("#6b3f1d", 0.1, 0.5, 0.1, 1.7 - PV.x, 4.15 - PV.y, az, 0, 0, -0.7); hb.box("#8b5a2b", 0.25, 0.4, 0.12, 1.25 - PV.x, 3.35 - PV.y, az * 2.4, 0, 0, 0.4); }
      const hg = hb.geometry()!, hm = new THREE.Mesh(hg, this.mStatic), grp = new THREE.Group();
      grp.add(hm); grp.rotation.y = Math.PI; grp.position.set(x - dx - PV.x, PV.y, z); this.scene.add(grp); this.disposables.push(hg);
      this.deer.push({ g: grp, ph: rand() * 6.28, next: 1 + rand() * 2, nose: new THREE.Vector3(x - dx - 2.25, 3.0, z) });
      this.obstacles.push({ x: x - dx, z, r: 1.5 });
    }
  }

  // ------------------------------------------------------------ snow, snowman, pools
  private buildSnow() {
    const n = this.quality === "high" ? 900 : 450;
    this.snowV = new Float32Array(n * 3);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (rand() - 0.5) * 120; pos[i * 3 + 1] = rand() * 40; pos[i * 3 + 2] = -70 + rand() * 105; this.snowV[i * 3] = rand() * 6.28; this.snowV[i * 3 + 1] = 1.6 + rand() * 2.4; this.snowV[i * 3 + 2] = 0.4 + rand() * 1.2; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ map: this.puffTex, size: 0.34, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.95, color: 0xffffff });
    this.snowPts = new THREE.Points(g, m); this.snowPts.frustumCulled = false; this.scene.add(this.snowPts); this.disposables.push(g, m);
    this.tintSprites.push({ s: this.snowPts, kind: "snow" });
  }

  private buildSnowman() {
    const S = this.snowmanSpot; this.snowman.position.set(S.x, 0, S.z); this.scene.add(this.snowman);
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), dark = new THREE.MeshLambertMaterial({ color: 0x222831 });
    const orange = new THREE.MeshLambertMaterial({ color: 0xff8a1f }), red = new THREE.MeshLambertMaterial({ color: 0xd32f2f });
    this.disposables.push(white, dark, orange, red);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, at: number, rx = 0) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.scale.setScalar(0.001); this.snowman.add(m); this.smParts.push({ m, at }); this.disposables.push(geo);
      (m.userData as { home?: THREE.Vector3 }).home = new THREE.Vector3(x, y, z);
    };
    add(new THREE.SphereGeometry(1.15, 10, 8), white, 0, 1.0, 0, 1);
    add(new THREE.SphereGeometry(0.88, 10, 8), white, 0, 2.55, 0, 2);
    add(new THREE.SphereGeometry(0.64, 10, 8), white, 0, 3.7, 0, 3);
    add(new THREE.CylinderGeometry(0.46, 0.5, 0.55, 10), dark, 0, 4.35, 0, 4); add(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 10), dark, 0, 4.1, 0, 4);
    add(new THREE.ConeGeometry(0.12, 0.7, 6), orange, 0, 3.7, 0.7, 4, Math.PI / 2);
    add(new THREE.SphereGeometry(0.09, 6, 4), dark, -0.22, 3.85, 0.56, 4); add(new THREE.SphereGeometry(0.09, 6, 4), dark, 0.22, 3.85, 0.56, 4);
    add(new THREE.TorusGeometry(0.62, 0.13, 6, 12), red, 0, 3.15, 0, 4, Math.PI / 2);
    for (const y of [2.5, 2.1, 1.7]) add(new THREE.SphereGeometry(0.1, 6, 4), dark, 0, y, 0.82, 4);
    this.obstacles.push({ x: S.x, z: S.z, r: 1.5 });
  }
  setSnowman(stage: number) { this.smTarget = stage; }
  get snowmanStage() { return this.smTarget; }

  private buildPools() {
    // flat decals for footprints / skate marks
    const g = new THREE.CircleGeometry(0.5, 8).rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.prints = new THREE.InstancedMesh(g, m, 260); this.prints.frustumCulled = false; this.prints.count = 0; this.prints.renderOrder = -1;
    this.scene.add(this.prints); this.disposables.push(g, m);
    for (let i = 0; i < 260; i++) this.prints.setColorAt(i, C("#ffffff"));
    // pooled puffs of snow
    for (let i = 0; i < 70; i++) {
      const mt = new THREE.SpriteMaterial({ map: this.puffTex, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(mt); s.visible = false; this.scene.add(s); this.disposables.push(mt);
      this.puffs.push({ s, t: 1, vx: 0, vy: 0, vz: 0, life: 1, r: 1 });
    }
  }

  // ------------------------------------------------------------ dynamic bits the Wobblys use
  private giftMat(c: string) {
    let m = this.giftMats.get(c);
    if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); this.giftMats.set(c, m); this.disposables.push(m); }
    return m;
  }
  private giftBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  addGift(x: number, z: number, gf: Gift, s = 0.85, quiet = false) {
    const grp = new THREE.Group(); const k = s;
    const body = new THREE.Mesh(this.giftBoxGeo, this.giftMat(gf.c1)); body.scale.set(k, k * 0.85, k); body.position.y = k * 0.425;
    const r1 = new THREE.Mesh(this.giftBoxGeo, this.giftMat(gf.c2)); r1.scale.set(k * 0.16, k * 0.87, k * 1.02); r1.position.y = k * 0.435;
    const r2 = new THREE.Mesh(this.giftBoxGeo, this.giftMat(gf.c2)); r2.scale.set(k * 1.02, k * 0.87, k * 0.16); r2.position.y = k * 0.435;
    const bow = new THREE.Mesh(this.giftBoxGeo, this.giftMat(gf.c2)); bow.scale.set(k * 0.4, k * 0.18, k * 0.4); bow.position.y = k * 0.95; bow.rotation.y = 0.7;
    grp.add(body, r1, r2, bow); grp.position.set(x, 0, z); grp.rotation.y = rand() * 6.28;
    this.scene.add(grp);
    const rec = { g: grp, t: quiet ? 1 : 0, die: 0 };
    if (!quiet) grp.scale.setScalar(0.001);
    this.gifts.push(rec);
    const dyn = this.gifts.filter((g) => g.die === 0);
    if (dyn.length > 22) { const old = dyn[0]; old.die = 1; }
  }
  /** index of the free, reachable ornament slot closest (by angle) to this spot, or -1 */
  pickOrnament(fx: number, fz: number): number {
    const a0 = Math.atan2(fz - this.tree.z, fx - this.tree.x);
    let best = -1, bd = 1e9;
    this.ornSlots.forEach((s, i) => {
      if (s.on || s.p.y > 5.0) return;
      const a = Math.atan2(s.p.z - this.tree.z, s.p.x - this.tree.x);
      const da = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0)));
      const dd = da * 4 + s.p.y * 0.15; if (dd < bd) { bd = dd; best = i; }
    });
    return best;
  }
  ornamentColor(i: number) { return this.ornSlots[i].col; }
  hangOrnament(i: number) { const s = this.ornSlots[i]; s.on = 1; s.t = 0; return s.col; }
  clearOrnaments() { this.ornSlots.forEach((s) => { s.on = 0; }); }
  ornamentsHung() { return this.ornSlots.filter((s) => s.on).length; }
  giftNear(x: number, z: number, r: number) { return this.gifts.some((g) => !g.die && Math.hypot(g.g.position.x - x, g.g.position.z - z) < r); }
  addPrint(x: number, z: number, a: number, s: number, ice = false) {
    const i = this.printN % 260; this.printN++;
    this.printData[i] = { x, z, a, s, t: 0, ice };
    this.prints.count = Math.min(260, this.printN);
  }
  puff(x: number, y: number, z: number, n = 6, spread = 1.2, r = 0.5) {
    for (let i = 0; i < n; i++) {
      const p = this.puffs.find((q) => q.t >= 1); if (!p) return;
      p.t = 0; p.life = 0.5 + rand() * 0.4; p.r = r * (0.7 + rand() * 0.8);
      const a = rand() * 6.283; p.vx = Math.cos(a) * spread * (0.4 + rand()); p.vz = Math.sin(a) * spread * (0.4 + rand()); p.vy = 0.8 + rand() * 1.6;
      p.s.position.set(x, y, z); p.s.visible = true;
    }
  }
  addAngel(x: number, z: number, rot: number) {
    const g = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
    const c = document.createElement("canvas"); c.width = c.height = 128; const k = c.getContext("2d")!;
    k.fillStyle = "rgba(120,150,200,0.55)";
    k.beginPath(); k.ellipse(64, 78, 11, 30, 0, 0, 7); k.fill(); k.beginPath(); k.arc(64, 34, 11, 0, 7); k.fill();
    k.beginPath(); k.ellipse(40, 66, 24, 9, -0.55, 0, 7); k.fill(); k.beginPath(); k.ellipse(88, 66, 24, 9, 0.55, 0, 7); k.fill();
    const t = new THREE.CanvasTexture(c); const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, 0.045, z); mesh.rotation.y = rot; mesh.renderOrder = -1;
    this.scene.add(mesh); this.disposables.push(g, m, t);
    this.angels.push({ m: mesh, t: 0 }); if (this.angels.length > 5) { const o = this.angels.shift()!; this.scene.remove(o.m); }
  }

  // ------------------------------------------------------------ time of day
  setEnv(e: Env, force = false) {
    const prev = this.env;
    if (!force && Math.abs(prev.night - e.night) < 0.003 && Math.abs(prev.dusk - e.dusk) < 0.003) { this.env = e; return; }
    this.env = e;
    const n = e.night, du = e.dusk;
    const horizon = lerpC("#dcecf8", "#26356f", n).lerp(C("#ff9f68"), du * 0.55);
    const zen = lerpC("#6db4ea", "#050b26", n).lerp(C("#3a4a96"), du * 0.35);
    // sky gradient
    const pos = (this.sky.geometry as THREE.SphereGeometry).attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 900, t = Math.pow(THREE.MathUtils.clamp(y * 2.4, 0, 1), 0.7);
      const c = horizon.clone().lerp(zen, t);
      this.skyCols.setXYZ(i, c.r, c.g, c.b);
    }
    this.skyCols.needsUpdate = true;
    (this.scene.fog as THREE.Fog).color.copy(horizon);
    (this.stars.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp((n - 0.25) / 0.6, 0, 1);

    // light
    this.hemi.color.copy(lerpC("#d6e9ff", "#4a5fb0", n)); this.hemi.groundColor.copy(lerpC("#f2f5ff", "#222c5a", n));
    this.hemi.intensity = THREE.MathUtils.lerp(1.9, 1.5, n);
    this.key.color.copy(lerpC("#fff1d8", "#8fa9ff", n).lerp(C("#ffb27a"), du * 0.6));
    this.key.intensity = THREE.MathUtils.lerp(2.8, 1.3, n);
    this.key.position.set(THREE.MathUtils.lerp(-26, 24, n), 46, 30);
    this.pts[0].intensity = n * 70; this.pts[1].intensity = n * 26; this.pts[2].intensity = n * 26;
    this.pts[0].color.set("#ffd9a0"); this.pts[1].color.set("#ffe2b0"); this.pts[2].color.set("#ffe2b0");
    // emissive things
    this.mWin.color.copy(lerpC("#a9c9e6", "#ffcf6e", n));
    this.mLamp.color.copy(lerpC("#cfc7b0", "#ffe39a", n));
    this.glows.forEach((g) => { (g.s.material as THREE.SpriteMaterial).opacity = g.base * THREE.MathUtils.clamp(n * 1.15 - 0.05, 0, 1); });
    // sprites that need a tint
    const tint = lerpC("#ffffff", "#9fb0e6", n).lerp(C("#ffd9bf"), du * 0.25);
    for (const t of this.tintSprites) {
      const mat = t.s.material as THREE.SpriteMaterial | THREE.PointsMaterial;
      if (t.kind === "cloud") { mat.color.copy(lerpC("#ffffff", "#3a4a86", n).lerp(C("#ffc7a8"), du * 0.5)); mat.opacity = THREE.MathUtils.lerp(0.85, 0.35, n); }
      else if (t.kind === "smoke") mat.color.copy(lerpC("#f2f2f2", "#6b78a8", n));
      else mat.color.copy(tint);
    }
    // sun / moon positions
    const h = e.hour;
    const place = (s: THREE.Sprite, p: number, vis: number) => {
      const az = (p - 0.5) * 1.35, el = 0.045 + 0.11 * Math.sin(Math.PI * THREE.MathUtils.clamp(p, 0, 1));
      s.userData.dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      (s.material as THREE.SpriteMaterial).opacity = vis; s.visible = vis > 0.01;
    };
    const dayP = THREE.MathUtils.clamp((h - 6) / 12, 0, 1.0), nightH = (h + 24 - 18) % 24, nightP = THREE.MathUtils.clamp(nightH / 12, 0, 1);
    place(this.sun, dayP, THREE.MathUtils.clamp(1 - n * 1.4, 0, 1));
    place(this.moon, nightP, THREE.MathUtils.clamp(n * 1.4 - 0.2, 0, 1));
    this.moonHalo.userData.dir = this.moon.userData.dir; (this.moonHalo.material as THREE.SpriteMaterial).opacity = this.moon.visible ? 0.22 * THREE.MathUtils.clamp(n * 1.4 - 0.2, 0, 1) : 0; this.moonHalo.visible = this.moon.visible;
  }

  // ------------------------------------------------------------ per-frame
  update(dt: number, camera: THREE.Camera, kidsTint: THREE.Color) {
    this.time += dt;
    const t = this.time, n = this.env.night;
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    (this.stars.material as THREE.PointsMaterial).size = 2.2 + 0.6 * Math.sin(t * 1.3);
    for (const s of [this.sun, this.moon, this.moonHalo]) { const d = s.userData.dir as THREE.Vector3 | undefined; if (d) s.position.copy(camera.position).addScaledVector(d, 700); }
    for (const c of this.clouds) {
      c.az += c.sp * dt * 0.05; if (c.az > 1.4) c.az = -1.4;
      c.s.position.set(camera.position.x + Math.sin(c.az) * Math.cos(c.el) * 700, camera.position.y + Math.sin(c.el) * 700, camera.position.z - Math.cos(c.az) * Math.cos(c.el) * 700);
    }
    // the star turns, the reindeer nod and breathe out little clouds
    if (this.star) { this.star.rotation.y = t * 0.9; const k = 1 + 0.06 * Math.sin(t * 2.6); this.star.scale.set(k, 1.15 * k, 0.45 * k); }
    for (const d of this.deer) {
      d.g.rotation.z = 0.1 * Math.sin(t * 0.9 + d.ph) + 0.05 * Math.sin(t * 2.3 + d.ph * 2);
      d.next -= dt; if (d.next <= 0) { d.next = 2.4 + Math.random() * 2.6; this.puff(d.nose.x - 0.2, d.nose.y + 0.05, d.nose.z, 2, 0.35, 0.32); }
    }
    // snowfall
    const p = this.snowPts.geometry.attributes.position as THREE.BufferAttribute, v = this.snowV;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) - v[i * 3 + 1] * dt, x = p.getX(i) + Math.sin(t * v[i * 3 + 2] + v[i * 3]) * 0.6 * dt;
      if (y < 0) { y = 38 + Math.random() * 4; x = (Math.random() - 0.5) * 120; p.setZ(i, -70 + Math.random() * 105); }
      p.setXYZ(i, x, y, p.getZ(i));
    }
    p.needsUpdate = true;
    // smoke
    for (const s of this.smoke) {
      s.t += dt * s.sp; if (s.t > 4) s.t -= 4;
      const k = s.t / 4;
      s.s.position.set(s.x + k * 2.2 + Math.sin(s.t * 1.7) * 0.25, s.y + k * 5, s.z);
      s.s.scale.setScalar(0.5 + k * 2.1);
      (s.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.5;
    }
    // twinkling lights
    const bright = 0.55 + 0.45 * n;
    const tw = (mesh: THREE.InstancedMesh, base: THREE.Color[], ph: number[], speed: number) => {
      const c = new THREE.Color();
      for (let i = 0; i < base.length; i++) { const k = bright * (0.55 + 0.45 * Math.sin(t * speed + ph[i])); c.copy(base[i]).multiplyScalar(0.25 + k * 1.1); mesh.setColorAt(i, c); }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    tw(this.bulbs, this.bulbBase, this.bulbPhase, 2.4); tw(this.treeBulbs, this.tbBase, this.tbPhase, 3.1);
    // ornaments
    const m4 = new THREE.Matrix4();
    this.ornSlots.forEach((s, i) => {
      let k: number;
      if (s.on) { s.t = Math.min(1, s.t + dt * 3.2); const x = s.t - 1; k = 1 + 2.7 * x * x * x + 1.7 * x * x; }
      else k = Math.max(0.0001, s.k * Math.exp(-dt * 5));
      s.k = k;
      m4.makeScale(k, k, k).setPosition(s.p.x, s.p.y + (s.on ? Math.sin(t * 1.5 + i) * 0.03 : 0), s.p.z); this.orn.setMatrixAt(i, m4);
    });
    this.orn.instanceMatrix.needsUpdate = true;
    // prints fade
    {
      const mm = this._m, q = this._q, e = this._e, sc = this._v, pv = this._p, c = this._c;
      const snowC = this._snowC.copy(lerpC("#ffffff", "#aab8e0", n * 0.55)), iceC = this._iceC.copy(lerpC("#cfeaf6", "#8fa8d8", n * 0.6));
      for (let i = 0; i < this.prints.count; i++) {
        const d = this.printData[i]; if (!d) continue;
        d.t += dt; const k = Math.min(1, d.t / 16);
        e.set(0, d.a, 0); q.setFromEuler(e);
        if (k >= 1) sc.set(0.0001, 1, 0.0001); else sc.set(d.s * 0.55, 1, d.s * (d.ice ? 1.5 : 1));
        pv.set(d.x, d.ice ? 0.1 : 0.05, d.z); mm.compose(pv, q, sc); this.prints.setMatrixAt(i, mm);
        c.copy(d.ice ? this._white : this._dark).lerp(d.ice ? iceC : snowC, Math.pow(k, 0.6)); this.prints.setColorAt(i, c);
      }
      this.prints.instanceMatrix.needsUpdate = true; if (this.prints.instanceColor) this.prints.instanceColor.needsUpdate = true;
    }
    // gifts popping in / out
    for (let i = this.gifts.length - 1; i >= 0; i--) {
      const g = this.gifts[i];
      if (g.die) { g.die += dt * 2.5; const k = Math.max(0.001, 1 - g.die); g.g.scale.setScalar(k); if (g.die >= 1) { this.scene.remove(g.g); this.gifts.splice(i, 1); } }
      else if (g.t < 1) { g.t = Math.min(1, g.t + dt * 3.2); g.g.scale.setScalar(Math.max(0.001, g.t < 0.7 ? g.t / 0.7 * 1.25 : 1.25 - 0.25 * ((g.t - 0.7) / 0.3))); }
    }
    // puffs
    for (const q of this.puffs) {
      if (q.t >= 1) continue;
      q.t += dt / q.life; if (q.t >= 1) { q.s.visible = false; continue; }
      q.s.position.x += q.vx * dt; q.s.position.z += q.vz * dt; q.s.position.y += q.vy * dt; q.vy -= 2.5 * dt;
      q.s.scale.setScalar(q.r * (0.6 + q.t * 1.6)); (q.s.material as THREE.SpriteMaterial).opacity = (1 - q.t) * 0.85;
      (q.s.material as THREE.SpriteMaterial).color.copy(kidsTint);
    }
    // snowman growing / melting
    for (const p of this.smParts) {
      const want = this.smTarget >= p.at ? 1 : 0, cur = p.m.scale.x, tgt = want, k = 1 - Math.exp(-dt * (want ? 5 : 3));
      const ns = cur + (tgt - cur) * k; p.m.scale.setScalar(Math.max(0.001, ns < 0.01 && !want ? 0.001 : ns));
      p.m.visible = ns > 0.01 || want === 1;
    }
    this.smBuilt = this.smParts.filter((p) => p.m.scale.x > 0.95).length ? this.smTarget : this.smBuilt;
  }

  /** the colour factor Wobbly billboards should be multiplied with */
  spriteTint(out: THREE.Color) {
    const n = this.env.night, du = this.env.dusk;
    return out.copy(lerpC("#ffffff", "#8e9fe0", n * 0.8).lerp(C("#ffdcc0"), du * 0.3));
  }
  get envNow() { return this.env; }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((m as THREE.Mesh).geometry) (m.geometry as THREE.BufferGeometry).dispose();
      const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
    this.disposables.forEach((d) => { try { d.dispose(); } catch { /* already gone */ } });
    this.giftBoxGeo.dispose();
  }
}
