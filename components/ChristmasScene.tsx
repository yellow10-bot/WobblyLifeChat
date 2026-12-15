"use client";
import { useEffect, useRef, useState } from "react";
import ChristmasFlat from "@/components/ChristmasFlat";

/** The 3D Christmas village. Falls back to the flat 2D scene if this browser can't do WebGL. */
export default function ChristmasScene() {
  const mount = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    let dead = false;
    let stop: (() => void) | undefined;
    (async () => {
      try {
        const mod = await import("@/lib/xmas/engine");
        if (dead || !mount.current) return;
        stop = mod.startVillage(mount.current);
      } catch (e) {
        console.warn("3D village unavailable, using the flat one", e);
        if (!dead) setFlat(true);
      }
    })();
    return () => { dead = true; stop?.(); };
  }, []);
  if (flat) return <ChristmasFlat />;
  return <div ref={mount} style={{ position: "fixed", inset: 0, zIndex: -1, pointerEvents: "none" }} aria-hidden />;
}
