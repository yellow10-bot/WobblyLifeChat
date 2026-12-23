// Carol singers: four Wobblys walk up, form a ring on the sidewalk with their songbooks open and sing, swaying, while music notes float up over them.
// At the end they bow, wave, and wander off down the street.
import * as THREE from "three";
import { Actor, Track, sstep, type V2 } from "./actors";
import { WINTER } from "./wobbly3d";
import { songbookGeo, propMat, noteTexture } from "./sceneProps";
import type { Kit, Scene } from "./sceneKit";

const NOTE_COLS = [0xffc23a, 0xff5f9e, 0x4aa8ff, 0x58d66a, 0xff7a3a];

export function startCarol(kit: Kit): Scene | null {
  const ctx = kit, A = ctx.alongYaw;
  const S = (t: number, off: number): V2 => { const p = ctx.at(t, off); return [p.x, p.z]; };
  const n = ctx.low ? 3 : 4, tc = 40.0 + Math.random() * 1.5, oc = 22.8, gap = n === 4 ? 6.6 : 7.0;
  const base = Math.floor(Math.random() * WINTER.length), T_SING = 20 + Math.random() * 4;
  const books = songbookGeo(); ctx.own(books);
  const tex = [noteTexture(0), noteTexture(1)]; tex.forEach((t) => ctx.own(t));
  interface Singer { a: Actor; spot: V2; track: Track; book: THREE.Mesh; seed: number; off: number; breath: number }
  const P: Singer[] = [];
  // they stand in a loose line across the camera's view (a ring would hide half of them behind the other half), all turned toward the street
  const F = S(tc - 6.1, oc + 6.7);
  for (let i = 0; i < n; i++) {
    const k = (i - (n - 1) / 2) * gap + (Math.random() - 0.5) * 0.4, dt = k * 0.96, dof = k * 0.14 + (i % 2 ? 0.45 : -0.45);
    const spot = S(tc + dt, oc + dof);
    const a = new Actor(WINTER[(base + i * 3) % WINTER.length], ctx.groundAt); ctx.sc.add(a.w.root); ctx.folk.push(a);
    const book = new THREE.Mesh(books, propMat); book.scale.setScalar(1.15); ctx.sc.add(book); book.visible = false;
    const st = S(tc + 34 + i * 2.6, oc + dof + 0.3);
    P.push({ a, spot, track: new Track(st[0], st[1], A + Math.PI), book, seed: Math.random() * 6, off: oc + dof, breath: 0.5 + Math.random() * 0.8 });
  }
  const face = (p: Singer) => Math.atan2(F[0] - p.spot[0], F[1] - p.spot[1]) + (Math.random() - 0.5) * 0.3;
  // 1) everybody walks in
  P.forEach((p) => { p.track.show(0); p.track.walk([S(tc + 12, p.off + 0.2), p.spot], { speed: 5.0 }); });
  const tGo = Math.max(...P.map((p) => p.track.end)) + 0.4;      // ... and they all start together
  // 2) sing, bow, wave, leave
  P.forEach((p, i) => {
    const tr = p.track, f = face(p);
    tr.stand(tGo - tr.end, f);
    tr.stand(T_SING, f, (u, s, a) => {
      const beat = Math.sin(s * 2 * Math.PI * 0.9 + p.seed), open = sstep(0, 1.2, s);
      a.arms[0] = a.arms[2] = -1.02 * open;
      a.arms[1] = -0.12 * open - 0.2 * (1 - open); a.arms[3] = 0.12 * open + 0.2 * (1 - open);
      a.head[1] = (0.16 + 0.1 * beat) * open; a.head[0] = Math.sin(s * 0.7 + p.seed * 2) * 0.22 * open;
      a.lean = 0.03 * beat * open; a.crouch = 0.04 * (0.5 + 0.5 * Math.sin(s * 2 * Math.PI * 1.8 + p.seed)) * open;
      a.roll = 0.075 * Math.sin(s * 2 * Math.PI * 0.45 + p.seed * 0.35) * open;      // the whole line sways with the song, a beat apart
    });
    tr.stand(1.4, f, (u, s, a) => {                                  // a bow
      const k = Math.sin(Math.PI * sstep(0, 1.4, s));
      a.lean = 0.55 * k; a.head[1] = 0.3 * k; a.arms[0] = a.arms[2] = -1.02 * (1 - sstep(0, 0.4, s)); a.arms[1] = -0.2; a.arms[3] = 0.2;
    });
    tr.stand(1.4, f, (u, s, a) => {                                  // a wave goodbye
      const k = sstep(0.1, 0.5, s) * (1 - sstep(1.0, 1.4, s));
      a.arms[1] = -0.32 - 2.4 * k - Math.sin(s * 8) * 0.25 * k; a.arms[0] = -0.1 * k;
    });
    tr.stand(i * 0.5);
    tr.walk([S(tc - 14, 22.2 + (i % 2) * 0.9), S(2, 23.2)], { speed: 5.4 });
    tr.show(tr.end, false);
  });
  const end = Math.max(...P.map((p) => p.track.end));
  // ---- floating notes
  const NN = ctx.low ? 8 : 14;
  const notes = Array.from({ length: NN }, (_, i) => {
    const m = new THREE.SpriteMaterial({ map: tex[i % 2], transparent: true, depthWrite: false, color: NOTE_COLS[i % NOTE_COLS.length], opacity: 0, fog: false }); ctx.own(m);
    const s = new THREE.Sprite(m); s.visible = false; ctx.sc.add(s); return { s, born: -99, x: 0, y: 0, z: 0, ph: 0, life: 2.8 };
  });
  let ni = 0, nextNote = 0; const tmp = new THREE.Vector3();
  const stop = () => {
    for (const p of P) { ctx.sc.remove(p.a.w.root, p.book); p.a.w.skeleton.dispose(); const i = ctx.folk.indexOf(p.a); if (i >= 0) ctx.folk.splice(i, 1); }
    for (const q of notes) ctx.sc.remove(q.s);
  };
  return {
    name: "carol", marks: { end, tGo, T_SING },
    update(s, dt) {
      for (const p of P) p.track.tick(p.a, s, dt);
      // the songbooks stay in the singers' hands while they sing; notes drift up from whoever is singing
      for (const p of P) {
        const vis = p.a.visible && p.a.eased.arms[0] < -0.5 && p.a.walkAmt < 0.3;
        p.book.visible = vis; if (vis) { p.a.front(1.05, 2.45, 0, p.book.position); p.book.rotation.set(-0.4, p.a.heading + Math.PI, 0); }
      }
      for (const p of P) if (p.book.visible && s > p.breath) {   // their breath hangs in the cold air as they sing
        p.a.front(0.95, 5.2, 0, tmp); const f = p.a.heading; kit.puffs.emit(tmp, Math.sin(f) * 1.3, 0.7, Math.cos(f) * 1.3, 0.5, 1.3, 0xffffff, 2.4, 0.5);
        p.breath = s + 0.9 + Math.random() * 0.6;
      }
      if (s > nextNote) {
        const k = P.filter((p) => p.book.visible);
        if (k.length) {
          const p = k[Math.floor(Math.random() * k.length)], q = notes[ni++ % NN];
          p.a.front(0.1, 5.9, (Math.random() - 0.5) * 1.5, tmp);
          q.born = s; q.x = tmp.x; q.y = tmp.y; q.z = tmp.z; q.ph = Math.random() * 6; q.life = 2.6 + Math.random() * 0.8; q.s.visible = true;
        }
        nextNote = s + 0.3 + Math.random() * 0.4;
      }
      for (const q of notes) {
        const a = s - q.born; if (a < 0 || a > q.life) { q.s.visible = false; continue; }
        const u = a / q.life; q.s.position.set(q.x + Math.sin(a * 2.2 + q.ph) * 0.9, q.y + a * 1.9, q.z + Math.cos(a * 1.7 + q.ph) * 0.6);
        const sz = 2.4 + 0.4 * Math.sin(a * 5 + q.ph); q.s.scale.set(sz, sz, 1); (q.s.material as THREE.SpriteMaterial).opacity = Math.min(1, u * 6) * (1 - u) ** 0.8;
      }
      return s < end + 0.2;
    },
    stop,
  };
}
