// A snowball fight on the sidewalk: two on two, scooping, winding up, throwing across a dozen units of pavement. Some throws hit (the target staggers and snow bursts),
// some miss and splat on the ground. Afterwards everybody waves and walks off to the left.
import * as THREE from "three";
import { Actor, Track, sstep, type V2 } from "./actors";
import { WINTER } from "./wobbly3d";
import { snowballGeo, snowballMat } from "./sceneProps";
import type { Kit, Scene } from "./sceneKit";

const lerp = THREE.MathUtils.lerp;
interface Player { a: Actor; team: number; spot: V2; track: Track; throws: number[]; hits: number[]; ball: THREE.Mesh }
interface Throw { from: number; to: number; t: number; hit: boolean; flight: number; miss: V2; done: boolean; start?: THREE.Vector3 }

export function startSnowball(kit: Kit): Scene | null {
  const ctx = kit, A = ctx.alongYaw, H_ALONG = A;
  const S = (t: number, off: number): V2 => { const p = ctx.at(t, off); return [p.x, p.z]; };
  const spots: [number, number, number][] = ctx.low
    ? [[0, 27.6, 24.5], [1, 40.6, 24.0]]
    : [[0, 27.0, 22.6], [0, 29.9, 24.6], [1, 40.6, 22.4], [1, 43.5, 24.5]];
  const base = Math.floor(Math.random() * WINTER.length), pick = Math.floor(Math.random() * 2);
  const order = spots.map((_, i) => i);
  const T_IN = 3.6, T_FIGHT = 26, T_END = T_IN + T_FIGHT;
  // ---- the players
  const P: Player[] = order.map((i) => {
    const [team, t, off] = spots[i], a = new Actor(WINTER[(base + i * 3 + pick) % WINTER.length], ctx.groundAt);
    ctx.sc.add(a.w.root); ctx.folk.push(a);
    const ball = new THREE.Mesh(snowballGeo, snowballMat); ball.scale.setScalar(2.6); ball.position.set(0, -0.62, 0.15); ball.visible = false; a.w.hands[0].add(ball);
    const start: V2 = team === 0 ? S(t - 13, off + 1.2) : S(t + 17, off + 0.8);
    return { a, team, spot: S(t, off), track: new Track(start[0], start[1], team === 0 ? H_ALONG : H_ALONG + Math.PI), throws: [], hits: [], ball };
  });
  const foes = (p: Player) => P.filter((q) => q.team !== p.team);
  // ---- who throws at whom, and when (a throw every three to four seconds each, taking turns)
  const TH: Throw[] = [];
  P.forEach((p, i) => {
    let t = T_IN + 1.6 + i * 0.9 + Math.random() * 0.5;
    while (t < T_END - 1.2) {
      const fs = foes(p), to = P.indexOf(fs[Math.floor(Math.random() * fs.length)]), hit = Math.random() < 0.5, d = Math.hypot(P[to].spot[0] - p.spot[0], P[to].spot[1] - p.spot[1]);
      const m: V2 = [P[to].spot[0] + (Math.random() - 0.5) * 6, P[to].spot[1] + (Math.random() - 0.5) * 4];
      TH.push({ from: i, to, t, hit, flight: d / 15 + 0.15, miss: m, done: false }); p.throws.push(t); if (hit) P[to].hits.push(t + d / 15 + 0.15);
      t += 3.1 + Math.random() * 1.5;
    }
  });
  // ---- each player's script
  const face = (p: Player, q: Player) => Math.atan2(q.spot[0] - p.spot[0], q.spot[1] - p.spot[1]);
  P.forEach((p, i) => {
    const tr = p.track, foe = foes(p)[0], f0 = face(p, foe);
    tr.show(0.0);
    tr.walk([p.spot], { speed: 5.4 }); tr.stand(Math.max(0, T_IN - tr.end), f0);
    const tF0 = tr.end;
    tr.stand(T_FIGHT, f0, (u, s, a) => {
      const T = s + tF0;
      // where he is in his throwing cycle: scooping up snow, winding up, letting go (and cheering when it lands); whether a snowball is landing on him or flying close past him
      let sc = 0, wd = 0, rl = 0, tgt = f0, held = false, cheer = 0, cheerT = 0, flinch = 0, fSide = 1;
      for (const e of TH) if (e.from === i) {
        const k = e.t;
        sc = Math.max(sc, sstep(k - 1.9, k - 1.45, T) * (1 - sstep(k - 1.05, k - 0.8, T)));
        wd = Math.max(wd, sstep(k - 1.0, k - 0.45, T) * (1 - sstep(k - 0.2, k - 0.1, T)));
        rl = Math.max(rl, sstep(k - 0.2, k - 0.06, T) * (1 - sstep(k + 0.22, k + 0.75, T)));
        if (T > k - 2 && T < k + 1) tgt = face(p, P[e.to]);
        if (T > k - 1.2 && T < k - 0.02) held = true;
        if (e.hit) { const c = sstep(k + e.flight + 0.05, k + e.flight + 0.3, T) * (1 - sstep(k + e.flight + 1.0, k + e.flight + 1.5, T)); if (c > cheer) { cheer = c; cheerT = T - (k + e.flight); } }
      }
      for (const e of TH) if (e.to === i && !e.hit && Math.hypot(e.miss[0] - p.spot[0], e.miss[1] - p.spot[1]) < 3.4) {
        const tm = e.t + e.flight, f = sstep(tm - 0.4, tm - 0.12, T) * (1 - sstep(tm + 0.1, tm + 0.6, T)); if (f > flinch) { flinch = f; fSide = Math.sign(p.spot[1] - e.miss[1]) || 1; }
      }
      let fl = 0, hop = 0; for (const h of p.hits) { fl = Math.max(fl, sstep(h, h + 0.1, T) * (1 - sstep(h + 0.3, h + 0.95, T))); if (T > h && T < h + 0.4) hop = Math.max(hop, 0.2 * Math.sin((Math.PI * (T - h)) / 0.4)); }
      const idle = 1 - Math.min(1, sc + wd + rl);
      a.wantHeading = tgt;
      a.arms[0] = -0.55 * sc + 0.8 * wd - 2.5 * rl; a.arms[1] = -0.32 * idle - 0.1 * sc - 1.55 * wd - 0.25 * rl;
      a.arms[2] = -0.55 * sc - 0.6 * wd - 0.5 * rl; a.arms[3] = 0.32 * idle + 0.2 * sc + 0.9 * wd + 0.9 * rl;
      a.lean = 0.45 * sc - 0.1 * wd + 0.25 * rl; a.crouch = 0.5 * sc; a.twist = -0.55 * wd + 0.45 * rl; a.armRate = rl > 0.01 || wd > 0.01 ? 30 : 11;
      a.lunge = -(0.3 * wd + 0.75 * rl);                                   // the left foot steps into the throw, the weight goes from the back foot to the front one
      a.zeta = rl > 0.01 ? 0.5 : 0.8;                                      // the arm whips through and settles
      p.ball.visible = held;
      if (cheer > 0) {                                                     // it landed: both arms up and a little skip for joy
        for (const j of [0, 2]) a.arms[j] = lerp(a.arms[j], -2.65, cheer); a.arms[1] = lerp(a.arms[1], -0.3, cheer); a.arms[3] = lerp(a.arms[3], 0.3, cheer);
        a.lean = lerp(a.lean, -0.12, cheer); a.crouch *= 1 - cheer; a.twist *= 1 - cheer; a.lunge *= 1 - cheer; a.hop = 0.2 * cheer * Math.abs(Math.sin(cheerT * 8)); a.armRate = 16; a.zeta = 0.6;
      }
      if (flinch > 0) {                                                    // a snowball whistles past: duck away from it
        a.crouch = lerp(a.crouch, 0.5, flinch); a.lean = lerp(a.lean, 0.22, flinch); a.roll = 0.2 * fSide * flinch; a.head[1] = 0.2 * flinch; a.armRate = 20;
        a.arms[0] = lerp(a.arms[0], -1.5, flinch); a.arms[2] = lerp(a.arms[2], -1.5, flinch); a.arms[1] = lerp(a.arms[1], -0.7, flinch); a.arms[3] = lerp(a.arms[3], 0.7, flinch);
      }
      if (fl > 0) {                                                        // hit: a startled hop, reels back, arms flung out, a stagger backwards
        a.arms[0] = lerp(a.arms[0], -0.5, fl); a.arms[1] = lerp(a.arms[1], -1.1, fl); a.arms[2] = lerp(a.arms[2], -0.5, fl); a.arms[3] = lerp(a.arms[3], 1.1, fl);
        a.lean = lerp(a.lean, -0.38, fl); a.head[1] = -0.25 * fl; a.crouch *= 1 - fl; a.lunge = lerp(a.lunge, 0.8, fl); a.roll = 0.12 * fl * (i % 2 ? 1 : -1); a.hop = Math.max(a.hop, hop);
        a.zeta = 0.55; a.armRate = 24;
        a.x -= Math.sin(a.heading) * 0.7 * fl; a.z -= Math.cos(a.heading) * 0.7 * fl;
      }
    });
    tr.stand(1.5, f0, (u, s, a) => { const k = sstep(0.1, 0.5, s) * (1 - sstep(1.1, 1.5, s)); a.arms[1] = -0.32 - 2.4 * k - Math.sin(s * 8) * 0.25 * k; a.arms[0] = -0.1 * k; });   // a wave across the pavement
    tr.stand(i * 0.6);
    tr.walk([S(15, 23.5 + (i % 2) * 2), S(1, 24)], { speed: 5.6 });
    tr.show(tr.end, false);
  });
  const end = Math.max(...P.map((p) => p.track.end));
  // ---- the flying snowballs
  const balls = TH.map(() => { const m = new THREE.Mesh(snowballGeo, snowballMat); m.scale.setScalar(1.3); m.visible = false; ctx.sc.add(m); return m; });
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  const stop = () => {
    for (const p of P) { ctx.sc.remove(p.a.w.root); p.a.w.skeleton.dispose(); const i = ctx.folk.indexOf(p.a); if (i >= 0) ctx.folk.splice(i, 1); p.ball.removeFromParent(); }
    for (const b of balls) ctx.sc.remove(b);
  };
  return {
    name: "snowball", marks: { T_IN, T_END, end, ...Object.fromEntries(TH.slice(0, 10).map((e, i) => ["th" + i + "_" + e.from + e.to + (e.hit ? "h" : "m"), e.t])) },
    update(s, dt) {
      for (const p of P) p.track.tick(p.a, s, dt);
      TH.forEach((e, i) => {
        const b = balls[i], u = (s - e.t) / e.flight;
        if (u < 0 || u > 1) { b.visible = false; if (u > 1 && !e.done) { e.done = true; const q = P[e.to]; if (e.hit) { q.a.front(0, 3.0, 0, tmpA); for (let k = 0; k < 6; k++) kit.puffs.emit(tmpA, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 4, 1.5, 0.7, 0xffffff, 1.8, 0.9); } else { tmpA.set(e.miss[0], 0.6, e.miss[1]); for (let k = 0; k < 4; k++) kit.puffs.emit(tmpA, (Math.random() - 0.5) * 3, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 3, 1.5, 0.6, 0xffffff, 1.7, 0.85); } } return; }
        if (!e.start) { e.start = new THREE.Vector3(); P[e.from].a.hand(0, e.start); }   // it leaves the hand that threw it
        tmpA.copy(e.start); if (e.hit) P[e.to].a.front(0, 3.3, 0, tmpB); else tmpB.set(e.miss[0], 0.5, e.miss[1]);
        b.position.lerpVectors(tmpA, tmpB, u); b.position.y += 4 * (1.6 + 0.12 * tmpA.distanceTo(tmpB)) * u * (1 - u); b.visible = true;
      });
      return s < end + 0.2;
    },
    stop,
  };
}
