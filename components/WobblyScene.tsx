"use client";
import { useEffect, useRef } from "react";

type W = {
  x: number; y: number; vx: number; vy: number; dir: 1 | -1;
  level: number; mode: "walk" | "fall" | "wait"; t: number; color: string; wait: number; scale: number;
};

const COLORS = ["#ff7a45", "#4aa8ff", "#7ed957", "#ffcf3d", "#c77dff", "#ff6b9d"];
const LEVEL_GAP = 120;
const THICK = 12;

// Even levels span the left 78% (open on the right); odd levels span the right 78% (open on the left).
// A Wobbly walks to the open end, drops onto the level below, then walks to the other side.
function span(level: number, w: number) {
  return level % 2 === 0 ? { a: -10, b: w * 0.78 } : { a: w * 0.22, b: w + 10 };
}

export default function WobblyScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, levels = 5, raf = 0, last = performance.now();
    const ground = () => h - 40;
    const levelY = (k: number) => ground() - 50 - k * LEVEL_GAP;
    let ws: W[] = [];

    const spawn = (i: number): W => {
      const top = levels - 1;
      const s = span(top, w);
      const dir: 1 | -1 = top % 2 === 0 ? 1 : -1; // head toward the open end
      const x = dir === 1 ? s.a + 30 + Math.random() * 60 : s.b - 30 - Math.random() * 60;
      return { x, y: levelY(top), vx: 0, vy: 0, dir, level: top, mode: "walk", t: Math.random() * 6, color: COLORS[i % COLORS.length], wait: 0, scale: 0.9 + Math.random() * 0.25 };
    };

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      levels = Math.max(3, Math.min(7, Math.floor((h - 120) / LEVEL_GAP)));
      const n = w < 600 ? 4 : 6;
      ws = Array.from({ length: n }, (_, i) => {
        const o = spawn(i);
        // stagger them over random levels so the scene starts full of life
        o.level = Math.floor(Math.random() * levels);
        const s = span(o.level, w);
        o.dir = Math.random() < 0.5 ? 1 : -1;
        o.x = s.a + 40 + Math.random() * (s.b - s.a - 80);
        o.y = levelY(o.level);
        return o;
      });
    };

    const drawWobbly = (o: W) => {
      const u = o.scale;
      const swing = o.mode === "walk" ? Math.sin(o.t * 9) : Math.sin(o.t * 22) * 1.2;
      const bob = o.mode === "walk" ? Math.abs(Math.sin(o.t * 9)) * 3 : 0;
      ctx.save();
      ctx.translate(o.x, o.y - bob);
      ctx.scale(u, u);
      // shadow
      if (o.mode === "walk") {
        ctx.fillStyle = "rgba(90,50,10,0.22)";
        ctx.beginPath(); ctx.ellipse(0, bob + 1, 15, 4, 0, 0, 7); ctx.fill();
      }
      // legs
      ctx.fillStyle = "#5a3a1a";
      for (const s of [-1, 1]) {
        const lx = s * 6 + swing * s * 5;
        const ly = o.mode === "fall" ? -6 - Math.abs(swing) * 3 : -2 - Math.max(0, -swing * s) * 5;
        ctx.beginPath(); ctx.ellipse(lx, ly, 5, 3.4, 0, 0, 7); ctx.fill();
      }
      // arms
      const armA = o.mode === "fall" ? -1.2 : 0.35 + swing * 0.5;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 15, -22);
        ctx.rotate(s * (o.mode === "fall" ? -armA : armA * (s === o.dir ? 1 : -1)));
        ctx.fillStyle = o.color;
        ctx.beginPath(); ctx.ellipse(0, 5, 3.6, 8, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
      // body (3D-ish: radial highlight + rim shade)
      const g = ctx.createRadialGradient(-6 * o.dir, -34, 3, 0, -22, 26);
      g.addColorStop(0, "#ffffffcc");
      g.addColorStop(0.25, o.color);
      g.addColorStop(1, "#00000055");
      ctx.fillStyle = o.color;
      ctx.beginPath(); ctx.ellipse(0, -21, 15, 19, 0, 0, 7); ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, -21, 15, 19, 0, 0, 7); ctx.fill();
      // face looks the way it walks (shifted for a turned-head feel)
      const fx = o.dir * 5;
      for (const s of [-1, 1]) {
        const ex = fx + s * 5.5 - (s === -o.dir ? 0 : 0);
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.ellipse(ex, -26, 4.2, 5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#222";
        const look = o.mode === "fall" ? 0 : o.dir * 1.4;
        ctx.beginPath(); ctx.arc(ex + look, -25 + (o.mode === "fall" ? 1.5 : 0), 2.2, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = "#3a2210"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath();
      if (o.mode === "fall") ctx.ellipse(fx, -15, 2.6, 3.2, 0, 0, 7);
      else { ctx.moveTo(fx - 3, -16); ctx.quadraticCurveTo(fx, -13, fx + 3, -16); }
      ctx.stroke();
      ctx.restore();
    };

    const drawBg = () => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff3dc"); g.addColorStop(0.5, "#fde6c8"); g.addColorStop(1, "#f6d3ab");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#e3b583"; ctx.fillRect(0, ground(), w, h - ground());
      ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(0, ground(), w, 2);
      for (let k = 0; k < levels; k++) {
        const s = span(k, w), y = levelY(k);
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
      for (let i = 0; i < ws.length; i++) {
        const o = ws[i];
        o.t += dt;
        if (o.mode === "wait") { o.wait -= dt; if (o.wait <= 0) Object.assign(o, spawn(i)); continue; }
        if (o.mode === "walk") {
          o.x += o.dir * 62 * dt;
          const s = span(o.level, w);
          // walked off the open end -> fall
          if (o.dir === 1 && o.level % 2 === 0 && o.x > s.b) { o.mode = "fall"; o.vx = 40; o.vy = 0; }
          else if (o.dir === -1 && o.level % 2 === 1 && o.x < s.a) { o.mode = "fall"; o.vx = -40; o.vy = 0; }
          // reached the closed side (wall edge off-screen) -> turn around
          else if (o.dir === -1 && o.level % 2 === 0 && o.x < 24) o.dir = 1;
          else if (o.dir === 1 && o.level % 2 === 1 && o.x > w - 24) o.dir = -1;
        } else {
          o.vy += 1500 * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          if (o.level > 0) {
            const ly = levelY(o.level - 1);
            if (o.y >= ly && o.vy > 0) {
              o.y = ly; o.level -= 1; o.mode = "walk"; o.vx = 0; o.vy = 0;
              o.dir = o.level % 2 === 0 ? -1 : 1; // walk to the other side
              o.t = 0;
            }
          } else if (o.y >= ground() + 30) {
            o.mode = "wait"; o.wait = 0.5 + Math.random() * 2.5;
          }
        }
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBg();
      const order = ws.filter((o) => o.mode !== "wait").sort((a, b) => a.y - b.y);
      for (const o of order) drawWobbly(o);
    };

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={ref} style={{ position: "fixed", inset: 0, zIndex: 0 }} aria-hidden />;
}
