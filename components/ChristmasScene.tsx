"use client";
import { useEffect, useRef } from "react";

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

export default function ChristmasScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = performance.now(), day = daylight(), tick = 0;
    let trees: Tree[] = [], stars: { x: number; y: number; r: number; p: number }[] = [];
    let flakes: { x: number; y: number; r: number; v: number; ph: number }[] = [];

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
