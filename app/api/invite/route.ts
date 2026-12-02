import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { ADMIN_EMAIL, admin, userFrom } from "@/lib/server";

export async function POST(req: Request) {
  const user = await userFrom(req);
  if (!user || !ADMIN_EMAIL || user.email?.toLowerCase() !== ADMIN_EMAIL)
    return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const code = randomBytes(6).toString("hex");
  const { error } = await admin().from("invites").insert({ code });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ code, link: `${new URL(req.url).origin}/?code=${code}` });
}
