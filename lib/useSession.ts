"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

const NEXT_KEY = "yc_next";

/** Where to send someone after they log in (e.g. the chat link they opened). */
export function takeNext(): string | null {
  try {
    const n = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return n && n.startsWith("/") && !n.startsWith("//") ? n : null;
  } catch {
    return null;
  }
}

function rememberNext() {
  try {
    const p = window.location.pathname + window.location.search;
    if (p !== "/") sessionStorage.setItem(NEXT_KEY, p);
  } catch {}
}

/** Returns the session once known; redirects to the login page if signed out. */
export function useSession(): Session | null {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const toLogin = () => {
      rememberNext();
      router.replace("/");
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) toLogin();
      else setSession(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) toLogin();
      else
        setSession((prev) =>
          prev && prev.access_token === s.access_token && prev.user.id === s.user.id ? prev : s
        );
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);
  return session;
}
