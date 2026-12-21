import { NextResponse } from "next/server";
import { admin, userFrom } from "@/lib/server";
import { SECRET_CODE, norm } from "@/lib/xmas/secret";

// Someone typed Santa's code: if it is right, they are added to the secret chat. The database function does the counting
// (at most 10 people can get in this way, one at a time so the limit can't be beaten by two people at once).
export async function POST(req: Request) {
  const user = await userFrom(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (norm(String(b.code || "")) !== norm(SECRET_CODE)) return NextResponse.json({ status: "wrong" });

  const { data, error } = await admin().rpc("redeem_secret_code", { p_user: user.id });
  if (error || !data) return NextResponse.json({ error: "Couldn't check the code just now. Try again in a moment." }, { status: 500 });
  const r = data as { status: string; chat_id?: string };
  return NextResponse.json({ status: r.status, chatId: r.chat_id ?? null });
}
