"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";
import WobblyScene from "@/components/WobblyScene";

type Area = "lobby" | "chat";
type Cfg = { bg: string; fall: boolean };
type All = Record<Area, Cfg>;
const DEFAULT: All = { lobby: { bg: "#0e1116", fall: false }, chat: { bg: "#0e1116", fall: false } };
const KEY = "wlc-theme-v1";
const PRESETS: [string, string][] = [
  ["Midnight", "#0e1116"], ["Ocean", "#0b2a4a"], ["Forest", "#0f2e1f"], ["Grape", "#2b1646"],
  ["Berry", "#3d1236"], ["Sunset", "#3f1d12"], ["Sunny", "#3b3410"], ["Slate", "#2a3140"],
];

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
      {cfg.fall && <WobblyScene backdrop />}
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
                <span>Wobbly platforms (like the sign-in screen)</span>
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
