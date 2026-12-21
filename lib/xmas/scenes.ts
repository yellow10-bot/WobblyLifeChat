// The things that happen on the street every so often: a parcel delivery, a pizza delivery, a snowball fight, carol singers ...
// One scene at a time, picked at random every minute or so. Nothing is staged under prefers-reduced-motion, and nothing during the secret-code nights.
import { Puffs, type Kit, type Scene, type SceneCtx } from "./sceneKit";
import { startDelivery } from "./sceneDelivery";
import { startSnowball } from "./sceneSnow";
import { startCarol } from "./sceneCarol";
import { startPizza } from "./scenePizza";

export type SceneName = "delivery" | "pizza" | "snowball" | "carol";
interface Def { name: SceneName; weight: number; start: (kit: Kit, opt?: Record<string, number>) => Scene | null; canRun?: (ctx: SceneCtx) => boolean }
const DEFS: Def[] = [
  { name: "snowball", weight: 2, start: (k) => startSnowball(k) },
  { name: "carol", weight: 2, start: (k) => startCarol(k) },
  { name: "delivery", weight: 3, start: (k, o) => startDelivery(k, { house: o?.house }), canRun: (c) => !c.whiteOnRoad() },
  { name: "pizza", weight: 3, start: (k, o) => startPizza(k, { house: o?.house }), canRun: (c) => !c.vanOnRoad() },
];

export interface Scenes {
  /** call once a frame with the street clock */
  update(time: number, dt: number): void;
  /** begin a scene now (for tests, or to show one off); false if it could not start */
  start(name: SceneName, time: number, opt?: Record<string, number>): boolean;
  stop(): void;
  active(): string | null; current(): Scene | null;
  /** a scene that has been picked but is waiting for the road to clear (the traffic keeps clear of it meanwhile) */
  pending(): string | null;
  /** whether scenes begin by themselves */
  auto: boolean;
  names: SceneName[];
  puffs: Puffs;
}

export function createScenes(ctx: SceneCtx, auto: boolean, reduce: boolean): Scenes {
  const puffs = new Puffs(ctx.sc, ctx.puffTex, 40, ctx.own), kit: Kit = { ...ctx, puffs };
  let cur: Scene | null = null, t0 = 0, nextAt = 18 + Math.random() * 10, last = "", wait: { d: Def; until: number } | null = null;
  const stop = (time: number, wait: number) => { if (cur) { cur.stop(); cur = null; puffs.clear(); } nextAt = time + wait; };
  const begin = (d: Def, time: number, opt?: Record<string, number>) => {
    const s = d.start(kit, opt); if (!s) return false;
    cur = s; t0 = time; last = d.name; return true;
  };
  const pick = (time: number) => {
    const ok = DEFS.filter((d) => DEFS.length < 2 || d.name !== last);
    let r = Math.random() * ok.reduce((a, d) => a + d.weight, 0);
    for (const d of ok) {
      r -= d.weight; if (r > 0) continue;
      if (d.canRun && !d.canRun(ctx)) { wait = { d, until: time + 75 }; return true; }   // e.g. the big white pickup is still driving through: let it go, then start
      return begin(d, time);
    }
    return false;
  };
  const self: Scenes = {
    auto, names: DEFS.map((d) => d.name), puffs,
    update(time, dt) {
      puffs.night = ctx.night(); puffs.tick(dt);
      if (cur) {
        if (ctx.codeBusy()) { stop(time, 60); return; }
        if (!cur.update(time - t0, dt)) stop(time, 40 + Math.random() * 60);
      } else if (wait) {
        if (ctx.codeBusy() || time > wait.until) { wait = null; nextAt = time + 10; }
        else if (!wait.d.canRun || wait.d.canRun(ctx)) { const d = wait.d; wait = null; if (!begin(d, time)) nextAt = time + 8; }
      } else if (self.auto && !reduce && time >= nextAt) {
        if (ctx.codeBusy() || !pick(time)) nextAt = time + 8;
      }
    },
    start(name, time, opt) { const d = DEFS.find((x) => x.name === name); if (!d || (d.canRun && !d.canRun(ctx))) return false; if (cur) stop(time, 30); return begin(d, time, opt); },
    stop() { wait = null; if (cur) { cur.stop(); cur = null; puffs.clear(); } },
    active: () => (cur ? cur.name : null), current: () => cur, pending: () => (wait ? wait.d.name : null),
  };
  ctx.own({ dispose: () => { self.stop(); puffs.dispose(); } });
  return self;
}
