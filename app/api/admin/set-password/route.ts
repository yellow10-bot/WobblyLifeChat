import { NextResponse } from "next/server";
import { admin, userFrom } from "@/lib/server";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Admin-only: set a new password for someone who forgot theirs (no email needed).
export async function POST(req: Request) {
  const me = await userFrom(req);
  if (!me) return bad("Not signed in", 401);
  const sb = admin();
  const { data: mine } = await sb.from("profiles").select("is_admin").eq("id", me.id).maybeSingle();
  if (!mine?.is_admin) return bad("Admins only", 403);

  const b = await req.json().catch(() => ({}));
  const username = String(b.username || "").trim().toLowerCase();
  const password = String(b.password || "");
  if (password.length < 8) return bad("Password must be at least 8 characters");

  const { data: target } = await sb.from("profiles").select("id,display_name,username").eq("username", username).maybeSingle();
  if (!target) return bad("No one has that username", 404);

  const { error } = await sb.auth.admin.updateUserById(target.id, { password });
  if (error) return bad(error.message);
  return NextResponse.json({ ok: true, name: target.display_name || target.username });
}
