"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/** Returns the session once known; redirects to the login page if signed out. */
export function useSession(): Session | null {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace("/");
      else setSession(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) router.replace("/");
      else
        setSession((prev) =>
          prev && prev.access_token === s.access_token && prev.user.id === s.user.id ? prev : s
        );
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);
  return session;
}
