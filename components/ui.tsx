"use client";
import { ReactNode, useEffect, useRef, useState } from "react";

// Every person gets one of the game's Wobbly colours, picked from their username.
export const WOB = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"] as const;
export const WOB_BG = ["#ffc928", "#ef4a43", "#43c94f", "#3ab4ff", "#9a5af0", "#ff8fc5", "#ff8a1f", "#22bfae"];

// Colours people chose for themselves (filled in as profiles are loaded); everyone else gets one from their username.
const picked: Record<string, string> = {};
export function rememberWobbly(username?: string | null, colour?: string | null) {
  if (!username) return;
  if (colour) picked[username.toLowerCase()] = colour; else delete picked[username.toLowerCase()];
}
export function wobIndex(key?: string | null) {
  const chosen = picked[(key || "").toLowerCase()];
  if (chosen && WOB.indexOf(chosen as (typeof WOB)[number]) >= 0) return WOB.indexOf(chosen as (typeof WOB)[number]);
  const s = (key || "?").toLowerCase().replace(/[^a-z0-9_]/g, "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % WOB.length;
}
export const wobName = (key?: string | null) => WOB[wobIndex(key)];

export function Avatar({ name, size = 32, speaking = false }: { name?: string | null; size?: number; speaking?: boolean }) {
  const i = wobIndex(name);
  return (
    <span
      className={`av ${speaking ? "speaking" : ""}`}
      style={{ width: size, height: size, background: `${WOB_BG[i]}33`, boxShadow: speaking ? `0 0 0 3px ${WOB_BG[i]}` : undefined }}
      aria-hidden
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/wobbly/${WOB[i]}/head_0_0.png`} alt="" style={{ width: size * 1.28, marginTop: size * 0.12 }} draggable={false} />
    </span>
  );
}

export type MenuItem = { label: string; icon?: string; danger?: boolean; onClick: () => void };

/** The little three-dots button with a pop-up list. */
export function Menu({ items, label = "More" }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div className="menuwrap" ref={ref}>
      <button type="button" className="ghost sm dots" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        ⋮
      </button>
      {open && (
        <div className="menupop" role="menu">
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" className={it.danger ? "danger" : ""} onClick={() => { setOpen(false); it.onClick(); }}>
              <span className="mi">{it.icon}</span>{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

export function Confirm({ title, body, action, danger = true, onYes, onNo }: {
  title: string; body: ReactNode; action: string; danger?: boolean; onYes: () => void | Promise<void>; onNo: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal onClose={onNo}>
      <h2>{title}</h2>
      <div className="mute" style={{ fontSize: 14 }}>{body}</div>
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
        <button className="ghost" onClick={onNo}>Cancel</button>
        <button className={danger ? "dangerbtn" : ""} disabled={busy} onClick={async () => { setBusy(true); await onYes(); }}>{busy ? "…" : action}</button>
      </div>
    </Modal>
  );
}

export function Prompt({ title, initial, action, max = 60, onSubmit, onNo }: {
  title: string; initial: string; action: string; max?: number; onSubmit: (v: string) => void | Promise<void>; onNo: () => void;
}) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <Modal onClose={onNo}>
      <form onSubmit={async (e) => { e.preventDefault(); if (!v.trim()) return; setBusy(true); await onSubmit(v.trim()); }} style={{ display: "contents" }}>
        <h2>{title}</h2>
        <input autoFocus value={v} maxLength={max} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} />
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
          <button type="button" className="ghost" onClick={onNo}>Cancel</button>
          <button disabled={busy || !v.trim() || v.trim() === initial}>{busy ? "…" : action}</button>
        </div>
      </form>
    </Modal>
  );
}
