"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";
import Themed from "@/components/Themed";
import { Avatar, Confirm, Menu, Modal, Prompt } from "@/components/ui";
import ProfileEditor from "@/components/ProfileEditor";
import { deleteChat, leaveChat, renameChat } from "@/lib/chatActions";

type Chat = { id: string; name: string; owner_id: string; is_secret?: boolean };
type Listed = { id: string; name: string; owner_username: string; member_count: number; status: "member" | "requested" | "none" };

export default function Chats() {
  const session = useSession();
  const router = useRouter();
  const [chats, setChats] = useState<Chat[]>([]);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [found, setFound] = useState<Listed[]>([]);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [role, setRole] = useState("");
  const [roleNew, setRoleNew] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dlg, setDlg] = useState<null | { k: "rename" | "delete" | "leave"; c: Chat }>(null);
  const [newPw, setNewPw] = useState("");
  const [resetUser, setResetUser] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [people, setPeople] = useState<{ username: string; display_name: string | null }[]>([]);

  const load = useCallback(async () => {
    try {
      const [c, r, d] = await Promise.all([
        supabase.from("chats").select("id,name,owner_id,is_secret").order("created_at", { ascending: false }),
        supabase.from("join_requests").select("chat_id"),
        supabase.rpc("list_chats"),
      ]);
      if (Array.isArray(c.data)) setChats(c.data);
      if (Array.isArray(r.data)) {
        const counts: Record<string, number> = {};
        for (const row of r.data as { chat_id: string }[]) counts[row.chat_id] = (counts[row.chat_id] || 0) + 1;
        setPending(counts);
      }
      if (Array.isArray(d.data)) setFound(d.data as Listed[]);
    } catch (e) {
      console.error("load failed", e);
    }
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    load();
    supabase
      .from("profiles")
      .select("username,display_name,is_admin,role_title,role_seen")
      .eq("id", uid)
      .single()
      .then(({ data }) => {
        setUsername(data?.display_name || data?.username || "");
        setIsAdmin(!!data?.is_admin);
        setRole(data?.role_title || "");
        setRoleNew(!!data?.role_title && data?.role_seen === false);
      });
    const ch = supabase
      .channel(`my-chats-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "join_requests" }, () => void load())
      .subscribe();
    const poll = setInterval(() => { if (!document.hidden) void load(); }, 60000);
    const vis = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", vis);
      supabase.removeChannel(ch);
    };
  }, [uid, load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setErr("");
    const { data, error } = await supabase.rpc("create_chat", { p_name: name });
    if (error) return setErr(error.message);
    router.push(`/chats/${data}`);
  };

  const request = async (id: string) => {
    setErr("");
    const { error } = await supabase.rpc("request_join", { p_chat: id });
    if (error) setErr(error.message);
    load();
  };

  useEffect(() => {
    if (!isAdmin) return;
    supabase.from("profiles").select("username,display_name").order("username").then(({ data }) => {
      if (Array.isArray(data)) setPeople(data);
    });
  }, [isAdmin]);

  const changeMine = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setNote("");
    if (newPw.length < 8) return setErr("Password must be at least 8 characters");
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) return setErr(error.message);
    setNewPw("");
    setNote("Your password was changed.");
  };

  const resetTheirs = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setNote("");
    const res = await fetch("/api/admin/set-password", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ username: resetUser, password: resetPw }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(j.error || "Couldn't reset that password");
    setResetPw(""); setResetUser("");
    setNote(`Password reset for ${j.name}. Tell them the new one — they can change it after they sign in.`);
  };

  if (!session) return null;
  const toJoin = found.filter((f) => f.status !== "member");

  return (
    <div className="page">
      <Themed area="lobby" />
      {roleNew && (
        <Modal onClose={() => { setRoleNew(false); void supabase.rpc("ack_role"); }}>
          <h2>🧪 You're official!</h2>
          <div className="mute" style={{ fontSize: 14 }}>
            You've been named the <b>{role}</b> of EloWobblio's Chat Room. Thanks for testing it — your badge now shows next to your name.
          </div>
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <button onClick={() => { setRoleNew(false); void supabase.rpc("ack_role"); }}>Awesome!</button>
          </div>
        </Modal>
      )}
      {editing && <ProfileEditor userId={session.user.id} onClose={() => setEditing(false)} onSaved={() => {}} />}
      <div className="top">
        <h1>Your chats</h1>
        <button className="ghost sm" onClick={() => setEditing(true)} title="Edit your profile">✏️ Edit profile</button>
        <span className="mute">@{username}</span>
        {isAdmin && (
          <span title="Admin" style={{ padding: "1px 6px", borderRadius: 6, background: "var(--accent)", color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: ".05em" }}>
            🛡️ ADMIN
          </span>
        )}
        {role && !isAdmin && (
          <span title={role} style={{ padding: "1px 6px", borderRadius: 6, background: "#2f9e6e", color: "#fff", fontSize: 10, fontWeight: 700, letterSpacing: ".05em", textTransform: "uppercase" }}>
            🧪 {role}
          </span>
        )}
        <button
          className="ghost sm"
          onClick={async () => {
            await supabase.auth.signOut();
            router.replace("/");
          }}
        >
          Log out
        </button>
      </div>

      <form className="panel" onSubmit={create}>
        <h3>New chat</h3>
        <div className="row">
          <input placeholder="Chat name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <button disabled={!name.trim()}>Create</button>
        </div>
      </form>

      <div className="panel">
        <h3>Your chats ({chats.length})</h3>
        {chats.length === 0 && <div className="mute">You're not in any chats yet. Create one above, or request to join one below.</div>}
        {chats.map((c) => {
          const mine = c.owner_id === session.user.id;
          return (
            <div key={c.id} className="chatitem">
              <Avatar name={c.name} size={36} />
              <Link href={`/chats/${c.id}`} prefetch={false}>
                {c.name}
                {mine && <span className="mute"> · you own this</span>}
                {!!pending[c.id] && mine && (
                  <span style={{ color: "var(--accent)", fontWeight: 600 }}> · {pending[c.id]} waiting to join</span>
                )}
              </Link>
              <Menu
                label={`Options for ${c.name}`}
                items={mine || isAdmin ? [
                  { label: "Rename", icon: "✏️", onClick: () => setDlg({ k: "rename", c }) },
                  { label: "Delete chat", icon: "🗑️", danger: true, onClick: () => setDlg({ k: "delete", c }) },
                ] : [{ label: "Leave chat", icon: "🚪", danger: true, onClick: () => setDlg({ k: "leave", c }) }]}
              />
            </div>
          );
        })}
      </div>

      <div className="panel">
        <h3>Find chats to join ({toJoin.length})</h3>
        {toJoin.length === 0 && <div className="mute">No other chats yet.</div>}
        {toJoin.map((f) => (
          <div className="person" key={f.id}>
            <span className="nm">
              {f.name} <span className="mute">by @{f.owner_username} · {f.member_count} {f.member_count === 1 ? "member" : "members"}</span>
            </span>
            {f.status === "requested" ? (
              <span className="mute">Requested ✓</span>
            ) : (
              <button className="sm" onClick={() => request(f.id)}>
                Request to join
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>Change my password</h3>
        <form className="row" onSubmit={changeMine}>
          <input type="password" autoComplete="new-password" placeholder="New password (8+ characters)" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          <button disabled={newPw.length < 8}>Change</button>
        </form>
      </div>

      {isAdmin && (
        <div className="panel">
          <h3>🛡️ Reset someone&apos;s password</h3>
          <div className="mute" style={{ marginBottom: 6 }}>For people who forgot theirs. Pick them, type a new password, then tell it to them.</div>
          <form className="row" onSubmit={resetTheirs}>
            <input list="people" placeholder="username" value={resetUser} onChange={(e) => setResetUser(e.target.value)} />
            <datalist id="people">
              {people.map((p) => <option key={p.username} value={p.username}>{p.display_name || p.username}</option>)}
            </datalist>
            <input type="text" autoComplete="off" placeholder="New password (8+ characters)" value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
            <button disabled={!resetUser.trim() || resetPw.length < 8}>Reset</button>
          </form>
        </div>
      )}
      {note && <div className="mute" style={{ color: "var(--ok, #4ade80)" }}>{note}</div>}
      {err && <div className="err">{err}</div>}

      {dlg?.k === "rename" && (
        <Prompt title="Rename chat" initial={dlg.c.name} action="Save" onNo={() => setDlg(null)}
          onSubmit={async (v) => { const e = await renameChat(dlg.c.id, v); setDlg(null); if (e) setErr(e); else load(); }} />
      )}
      {dlg?.k === "delete" && (
        <Confirm title={`Delete "${dlg.c.name}"?`} action="Delete forever" onNo={() => setDlg(null)}
          body="This removes the chat, every message and every picture in it for everyone. It can't be undone."
          onYes={async () => { const e = await deleteChat(dlg.c.id); setDlg(null); if (e) setErr(e); else load(); }} />
      )}
      {dlg?.k === "leave" && (
        <Confirm title={`Leave "${dlg.c.name}"?`} action="Leave" onNo={() => setDlg(null)}
          body={dlg.c.is_secret ? "You won't be able to get back in with the code. Only EloWobblio can add you again." : "You'll lose access to it. You can ask to join again later."}
          onYes={async () => { const e = await leaveChat(dlg.c.id, session.user.id); setDlg(null); if (e) setErr(e); else load(); }} />
      )}
    </div>
  );
}
