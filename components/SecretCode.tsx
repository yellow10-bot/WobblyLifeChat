"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { SECRET_CODE, codeSeason, norm } from "@/lib/xmas/secret";

// Set by the first version of this button when somebody typed the right code on this device (nothing was saved on the server back then).
const FOUND = () => `wlc-code-found-${new Date().getFullYear()}`;
// What the server answered the last time it was asked for this account, so it is only asked once.
const DONE = (uid: string) => `wlc-code-claim-${uid}`;

type Answer = { status: "joined" | "already" | "used" | "full" | "wrong"; chatId: string | null };
type Phase = "ask" | "busy" | "wrong" | "joined" | "already" | "used" | "full" | "error";

async function redeem(code: string): Promise<Answer | { error: string }> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { error: "Sign in first, then enter the code." };
    const r = await fetch("/api/secret-code", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ code }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.status) return { error: j.error || "Couldn't check the code just now. Try again in a moment." };
    return { status: j.status, chatId: j.chatId ?? null };
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again." };
  }
}

/** Top-right "Enter secret code" button, only shown in the five days before and after Christmas.
 *  The right code adds you to the secret chat (the first 10 people only). */
export default function SecretCode() {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");
  const [phase, setPhase] = useState<Phase>("ask");
  const [err, setErr] = useState("");
  const [chatId, setChatId] = useState<string | null>(null);
  const [found, setFound] = useState(false);
  const [late, setLate] = useState(false);   // added automatically because this device had found the code before

  useEffect(() => {
    setOn(codeSeason());
    let flag = false;
    try { flag = localStorage.getItem(FOUND()) === "1"; } catch {}
    setFound(flag);
    if (!flag) return;
    // Somebody who already found the code on this device is let in the next time they open the app.
    let dead = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return;
      try { if (localStorage.getItem(DONE(uid))) return; } catch {}
      const a = await redeem(SECRET_CODE);
      if ("error" in a) return;                       // ask again next time
      try { localStorage.setItem(DONE(uid), a.status); } catch {}
      if (dead || a.status !== "joined") return;
      setLate(true); setChatId(a.chatId); setPhase("joined"); setOpen(true);
    })();
    return () => { dead = true; };
  }, []);

  const close = () => { setOpen(false); setVal(""); setErr(""); setLate(false); setPhase("ask"); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phase === "busy") return;
    if (norm(val) !== norm(SECRET_CODE)) { setPhase("wrong"); return; }
    setPhase("busy"); setFound(true);
    try { localStorage.setItem(FOUND(), "1"); } catch {}
    const a = await redeem(val);
    if ("error" in a) { setErr(a.error); setPhase("error"); return; }
    if (a.status === "wrong") { setPhase("wrong"); return; }
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session) localStorage.setItem(DONE(data.session.user.id), a.status);
    } catch {}
    setChatId(a.chatId); setPhase(a.status);
  };
  const goChat = () => { const id = chatId; close(); if (id) router.push(`/chats/${id}`); };

  if (!on && !open) return null;
  const inside = phase === "joined" || phase === "already";
  return (
    <>
      {on && <button className="codebtn" onClick={() => setOpen(true)}>{found ? "🎁 Code found!" : "🔑 Enter secret code"}</button>}
      {open && (
        <Modal onClose={close}>
          {inside ? (
            <>
              <h2>🎅 {phase === "joined" ? "You're in!" : "You're already in!"} 🎄</h2>
              <div className="mute" style={{ fontSize: 14 }}>
                {phase === "joined"
                  ? <>{late ? "You found Santa's secret code earlier, so you've been added to" : "That's Santa's secret code! You've been added to"} the 🤫 Secret Chat. It's hidden from everyone else.</>
                  : <>You're already part of the 🤫 Secret Chat.</>}
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="ghost" onClick={close}>Later</button>
                <button type="button" onClick={goChat} disabled={!chatId}>Open the secret chat</button>
              </div>
            </>
          ) : phase === "full" ? (
            <>
              <h2>🔑 You found the code!</h2>
              <div className="mute" style={{ fontSize: 14 }}>
                That's right, but the secret chat is already full: only 10 people can get in with the code, and they've all done it.
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}><button onClick={close}>OK</button></div>
            </>
          ) : phase === "used" ? (
            <>
              <h2>🔑 You found the code!</h2>
              <div className="mute" style={{ fontSize: 14 }}>
                You already used the code, but you're not in the secret chat any more. Ask EloWobblio to add you back.
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}><button onClick={close}>OK</button></div>
            </>
          ) : (
            <form onSubmit={submit} style={{ display: "contents" }}>
              <h2>🔑 Secret code</h2>
              <input autoFocus value={val} placeholder="Type the code" autoCapitalize="characters" autoComplete="off" disabled={phase === "busy"}
                onChange={(e) => { setVal(e.target.value); if (phase !== "busy") setPhase("ask"); }} />
              {phase === "wrong" && <div style={{ color: "#ff8a8a", fontSize: 13 }}>That's not the right code.</div>}
              {phase === "error" && <div style={{ color: "#ff8a8a", fontSize: 13 }}>{err}</div>}
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="ghost" onClick={close}>Cancel</button>
                <button disabled={!val.trim() || phase === "busy"}>{phase === "busy" ? "Checking…" : "Enter"}</button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
