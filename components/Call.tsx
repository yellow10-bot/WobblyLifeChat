"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { supabase } from "@/lib/supabase";
import { Avatar } from "@/components/ui";

type Lobby = { id: string; username: string; name: string; admin: boolean; muted: boolean };

export default function Call({ chatId, usernames = {} }: { chatId: string; usernames?: Record<string, string> }) {
  const [lobby, setLobby] = useState<Lobby[]>([]);
  const [room, setRoom] = useState<Room | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [needSound, setNeedSound] = useState(false);
  const [conn, setConn] = useState<ConnectionState>(ConnectionState.Connected);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const box = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
    };
  }, []);

  // Show who's in the call before you join (checked every few seconds while this page is open).
  useEffect(() => {
    if (room) return;
    let stop = false;
    const look = async () => {
      if (document.hidden) return;
      try {
        const { data } = await supabase.auth.getSession();
        const r = await fetch("/api/call-roster", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
          body: JSON.stringify({ chatId }),
        });
        const j = await r.json();
        if (!stop && r.ok && Array.isArray(j.people)) setLobby(j.people);
      } catch {}
    };
    look();
    const t = setInterval(look, 12000);
    return () => { stop = true; clearInterval(t); };
  }, [room, chatId]);

  const friendly = (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    if (/permission|denied|NotAllowed/i.test(m)) return "Microphone blocked — allow it in your browser's address bar, then try again.";
    if (/NotFound|Requested device/i.test(m)) return "No microphone found on this device.";
    if (/Not a member/i.test(m)) return "You need to be in this chat to join its voice call.";
    if (/Not signed in/i.test(m)) return "You were signed out — reload the page and sign in again.";
    if (/signal|websocket|connect|timeout|fetch|network|quota|limit/i.test(m)) return "Couldn't connect to voice. Check your connection and try again — some school/work networks block calls.";
    return m || "Could not join call";
  };

  const join = async () => {
    setErr("");
    setBusy(true);
    if (!navigator.mediaDevices?.getUserMedia) {
      setBusy(false);
      return setErr("This browser can't do voice calls here. If you opened the link inside another app (Discord, Instagram, TikTok…), open it in Chrome or Safari instead.");
    }
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/livekit-token", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify({ chatId }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Could not join call");
      const room = new Room({
        audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      room.startAudio().catch(() => {}); // unlock sound while we're still inside the tap/click
      room.on(RoomEvent.AudioPlaybackStatusChanged, () => setNeedSound(!room.canPlaybackAudio));
      room.on(RoomEvent.ConnectionStateChanged, (st) => setConn(st));
      room.on(RoomEvent.MediaDevicesError, (e) => setErr(friendly(e)));
      [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.ActiveSpeakersChanged,
       RoomEvent.TrackMuted, RoomEvent.TrackUnmuted].forEach((e) => room.on(e, tick));
      room.on(RoomEvent.TrackSubscribed, (t) => {
        if (t.kind === Track.Kind.Audio) box.current?.appendChild(t.attach());
      });
      room.on(RoomEvent.TrackUnsubscribed, (t) => t.detach().forEach((el) => el.remove()));
      room.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        setRoom(null);
        setNeedSound(false);
      });
      await room.connect(j.url, j.token);
      await room.startAudio().catch(() => {});
      setNeedSound(!room.canPlaybackAudio);
      await room.localParticipant.setMicrophoneEnabled(true).catch((e) => {
        setErr(`${friendly(e)} You can still listen, but others can't hear you.`);
        setMicOn(false);
      });
      roomRef.current = room;
      setRoom(room);
    } catch (e) {
      setErr(friendly(e));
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
        <>
          {lobby.length > 0 ? (
            <>
              <div className="live"><i /> {lobby.length} in the call now</div>
              {lobby.map((p) => (
                <div className="person" key={p.id}>
                  <Avatar name={p.username || p.name} size={28} />
                  <span className="nm">{p.name}{p.admin ? " 🛡️" : ""}{p.muted ? " 🔇" : ""}</span>
                </div>
              ))}
            </>
          ) : (
            <div className="mute" style={{ marginBottom: 6 }}>Nobody's in the call yet.</div>
          )}
          <button className="sm" disabled={busy} onClick={join}>
            {lobby.length > 0 ? "🎧 Jump in" : "🎧 Start voice call"}
          </button>
        </>
      ) : (
        <>
          {conn !== ConnectionState.Connected && <div className="mute">Reconnecting…</div>}
          {needSound && (
            <button className="sm" style={{ marginBottom: 6 }} onClick={() => room.startAudio().then(() => setNeedSound(!room.canPlaybackAudio))}>
              🔊 Tap to turn on sound
            </button>
          )}
          {people.map((p) => (
            <div className="person" key={p.identity}>
              <Avatar name={usernames[p.identity] || (p.name || "").replace(/ 🛡️$/, "")} size={28} speaking={p.isSpeaking} />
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
      <div ref={box} style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0 }} />
    </div>
  );
}
