import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "anon",
  {
    auth: {
      // Skip the cross-tab Web Lock; it can throw "lock was stolen" errors when
      // several requests refresh the token at once.
      lock: async (_name, _timeout, fn) => await fn(),
    },
  }
);

export const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || "").toLowerCase();
