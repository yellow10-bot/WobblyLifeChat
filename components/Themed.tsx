"use client";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui";

type Area = "lobby" | "chat";
type Cfg = { bg: string; fall: boolean };
type All = Record<Area, Cfg>;
const DEFAULT: All = { lobby: { bg: "#0e1116", fall: false }, chat: { bg: "#0e1116", fall: false } };
const KEY = "wlc-theme-v1";
const PRESETS: [string, string][] = [
  ["Midnight", "#0e1116"], ["Ocean", "#0b2a4a"], ["Forest", "#0f2e1f"], ["Grape", "#2b1646"],
  ["Berry", "#3d1236"], ["Sunset", "#3f1d12"], ["Sunny", "#3b3410"], ["Slate", "#2a3140"],
];
const COLOURS = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"];

function read(): All {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || "null");
    if (j?.lobby && j?.chat) return j;
  } catch {}
  return DEFAULT;
}
function save(a: All) {
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {}
}

function Falling() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const imgs = COLOURS.map((c) => { const i = new Image(); i.src = `/wobbly/${c}/head_0_0.png`; return i; });
    let W = 0, H = 0, raf = 0, last = performance.now();
    const fit = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = W * d; cv.height = H * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    window.addEventListener("resize", fit);
    const mk = (y?: number) => ({
      x: Math.random() * W, y: y ?? -60, s: 22 + Math.random() * 30,
      v: 40 + Math.random() * 70, c: Math.floor(Math.random() * imgs.length),
      ph: Math.random() * 6.28, sw: 10 + Math.random() * 25, r: Math.random() * 6.28, rv: (Math.random() - 0.5) * 1.5,
    });
    const n = W < 600 ? 14 : 24;
    const ws = Array.from({ length: n }, () => mk(Math.random() * H));
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      ctx.clearRect(0, 0, W, H);
      for (const w of ws) {
        w.y += w.v * dt; w.r += w.rv * dt;
        if (w.y > H + 60) Object.assign(w, mk());
        const im = imgs[w.c];
        if (!im.complete || !im.naturalWidth) continue;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.translate(w.x + Math.sin(t / 900 + w.ph) * w.sw, w.y);
        ctx.rotate(w.r);
        ctx.drawImage(im, -w.s / 2, -w.s / 2, w.s, w.s * (im.naturalHeight / im.naturalWidth));
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", fit); };
  }, []);
  return <canvas ref={ref} className="falling" aria-hidden />;
}

export default function Themed({ area }: { area: Area }) {
  const [all, setAll] = useState<All>(DEFAULT);
  const [open, setOpen] = useState(false);
  useEffect(() => { setAll(read()); }, []);
  const cfg = all[area];
  useEffect(() => {
    document.documentElement.style.setProperty("--bg", cfg.bg);
    return () => { document.documentElement.style.removeProperty("--bg"); };
  }, [cfg.bg]);
  const set = (a: Area, p: Partial<Cfg>) => {
    const n = { ...all, [a]: { ...all[a], ...p } };
    setAll(n); save(n);
  };
  const names: Record<Area, string> = { lobby: "Lobby (your chats)", chat: "Inside a chat" };
  return (
    <>
      {cfg.fall && <Falling />}
      <button className="themebtn" title="Change colours" aria-label="Change colours" onClick={() => setOpen(true)}>🎨</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 style={{ margin: "0 0 4px" }}>🎨 Make it yours</h3>
          <div className="mute" style={{ marginBottom: 10 }}>Saved on this device only.</div>
          {(["lobby", "chat"] as Area[]).map((a) => (
            <div key={a} className="themesec">
              <b>{names[a]}{a === area ? " · you're here" : ""}</b>
              <div className="swatches">
                {PRESETS.map(([n, c]) => (
                  <button key={c} title={n} aria-label={n} className={`sw ${all[a].bg.toLowerCase() === c ? "on" : ""}`} style={{ background: c }} onClick={() => set(a, { bg: c })} />
                ))}
                <label className="sw custom" title="Pick any colour">
                  <input type="color" value={all[a].bg} onChange={(e) => set(a, { bg: e.target.value })} />🎨
                </label>
              </div>
              <label className="check">
                <input type="checkbox" checked={all[a].fall} onChange={(e) => set(a, { fall: e.target.checked })} />
                <span>Falling Wobblys</span>
              </label>
            </div>
          ))}
          <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
            <button className="ghost" onClick={() => { setAll(DEFAULT); save(DEFAULT); }}>Reset</button>
            <button onClick={() => setOpen(false)}>Done</button>
          </div>
        </Modal>
      )}
    </>
  );
}
