"use client";
import { useEffect, useRef } from "react";
import { ARMREST, COLORS, drawRig, loadRig } from "@/lib/wobblyRig";

// Night/day follows the real local clock: dark from ~6:30pm to ~6am, with dawn and dusk blending in between.
function daylight(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (h - a) / (b - a)));
  if (h < 12) return ramp(5.5, 7.5);
  return 1 - ramp(17, 19);
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c: number[], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

type Tree = { x: number; h: number; w: number; lights: { x: number; y: number; c: string; p: number }[] };
const LIGHTS = ["#ff4d4d", "#ffd23f", "#4dd2ff", "#7dff7d", "#ff7ae0"];

type Gift = { c1: string; c2: string };
const GIFTS: Gift[] = [{ c1: "#e53935", c2: "#ffd54f" }, { c1: "#2e7d32", c2: "#fff176" }, { c1: "#1e88e5", c2: "#ffffff" }, { c1: "#8e24aa", c2: "#ffd54f" }, { c1: "#fb8c00", c2: "#ffffff" }];
type Kid = {
  color: string; x: number; y: number; dir: 1 | -1; u: number; sp: number;
  mode: "carry" | "place" | "hop" | "throw" | "idle"; t: number; tx: number; gift: Gift | null;
  z: number; vz: number; hops: number; thrown: boolean; phase: number;
};
type Ball = { x: number; y: number; sx: number; sy: number; tx: number; ty: number; t: number; to: Kid };
type Puff = { x: number; y: number; t: number };
type Placed = { x: number; y: number; g: Gift; s: number };

const drawGift = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, g: Gift) => {
  ctx.fillStyle = g.c1; ctx.fillRect(x - s / 2, y - s, s, s);
  ctx.fillStyle = g.c2; ctx.fillRect(x - s * 0.08, y - s, s * 0.16, s); ctx.fillRect(x - s / 2, y - s * 0.58, s, s * 0.16);
  ctx.beginPath(); ctx.ellipse(x - s * 0.17, y - s - s * 0.1, s * 0.2, s * 0.12, -0.5, 0, 7); ctx.ellipse(x + s * 0.17, y - s - s * 0.1, s * 0.2, s * 0.12, 0.5, 0, 7); ctx.fill();
};

export default function ChristmasScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = performance.now(), day = daylight(), tick = 0;
    let trees: Tree[] = [], stars: { x: number; y: number; r: number; p: number }[] = [];
    let flakes: { x: number; y: number; r: number; v: number; ph: number }[] = [];
    const rig = loadRig();
    let kids: Kid[] = [], balls: Ball[] = [], puffs: Puff[] = [], placed: Placed[] = [];
    const newGift = () => GIFTS[Math.floor(Math.random() * GIFTS.length)];
    const pickTree = (me?: Kid) => {
      let x = w / 2;
      for (let i = 0; i < 12; i++) {
        x = trees.length ? trees[Math.floor(Math.random() * trees.length)].x + (Math.random() - 0.5) * 90 : w / 2;
        x = Math.min(w - 30, Math.max(30, x));
        if (!kids.some((o) => o !== me && Math.abs(o.tx - x) < 85)) break; // try not to crowd someone else's spot
      }
      return x;
    };

    const build = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * d; cv.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const n = Math.max(4, Math.round(w / 170));
      trees = Array.from({ length: n }, (_, i) => {
        const th = h * (0.22 + Math.random() * 0.2), tw = th * 0.55;
        const lights: Tree["lights"] = [];
        const count = Math.round(th / 11);
        for (let k = 0; k < count; k++) {
          const f = (k + 1) / (count + 1);
          const y = -th * f, half = (tw / 2) * (1 - f) * 0.9;
          lights.push({ x: (Math.random() * 2 - 1) * half, y, c: LIGHTS[Math.floor(Math.random() * LIGHTS.length)], p: Math.random() * 6.28 });
        }
        return { x: ((i + 0.3 + Math.random() * 0.4) / n) * w, h: th, w: tw, lights };
      });
      stars = Array.from({ length: Math.round(w / 9) }, () => ({ x: Math.random() * w, y: Math.random() * h * 0.6, r: 0.5 + Math.random() * 1.3, p: Math.random() * 6.28 }));
      const nk = w < 600 ? 3 : w < 1000 ? 4 : 5;
      const cols = [...COLORS].sort(() => Math.random() - 0.5);
      kids = Array.from({ length: nk }, (_, i) => ({
        color: cols[i], x: Math.random() * w, y: h * (0.945 + (i % 3) * 0.013), dir: 1, u: 7.2 + (i % 3) * 0.5, sp: 0.8 + Math.random() * 0.4,
        mode: "carry", t: 0, tx: pickTree(), gift: newGift(), z: 0, vz: 0, hops: 0, thrown: false, phase: Math.random() * 6,
      }));
      balls = []; puffs = []; placed = [];
      flakes = Array.from({ length: w < 600 ? 70 : 130 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, v: 25 + Math.random() * 45, ph: Math.random() * 6.28 }));
    };
    build();
    window.addEventListener("resize", build);

    const tree = (t: Tree, base: number, time: number) => {
      const night = 1 - day;
      ctx.save();
      ctx.translate(t.x, base);
      // trunk
      ctx.fillStyle = rgb(mix([90, 60, 40], [50, 34, 24], night));
      ctx.fillRect(-t.w * 0.06, -t.h * 0.06, t.w * 0.12, t.h * 0.08);
      // three stacked boughs
      const green = mix([30, 120, 70], [10, 50, 38], night);
      const snow = mix([255, 255, 255], [190, 205, 235], night);
      for (let i = 0; i < 3; i++) {
        const top = -t.h * (1 - i * 0.26), bot = -t.h * (0.06 + (2 - i) * 0.2 + (i === 2 ? 0 : 0.02)) + 0;
        const half = (t.w / 2) * (0.55 + i * 0.25);
        ctx.fillStyle = rgb(green);
        ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(half, bot); ctx.lineTo(-half, bot); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgb(snow, 0.95);
        ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(half * 0.42, top + (bot - top) * 0.42); ctx.quadraticCurveTo(0, top + (bot - top) * 0.34, -half * 0.42, top + (bot - top) * 0.42); ctx.closePath(); ctx.fill();
      }
      // lights: faint in daylight, glowing at night
      for (const l of t.lights) {
        const tw = reduce ? 1 : 0.55 + 0.45 * Math.sin(time * 2.2 + l.p);
        const a = (0.35 + 0.65 * night) * tw;
        ctx.fillStyle = l.c;
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(l.x, l.y, 2.4, 0, 6.28); ctx.fill();
        if (night > 0.3) { ctx.globalAlpha = a * 0.25 * night; ctx.beginPath(); ctx.arc(l.x, l.y, 7, 0, 6.28); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      // star on top
      ctx.fillStyle = "#ffd84d"; ctx.shadowColor = "#ffd84d"; ctx.shadowBlur = 10 * night;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 9, a = -Math.PI / 2 + (k * Math.PI) / 5; ctx.lineTo(Math.cos(a) * r, -t.h + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    const GR = 1800;
    const stepKid = (k: Kid, dt: number) => {
      k.t += dt; k.phase += dt * 13 * k.sp;
      if (k.mode === "carry") {
        const dx = k.tx - k.x;
        k.dir = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) < 4) { k.mode = "place"; k.t = 0; }
        else k.x += k.dir * 62 * k.sp * dt;
      } else if (k.mode === "place") {
        if (k.t > 0.5 && k.gift) { placed.push({ x: k.x + k.dir * 22, y: k.y + 2, g: k.gift, s: 13 + Math.random() * 5 }); if (placed.length > 14) placed.shift(); k.gift = null; }
        if (k.t > 1.0) {
          const others = kids.filter((o) => o !== k && Math.abs(o.x - k.x) > 90);
          if (others.length && Math.random() < 0.55) { k.mode = "throw"; k.t = 0; k.thrown = false; }
          else { k.mode = "hop"; k.hops = 2 + Math.floor(Math.random() * 3); k.vz = 460; k.t = 0; }
        }
      } else if (k.mode === "hop") {
        k.vz -= GR * dt; k.z += k.vz * dt;
        if (k.z <= 0) { k.z = 0; if (--k.hops <= 0) { k.mode = "idle"; k.t = 0; } else k.vz = 420 + Math.random() * 90; }
      } else if (k.mode === "throw") {
        const tg = kids.filter((o) => o !== k).sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x))[0];
        if (tg) k.dir = tg.x >= k.x ? 1 : -1;
        if (!k.thrown && k.t > 0.34 && tg) {
          k.thrown = true;
          balls.push({ x: k.x, y: k.y - 5.5 * k.u, sx: k.x, sy: k.y - 5.5 * k.u, tx: tg.x, ty: tg.y - 4 * tg.u, t: 0, to: tg });
        }
        if (k.t > 0.8) { k.mode = "idle"; k.t = 0; }
      } else if (k.mode === "idle") {
        if (k.t > 0.6) { k.mode = "carry"; k.gift = newGift(); k.tx = pickTree(k); k.t = 0; }
      }
    };
    const poseKid = (k: Kid) => {
      const d = k.dir;
      let leg0 = 0, leg1 = 0, arm0 = ARMREST[0], arm1 = ARMREST[1], lean = 0, roll = 0, bob = 0, sy = 1, head = `head_${d * 75}_-3`;
      const sw = Math.sin(k.phase);
      if (k.mode === "carry") {
        leg0 = 24 * sw; leg1 = -24 * sw;
        arm0 = ARMREST[0] + d * 68; arm1 = ARMREST[1] + d * 68;
        lean = d * 0.06 + 0.03 * Math.cos(k.phase); bob = Math.abs(sw) * 0.35; roll = 0.04 * Math.sin(k.phase + 1);
      } else if (k.mode === "place") {
        const c = Math.sin(Math.min(1, k.t / 0.5) * Math.PI);
        bob = -0.7 * c; sy = 1 - 0.14 * c; lean = d * 0.35 * c;
        const a = k.gift ? 68 : 68 - 70 * Math.min(1, (k.t - 0.5) / 0.4);
        arm0 = ARMREST[0] + d * a; arm1 = ARMREST[1] + d * a;
      } else if (k.mode === "hop") {
        leg0 = d * -14; leg1 = d * 14; sy = 1.06;
        arm0 = ARMREST[0] + d * 150; arm1 = ARMREST[1] + d * 150; head = `head_${d * 83}_-3`; roll = 0.1 * Math.sin(k.t * 14);
      } else if (k.mode === "throw") {
        const q = k.t / 0.34;
        const swing = q < 1 ? -70 * Math.min(1, q) : -70 + 230 * Math.min(1, (k.t - 0.34) / 0.16);
        const idx = d > 0 ? 0 : 1; // the arm nearest the camera
        const a = ARMREST[idx] + d * swing;
        if (idx === 0) arm0 = a; else arm1 = a;
        lean = d * (q < 1 ? -0.3 * q : 0.25); bob = q < 1 ? -0.3 * q : 0; head = `head_${d * 83}_-3`;
      } else {
        sy = 1 + 0.02 * Math.sin(k.phase * 0.2); head = Math.sin(k.t * 3) > 0 ? head : `head_${d * 83}_-3`;
      }
      return { color: k.color, x: k.x, y: k.y - k.z, u: k.u, by: d * 41, leg0, leg1, arm0, arm1, lean, roll, bob, sy, head, shadow: "rgba(40,60,110,0.25)" };
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const time = now / 1000;
      tick += dt;
      if (tick > 20) { tick = 0; day = daylight(); }
      const night = 1 - day;
      // sky
      const dusk = Math.sin(Math.PI * day) ** 2 * (day > 0 && day < 1 ? 1 : 0); // warm band while it's changing
      const top = mix([6, 12, 38], [110, 180, 235], day);
      const bot = mix(mix([28, 42, 92], [225, 242, 255], day), [255, 150, 90], dusk * 0.55);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bot));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // stars
      if (night > 0.05) for (const s of stars) {
        ctx.globalAlpha = night * (0.45 + 0.55 * (reduce ? 1 : Math.sin(time * 1.6 + s.p) * 0.5 + 0.5));
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // sun by day, moon by night, riding an arc with the clock
      const hr = new Date().getHours() + new Date().getMinutes() / 60;
      const arcP = ((hr - 6 + 24) % 24) / 12; // 0..1 over the daytime 6am-6pm, 1..2 over the night
      const p = arcP % 1;
      const bx = w * (0.1 + 0.8 * p), by = h * 0.55 - Math.sin(Math.PI * p) * h * 0.4;
      if (arcP < 1) {
        ctx.fillStyle = "rgba(255,236,150,0.95)"; ctx.shadowColor = "#ffe9a0"; ctx.shadowBlur = 40;
        ctx.beginPath(); ctx.arc(bx, by, 28, 0, 6.28); ctx.fill(); ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = "#f4f1df"; ctx.shadowColor = "#cfd8ff"; ctx.shadowBlur = 30;
        ctx.beginPath(); ctx.arc(bx, by, 24, 0, 6.28); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = rgb(mix([6, 12, 38], [28, 42, 92], 0.5));
        ctx.beginPath(); ctx.arc(bx + 10, by - 6, 21, 0, 6.28); ctx.fill();
      }
      // far hills, trees, near hills
      const hill = (y: number, amp: number, col: number[], f: number, off: number) => {
        ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y + Math.sin(x / f + off) * amp);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      };
      hill(h * 0.84, 14, mix([225, 235, 248], [70, 85, 140], night), 140, 1);
      for (const t of trees) tree(t, h * 0.9 + (t.x % 7), time);
      hill(h * 0.93, 10, mix([248, 251, 255], [105, 122, 175], night), 110, 3);
      // presents already delivered, then the Wobblys (they get a little dimmer at night)
      for (const g of placed) drawGift(ctx, g.x, g.y, g.s, g.g);
      const m = rig.meta();
      for (const k of kids) stepKid(k, dt);
      if (m) {
        ctx.save();
        if (night > 0.05) { try { ctx.filter = `brightness(${(1 - 0.35 * night).toFixed(2)})`; } catch {} }
        for (const k of [...kids].sort((a, b) => a.y - b.y)) {
          const po = poseKid(k);
          // shadow stays on the ground while they hop
          if (k.z > 0) { ctx.fillStyle = po.shadow!; ctx.beginPath(); ctx.ellipse(k.x, k.y + 1, 3.2 * k.u * (1 - k.z / 400), 5, 0, 0, 7); ctx.fill(); }
          drawRig(ctx, rig.imgs, m, po, k.z === 0);
          if (k.gift && (k.mode === "carry" || k.mode === "place")) {
            const lift = k.mode === "place" ? Math.sin(Math.min(1, k.t / 0.5) * Math.PI) * 0.6 : Math.abs(Math.sin(k.phase)) * 0.35;
            drawGift(ctx, k.x + k.dir * 3.3 * k.u, k.y - (3.1 - lift * 0.6) * k.u + (k.mode === "place" ? 1.4 * lift * k.u : 0), 2.6 * k.u, k.gift);
          }
        }
        ctx.restore();
      }
      // snowballs
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]; b.t += dt / 0.55;
        const u = Math.min(1, b.t);
        b.x = b.sx + (b.tx - b.sx) * u; b.y = b.sy + (b.ty - b.sy) * u - Math.sin(Math.PI * u) * 55;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(b.x, b.y, 4.5, 0, 7); ctx.fill();
        if (b.t >= 1) { puffs.push({ x: b.x, y: b.y, t: 0 }); if (b.to.mode === "idle") { b.to.mode = "hop"; b.to.hops = 1; b.to.vz = 380; } balls.splice(i, 1); }
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const pf = puffs[i]; pf.t += dt / 0.45;
        if (pf.t >= 1) { puffs.splice(i, 1); continue; }
        ctx.globalAlpha = 1 - pf.t; ctx.fillStyle = "#fff";
        for (let a = 0; a < 6; a++) { const an = a * 1.05; ctx.beginPath(); ctx.arc(pf.x + Math.cos(an) * pf.t * 20, pf.y + Math.sin(an) * pf.t * 16, 3.5 * (1 - pf.t * 0.5), 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      // snow
      ctx.fillStyle = "#fff";
      for (const f of flakes) {
        if (!reduce) { f.y += f.v * dt; f.x += Math.sin(time * 0.9 + f.ph) * 12 * dt; }
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        ctx.globalAlpha = 0.55 + f.r / 8;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", build); };
  }, []);
  return <canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100vw", height: "100dvh", zIndex: -1, pointerEvents: "none" }} aria-hidden />;
}
