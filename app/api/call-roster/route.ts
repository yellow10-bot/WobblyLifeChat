import { NextResponse } from "next/server";
import { RoomServiceClient, TrackType } from "livekit-server-sdk";
import { admin, userFrom } from "@/lib/server";

// Who is in this chat's voice call right now — visible to members even if they haven't joined.
export async function POST(req: Request) {
  const user = await userFrom(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { chatId } = await req.json().catch(() => ({}));
  if (typeof chatId !== "string") return NextResponse.json({ error: "chatId required" }, { status: 400 });

  const sb = admin();
  const { data: me } = await sb.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) {
    const { data: m } = await sb.from("chat_members").select("user_id").eq("chat_id", chatId).eq("user_id", user.id).maybeSingle();
    if (!m) return NextResponse.json({ error: "Not a member of this chat" }, { status: 403 });
  }

  const url = (process.env.LIVEKIT_URL || "").replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  if (!url) return NextResponse.json({ people: [] });
  try {
    const svc = new RoomServiceClient(url, process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);
    const list = await svc.listParticipants(`chat-${chatId}`);
    const ids = list.map((p) => p.identity);
    const { data: profs } = ids.length
      ? await sb.from("profiles").select("id,username,display_name,is_admin").in("id", ids)
      : { data: [] as { id: string; username: string; display_name: string | null; is_admin: boolean }[] };
    const people = list.map((p) => {
      const pr = profs?.find((x) => x.id === p.identity);
      const mic = p.tracks.find((t) => t.type === TrackType.AUDIO);
      return { id: p.identity, username: pr?.username || "", name: pr?.display_name || pr?.username || p.name || "?", admin: !!pr?.is_admin, muted: !mic || mic.muted };
    });
    return NextResponse.json({ people });
  } catch {
    return NextResponse.json({ people: [] }); // room doesn't exist yet = nobody's in it
  }
}
