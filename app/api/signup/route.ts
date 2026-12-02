import { NextResponse } from "next/server";
import { ADMIN_EMAIL, admin } from "@/lib/server";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");
  const username = String(b.username || "").trim().toLowerCase();
  const code = String(b.code || "").trim();

  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("Enter a valid email");
  if (password.length < 8) return bad("Password must be at least 8 characters");
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return bad("Username: 3-20 letters, numbers or _");

  const sb = admin();
  const isAdmin = !!ADMIN_EMAIL && email === ADMIN_EMAIL;

  if (!isAdmin) {
    if (!code) return bad("You need an invite code to sign up");
    const { data } = await sb.from("invites").select("code").eq("code", code).is("used_by", null).maybeSingle();
    if (!data) return bad("That invite code is invalid or already used", 403);
  }

  const { data: taken } = await sb.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) return bad("That username is taken", 409);

  const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !created.user) return bad(error?.message || "Could not create account", 409);
  const uid = created.user.id;

  const rollback = async (msg: string, status = 400) => {
    await sb.auth.admin.deleteUser(uid);
    return bad(msg, status);
  };

  const { error: pe } = await sb.from("profiles").insert({ id: uid, username });
  if (pe) return rollback(pe.message, 409);

  if (!isAdmin) {
    // Atomically claim the code so it can only be used once.
    const { data: claimed } = await sb
      .from("invites")
      .update({ used_by: uid, used_at: new Date().toISOString() })
      .eq("code", code)
      .is("used_by", null)
      .select("code");
    if (!claimed?.length) return rollback("That invite code was just used", 403);
  }
  return NextResponse.json({ ok: true });
}
