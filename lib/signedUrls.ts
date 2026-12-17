import { supabase } from "@/lib/supabase";

// Picture links are signed (private bucket). A fresh link every time defeats the browser's cache,
// so the same picture got downloaded over and over. Keep each link and reuse it until near expiry.
const KEY = "wlc-signed-v1";
const LIFE = 3600; // seconds a link lives
const MARGIN = 600; // reuse only while at least this many seconds remain
type Entry = { url: string; exp: number };
let mem: Record<string, Entry> | null = null;

const read = (): Record<string, Entry> => {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { mem = {}; }
  return mem!;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const c = read();
  const now = Date.now() / 1000;
  const out: Record<string, string> = {};
  const need: string[] = [];
  for (const p of paths) {
    const e = c[p];
    if (e && e.exp - now > MARGIN) out[p] = e.url; else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from("chat-images").createSignedUrls(need, LIFE);
    for (const d of data || []) if (d.path && d.signedUrl) { c[d.path] = { url: d.signedUrl, exp: now + LIFE }; out[d.path] = d.signedUrl; }
    for (const k of Object.keys(c)) if (c[k].exp < now) delete c[k];
    save();
  }
  return out;
}
