// The Wobbly puppet (rig numbers from the Wobbly Pick game) plus Christmas outfits.
// Everything is drawn into a small canvas that the 3D scene uses as a billboard texture.

export const S = 20; // sprite pixels per game unit
export const PW = 280; // puppet canvas size in px
export const PH = 340;
export const FEET = PH - 26; // y of the ground line inside the canvas

const RA = Math.PI / 180;
const LEGPIV = [[-1.17, 2.9], [1.04, 2.9]];
const SHOULDER = [-1.369, 1.266];
export const ARMREST = [-26.96, 21.53];

export type Meta = Record<string, { x: number; top: number; w: number; h: number }>;
export type Rig = { imgs: Record<string, HTMLImageElement>; meta: Meta | null; ready: Promise<void> };

const BODY = ["torso", "armA", "armB", "legA", "legB"];
export const HEADS = ["head_75_-3", "head_-75_-3", "head_83_-3", "head_-83_-3", "head_0_0", "head_0_10", "head_67_-3", "head_-67_-3"];

export function loadRig(colors: string[]): Rig {
  const imgs: Record<string, HTMLImageElement> = {};
  const waits: Promise<unknown>[] = [];
  const ld = (k: string, src: string) => {
    const im = new Image();
    imgs[k] = im;
    waits.push(new Promise<void>((res) => { im.onload = () => res(); im.onerror = () => res(); }));
    im.src = src;
  };
  ld("torsoSh", "/wobbly/torsoSh.png");
  for (const c of colors) for (const k of [...BODY, ...HEADS]) ld(`${c}/${k}`, `/wobbly/${c}/${k}.png`);
  const rig: Rig = { imgs, meta: null, ready: Promise.resolve() };
  waits.push(fetch("/wobbly/parts.json").then((r) => r.json()).then((m) => { rig.meta = m; }));
  rig.ready = Promise.all(waits).then(() => undefined);
  return rig;
}

// ---------------------------------------------------------------- outfits
export type OutfitId = "santa" | "elf" | "reindeer" | "snow" | "candy" | "sweater" | "skater" | "angel";
type Hat = "santa" | "elf" | "antlers" | "beanie" | "candyhat" | "muffs" | "band" | "halo";
type Neck = "scarf" | "collar" | null;
type OutfitDef = { color: string; hat: Hat; neck: Neck; scarf?: string[]; beard?: boolean; wings?: boolean; pom?: string };

export const OUTFITS: Record<OutfitId, OutfitDef> = {
  santa: { color: "red", hat: "santa", neck: null, beard: true },
  elf: { color: "green", hat: "elf", neck: "scarf", scarf: ["#e53935", "#ffffff"] },
  reindeer: { color: "orange", hat: "antlers", neck: "scarf", scarf: ["#c62828", "#8e1b1b", "#2e7d32"] },
  snow: { color: "blue", hat: "beanie", neck: "scarf", scarf: ["#ffffff", "#e53935", "#ffffff", "#1e88e5"], pom: "#ffffff" },
  candy: { color: "pink", hat: "candyhat", neck: null },
  sweater: { color: "purple", hat: "muffs", neck: null },
  skater: { color: "teal", hat: "band", neck: "collar" },
  angel: { color: "yellow", hat: "halo", neck: null, wings: true },
};
export const OUTFIT_IDS = Object.keys(OUTFITS) as OutfitId[];

export type Look = { id: OutfitId; def: OutfitDef; part: Record<string, CanvasImageSource>; droop: 1 | -1 };

type G = CanvasRenderingContext2D;
const Y = (u: number) => -u; // y-up game units -> canvas y-down

function rrect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
function disc(g: G, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
function fluff(g: G, x: number, y: number, r: number) {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#d8e2ee");
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
function star(g: G, x: number, y: number, r: number, fill: string) {
  g.fillStyle = fill; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr2 = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  g.closePath(); g.fill();
}
function flake(g: G, x: number, y: number, r: number, col: string) {
  g.strokeStyle = col; g.lineWidth = r * 0.28; g.lineCap = "round";
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.beginPath(); g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
}

/** Paint onto a copy of one sprite part; the paint stays inside the part's own outline and keeps its shading. */
function dress(rig: Rig, color: string, key: string, paint: (g: G) => void): HTMLCanvasElement {
  const d = rig.meta![key];
  const w = Math.ceil(d.w * S), h = Math.ceil(d.h * S);
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  const og = out.getContext("2d")!;
  og.drawImage(rig.imgs[`${color}/${key}`], 0, 0, w, h);
  const P = document.createElement("canvas"); P.width = w; P.height = h;
  const pg = P.getContext("2d", { willReadFrequently: true })!;
  pg.setTransform(S, 0, 0, S, -d.x * S, d.top * S);
  paint(pg);
  pg.setTransform(1, 0, 0, 1, 0, 0);
  // carry the sprite's own light/dark shading over onto the paint
  try {
    const sp = og.getImageData(0, 0, w, h).data, pi = pg.getImageData(0, 0, w, h);
    let sum = 0, n = 0;
    for (let i = 0; i < sp.length; i += 4) if (sp[i + 3] > 200) { sum += sp[i] * 0.3 + sp[i + 1] * 0.59 + sp[i + 2] * 0.11; n++; }
    const ref = n ? sum / n : 128;
    for (let i = 0; i < pi.data.length; i += 4) {
      if (!pi.data[i + 3]) continue;
      const lum = sp[i] * 0.3 + sp[i + 1] * 0.59 + sp[i + 2] * 0.11;
      const f = Math.min(1.12, Math.max(0.62, 0.78 + 0.34 * (lum / ref - 0.7)));
      pi.data[i] = Math.min(255, pi.data[i] * f); pi.data[i + 1] = Math.min(255, pi.data[i + 1] * f); pi.data[i + 2] = Math.min(255, pi.data[i + 2] * f);
    }
    pg.putImageData(pi, 0, 0);
  } catch { /* shading is optional */ }
  og.globalCompositeOperation = "source-atop";
  og.drawImage(P, 0, 0);
  og.globalCompositeOperation = "source-over";
  return out;
}

const band = (g: G, y0: number, y1: number, col: string) => { g.fillStyle = col; g.fillRect(-4, Y(y1), 8, y1 - y0); };
const stripes = (g: G, y0: number, y1: number, a: string, b: string, step = 0.42, slant = 0.6) => {
  g.save(); g.beginPath(); g.rect(-4, Y(y1), 8, y1 - y0); g.clip();
  g.fillStyle = a; g.fillRect(-4, Y(y1), 8, y1 - y0);
  g.fillStyle = b;
  for (let x = -6; x < 6; x += step * 2) { g.beginPath(); g.moveTo(x, Y(y0) + 0.2); g.lineTo(x + step, Y(y0) + 0.2); g.lineTo(x + step + slant * (y1 - y0), Y(y1) - 0.2); g.lineTo(x + slant * (y1 - y0), Y(y1) - 0.2); g.closePath(); g.fill(); }
  g.restore();
};
const hstripes = (g: G, y0: number, y1: number, a: string, b: string, step = 0.4) => {
  let on = false;
  for (let y = y0; y < y1; y += step) { g.fillStyle = on ? a : b; g.fillRect(-4, Y(Math.min(y1, y + step)), 8, Math.min(step, y1 - y) + 0.02); on = !on; }
};
const scallops = (g: G, yTop: number, col: string, r = 0.42) => { g.fillStyle = col; for (let x = -4; x <= 4; x += r * 1.7) { g.beginPath(); g.arc(x, Y(yTop), r, 0, Math.PI * 2); g.fill(); } };
const zigzag = (g: G, yBase: number, hgt: number, col: string, step = 0.7) => {
  g.fillStyle = col; g.beginPath(); g.moveTo(-4, Y(yBase));
  for (let x = -4; x < 4; x += step) { g.lineTo(x + step / 2, Y(yBase + hgt)); g.lineTo(x + step, Y(yBase)); }
  g.lineTo(4, Y(yBase - 2)); g.lineTo(-4, Y(yBase - 2)); g.closePath(); g.fill();
};

const PAINT: Record<OutfitId, { torso: (g: G) => void; arm: (g: G) => void; leg: (g: G) => void }> = {
  santa: {
    torso: (g) => {
      band(g, 1.7, 2.95, "#f6f8fb"); scallops(g, 2.95, "#f6f8fb", 0.34);
      g.fillStyle = "#f6f8fb"; g.fillRect(-0.45, Y(5.7), 0.9, 3);
      band(g, 3.25, 3.95, "#1d1d22");
      g.fillStyle = "#f6c945"; rrect(g, -0.62, Y(4.05), 1.24, 0.95, 0.12); g.fill();
      g.fillStyle = "#1d1d22"; rrect(g, -0.34, Y(3.8), 0.68, 0.5, 0.08); g.fill();
      disc(g, 0, Y(4.55), 0.16, "#1d1d22"); disc(g, 0, Y(5.1), 0.16, "#1d1d22");
    },
    arm: (g) => { band(g, 0.7, 1.85, "#f6f8fb"); scallops(g, 1.85, "#f6f8fb", 0.3); },
    leg: (g) => { band(g, -0.2, 1.35, "#222228"); band(g, 1.35, 1.65, "#f6f8fb"); },
  },
  elf: {
    torso: (g) => {
      zigzag(g, 2.3, 0.75, "#d92b2b", 0.78);
      band(g, 3.35, 3.95, "#f2c230");
      g.fillStyle = "#b98a12"; rrect(g, -0.5, Y(3.97), 1.0, 0.64, 0.1); g.fill();
      disc(g, 0, Y(4.55), 0.2, "#f2c230"); disc(g, 0, Y(5.1), 0.2, "#f2c230");
    },
    arm: (g) => { band(g, 0.7, 1.7, "#f2c230"); },
    leg: (g) => { hstripes(g, 0, 3.4, "#d92b2b", "#ffffff", 0.45); },
  },
  reindeer: {
    torso: (g) => {
      g.fillStyle = "#f3d9ad"; g.beginPath(); g.ellipse(0, Y(3.55), 1.25, 1.55, 0, 0, Math.PI * 2); g.fill();
      band(g, 2.0, 2.45, "#7a4a22");
      disc(g, -0.5, Y(4.2), 0.14, "#9b6a35"); disc(g, 0.45, Y(3.4), 0.14, "#9b6a35"); disc(g, -0.2, Y(2.9), 0.14, "#9b6a35");
    },
    arm: (g) => { band(g, 0.7, 1.55, "#6b3f1d"); },
    leg: (g) => { band(g, -0.2, 1.3, "#6b3f1d"); },
  },
  snow: {
    torso: (g) => {
      band(g, 1.7, 2.45, "#f4f8ff");
      flake(g, -0.7, Y(4.1), 0.42, "#ffffff"); flake(g, 0.75, Y(3.3), 0.4, "#ffffff"); flake(g, -0.2, Y(2.9), 0.28, "#ffffffcc");
      band(g, 4.7, 5.0, "#ffffff55");
    },
    arm: (g) => { band(g, 0.7, 1.9, "#e53935"); band(g, 1.9, 2.15, "#ffffff"); },
    leg: (g) => { band(g, -0.2, 1.3, "#e53935"); band(g, 1.3, 1.6, "#ffffff"); },
  },
  candy: {
    torso: (g) => {
      stripes(g, 1.7, 5.7, "#ffffff", "#e53935", 0.5, 0.35);
      g.fillStyle = "#e53935"; g.fillRect(-4, Y(2.55), 8, 0.4);
    },
    arm: (g) => { stripes(g, 0.6, 5.5, "#ffffff", "#e53935", 0.42, 0.5); },
    leg: (g) => { stripes(g, -0.2, 4.2, "#ffffff", "#e53935", 0.42, 0.5); },
  },
  sweater: {
    torso: (g) => {
      band(g, 1.7, 2.35, "#f4f1ea");
      hstripes(g, 2.35, 2.75, "#e53935", "#e53935");
      g.fillStyle = "#f4f1ea"; g.fillRect(-4, Y(4.1), 8, 1.25);
      for (let x = -2.6; x < 2.6; x += 0.8) { g.fillStyle = "#2e7d32"; g.beginPath(); g.moveTo(x, Y(3.0)); g.lineTo(x + 0.4, Y(3.7)); g.lineTo(x + 0.8, Y(3.0)); g.closePath(); g.fill(); }
      for (let x = -2.2; x < 2.6; x += 0.8) { g.fillStyle = "#e53935"; g.beginPath(); g.moveTo(x, Y(4.1)); g.lineTo(x + 0.4, Y(4.8)); g.lineTo(x + 0.8, Y(4.1)); g.closePath(); g.fill(); }
      flake(g, -0.6, Y(3.45), 0.28, "#ffffff"); flake(g, 0.6, Y(3.45), 0.28, "#ffffff");
    },
    arm: (g) => { band(g, 0.7, 1.55, "#f4f1ea"); hstripes(g, 1.55, 1.95, "#e53935", "#e53935"); },
    leg: (g) => { hstripes(g, -0.2, 1.7, "#2e7d32", "#f4f1ea", 0.4); },
  },
  skater: {
    torso: (g) => {
      band(g, 1.7, 3.0, "#f8fbff"); scallops(g, 3.0, "#f8fbff", 0.36);
      for (let i = 0; i < 9; i++) disc(g, -1.5 + (i * 3.0) / 8, Y(2.2 + ((i * 7) % 5) * 0.12), 0.09, "#cde8ff");
      band(g, 3.1, 3.3, "#9be0f2");
      flake(g, 0, Y(4.0), 0.42, "#ffffff");
    },
    arm: (g) => { band(g, 0.7, 1.75, "#f8fbff"); },
    leg: (g) => { band(g, -0.2, 1.4, "#f8fbff"); band(g, 1.4, 1.65, "#9be0f2"); },
  },
  angel: {
    torso: (g) => {
      g.fillStyle = "#fbfdff"; g.beginPath(); g.moveTo(-3, Y(1.7)); g.lineTo(-3, Y(4.3)); g.quadraticCurveTo(0, Y(4.9), 3, Y(4.3)); g.lineTo(3, Y(1.7)); g.closePath(); g.fill();
      g.strokeStyle = "#dfe8f5"; g.lineWidth = 0.1; for (let x = -1.2; x <= 1.3; x += 0.8) { g.beginPath(); g.moveTo(x, Y(2.0)); g.lineTo(x * 0.8, Y(4.2)); g.stroke(); }
      g.strokeStyle = "#f2c230"; g.lineWidth = 0.34; g.beginPath(); g.moveTo(-3, Y(3.4)); g.quadraticCurveTo(0, Y(3.0), 3, Y(3.4)); g.stroke();
    },
    arm: (g) => { band(g, 0.7, 1.7, "#fbfdff"); g.fillStyle = "#f2c230"; g.fillRect(-4, Y(1.85), 8, 0.22); },
    leg: () => {},
  },
};

export function makeLook(rig: Rig, id: OutfitId, seed = 0): Look {
  const def = OUTFITS[id];
  const P = PAINT[id];
  const part: Record<string, CanvasImageSource> = {
    torso: dress(rig, def.color, "torso", P.torso),
    armA: dress(rig, def.color, "armA", P.arm),
    armB: dress(rig, def.color, "armB", P.arm),
    legA: dress(rig, def.color, "legA", P.leg),
    legB: dress(rig, def.color, "legB", P.leg),
  };
  return { id, def, part, droop: seed % 2 ? 1 : -1 };
}

// ---------------------------------------------------------------- pose
export type Gift = { c1: string; c2: string };
export type Hold = { kind: "gift" | "ball" | "orn"; arm: 0 | 1; g?: Gift; col?: string } | null;
export interface Pose {
  by: number; head: string;
  leg0: number; leg1: number; lift0: number; lift1: number;
  arm0: number; arm1: number;
  lean: number; roll: number; bob: number; sy: number;
  rot: number; swing: number; flap: number;
  hold: Hold;
}
export const restPose = (): Pose => ({
  by: 0, head: "head_0_0", leg0: 0, leg1: 0, lift0: 0, lift1: 0, arm0: ARMREST[0], arm1: ARMREST[1],
  lean: 0, roll: 0, bob: 0, sy: 1, rot: 0, swing: 0, flap: 0, hold: null,
});

// ---------------------------------------------------------------- accessories
function giftBox(g: G, cx: number, cy: number, s: number, gf: Gift) {
  g.save(); g.translate(cx, cy);
  g.fillStyle = gf.c1; g.fillRect(-s / 2, -s / 2, s, s);
  g.fillStyle = "rgba(0,0,0,0.14)"; g.fillRect(-s / 2, s * 0.22, s, s * 0.28);
  g.fillStyle = gf.c2; g.fillRect(-s * 0.09, -s / 2, s * 0.18, s); g.fillRect(-s / 2, -s * 0.09, s, s * 0.18);
  g.beginPath(); g.ellipse(-s * 0.17, -s / 2 - s * 0.08, s * 0.2, s * 0.12, -0.5, 0, 7); g.ellipse(s * 0.17, -s / 2 - s * 0.08, s * 0.2, s * 0.12, 0.5, 0, 7); g.fill();
  g.restore();
}

function drawHat(g: G, look: Look, f: number, side: number, swing: number, t: number) {
  const kind = look.def.hat, dr = look.droop;
  const pomCol = look.def.pom || "#ffffff";
  g.save();
  g.translate(f * 0.12, 0);
  g.translate(0, Y(9)); g.rotate(-f * 0.08 + swing * 0.1); g.translate(0, -Y(9));
  if (kind === "santa") {
    const ax = dr * (1.9 + 0.9 * side) + swing * 1.8, ay = 12.1 - Math.abs(swing) * 0.5;
    const gr = g.createLinearGradient(-2.4, Y(9.4), 2.4, Y(12));
    gr.addColorStop(0, "#c92a2a"); gr.addColorStop(1, "#7d1212");
    g.fillStyle = gr; g.beginPath();
    g.moveTo(-2.55, Y(9.5));
    g.quadraticCurveTo(-2.1 + ax * 0.35, Y(12.0), ax, Y(ay));
    g.quadraticCurveTo(2.0 + ax * 0.35, Y(11.0), 2.55, Y(9.5));
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.ellipse(-1.0 + ax * 0.2, Y(10.7), 0.45, 1.0, 0.45, 0, 7); g.fill();
    fluff(g, ax, Y(ay - 0.15), 0.72);
    g.fillStyle = "#f4f7fb"; rrect(g, -2.9, Y(9.9), 5.8, 1.1, 0.55); g.fill();
    for (let x = -2.4; x <= 2.45; x += 0.8) fluff(g, x, Y(8.85), 0.44);
  } else if (kind === "elf") {
    const tipX = dr * (2.0 + 1.3 * side) + swing * 2.2, tipY = 12.4 - Math.abs(swing) * 0.4;
    g.fillStyle = "#2e9d4a"; g.beginPath();
    g.moveTo(-2.35, Y(9.5));
    g.bezierCurveTo(-2.1, Y(11.5), -0.3, Y(13.2), tipX, Y(tipY));
    g.bezierCurveTo(0.5, Y(12.3), 2.0, Y(11.2), 2.35, Y(9.5));
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.ellipse(-0.7, Y(10.9), 0.4, 1.1, 0.35, 0, 7); g.fill();
    g.save(); rrect(g, -2.65, Y(9.95), 5.3, 1.0, 0.5); g.clip();
    hstripes(g, 9.0, 10.0, "#d92b2b", "#ffffff", 0.5);
    g.restore();
    disc(g, tipX, Y(tipY - 0.05), 0.42, "#f6c945"); disc(g, tipX - 0.12, Y(tipY + 0.08), 0.12, "#fff3b0");
  } else if (kind === "beanie" || kind === "candyhat") {
    const dome = () => { g.beginPath(); g.ellipse(0, Y(9.2), 2.55, 2.1, 0, Math.PI, Math.PI * 2); g.closePath(); };
    g.save(); dome(); g.clip();
    if (kind === "candyhat") { g.fillStyle = "#ffffff"; g.fillRect(-3, Y(11.5), 6, 3); g.fillStyle = "#e53935"; for (let x = -4; x < 4; x += 0.9) { g.beginPath(); g.moveTo(x, Y(8.8)); g.lineTo(x + 0.45, Y(8.8)); g.lineTo(x + 1.55, Y(11.5)); g.lineTo(x + 1.1, Y(11.5)); g.closePath(); g.fill(); } }
    else { g.fillStyle = "#f4f8ff"; g.fillRect(-3, Y(11.5), 6, 3); g.fillStyle = "#1e88e5"; g.fillRect(-3, Y(10.4), 6, 0.55); g.fillStyle = "#e53935"; g.fillRect(-3, Y(9.9), 6, 0.3); }
    g.fillStyle = "rgba(255,255,255,0.2)"; g.beginPath(); g.ellipse(-0.9, Y(10.5), 0.5, 0.8, 0.5, 0, 7); g.fill();
    g.restore();
    g.fillStyle = kind === "candyhat" ? "#e53935" : "#1e88e5"; rrect(g, -2.7, Y(9.45), 5.4, 0.95, 0.4); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.28)"; g.lineWidth = 0.07; for (let x = -2.4; x < 2.5; x += 0.4) { g.beginPath(); g.moveTo(x, Y(8.6)); g.lineTo(x, Y(9.4)); g.stroke(); }
    fluff(g, swing * 0.7, Y(11.45 + Math.abs(swing) * 0.1), 0.78);
    if (pomCol !== "#ffffff") disc(g, swing * 0.7, Y(11.45), 0.78, pomCol);
  } else if (kind === "antlers") {
    const stem = (sx: number, shade: string) => {
      g.strokeStyle = shade; g.lineCap = "round"; g.lineJoin = "round";
      const sw = swing * 0.3;
      g.lineWidth = 0.46; g.beginPath(); g.moveTo(sx * 0.95, Y(9.7)); g.quadraticCurveTo(sx * 1.6 + sw, Y(10.8), sx * 1.85 + sw, Y(12.3)); g.stroke();
      g.lineWidth = 0.36; g.beginPath(); g.moveTo(sx * 1.4 + sw * 0.5, Y(10.5)); g.lineTo(sx * 2.6 + sw, Y(11.1)); g.stroke();
      g.beginPath(); g.moveTo(sx * 1.7 + sw * 0.8, Y(11.6)); g.lineTo(sx * 0.9 + sw, Y(12.6)); g.stroke();
      g.lineWidth = 0.3; g.beginPath(); g.moveTo(sx * 1.85 + sw, Y(12.3)); g.lineTo(sx * 2.3 + sw, Y(13.0)); g.stroke();
    };
    if (side < 0.7) stem(-1, "#7a4a22");
    if (side < 0.7) stem(1, "#8b5a2b"); else stem(1, "#8b5a2b");
    g.fillStyle = "#c62828"; g.beginPath(); g.arc(0, Y(0), 0, 0, 1); // (no-op keeps state tidy)
  } else if (kind === "muffs") {
    g.strokeStyle = "#e9ecf2"; g.lineWidth = 0.4; g.lineCap = "round";
    if (side < 0.6) {
      g.beginPath(); g.moveTo(-2.7, Y(7.9)); g.bezierCurveTo(-2.7, Y(10.6), 2.7, Y(10.6), 2.7, Y(7.9)); g.stroke();
      fluff(g, -2.75, Y(7.8), 1.0); fluff(g, 2.75, Y(7.8), 1.0);
    } else {
      g.beginPath(); g.moveTo(0, Y(7.8)); g.bezierCurveTo(-f * 0.2, Y(10.9), -f * 1.7, Y(10.9), -f * 2.3, Y(8.6)); g.stroke();
      fluff(g, -f * 0.25, Y(7.7), 1.12);
    }
  } else if (kind === "band") {
    g.strokeStyle = "#f4f8ff"; g.lineWidth = 0.95; g.lineCap = "butt";
    g.beginPath(); g.moveTo(-2.5, Y(8.1)); g.bezierCurveTo(-2.1, Y(9.1), 2.1, Y(9.1), 2.5, Y(8.1)); g.stroke();
    g.strokeStyle = "#7fd3e6"; g.lineWidth = 0.2; g.beginPath(); g.moveTo(-2.45, Y(8.3)); g.bezierCurveTo(-2.0, Y(9.3), 2.0, Y(9.3), 2.45, Y(8.3)); g.stroke();
    flake(g, f * 0.5, Y(8.75), 0.3, "#7fd3e6");
    fluff(g, side > 0.6 ? -f * 0.2 : -2.55, Y(8.0), 0.62);
    if (side < 0.6) fluff(g, 2.55, Y(8.0), 0.62);
  } else if (kind === "halo") {
    const bob = Math.sin(t * 3) * 0.12;
    g.shadowColor = "#ffe27a"; g.shadowBlur = 14;
    g.strokeStyle = "#ffd84d"; g.lineWidth = 0.32; g.beginPath(); g.ellipse(0, Y(11.5 + bob), 1.9, 0.5, 0, 0, Math.PI * 2); g.stroke();
    g.shadowBlur = 0;
    star(g, 2.1, Y(12.1 + bob), 0.26 + 0.08 * Math.sin(t * 6), "#fff6c2");
  }
  g.restore();
}

function drawBeard(g: G, f: number, side: number) {
  // a fluffy white beard hanging from the chin
  g.save();
  const cx = f * 0.95 * side, w = 1.95 + (1 - side) * 0.75;
  g.fillStyle = "#f6f8fb";
  g.beginPath();
  g.moveTo(cx - w, Y(6.7));
  g.bezierCurveTo(cx - w * 1.15, Y(5.4), cx - w * 0.5, Y(4.4), cx, Y(4.2));
  g.bezierCurveTo(cx + w * 0.5, Y(4.4), cx + w * 1.15, Y(5.4), cx + w, Y(6.7));
  g.bezierCurveTo(cx + w * 0.4, Y(6.3), cx - w * 0.4, Y(6.3), cx - w, Y(6.7));
  g.closePath(); g.fill();
  for (const [bx, by2, r] of [[-0.9, 5.4, 0.55], [0.9, 5.4, 0.55], [0, 4.7, 0.6], [-1.5, 6.1, 0.5], [1.5, 6.1, 0.5]] as number[][]) fluff(g, cx + bx * (w / 1.95), Y(by2), r);
  // moustache
  g.fillStyle = "#ffffff";
  g.beginPath(); g.ellipse(cx - 0.75, Y(6.55), 0.85, 0.4, 0.25, 0, 7); g.ellipse(cx + 0.75, Y(6.55), 0.85, 0.4, -0.25, 0, 7); g.fill();
  g.restore();
}

function drawNeck(g: G, look: Look, f: number, side: number, swing: number, t: number) {
  const neck = look.def.neck;
  if (!neck) return;
  if (neck === "collar") {
    g.fillStyle = "#f4f8ff";
    for (let a = 0; a < 12; a++) { const an = (a / 12) * Math.PI * 2; fluff(g, Math.cos(an) * 2.15, Y(4.85 + Math.sin(an) * 0.55), 0.62); }
    return;
  }
  const cols = look.def.scarf!;
  // wrapped band around the neck
  g.save();
  g.beginPath(); g.ellipse(0, Y(4.95), 2.3, 0.95, 0, 0, Math.PI * 2); g.clip();
  const w = 0.55;
  for (let i = -8; i < 12; i++) { g.fillStyle = cols[((i % cols.length) + cols.length) % cols.length]; g.fillRect(i * w - 3, Y(6), w + 0.02, 2.4); }
  g.restore();
  g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 0.08; g.beginPath(); g.ellipse(0, Y(4.95), 2.3, 0.95, 0, 0.1, Math.PI - 0.1); g.stroke();
  // the tail
  g.save();
  const tx = f === 0 ? 1.0 : -f * (0.9 + 0.6 * side), ty = 4.55;
  g.translate(tx, Y(ty)); g.rotate(swing * 0.5 + 0.12 * Math.sin(t * 4));
  const tw = 1.0, tl = 2.9;
  g.save(); rrect(g, -tw / 2, 0, tw, tl, 0.18); g.clip();
  for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(-1, i * 0.45, 2, 0.46); }
  g.restore();
  g.strokeStyle = cols[0]; g.lineWidth = 0.1; for (let x = -0.4; x <= 0.45; x += 0.2) { g.beginPath(); g.moveTo(x, tl); g.lineTo(x, tl + 0.36); g.stroke(); }
  g.restore();
}

function drawWings(g: G, f: number, side: number, t: number, flap: number) {
  const beat = 0.92 + 0.08 * Math.sin(t * 5) + flap * 0.25;
  const wing = (sx: number) => {
    g.save(); g.translate(sx * 1.2, Y(4.9)); g.scale(sx * beat * (1 - side * 0.4), 1);
    const gr = g.createLinearGradient(0, Y(0), 5, Y(3));
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#dbe6f7");
    g.fillStyle = gr; g.strokeStyle = "#aebfdc"; g.lineWidth = 0.1; g.lineJoin = "round";
    g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(2.2, Y(1.6), 5.3, Y(2.4));
    g.quadraticCurveTo(5.0, Y(1.0), 4.3, Y(0.3));
    g.quadraticCurveTo(4.4, Y(-0.4), 3.5, Y(-0.8));
    g.quadraticCurveTo(3.4, Y(-1.5), 2.5, Y(-1.8));
    g.quadraticCurveTo(2.1, Y(-2.4), 1.2, Y(-2.3));
    g.quadraticCurveTo(0.6, Y(-1.6), 0, Y(-1.2));
    g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0.6, Y(-0.1)); g.quadraticCurveTo(2.6, Y(0.5), 4.3, Y(0.3)); g.stroke();
    g.restore();
  };
  wing(-1); wing(1);
}

// ---------------------------------------------------------------- the puppet
export function drawPuppet(ctx: G, rig: Rig, look: Look, p: Pose, t: number) {
  const m = rig.meta; if (!m) return;
  const color = look.def.color;
  ctx.clearRect(0, 0, PW, PH);
  const n = Math.cos(p.by * RA);
  const side = Math.min(1, Math.abs(p.by) / 41);
  const f = Math.abs(p.by) > 14 ? (p.by > 0 ? 1 : -1) : 0;
  const front = Math.abs(p.by) > 22 ? (p.by > 0 ? 0 : 1) : -1;

  const part = (k: string) => {
    const im: CanvasImageSource | undefined = k === "torsoSh" ? rig.imgs.torsoSh : (look.part[k] || rig.imgs[`${color}/${k}`]);
    const d = m[k];
    if (!im || !d) return;
    if (im instanceof HTMLImageElement && !im.naturalWidth) return;
    ctx.drawImage(im, d.x * S, -d.top * S, d.w * S, d.h * S);
  };
  const arm = (i: number, ang: number) => {
    const k = i ? "armB" : "armA";
    const im = look.part[k], d = m[k];
    if (!im || !d) return;
    ctx.save();
    ctx.translate(SHOULDER[i] * n * S, -4.7 * S);
    ctx.rotate(-ang * RA);
    ctx.drawImage(im, (d.x - SHOULDER[i]) * S, (4.7 - d.top) * S, d.w * S, d.h * S);
    ctx.restore();
  };
  const acc = (fn: () => void) => { ctx.save(); ctx.scale(S, S); fn(); ctx.restore(); };

  ctx.save();
  ctx.translate(PW / 2, FEET);
  if (p.rot) ctx.rotate(p.rot);
  ctx.scale(1 / Math.sqrt(p.sy), p.sy);
  ctx.translate(0, -p.bob * S);

  if (look.def.wings) acc(() => drawWings(ctx, f, side, t, p.flap));

  [p.leg0, p.leg1].forEach((ang, i) => {
    const B = LEGPIV[i][0] * S, hh = -LEGPIV[i][1] * S;
    ctx.save();
    ctx.translate(B * (n - 1), -(i ? p.lift1 : p.lift0) * S);
    ctx.translate(B, hh); ctx.rotate(ang * RA); ctx.translate(-B, -hh);
    part(i ? "legB" : "legA");
    ctx.restore();
  });

  ctx.save();
  ctx.translate(0, -2.3 * S); ctx.rotate(p.lean); ctx.translate(0, 2.3 * S);
  if (front !== 0) arm(0, p.arm0);
  if (front !== 1) arm(1, p.arm1);
  part("torsoSh");
  part("torso");
  acc(() => drawNeck(ctx, look, f, side, p.swing, t));
  ctx.save();
  ctx.translate(0, -5.9 * S); ctx.rotate(p.roll); ctx.translate(0, 5.9 * S);
  part(p.head);
  acc(() => {
    if (look.def.beard) drawBeard(ctx, f, side);
    if (look.def.hat === "antlers") {
      // little red nose on the front of the face
      const nx = f === 0 ? 0 : f * (2.2 + 0.3 * side);
      ctx.fillStyle = "#ff2d2d"; ctx.beginPath(); ctx.arc(nx, Y(6.35), 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.beginPath(); ctx.arc(nx - 0.15, Y(6.52), 0.15, 0, 7); ctx.fill();
    }
    drawHat(ctx, look, f, side, p.swing, t);
  });
  ctx.restore();
  if (front === 0) arm(0, p.arm0);
  if (front === 1) arm(1, p.arm1);

  // what's in their hands
  if (p.hold) {
    const h = p.hold, i = h.arm, ang = (i ? p.arm1 : p.arm0) * RA;
    acc(() => {
      if (h.kind === "gift") {
        const cx = f * 3.2 * side, cy = 3.6 - (1 - side) * 0.9;
        giftBox(ctx, cx, Y(cy), 3.2, h.g!);
      } else {
        const L = 3.6;
        const hx = SHOULDER[i] * n + L * Math.sin(ang), hy = 4.7 - L * Math.cos(ang);
        disc(ctx, hx, Y(hy), h.kind === "ball" ? 0.78 : 0.62, h.kind === "ball" ? "#ffffff" : h.col || "#e53935");
        if (h.kind === "ball") { ctx.strokeStyle = "rgba(150,175,215,0.7)"; ctx.lineWidth = 0.09; ctx.beginPath(); ctx.arc(hx, Y(hy), 0.78, 0.4, 2.6); ctx.stroke(); }
        else { ctx.fillStyle = "rgba(255,255,255,0.65)"; ctx.beginPath(); ctx.arc(hx - 0.2, Y(hy) - 0.2, 0.18, 0, 7); ctx.fill(); }
      }
    });
  }
  ctx.restore();
  ctx.restore();
}
