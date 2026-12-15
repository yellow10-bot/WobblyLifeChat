"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Modal, WOB, WOB_BG, rememberWobbly } from "@/components/ui";

/** Change your own display name and Wobbly colour. */
export default function ProfileEditor({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: () => void }) {
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [colour, setColour] = useState<string | null>(null);
  const [auto, setAuto] = useState<string>("yellow");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.from("profiles").select("username,display_name,wobbly").eq("id", userId).single().then(({ data }) => {
      if (data) {
        setUsername(data.username); setName(data.display_name || data.username); setColour(data.wobbly);
        rememberWobbly(data.username, null); // so "auto" shows the username-based colour
      }
      setReady(true);
    });
  }, [userId]);
  useEffect(() => {
    // the colour you'd get without picking one
    let h = 0; const s = username.toLowerCase().replace(/[^a-z0-9_]/g, "");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    setAuto(WOB[h % WOB.length]);
  }, [username]);

  const shown = colour || auto;
  const save = async () => {
    setErr(""); setBusy(true);
    const { error } = await supabase.rpc("update_my_profile", { p_display: name, p_wobbly: colour });
    setBusy(false);
    if (error) return setErr(error.message);
    rememberWobbly(username, colour);
    onSaved(); onClose();
  };

  return (
    <Modal onClose={onClose}>
      <h3 style={{ margin: 0 }}>✏️ Edit your profile</h3>
      <div className="profile" style={{ padding: "4px 0" }}>
        <span className="av" style={{ width: 92, height: 92, background: `${WOB_BG[WOB.indexOf(shown as (typeof WOB)[number])]}33` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/wobbly/${shown}/head_0_0.png`} alt="" style={{ width: 118, marginTop: 11 }} draggable={false} />
        </span>
        <div className="mute">@{username} <span style={{ opacity: 0.7 }}>(your login name stays the same)</span></div>
      </div>
      <label className="mute">Name people see</label>
      <input value={name} maxLength={24} disabled={!ready} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
      <label className="mute">Your Wobbly colour</label>
      <div className="swatches">
        {WOB.map((c, i) => (
          <button key={c} type="button" title={c} aria-label={c} className={`sw ${shown === c ? "on" : ""}`} style={{ background: WOB_BG[i] }} onClick={() => setColour(c)} />
        ))}
      </div>
      {colour && <button type="button" className="link" onClick={() => setColour(null)}>Use my automatic colour</button>}
      {err && <div className="err">{err}</div>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button className="ghost" onClick={onClose}>Cancel</button>
        <button disabled={busy || !name.trim()} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </Modal>
  );
}
