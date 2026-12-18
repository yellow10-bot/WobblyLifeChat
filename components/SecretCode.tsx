"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";
import { SECRET_CODE, codeSeason, norm } from "@/lib/xmas/secret";

const FOUND = () => `wlc-code-found-${new Date().getFullYear()}`;

/** Top-right "Enter secret code" button, only shown in the five days before and after Christmas. */
export default function SecretCode() {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");
  const [msg, setMsg] = useState("");
  const [found, setFound] = useState(false);
  useEffect(() => {
    setOn(codeSeason());
    try { setFound(localStorage.getItem(FOUND()) === "1"); } catch {}
  }, []);
  if (!on) return null;
  const close = () => { setOpen(false); setMsg(""); setVal(""); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (norm(val) === norm(SECRET_CODE)) {
      setFound(true); setMsg("ok");
      try { localStorage.setItem(FOUND(), "1"); } catch {}
    } else setMsg("no");
  };
  return (
    <>
      <button className="codebtn" onClick={() => setOpen(true)}>{found ? "🎁 Code found!" : "🔑 Enter secret code"}</button>
      {open && (
        <Modal onClose={close}>
          {msg === "ok" ? (
            <>
              <h2>🎅 You found it! 🎄</h2>
              <div className="mute" style={{ fontSize: 14 }}>
                You spotted Santa's secret code. Merry Christmas from EloWobblio's Chat Room!
              </div>
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}><button onClick={close}>Merry Christmas!</button></div>
            </>
          ) : (
            <form onSubmit={submit} style={{ display: "contents" }}>
              <h2>🔑 Secret code</h2>
              <div className="mute" style={{ fontSize: 13 }}>
                Hint: turn on the 🎄 Christmas scene (the 🎨 button) and keep an eye on Santa after dark. Someone shows up with the code.
              </div>
              <input autoFocus value={val} placeholder="Type the code" autoCapitalize="characters" autoComplete="off" onChange={(e) => { setVal(e.target.value); setMsg(""); }} />
              {msg === "no" && <div style={{ color: "#ff8a8a", fontSize: 13 }}>That's not it. Keep watching Santa!</div>}
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="ghost" onClick={close}>Cancel</button>
                <button disabled={!val.trim()}>Enter</button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
