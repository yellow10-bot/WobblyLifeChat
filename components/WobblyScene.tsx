"use client";
import { useEffect, useRef } from "react";

type Reg = { x0: number; x1: number; l: boolean; r: boolean }; // l/r: touches the left/right screen edge
type W = {
  x: number; y: number; vx: number; vy: number; dir: 1 | -1;
  n: number; reg: number; mode: "walk" | "stop" | "back" | "fall"; t: number; st: number; sp: number; prep: number; color: string; scale: number;
};

const COLORS = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"];
// Body parts and rig numbers come straight from the Wobbly Pick game (units; 1 unit = S sprite pixels)
const S = 20;
const RA = Math.PI / 180;
const BODY = ["torso", "armA", "armB", "legA", "legB"];
const HEADS = ["head_67_-3", "head_75_-3", "head_83_-3", "head_-67_-3", "head_-75_-3", "head_-83_-3", "head_0_0", "head_0_10"];
const LEGPIV = [[-1.17, 2.9], [1.04, 2.9]];
const SHOULDER = [-1.369, 1.266];
const ARMREST = [-26.96, 21.53]; // rest tilt in degrees (armA, armB)
type Meta = Record<string, { x: number; top: number; w: number; h: number }>;
const GAP = 135;
const THICK = 12;
const RISE = 30;   // px/s the platforms climb (slow enough that they always get down in time)
const WALK = 200;  // px/s walking speed
const MIN = 64;    // minimum gap between two Wobblys on the same platform
const LEAN = 0.26; // seconds spent leaning back before the lunge
const LAUNCH_GAP = 0.6; // minimum seconds between any two jumps
const CARD = 460;  // width reserved for the login card in the middle

// Platform n: even n spans the left 78% of its section (open on the right), odd n the right 78% (open on the left).
function span(n: number, g: Reg) {
  const rw = g.x1 - g.x0;
  return n % 2 === 0
    ? { a: g.x0 - (g.l ? 10 : 0), b: g.x0 + rw * 0.78 }
    : { a: g.x0 + rw * 0.22, b: g.x1 + (g.r ? 10 : 0) };
}

export default function WobblyScene({ backdrop = false }: { backdrop?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let w = 0, h = 0, dpr = 1, raf = 0, last = performance.now(), scroll = 0;
    let regs: Reg[] = [];
    let clock = 0, lastLaunch = -9;
    const py = (n: number) => n * GAP - scroll;
    let ws: W[] = [];

    const busy = (o: W, n: number, x: number, hw = MIN) =>
      ws.some((q) => q !== o && q.reg === o.reg && q.n === n && Math.abs(q.x - x) < hw);
    const place = (o: W, n: number) => {
      const s = span(n, regs[o.reg]);
      o.n = n; o.mode = "walk"; o.vx = o.vy = 0; o.st = 0;
      o.dir = n % 2 === 0 ? 1 : -1;
      const room = Math.max(40, (s.b - s.a) * 0.5);
      for (let i = 0; i < 30; i++) {
        o.x = o.dir === 1 ? s.a + 30 + Math.random() * room : s.b - 30 - Math.random() * room;
        if (!busy(o, n, o.x)) break;
      }
      o.y = py(n);
    };
    const lowN = () => Math.floor((scroll + h * 0.65) / GAP);

    const imgs: Record<string, HTMLImageElement> = {};
    let meta: Meta | null = null;
    const ld = (key: string, src: string) => { const im = new Image(); im.src = src; imgs[key] = im; };
    ld("torsoSh", "/wobbly/torsoSh.png");
    COLORS.forEach((c) => [...BODY, ...HEADS].forEach((k) => ld(c + "/" + k, `/wobbly/${c}/${k}.png`)));
    fetch("/wobbly/parts.json").then((r) => r.json()).then((m) => { meta = m; });

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      if (w >= 900 && !backdrop) {
        const side = (w - CARD) / 2;
        regs = [{ x0: 0, x1: side, l: true, r: false }, { x0: w - side, x1: w, l: false, r: true }];
      } else regs = [{ x0: 0, x1: w, l: true, r: true }]; // narrow screens: one scene behind the card
      const perSide = w < 600 ? 2 : 3;
      const rows = Math.ceil(h / GAP);
      ws = [];
      regs.forEach((g, ri) => {
        for (let i = 0; i < perSide; i++) {
          const o: W = { x: 0, y: 0, vx: 0, vy: 0, dir: 1, n: 0, reg: ri, mode: "walk", t: Math.random() * 6, st: 0, sp: 0.85 + Math.random() * 0.3, prep: 0.05 + Math.random() * 0.3, color: COLORS[(ri * perSide + i) % COLORS.length], scale: 0.95 + Math.random() * 0.2 };
          ws.push(o);
          // spread them over different platforms so nobody starts on top of anyone
          place(o, Math.floor(scroll / GAP) + 1 + ((i * 2 + ri) % Math.max(2, rows)));
        }
      });
    };

    const drawWobbly = (o: W) => {
      const m = meta;
      if (!m) return;
      const falling = o.mode === "fall";
      const t = o.t;
      const u = 9 * o.scale; // screen px per game unit
      const ph = t * 13;
      let by: number, leg0: number, leg1: number, arm0: number, arm1: number, lean: number, roll: number, bob = 0, sy = 1;
      let head: string;
      if (o.mode === "stop" || o.mode === "back") {
        // stand still, then crouch and lean back before the lunge
        const k = o.mode === "back" ? Math.min(1, o.st / (LEAN * 0.9)) : 0;
        const ease = k * k * (3 - 2 * k);
        by = o.dir * 41;
        leg0 = 8 * ease; leg1 = -8 * ease;
        const sway = Math.sin(t * 3) * (1 - ease);
        arm0 = ARMREST[0] - o.dir * 52 * ease + sway * 3; arm1 = ARMREST[1] - o.dir * 52 * ease - sway * 3;
        lean = -o.dir * 0.34 * ease + 0.012 * Math.sin(t * 2.6);
        roll = -o.dir * 0.08 * ease;
        bob = -0.35 * ease;
        sy = 1 - 0.06 * ease;
        head = `head_${o.dir * 75}_-3`;
      } else if (o.mode === "walk") {
        const sw = Math.sin(ph);
        by = o.dir * 41; // body turned toward where it's walking, like the game's yaw*0.55
        leg0 = 24 * sw; leg1 = -24 * sw;
        arm0 = ARMREST[0] + sw * 22; arm1 = ARMREST[1] + sw * -22;
        lean = o.dir * 0.05 + 0.04 * Math.cos(ph);
        roll = 0.05 * Math.sin(ph + 1);
        bob = Math.abs(Math.sin(ph)) * 0.4;
        sy = 1 + 0.035 * Math.cos(ph * 2);
        const yaw = Math.abs(75 + 8 * Math.sin(ph * 0.5));
        head = `head_${o.dir * (yaw < 71 ? 67 : yaw > 79 ? 83 : 75)}_-3`;
      } else if (o.vy < 0) {
        // launched: tilted forward, arms thrown ahead, legs tucked
        by = o.dir * 41;
        leg0 = o.dir * -26; leg1 = o.dir * 20;
        arm0 = ARMREST[0] + o.dir * 70; arm1 = ARMREST[1] + o.dir * 70;
        lean = o.dir * 0.3; roll = o.dir * 0.08; sy = 1.1;
        head = `head_${o.dir * 83}_-3`;
      } else {
        by = o.dir * 41; // keep facing the way it jumped, no turning in mid-air
        leg0 = o.dir * -14 + 9 * Math.sin(t * 22); leg1 = o.dir * 14 - 9 * Math.sin(t * 22 + 1);
        arm0 = ARMREST[0] + o.dir * 80 + 12 * Math.sin(t * 16); arm1 = ARMREST[1] + o.dir * 80 + 12 * Math.sin(t * 16 + 1.5);
        lean = o.dir * 0.2 + 0.05 * Math.sin(t * 9); roll = 0.06 * Math.sin(t * 7);
        sy = 1.08;
        head = `head_${o.dir * 83}_-3`;
      }
      const n = Math.cos(by * RA);
      const front = Math.abs(by) > 22 ? (by > 0 ? 0 : 1) : -1; // the near arm is drawn over the body
      const part = (c: string, k: string) => {
        const im = k === "torsoSh" ? imgs.torsoSh : imgs[c + "/" + k];
        const d = m[k];
        if (!im || !im.naturalWidth || !d) return;
        ctx.drawImage(im, d.x * S, -d.top * S, d.w * S, d.h * S);
      };
      const arm = (i: number, ang: number) => {
        const k = i ? "armB" : "armA";
        const im = imgs[o.color + "/" + k], d = m[k];
        if (!im || !im.naturalWidth || !d) return;
        ctx.save();
        ctx.translate(SHOULDER[i] * n * S, -4.7 * S);
        ctx.rotate(-ang * RA);
        ctx.drawImage(im, (d.x - SHOULDER[i]) * S, (4.7 - d.top) * S, d.w * S, d.h * S);
        ctx.restore();
      };

      ctx.save();
      ctx.translate(o.x, o.y);
      if (!falling) {
        ctx.fillStyle = "rgba(90,50,10,0.22)";
        ctx.beginPath(); ctx.ellipse(0, 1, 3.2 * u, 5, 0, 0, 7); ctx.fill();
      }
      ctx.scale(u / S, u / S);
      ctx.scale(1 / Math.sqrt(sy), sy);
      ctx.translate(0, -bob * S);
      // legs
      [leg0, leg1].forEach((ang, i) => {
        const B = LEGPIV[i][0] * S, hh = -LEGPIV[i][1] * S;
        ctx.save();
        ctx.translate(B * (n - 1), 0);
        ctx.translate(B, hh); ctx.rotate(ang * RA); ctx.translate(-B, -hh);
        part(o.color, i ? "legB" : "legA");
        ctx.restore();
      });
      // torso group (leans from the hips)
      ctx.save();
      ctx.translate(0, -2.3 * S); ctx.rotate(lean); ctx.translate(0, 2.3 * S);
      if (front !== 0) arm(0, arm0);
      if (front !== 1) arm(1, arm1);
      part(o.color, "torsoSh");
      part(o.color, "torso");
      ctx.save();
      ctx.translate(0, -5.9 * S); ctx.rotate(roll); ctx.translate(0, 5.9 * S);
      part(o.color, head);
      ctx.restore();
      if (front === 0) arm(0, arm0);
      if (front === 1) arm(1, arm1);
      ctx.restore();
      ctx.restore();
    };

    const drawBg = () => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#fff3dc"); g.addColorStop(0.5, "#fde6c8"); g.addColorStop(1, "#f6d3ab");
      if (backdrop) ctx.clearRect(0, 0, w, h); else { ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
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
      clock += dt;
      for (const o of ws) {
        const g = regs[o.reg];
        o.t += dt;
        if (o.mode === "fall") {
          o.vy += 1800 * dt;
          o.y += o.vy * dt;
          o.x = Math.min(g.x1 - 16, Math.max(g.x0 + 16, o.x + o.vx * dt));
          const ly = py(o.n + 1);
          if (o.vy > 0 && o.y >= ly) { o.n += 1; o.y = ly; o.mode = "walk"; o.vx = o.vy = 0; o.dir = o.n % 2 === 0 ? 1 : -1; o.t = 0; }
        } else {
          o.y = py(o.n); // ride the platform up
          const s = span(o.n, g);
          const edge = o.n % 2 === 0 ? s.b - 12 : s.a + 12;
          if (o.mode === "walk") {
            // queue behind anyone ahead on the same platform
            const ahead = ws.some((q) => q !== o && q.reg === o.reg && q.n === o.n && q.mode !== "fall" && (q.x - o.x) * o.dir > 0 && Math.abs(q.x - o.x) < MIN + 6);
            if (!ahead) o.x += o.dir * WALK * o.sp * dt;
            if ((edge - o.x) * o.dir <= 0) { o.x = edge; o.mode = "stop"; o.st = 0; }
          } else if (o.mode === "stop") {
            o.st += dt;
            if (o.st >= o.prep && !ws.some((q) => q !== o && q.reg === o.reg && q.mode === "back")) { o.mode = "back"; o.st = 0; o.prep = 0.05 + Math.random() * 0.3; }
          } else if (o.mode === "back") {
            o.st += dt;
            if (o.st >= LEAN && clock - lastLaunch >= LAUNCH_GAP) {
              const xl = o.x + o.dir * 90;
              const clear = !busy(o, o.n + 1, xl, MIN + 14) &&
                !ws.some((q) => q !== o && q.reg === o.reg && q.mode === "fall" && q.n === o.n && Math.abs(q.x - o.x) < MIN + 40);
              if (clear) { lastLaunch = clock; o.mode = "fall"; o.vx = o.dir * 150; o.vy = -330; }
            }
          }
        }
        if (o.y < -60) place(o, lowN()); // safety net: rode off the top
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
  }, [backdrop]);

  return <canvas ref={ref} style={backdrop ? { position: "fixed", inset: 0, zIndex: -1, opacity: 0.6, pointerEvents: "none" } : { position: "fixed", inset: 0, zIndex: 0 }} aria-hidden />;
}
