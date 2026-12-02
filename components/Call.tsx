"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { supabase } from "@/lib/supabase";

export default function Call({ chatId }: { chatId: string }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const box = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
    };
  }, []);

  const join = async () => {
    setErr("");
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/livekit-token", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ chatId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not join call");
      const room = new Room();
      [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.ActiveSpeakersChanged,
       RoomEvent.TrackMuted, RoomEvent.TrackUnmuted].forEach((e) => room.on(e, tick));
      room.on(RoomEvent.TrackSubscribed, (t) => {
        if (t.kind === Track.Kind.Audio) box.current?.appendChild(t.attach());
      });
      room.on(RoomEvent.TrackUnsubscribed, (t) => t.detach().forEach((el) => el.remove()));
      room.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        setRoom(null);
      });
      await room.connect(j.url, j.token);
      await room.startAudio().catch(() => {});
      await room.localParticipant.setMicrophoneEnabled(true).catch(() => {
        setErr("Mic blocked — you can listen, but others can't hear you.");
        setMicOn(false);
      });
      roomRef.current = room;
      setRoom(room);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not join call");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async () => {
    if (!room) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micOn);
      setMicOn(!micOn);
    } catch {
      setErr("Couldn't access your microphone.");
    }
  };

  const people = room ? [room.localParticipant, ...Array.from(room.remoteParticipants.values())] : [];

  return (
    <div>
      <h3 style={{ margin: "0 0 6px", fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--mute)" }}>
        Voice call
      </h3>
      {!room ? (
        <button className="sm" disabled={busy} onClick={join}>
          🎧 Join voice
        </button>
      ) : (
        <>
          {people.map((p) => (
            <div className="person" key={p.identity}>
              <span className={`dot ${p.isSpeaking ? "speaking" : ""}`} />
              <span className="nm">
                {p.name}
                {p === room.localParticipant ? " (you)" : ""}
                {!p.isMicrophoneEnabled ? " 🔇" : ""}
              </span>
            </div>
          ))}
          <div className="row" style={{ marginTop: 8 }}>
            <button className={micOn ? "sm" : "ghost sm"} onClick={toggle}>
              {micOn ? "Mute" : "Unmute"}
            </button>
            <button className="ghost sm" onClick={() => room.disconnect()}>
              Leave voice
            </button>
          </div>
        </>
      )}
      {err && <div className="err" style={{ marginTop: 6 }}>{err}</div>}
      <div ref={box} style={{ display: "none" }} />
    </div>
  );
}
