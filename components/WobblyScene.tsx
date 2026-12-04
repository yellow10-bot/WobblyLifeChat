"use client";
import { useEffect, useRef } from "react";

type Reg = { x0: number; x1: number; l: boolean; r: boolean }; // l/r: touches the left/right screen edge
type W = {
  x: number; y: number; vx: number; vy: number; dir: 1 | -1;
  n: number; reg: number; mode: "walk" | "fall"; t: number; color: string; scale: number;
};

const COLORS = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"];
const VIEWS = ["r", "l", "f"]; // facing right, facing left, front (the game's own assembled renders)
const GAP = 120;
const THICK = 12;
const RISE = 60;   // px/s the platforms climb
const WALK = 135;  // px/s walking speed
const CARD = 460;  // width reserved for the login card in the middle

// Platform n: even n spans the left 78% of its section (open on the right), odd n the right 78% (open on the left).
function span(n: number, g: Reg) {
  const rw = g.x1 - g.x0;
  return n % 2 === 0
    ? { a: g.x0 - (g.l ? 10 : 0), b: g.x0 + rw * 0.78 }
    : { a: g.x0 + rw * 0.22, b: g.x1 + (g.r ? 10 : 0) };
}

export default function WobblyScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now(), scroll = 0;
    let regs: Reg[] = [];
    const py = (n: number) => n * GAP - scroll;
    let ws: W[] = [];

    const place = (o: W, n: number) => {
      const s = span(n, regs[o.reg]);
      o.n = n; o.mode = "walk"; o.vx = o.vy = 0;
      o.dir = n % 2 === 0 ? 1 : -1;
      const room = Math.max(40, (s.b - s.a) * 0.3);
      o.x = o.dir === 1 ? s.a + 30 + Math.random() * room : s.b - 30 - Math.random() * room;
      o.y = py(n);
    };
    const lowN = () => Math.floor((scroll + h * 0.65) / GAP);

    const imgs: Record<string, HTMLImageElement> = {};
    COLORS.forEach((c) => VIEWS.forEach((v) => { const im = new Image(); im.src = `/wobbly/${c}/${v}.png`; imgs[c + "/" + v] = im; }));

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      if (w >= 900) {
        const side = (w - CARD) / 2;
        regs = [{ x0: 0, x1: side, l: true, r: false }, { x0: w - side, x1: w, l: false, r: true }];
      } else regs = [{ x0: 0, x1: w, l: true, r: true }]; // narrow screens: one scene behind the card
      const perSide = w < 600 ? 3 : 4;
      const rows = Math.ceil(h / GAP);
      ws = [];
      regs.forEach((g, ri) => {
        for (let i = 0; i < perSide; i++) {
          const o: W = { x: 0, y: 0, vx: 0, vy: 0, dir: 1, n: 0, reg: ri, mode: "walk", t: Math.random() * 6, color: COLORS[(ri * perSide + i) % COLORS.length], scale: 0.95 + Math.random() * 0.2 };
          const n = Math.floor(scroll / GAP) + 1 + Math.floor(Math.random() * rows);
          place(o, n);
          o.dir = Math.random() < 0.5 ? 1 : -1;
          const s = span(n, g);
          o.x = s.a + 40 + Math.random() * Math.max(10, s.b - s.a - 80);
          ws.push(o);
        }
      });
    };

    const drawWobbly = (o: W) => {
      const falling = o.mode === "fall";
      const im = imgs[o.color + "/" + (falling ? "f" : o.dir === 1 ? "r" : "l")];
      if (!im || !im.naturalWidth) return;
      const H = 92 * o.scale;
      const Wd = (im.naturalWidth / im.naturalHeight) * H;
      const ph = o.t * 14;
      ctx.save();
      ctx.translate(o.x, o.y);
      if (!falling) {
        ctx.fillStyle = "rgba(90,50,10,0.22)";
        ctx.beginPath(); ctx.ellipse(0, 1, Wd * 0.4, 5, 0, 0, 7); ctx.fill();
        const hop = Math.abs(Math.cos(ph));
        ctx.rotate(Math.cos(ph) * 0.09);
        ctx.translate(0, -hop * 5);
        ctx.scale(1 + (1 - hop) * 0.04, 1 - (1 - hop) * 0.05);
      } else {
        ctx.translate(0, -H / 2);
        ctx.rotate(Math.sin(o.t * 14) * 0.35);
        ctx.translate(0, H / 2);
      }
      ctx.drawImage(im, -Wd / 2, -H, Wd, H);
      ctx.restore();
    };

    const drawBg = () => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff3dc"); g.addColorStop(0.5, "#fde6c8"); g.addColorStop(1, "#f6d3ab");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (const reg of regs) {
        for (let n = Math.floor(scroll / GAP) - 1; py(n) < h + GAP; n++) {
          const s = span(n, reg), y = py(n);
          const pg = ctx.createLinearGradient(0, y, 0, y + THICK + 8);
          pg.addColorStop(0, "#8b95c0"); pg.addColorStop(1, "#4b5589");
          ctx.shadowColor = "rgba(90,50,10,0.25)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.roundRect(s.a, y, s.b - s.a, THICK + 6, 7); ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(s.a, y, s.b - s.a, 2);
        }
      }
    };

    const step = (dt: number) => {
      scroll += RISE * dt;
      for (const o of ws) {
        const g = regs[o.reg];
        o.t += dt;
        if (o.mode === "walk") {
          o.y = py(o.n); // ride the platform up
          o.x += o.dir * WALK * dt;
          const s = span(o.n, g);
          if (o.dir === 1 && o.n % 2 === 0 && o.x > s.b) { o.mode = "fall"; o.vx = 70; o.vy = 0; }
          else if (o.dir === -1 && o.n % 2 === 1 && o.x < s.a) { o.mode = "fall"; o.vx = -70; o.vy = 0; }
          else if (o.dir === -1 && o.n % 2 === 0 && o.x < g.x0 + 28) o.dir = 1;
          else if (o.dir === 1 && o.n % 2 === 1 && o.x > g.x1 - 28) o.dir = -1;
        } else {
          o.vy += 1800 * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          const ly = py(o.n + 1);
          if (o.y >= ly) { o.n += 1; o.y = ly; o.mode = "walk"; o.vx = o.vy = 0; o.dir = o.n % 2 === 0 ? 1 : -1; o.t = 0; }
        }
        if (o.y < -60) place(o, lowN()); // rode off the top: come back in near the bottom
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBg();
      for (const o of ws.slice().sort((a, b) => a.y - b.y)) drawWobbly(o);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={ref} style={{ position: "fixed", inset: 0, zIndex: 0 }} aria-hidden />;
}
