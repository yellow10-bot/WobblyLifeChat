import * as THREE from "three";
import { World, type Env } from "./world";
import { Kids, seedKids } from "./kids";

declare global { interface Window { __xmasLow?: boolean; __xmasManual?: boolean; __xmasHour?: number; __xmasSeed?: number; __xmas?: unknown } }

/** day/night from the real clock: dawn 5:30-7:30, dusk 17:00-19:00 */
function envNow(): Env {
  const d = new Date();
  const h = window.__xmasHour ?? d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (h - a) / (b - a)));
  const day = h < 12 ? ramp(5.5, 7.5) : 1 - ramp(17, 19);
  return { night: 1 - day, dusk: day > 0 && day < 1 ? Math.sin(Math.PI * day) ** 2 : 0, hour: h };
}

/** Starts the 3D village inside `mount`. Throws if WebGL isn't available (the caller falls back to the flat scene). */
export function startVillage(mount: HTMLElement): () => void {
  const low = window.__xmasLow ?? (window.innerWidth < 700 || (navigator.hardwareConcurrency || 4) <= 2);
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 1.5));
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
  mount.appendChild(renderer.domElement);

  let world: World | undefined, kids: Kids | undefined, raf = 0;
  const cleanup: (() => void)[] = [];
  const teardown = () => {
    cancelAnimationFrame(raf);
    cleanup.forEach((f) => f());
    kids?.dispose(); world?.dispose();
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };

  try {
    if (window.__xmasManual) seedKids(window.__xmasSeed ?? 1);
    world = new World(low ? "low" : "high");
    const camera = new THREE.PerspectiveCamera(50, 1, 1, 1600);
    kids = new Kids(world, camera, low ? 4 : 6, low ? 0.55 : 0.7);
    const sway = { px: 0, py: 0, tx: 0, ty: 0 };
    const rig = { py: 12.6, pz: 35, ty: 3.4, tz: -4, sway: reduce ? 0 : 1 };

    const resize = () => {
      const w = mount.clientWidth || window.innerWidth, h = mount.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // wide screens see the whole village; tall (phone) screens get a closer camera, a wider lens and bigger Wobblys
      const a = camera.aspect, k = THREE.MathUtils.clamp((1.1 - a) / 0.65, 0, 1), L = THREE.MathUtils.lerp;
      const land = THREE.MathUtils.clamp((2 * Math.atan(0.8125 / a) * 180) / Math.PI, 42, 66);
      camera.fov = L(land, 62, k);
      rig.pz = L(35, 29, k); rig.py = L(12.6, 13.5, k); rig.ty = L(3.4, 2.6, k); rig.sway = reduce ? 0 : L(1, 0.4, k); rig.tz = L(-4, -1, k);
      kids!.setScale(L(1, 1.3, k));
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize); cleanup.push(() => window.removeEventListener("resize", resize));
    if (!reduce) {
      const onMove = (e: PointerEvent) => { sway.tx = (e.clientX / window.innerWidth - 0.5) * 2; sway.ty = (e.clientY / window.innerHeight - 0.5) * 2; };
      window.addEventListener("pointermove", onMove); cleanup.push(() => window.removeEventListener("pointermove", onMove));
    }

    let time = 0, last = performance.now(), envClock = 0;
    const tint = new THREE.Color();
    const place = () => {
      const s = 1 - Math.exp(-0.06 * 60 * 0.016);
      sway.px += (sway.tx - sway.px) * s; sway.py += (sway.ty - sway.py) * s;
      camera.position.set((Math.sin(time * 0.1) * 3.4 + sway.px * 2.6) * rig.sway, rig.py + (Math.sin(time * 0.07) * 0.35 - sway.py * 0.7) * rig.sway, rig.pz);
      camera.lookAt(camera.position.x * 0.2, rig.ty, rig.tz);
      camera.updateMatrixWorld();
    };
    const step = (dt: number) => {
      time += dt; envClock += dt;
      if (envClock > 0.5) { envClock = 0; world!.setEnv(envNow()); }
      world!.spriteTint(tint);
      world!.update(dt, camera, tint);
      kids!.update(dt, tint);
      place();
    };
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      step(dt);
      renderer.render(world!.scene, camera);
      raf = requestAnimationFrame(frame);
    };
    world.setEnv(envNow(), true);
    place();

    if (window.__xmasManual) {
      const w = world, kd = kids;
      window.__xmas = {
        step: (dt: number, n = 1) => { for (let i = 0; i < n; i++) step(dt); },
        render: () => renderer.render(w.scene, camera),
        setHour: (h: number) => { window.__xmasHour = h; w.setEnv(envNow(), true); },
        world: w, camera, kids: kd,
        get ready() { return kd.ready; },
        snap: () => kd.list.map((k) => ({ id: k.id, o: k.outfit, x: +k.x.toFixed(2), z: +k.z.toFixed(2), y: +k.y.toFixed(2), busy: k.busy, anim: k.anim, sp: +k.speed.toFixed(2), hold: k.hold?.kind ?? null, si: k.si, n: k.script.length, cool: +k.cool.toFixed(1) })),
      };
    } else {
      raf = requestAnimationFrame(frame);
      // if the GPU hiccups and drops the context, pause until the browser gives it back
      const el = renderer.domElement;
      const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); };
      const back = () => { last = performance.now(); raf = requestAnimationFrame(frame); };
      el.addEventListener("webglcontextlost", lost); el.addEventListener("webglcontextrestored", back);
      cleanup.push(() => { el.removeEventListener("webglcontextlost", lost); el.removeEventListener("webglcontextrestored", back); });
    }
  } catch (e) {
    teardown();
    throw e;
  }
  return teardown;
}
