import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { admin, userFrom } from "@/lib/server";

export async function POST(req: Request) {
  const user = await userFrom(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { chatId } = await req.json().catch(() => ({}));
  if (typeof chatId !== "string") return NextResponse.json({ error: "chatId required" }, { status: 400 });

  const sb = admin();
  const { data: p } = await sb.from("profiles").select("username,display_name,is_admin").eq("id", user.id).single();
  if (!p?.is_admin) {
    const { data: m } = await sb.from("chat_members").select("user_id").eq("chat_id", chatId).eq("user_id", user.id).maybeSingle();
    if (!m) return NextResponse.json({ error: "Not a member of this chat" }, { status: 403 });
  }

  const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: user.id,
    name: `${p?.display_name || p?.username || "user"}${p?.is_admin ? " 🛡️" : ""}`,
    ttl: "1h",
  });
  at.addGrant({ room: `chat-${chatId}`, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
  return NextResponse.json({ token: await at.toJwt(), url: process.env.LIVEKIT_URL });
}
