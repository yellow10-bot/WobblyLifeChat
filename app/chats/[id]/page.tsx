"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import Call from "@/components/Call";

type Person = { user_id: string; profiles: { username: string; display_name: string | null; is_admin: boolean } | null };
type Msg = { id: number; user_id: string; body: string; image_path: string | null; created_at: string; profiles: { username: string; display_name: string | null; is_admin: boolean } | null };

const nm = (p?: { username: string; display_name: string | null } | null) => p?.display_name || p?.username || "?";

const Badge = ({ on }: { on?: boolean }) =>
  on ? (
    <span title="Admin" style={{ marginLeft: 6, padding: "1px 6px", borderRadius: 6, background: "var(--accent)", color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: ".05em" }}>
      🛡️ ADMIN
    </span>
  ) : null;

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const me = session?.user.id;
  const [state, setState] = useState<"loading" | "member" | "outsider" | "requested">("loading");
  const [chat, setChat] = useState<{ name: string; owner_id: string; is_listed: boolean } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [members, setMembers] = useState<Person[]>([]);
  const [reqs, setReqs] = useState<Person[]>([]);
  const [text, setText] = useState("");
  const [addName, setAddName] = useState("");
  const [err, setErr] = useState("");
  const [outsiderName, setOutsiderName] = useState("");
  const [myAdmin, setMyAdmin] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const isOwner = !!me && chat?.owner_id === me;

  const loading = useRef(false);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const { data: c } = await supabase.from("chats").select("name,owner_id,is_listed").eq("id", id).maybeSingle();
      if (!c) {
        setState((s) => (s === "requested" ? s : "outsider"));
        return;
      }
      setChat(c);
      setState("member");
      const [m, p, r] = await Promise.all([
        supabase.from("messages").select("id,user_id,body,image_path,created_at,profiles(username,display_name,is_admin)").eq("chat_id", id).order("created_at", { ascending: false }).limit(200),
        supabase.from("chat_members").select("user_id,profiles(username,display_name,is_admin)").eq("chat_id", id),
        supabase.from("join_requests").select("user_id,profiles(username,display_name,is_admin)").eq("chat_id", id),
      ]);
      if (Array.isArray(m.data)) setMsgs([...(m.data as unknown as Msg[])].reverse());
      if (Array.isArray(p.data)) setMembers(p.data as unknown as Person[]);
      if (Array.isArray(r.data)) setReqs(r.data as unknown as Person[]);
    } catch (e) {
      console.error("load failed", e);
    } finally {
      loading.current = false;
    }
  }, [id]);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    load();
    supabase.rpc("is_admin").then(({ data }) => setMyAdmin(data === true));
    const ch = supabase
      .channel(`chat-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members", filter: `chat_id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "join_requests", filter: `chat_id=eq.${id}` }, load)
      .subscribe();
    // Fallback so a removed/approved person's screen updates even if realtime hiccups.
    const poll = setInterval(load, 15000);
    return () => {
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [uid, id, load]);

  useEffect(() => {
    // Braces matter: returning scrollIntoView()'s result makes React treat it as a cleanup function.
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  // Pictures are private: fetch short-lived signed links for any we don't have yet.
  useEffect(() => {
    const need = msgs.map((m) => m.image_path).filter((p): p is string => !!p && !urls[p]);
    if (!need.length) return;
    supabase.storage.from("chat-images").createSignedUrls(need, 3600).then(({ data }) => {
      if (!data) return;
      setUrls((u) => {
        const n = { ...u };
        for (const d of data) if (d.path && d.signedUrl) n[d.path] = d.signedUrl;
        return n;
      });
    });
  }, [msgs, urls]);

  // Shrink big photos before upload (keeps storage small); GIFs are sent as-is.
  const prep = async (file: File): Promise<{ blob: Blob; ext: string; type: string }> => {
    if (file.type === "image/gif") return { blob: file, ext: "gif", type: "image/gif" };
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("Couldn't read that picture.");
    return { blob, ext: "jpg", type: "image/jpeg" };
  };

  const sendPic = async (file: File | undefined | null) => {
    if (!file || sending) return;
    if (!file.type.startsWith("image/")) return setErr("That isn't a picture.");
    setErr(""); setSending(true);
    try {
      const { blob, ext, type } = await prep(file);
      if (blob.size > 5 * 1024 * 1024) throw new Error("That picture is too big (5 MB max).");
      const path = `${id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("chat-images").upload(path, blob, { contentType: type });
      if (up.error) throw new Error(up.error.message);
      const caption = text.trim();
      const { error } = await supabase.from("messages").insert({ chat_id: id, user_id: me, body: caption, image_path: path });
      if (error) { await supabase.storage.from("chat-images").remove([path]); throw new Error(error.message); }
      if (caption) setText("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send the picture.");
    } finally {
      setSending(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const requestJoin = async () => {
    setErr("");
    const { data, error } = await supabase.rpc("request_join", { p_chat: id });
    if (error) return setErr(error.message);
    setOutsiderName(data);
    setState("requested");
    load();
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    const { error } = await supabase.from("messages").insert({ chat_id: id, user_id: me, body });
    if (error) setErr(error.message);
  };

  const run = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    setErr("");
    const { error } = await p;
    if (error) setErr(error.message);
    else load();
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    await run(supabase.rpc("add_member", { p_chat: id, p_username: addName }));
    setAddName("");
  };

  const del = async () => {
    if (!window.confirm(`Delete "${chat?.name}" and all its messages for everyone? This can't be undone.`)) return;
    setErr("");
    const files = await supabase.storage.from("chat-images").list(id, { limit: 1000 });
    if (files.data?.length) await supabase.storage.from("chat-images").remove(files.data.map((f) => `${id}/${f.name}`));
    const { data, error } = await supabase.from("chats").delete().eq("id", id).select("id");
    if (error) return setErr(error.message);
    if (!data?.length) return setErr("Couldn't delete this chat.");
    window.location.href = "/chats";
  };

  const rename = async () => {
    const n = window.prompt("New name for this chat:", chat?.name || "");
    if (n === null) return;
    const name = n.trim();
    if (!name || name === chat?.name) return;
    await run(supabase.rpc("rename_chat", { p_chat: id, p_name: name }));
  };

  const copyLink = () => navigator.clipboard?.writeText(window.location.href).then(() => setErr("Link copied — people who open it can request to join."));

  if (!session || state === "loading") return null;

  if (state !== "member")
    return (
      <div className="center">
        <div className="card">
          <h1>{state === "requested" ? "Request sent" : "Join this chat?"}</h1>
          {state === "requested" ? (
            <div className="mute">
              Waiting for the owner of {outsiderName ? `"${outsiderName}"` : "this chat"} to approve you. This page
              updates automatically.
            </div>
          ) : (
            <>
              <div className="mute">You're not in this chat yet. Ask the owner to let you in.</div>
              <button onClick={requestJoin}>Request to join</button>
            </>
          )}
          {err && <div className="err">{err}</div>}
          <Link className="mute" href="/chats" prefetch={false}>← Your chats</Link>
        </div>
      </div>
    );

  return (
    <div className="chatlayout">
      <main className="main">
        <div className="chead">
          <Link href="/chats" prefetch={false}>←</Link>
          <b>
            {chat?.name}
            <Badge on={myAdmin} />
            {myAdmin && !members.some((m) => m.user_id === me) && <span className="mute"> · viewing as admin</span>}
          </b>
          <button className="ghost sm" onClick={copyLink}>Share link</button>
          {(isOwner || myAdmin) && (
            <button className="ghost sm" onClick={rename}>Rename</button>
          )}
          {(isOwner || myAdmin) && (
            <button className="ghost sm" onClick={del}>
              Delete chat
            </button>
          )}
        </div>
        <div className="msgs">
          {msgs.length === 0 && <div className="mute">No messages yet.</div>}
          {msgs.map((m) => (
            <div key={m.id} className={`msg ${m.user_id === me ? "me" : ""}`}>
              <b>{nm(m.profiles)}<Badge on={m.profiles?.is_admin} /></b>
              {m.image_path && (urls[m.image_path] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="pic" src={urls[m.image_path]} alt="" onClick={() => window.open(urls[m.image_path!], "_blank")} onLoad={() => endRef.current?.scrollIntoView({ block: "end" })} />
              ) : <div className="pic ph">Loading picture…</div>)}
              {m.body}
              <span className="t">{new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        {err && <div className="banner">{err}</div>}
        <form className="composer" onSubmit={send}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => sendPic(e.target.files?.[0])} />
          <button type="button" className="ghost" title="Send a picture" disabled={sending} onClick={() => fileRef.current?.click()}>{sending ? "…" : "📷"}</button>
          <input
            placeholder="Message (you can paste a picture too)"
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/"));
              if (f) { e.preventDefault(); sendPic(f); }
            }}
          />
          <button disabled={!text.trim() || sending}>Send</button>
        </form>
      </main>

      <aside className="rside">
        <Call chatId={id} />

        <div>
          <h3 className="mute" style={{ margin: "0 0 6px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".08em" }}>
            Members ({members.length})
          </h3>
          {members.map((p) => (
            <div className="person" key={p.user_id}>
              <span className="nm">
                {nm(p.profiles)}
                {p.user_id === chat?.owner_id ? " 👑" : ""}
                <Badge on={p.profiles?.is_admin} />
              </span>
              {isOwner && p.user_id !== me && (
                <button className="ghost sm" onClick={() => run(supabase.from("chat_members").delete().eq("chat_id", id).eq("user_id", p.user_id))}>
                  Remove
                </button>
              )}
            </div>
          ))}
          {!isOwner && !myAdmin && (
            <button className="ghost sm" style={{ marginTop: 8 }} onClick={async () => {
              await supabase.from("chat_members").delete().eq("chat_id", id).eq("user_id", me!);
              window.location.href = "/chats";
            }}>
              Leave chat
            </button>
          )}
        </div>

        {isOwner && (
          <>
            <div>
              <h3 className="mute" style={{ margin: "0 0 6px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".08em" }}>
                Requests ({reqs.length})
              </h3>
              {reqs.length === 0 && <div className="mute">No one waiting.</div>}
              {reqs.map((p) => (
                <div className="person" key={p.user_id}>
                  <span className="nm">{nm(p.profiles)}</span>
                  <button className="ok sm" onClick={() => run(supabase.rpc("approve_request", { p_chat: id, p_user: p.user_id }))}>
                    Let in
                  </button>
                  <button className="ghost sm" onClick={() => run(supabase.from("join_requests").delete().eq("chat_id", id).eq("user_id", p.user_id))}>
                    Deny
                  </button>
                </div>
              ))}
            </div>
            <label className="mute" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={!!chat?.is_listed}
                onChange={(e) => run(supabase.rpc("set_chat_listed", { p_chat: id, p_listed: e.target.checked }))}
              />
              Show this chat in "Find chats" so people can request to join
            </label>
            <form onSubmit={add}>
              <h3 className="mute" style={{ margin: "0 0 6px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".08em" }}>
                Add by username
              </h3>
              <div className="row">
                <input placeholder="username" value={addName} onChange={(e) => setAddName(e.target.value)} />
                <button className="sm" disabled={!addName.trim()}>Add</button>
              </div>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}
