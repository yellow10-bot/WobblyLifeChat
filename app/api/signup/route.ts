import { NextResponse } from "next/server";
import { admin } from "@/lib/server";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

// Open sign-up: anyone can create an account. Accounts are created server-side
// so they're auto-confirmed (no email step) and always get a profile.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");
  const typedName = String(b.username || "").trim(); // shown as typed (capitals kept)
  const username = typedName.toLowerCase(); // used for lookups and uniqueness

  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("Enter a valid email");
  if (password.length < 8) return bad("Password must be at least 8 characters");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(typedName)) return bad("Username: 3-20 letters, numbers or _");

  if (username.includes("admin")) return bad("Usernames can't include \"admin\"");

  const sb = admin();
  const { data: taken } = await sb.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) return bad("That username is taken", 409);

  const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !created.user) return bad(error?.message || "Could not create account", 409);

  const { error: pe } = await sb.from("profiles").insert({ id: created.user.id, username, display_name: typedName });
  if (pe) {
    await sb.auth.admin.deleteUser(created.user.id);
    return bad(pe.message, 409);
  }
  return NextResponse.json({ ok: true });
}
