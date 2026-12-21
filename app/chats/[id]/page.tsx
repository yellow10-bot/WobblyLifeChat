"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { signedUrls } from "@/lib/signedUrls";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import Call from "@/components/Call";
import Themed from "@/components/Themed";
import { Avatar, Confirm, Menu, Modal, Prompt, rememberWobbly, wobName } from "@/components/ui";
import ProfileEditor from "@/components/ProfileEditor";
import { deleteChat, removeMember, renameChat } from "@/lib/chatActions";

type Person = { user_id: string; joined_at?: string; profiles: { username: string; display_name: string | null; is_admin: boolean; role_title?: string | null; created_at?: string; wobbly?: string | null } | null };
type Msg = { id: number; user_id: string; body: string; image_path: string | null; created_at: string; profiles: { username: string; display_name: string | null; is_admin: boolean; role_title?: string | null; wobbly?: string | null } | null };

const nm = (p?: { username: string; display_name: string | null } | null) => p?.display_name || p?.username || "?";

const Badge = ({ on, role }: { on?: boolean; role?: string | null }) =>
  on ? (
    <span title="Admin" style={{ marginLeft: 6, padding: "1px 6px", borderRadius: 6, background: "var(--accent)", color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: ".05em" }}>
      🛡️ ADMIN
    </span>
  ) : role ? (
    <span title={role} style={{ marginLeft: 6, padding: "1px 6px", borderRadius: 6, background: "#2f9e6e", color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: ".05em", textTransform: "uppercase" }}>
      🧪 {role}
    </span>
  ) : null;

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const me = session?.user.id;
  const [state, setState] = useState<"loading" | "member" | "outsider" | "requested">("loading");
  const [chat, setChat] = useState<{ name: string; owner_id: string; is_listed: boolean; is_secret: boolean } | null>(null);
  const [spots, setSpots] = useState<{ used: number; max: number } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [members, setMembers] = useState<Person[]>([]);
  const [reqs, setReqs] = useState<Person[]>([]);
  const [text, setText] = useState("");
  const [addName, setAddName] = useState("");
  const [err, setErr] = useState("");
  const [outsiderName, setOutsiderName] = useState("");
  const [myAdmin, setMyAdmin] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dlg, setDlg] = useState<null | { k: "rename" | "delete" | "leave" } | { k: "remove" | "profile"; p: Person }>(null);
  const [reacts, setReacts] = useState<{ message_id: number; user_id: string; emoji: string }[]>([]);
  const [online, setOnline] = useState<Record<string, boolean>>({});
  const [typers, setTypers] = useState<string[]>([]);
  const presRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyped = useRef(0);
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
      const { data: c } = await supabase.from("chats").select("name,owner_id,is_listed,is_secret").eq("id", id).maybeSingle();
      if (!c) {
        setState((s) => (s === "requested" ? s : "outsider"));
        return;
      }
      setChat(c);
      setState("member");
      if (c.is_secret) supabase.rpc("secret_spots").then(({ data }) => setSpots(data && typeof data === "object" ? (data as { used: number; max: number }) : null));
      const [m, p, r, rx] = await Promise.all([
        supabase.from("messages").select("id,user_id,body,image_path,created_at,profiles!messages_user_id_fkey(username,display_name,is_admin,role_title,wobbly)").eq("chat_id", id).order("created_at", { ascending: false }).limit(200),
        supabase.from("chat_members").select("user_id,joined_at,profiles(username,display_name,is_admin,role_title,created_at,wobbly)").eq("chat_id", id),
        supabase.from("join_requests").select("user_id,profiles(username,display_name,is_admin,role_title,wobbly)").eq("chat_id", id),
        supabase.from("message_reactions").select("message_id,user_id,emoji").eq("chat_id", id),
      ]);
      // remember the colours people picked before anything draws an avatar
      for (const row of [...((m.data as any[]) || []), ...((p.data as any[]) || []), ...((r.data as any[]) || [])]) {
        if (row?.profiles) rememberWobbly(row.profiles.username, row.profiles.wobbly);
      }
      if (Array.isArray(rx.data)) setReacts(rx.data);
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
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions", filter: `chat_id=eq.${id}` }, load)
      .subscribe();
    // Who's here + who's typing (live only, nothing is stored).
    const pres = supabase.channel(`here-${id}`, { config: { presence: { key: uid } } });
    presRef.current = pres;
    const sync = () => {
      const st = pres.presenceState() as Record<string, { typing?: boolean; name?: string }[]>;
      const on: Record<string, boolean> = {};
      const ty: string[] = [];
      for (const [k, v] of Object.entries(st)) {
        on[k] = true;
        if (k !== uid && v.some((x) => x.typing)) ty.push(v.find((x) => x.typing)?.name || "Someone");
      }
      setOnline(on); setTypers(ty);
    };
    pres.on("presence", { event: "sync" }, sync).subscribe((status) => {
      if (status === "SUBSCRIBED") pres.track({ typing: false, name: "" });
    });
    // Fallback so a removed/approved person's screen updates even if realtime hiccups.
    const poll = setInterval(() => { if (!document.hidden) void load(); }, 60000);
    const vis = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", vis);
      supabase.removeChannel(ch);
      supabase.removeChannel(pres);
      presRef.current = null;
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
    signedUrls(need).then((got) => {
      setUrls((u) => ({ ...u, ...got }));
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

  const react = async (mid: number, emoji: string) => {
    const mine = reacts.some((r) => r.message_id === mid && r.user_id === me && r.emoji === emoji);
    setReacts((rs) => mine ? rs.filter((r) => !(r.message_id === mid && r.user_id === me && r.emoji === emoji)) : [...rs, { message_id: mid, user_id: me!, emoji }]);
    const q = mine
      ? supabase.from("message_reactions").delete().eq("message_id", mid).eq("user_id", me!).eq("emoji", emoji)
      : supabase.from("message_reactions").insert({ message_id: mid, chat_id: id, user_id: me, emoji });
    const { error } = await q;
    if (error) { setErr(error.message); load(); }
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

  const doRename = async (name: string) => {
    const e = await renameChat(id, name);
    setDlg(null);
    if (e) setErr(e); else load();
  };
  const doLeave = async () => {
    await supabase.from("chat_members").delete().eq("chat_id", id).eq("user_id", me!);
    window.location.href = "/chats";
  };
  const doDelete = async () => {
    const e = await deleteChat(id);
    if (e) { setDlg(null); return setErr(e); }
    window.location.href = "/chats";
  };
  const doRemove = async (p: Person) => {
    const e = await removeMember(id, p.user_id);
    setDlg(null);
    if (e) setErr(e); else load();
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
      <Themed area="chat" />
      <main className="main">
        <div className="chead">
          <Link href="/chats" prefetch={false}>←</Link>
          <b>
            {chat?.name}
            <Badge on={myAdmin} />
            {myAdmin && !members.some((m) => m.user_id === me) && <span className="mute"> · viewing as admin</span>}
          </b>
          <button className="ghost sm" onClick={copyLink}>🔗 Share link</button>
          <Menu
            label="Chat options"
            items={isOwner || myAdmin ? [
              { label: "Rename chat", icon: "✏️", onClick: () => setDlg({ k: "rename" }) },
              { label: "Delete chat", icon: "🗑️", danger: true, onClick: () => setDlg({ k: "delete" }) },
            ] : []}
          />
        </div>
        <div className="msgs">
          {msgs.length === 0 && (
            <div className="hello">
              <Avatar name={me} size={72} />
              <div style={{ fontWeight: 700, marginTop: 8 }}>It's quiet in here…</div>
              <div className="mute">Say hi, or send a picture 📷</div>
            </div>
          )}
          {msgs.map((m) => (
            <div key={m.id} className={`msgrow ${m.user_id === me ? "me" : ""}`}>
              <Avatar name={m.profiles?.username} size={34} />
              <div className="bubble">
                <b style={{ color: m.user_id === me ? "var(--accent)" : "var(--mute)", fontSize: 13 }}>{nm(m.profiles)}<Badge on={m.profiles?.is_admin} role={m.profiles?.role_title} /></b>
                {m.image_path && (urls[m.image_path] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="pic" loading="lazy" src={urls[m.image_path]} alt="" onClick={() => window.open(urls[m.image_path!], "_blank")} onLoad={() => endRef.current?.scrollIntoView({ block: "end" })} />
                ) : <div className="pic ph">Loading picture…</div>)}
                {m.body}
                <span className="t">{new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <div className="reacts">
                  {Array.from(new Set(reacts.filter((r) => r.message_id === m.id).map((r) => r.emoji))).map((em) => {
                    const who = reacts.filter((r) => r.message_id === m.id && r.emoji === em);
                    const mine = who.some((r) => r.user_id === me);
                    return <button key={em} className={`chip ${mine ? "mine" : ""}`} onClick={() => react(m.id, em)}>{em} {who.length}</button>;
                  })}
                  <span className="addreact">
                    <button className="chip" aria-label="Add reaction">😊+</button>
                    <span className="picker">{["👍", "❤️", "😂", "😮", "😢", "🎉"].map((em) => <button key={em} onClick={() => react(m.id, em)}>{em}</button>)}</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        {typers.length > 0 && (
          <div className="typing"><span className="dots3"><i /><i /><i /></span> {typers.slice(0, 2).join(" & ")} {typers.length > 1 ? "are" : "is"} typing…</div>
        )}
        {err && <div className="banner">{err}</div>}
        <form className="composer" onSubmit={send}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => sendPic(e.target.files?.[0])} />
          <button type="button" className="ghost" title="Send a picture" disabled={sending} onClick={() => fileRef.current?.click()}>{sending ? "…" : "📷"}</button>
          <input
            placeholder="Message (you can paste a picture too)"
            value={text}
            maxLength={2000}
            onChange={(e) => {
              setText(e.target.value);
              const now = Date.now();
              if (now - lastTyped.current > 2000) {
                lastTyped.current = now;
                const mp = members.find((x) => x.user_id === me)?.profiles;
                presRef.current?.track({ typing: true, name: mp?.display_name || mp?.username || "Someone" });
                setTimeout(() => presRef.current?.track({ typing: false, name: "" }), 3000);
              }
            }}
            onPaste={(e) => {
              const f = Array.from(e.clipboardData.files).find((x) => x.type.startsWith("image/"));
              if (f) { e.preventDefault(); sendPic(f); }
            }}
          />
          <button disabled={!text.trim() || sending}>Send</button>
        </form>
      </main>

      <aside className="rside">
        <Call chatId={id} usernames={Object.fromEntries(members.map((m) => [m.user_id, m.profiles?.username || ""]))} />

        <div>
          <h3 className="mute" style={{ margin: "0 0 6px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".08em" }}>
            Members ({members.length})
          </h3>
          {members.map((p) => (
            <div className="person" key={p.user_id}>
              <span className="avwrap"><Avatar name={p.profiles?.username} size={30} />{online[p.user_id] && <i className="onl" title="Here now" />}</span>
              <span className="nm">
                {nm(p.profiles)}
                {p.user_id === chat?.owner_id ? " 👑" : ""}
                <Badge on={p.profiles?.is_admin} role={p.profiles?.role_title} />
              </span>
              <Menu
                label={`Options for ${nm(p.profiles)}`}
                items={[
                  { label: "View profile", icon: "👤", onClick: () => setDlg({ k: "profile", p }) },
                  ...(p.user_id === me ? [{ label: "Edit my profile", icon: "✏️", onClick: () => setEditing(true) }] : []),
                  ...(isOwner && p.user_id !== me ? [{ label: "Remove from chat", icon: "🚪", danger: true, onClick: () => setDlg({ k: "remove", p }) }] : []),
                ]}
              />
            </div>
          ))}
          {!isOwner && !myAdmin && (
            <button className="ghost sm" style={{ marginTop: 8 }} onClick={() => (chat?.is_secret ? setDlg({ k: "leave" }) : void doLeave())}>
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
            {chat?.is_secret ? (
              <div className="mute" style={{ fontSize: 13 }}>
                🤫 Secret chat: it never shows up in "Find chats", and people get in with Santa's code{spots ? ` (${spots.used} of ${spots.max} spots used)` : ""}. You can also add people by username below.
              </div>
            ) : (
              <label className="mute" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={!!chat?.is_listed}
                  onChange={(e) => run(supabase.rpc("set_chat_listed", { p_chat: id, p_listed: e.target.checked }))}
                />
                Show this chat in "Find chats" so people can request to join
              </label>
            )}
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

      {editing && me && <ProfileEditor userId={me} onClose={() => setEditing(false)} onSaved={load} />}
      {dlg?.k === "rename" && <Prompt title="Rename chat" initial={chat?.name || ""} action="Save" onSubmit={doRename} onNo={() => setDlg(null)} />}
      {dlg?.k === "delete" && (
        <Confirm title={`Delete "${chat?.name}"?`} action="Delete forever" onYes={doDelete} onNo={() => setDlg(null)}
          body="This removes the chat, every message and every picture in it for everyone. It can't be undone." />
      )}
      {dlg?.k === "leave" && (
        <Confirm title={`Leave "${chat?.name}"?`} action="Leave" onYes={doLeave} onNo={() => setDlg(null)}
          body="You won't be able to get back in with the code. Only EloWobblio can add you again." />
      )}
      {dlg?.k === "remove" && (
        <Confirm title={`Remove ${nm(dlg.p.profiles)}?`} action="Remove" onYes={() => doRemove(dlg.p)} onNo={() => setDlg(null)}
          body={chat?.is_secret ? "They'll lose access to this chat, and the code won't let them back in." : "They'll lose access to this chat. They can ask to join again later."} />
      )}
      {dlg?.k === "profile" && (() => {
        const p = dlg.p;
        const who = p.profiles;
        const count = msgs.filter((m) => m.user_id === p.user_id).length;
        const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "—");
        return (
          <Modal onClose={() => setDlg(null)}>
            <div className="profile">
              <Avatar name={who?.username} size={96} />
              <div className="big">{nm(who)}<Badge on={who?.is_admin} role={who?.role_title} /></div>
              <div className="mute">@{who?.username}</div>
              <dl>
                <dt>Wobbly</dt><dd style={{ textTransform: "capitalize" }}>{wobName(who?.username)}</dd>
                <dt>Role here</dt><dd>{p.user_id === chat?.owner_id ? "👑 Owner" : who?.is_admin ? "🛡️ Admin" : who?.role_title ? `🧪 ${who.role_title}` : "Member"}</dd>
                <dt>In this chat since</dt><dd>{fmt(p.joined_at)}</dd>
                <dt>Account made</dt><dd>{fmt(who?.created_at)}</dd>
                <dt>Recent messages</dt><dd>{count}</dd>
              </dl>
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="ghost" onClick={() => setDlg(null)}>Close</button>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
