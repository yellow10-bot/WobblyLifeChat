"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/useSession";

type Chat = { id: string; name: string; owner_id: string };

export default function Chats() {
  const session = useSession();
  const router = useRouter();
  const [chats, setChats] = useState<Chat[]>([]);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.from("chats").select("id,name,owner_id").order("created_at", { ascending: false });
    setChats(data || []);
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    load();
    supabase
      .from("profiles")
      .select("username")
      .eq("id", uid)
      .single()
      .then(({ data }) => setUsername(data?.username || ""));
    const ch = supabase
      .channel(`my-chats-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, load)
      .subscribe();
    return () => {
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

  if (!session) return null;

  return (
    <div className="page">
      <div className="top">
        <h1>Your chats</h1>
        <span className="mute">@{username}</span>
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
        <h3>Chats ({chats.length})</h3>
        {chats.length === 0 && (
          <div className="mute">Nothing yet. Create a chat, or open a link someone sent you to request to join.</div>
        )}
        {chats.map((c) => (
          <Link key={c.id} className="chatrow" href={`/chats/${c.id}`} prefetch={false}>
            {c.name}
            {c.owner_id === session.user.id && <span className="mute"> · you own this</span>}
          </Link>
        ))}
      </div>

      {err && <div className="err">{err}</div>}
    </div>
  );
}
