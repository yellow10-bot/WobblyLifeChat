"use client";
import { useEffect, useRef } from "react";

type W = {
  x: number; y: number; vx: number; vy: number; dir: 1 | -1;
  n: number; mode: "walk" | "fall"; t: number; color: string; scale: number;
};

const COLORS = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"];
const PARTS = ["torso", "armA", "armB", "legA", "legB", "head_0_0", "head_75_-3", "head_-75_-3"];
const PPU = 16; // sprite pixels per game unit (sprites are pre-scaled to this)
type Meta = Record<string, { x: number; top: number; w: number; h: number }>;
const GAP = 120;
const THICK = 12;
const RISE = 28; // px/s the platforms climb

// Platform n: even n spans the left 78% (open on the right), odd n spans the right 78% (open on the left).
function span(n: number, w: number) {
  return n % 2 === 0 ? { a: -10, b: w * 0.78 } : { a: w * 0.22, b: w + 10 };
}

export default function WobblyScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now(), scroll = 0;
    const py = (n: number) => n * GAP - scroll;
    let ws: W[] = [];

    const place = (o: W, n: number) => {
      const s = span(n, w);
      o.n = n; o.mode = "walk"; o.vx = o.vy = 0;
      o.dir = n % 2 === 0 ? 1 : -1;
      o.x = o.dir === 1 ? s.a + 40 + Math.random() * 120 : s.b - 40 - Math.random() * 120;
      o.y = py(n);
    };
    const lowN = () => Math.floor((scroll + h * 0.65) / GAP);

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      const cnt = w < 600 ? 5 : 8;
      const rows = Math.ceil(h / GAP);
      ws = Array.from({ length: cnt }, (_, i) => {
        const o: W = { x: 0, y: 0, vx: 0, vy: 0, dir: 1, n: 0, mode: "walk", t: Math.random() * 6, color: COLORS[i % COLORS.length], scale: 0.9 + Math.random() * 0.25 };
        const n = Math.floor(scroll / GAP) + 1 + Math.floor(Math.random() * rows);
        place(o, n);
        o.dir = Math.random() < 0.5 ? 1 : -1;
        const s = span(n, w);
        o.x = s.a + 40 + Math.random() * (s.b - s.a - 80);
        return o;
      });
    };

    const imgs: Record<string, HTMLImageElement> = {};
    let meta: Meta | null = null;
    let ready = false;
    (async () => {
      meta = await fetch("/wobbly/parts.json").then((r) => r.json());
      await Promise.all(COLORS.flatMap((c) => PARTS.map((k) => new Promise<void>((res) => {
        const im = new Image();
        im.onload = () => res(); im.onerror = () => res();
        im.src = `/wobbly/${c}/${k}.png`; imgs[c + "/" + k] = im;
      }))));
      ready = true;
    })();

    const drawWobbly = (o: W) => {
      if (!ready || !meta) return;
      const m = meta;
      const part = (k: string, rot = 0, pivot: "top" | "none" = "none") => {
        const im = imgs[o.color + "/" + k]; const d = m[k];
        if (!im || !im.complete || !im.naturalWidth) return;
        const x = d.x * PPU, y = -d.top * PPU, w = d.w * PPU, h = d.h * PPU;
        ctx.save();
        if (pivot === "top") { ctx.translate(x + w / 2, y); ctx.rotate(rot); ctx.drawImage(im, -w / 2, 0, w, h); }
        else ctx.drawImage(im, x, y, w, h);
        ctx.restore();
      };
      const falling = o.mode === "fall";
      const ph = o.t * 8; // walk cycle phase
      const step = Math.sin(ph);
      const bob = falling ? 0 : Math.abs(Math.cos(ph)) * 0.3 * PPU;
      const px = (o.scale * 9) / PPU;
      ctx.save();
      ctx.translate(o.x, o.y);
      if (!falling) {
        ctx.fillStyle = "rgba(90,50,10,0.22)";
        ctx.beginPath(); ctx.ellipse(0, 1, 18 * o.scale, 5, 0, 0, 7); ctx.fill();
      }
      ctx.scale(px, px);
      if (falling) {
        const fl = Math.sin(o.t * 22) * 0.15;
        part("legA", 0.25 + fl, "top");
        part("legB", -0.25 - fl, "top");
        part("torso");
        part("armA", 2.3 + fl, "top");
        part("armB", -2.3 - fl, "top");
        part("head_0_0");
      } else {
        // waddle: rock side to side over the feet; feet shuffle and lift instead of scissoring
        ctx.rotate(Math.cos(ph) * 0.07);
        const drawLeg = (k: string, v: number) => {
          const im = imgs[o.color + "/" + k]; const d = m[k];
          if (!im || !im.naturalWidth) return;
          ctx.drawImage(im, d.x * PPU + o.dir * v * 0.35 * PPU, -d.top * PPU - Math.max(0, v) * 0.6 * PPU, d.w * PPU, d.h * PPU);
        };
        drawLeg("legA", step); drawLeg("legB", -step);
        ctx.translate(0, -bob);
        part("torso");
        part("armA", 0.35 - step * 0.12, "top");
        part("armB", -0.35 - step * 0.12, "top");
        part(o.dir === 1 ? "head_75_-3" : "head_-75_-3");
      }
      ctx.restore();
    };

    const drawBg = () => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff3dc"); g.addColorStop(0.5, "#fde6c8"); g.addColorStop(1, "#f6d3ab");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let n = Math.floor(scroll / GAP) - 1; py(n) < h + GAP; n++) {
        const s = span(n, w), y = py(n);
        const pg = ctx.createLinearGradient(0, y, 0, y + THICK + 8);
        pg.addColorStop(0, "#8b95c0"); pg.addColorStop(1, "#4b5589");
        ctx.shadowColor = "rgba(90,50,10,0.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.roundRect(s.a, y, s.b - s.a, THICK + 6, 7); ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(s.a, y, s.b - s.a, 2);
      }
    };

    const step = (dt: number) => {
      scroll += RISE * dt;
      for (const o of ws) {
        o.t += dt;
        if (o.mode === "walk") {
          o.y = py(o.n); // ride the platform up
          o.x += o.dir * 62 * dt;
          const s = span(o.n, w);
          if (o.dir === 1 && o.n % 2 === 0 && o.x > s.b) { o.mode = "fall"; o.vx = 40; o.vy = 0; }
          else if (o.dir === -1 && o.n % 2 === 1 && o.x < s.a) { o.mode = "fall"; o.vx = -40; o.vy = 0; }
          else if (o.dir === -1 && o.n % 2 === 0 && o.x < 24) o.dir = 1;
          else if (o.dir === 1 && o.n % 2 === 1 && o.x > w - 24) o.dir = -1;
        } else {
          o.vy += 1500 * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          const ly = py(o.n + 1);
          if (o.y >= ly) { o.n += 1; o.y = ly; o.mode = "walk"; o.vx = o.vy = 0; o.dir = o.n % 2 === 0 ? 1 : -1; o.t = 0; }
        }
        // rode off the top of the screen: come back in near the bottom
        if (o.y < -60) place(o, lowN());
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBg();
      const order = ws.slice().sort((a, b) => a.y - b.y);
      for (const o of order) drawWobbly(o);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={ref} style={{ position: "fixed", inset: 0, zIndex: 0 }} aria-hidden />;
}
