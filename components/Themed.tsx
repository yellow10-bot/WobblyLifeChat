"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";
import WobblyScene from "@/components/WobblyScene";
import SecretCode from "@/components/SecretCode";
import dynamic from "next/dynamic";
const ChristmasScene = dynamic(() => import("@/components/ChristmasScene"), { ssr: false });

type Area = "lobby" | "chat";
type Scene = "none" | "wobbly" | "xmas";
type Cfg = { bg: string; scene: Scene };
type All = Record<Area, Cfg>;
const DEFAULT: All = { lobby: { bg: "#0e1116", scene: "none" }, chat: { bg: "#0e1116", scene: "none" } };
const KEY = "wlc-theme-v1";
const SCENES: [Scene, string][] = [["none", "Just the colour"], ["wobbly", "Wobbly platforms"], ["xmas", "🎄 Christmas (day & night follow the real time)"]];
const PRESETS: [string, string][] = [
  ["Midnight", "#0e1116"], ["Ocean", "#0b2a4a"], ["Forest", "#0f2e1f"], ["Grape", "#2b1646"],
  ["Berry", "#3d1236"], ["Sunset", "#3f1d12"], ["Sunny", "#3b3410"], ["Slate", "#2a3140"],
];

function read(): All {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || "null");
    if (j?.lobby && j?.chat) {
      for (const a of ["lobby", "chat"]) if (!j[a].scene) j[a].scene = j[a].fall ? "wobbly" : "none"; // older saves
      return j;
    }
  } catch {}
  return DEFAULT;
}
function save(a: All) {
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {}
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
  useEffect(() => {
    document.documentElement.dataset.scene = cfg.scene; // lets the CSS keep text readable over bright scenes
    return () => { delete document.documentElement.dataset.scene; };
  }, [cfg.scene]);
  const set = (a: Area, p: Partial<Cfg>) => {
    const n = { ...all, [a]: { ...all[a], ...p } };
    setAll(n); save(n);
  };
  const names: Record<Area, string> = { lobby: "Lobby (your chats)", chat: "Inside a chat" };
  return (
    <>
      {cfg.scene === "wobbly" && <WobblyScene backdrop />}
      {cfg.scene === "xmas" && <ChristmasScene />}
      <SecretCode />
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
              {SCENES.map(([k, label]) => (
                <label key={k} className="check">
                  <input type="radio" name={`scene-${a}`} checked={all[a].scene === k} onChange={() => set(a, { scene: k })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          ))}
          <div className="themeactions">
            <button className="ghost" onClick={() => { setAll(DEFAULT); save(DEFAULT); }}>Reset</button>
            <button onClick={() => setOpen(false)}>Done</button>
          </div>
        </Modal>
      )}
    </>
  );
}
