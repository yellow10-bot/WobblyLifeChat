// The Wobbly body rig (numbers from the Wobby Pick game), shared by scenes that draw little Wobblys.
export const S = 20;
const RA = Math.PI / 180;
export const COLORS = ["yellow", "red", "green", "blue", "purple", "pink", "orange", "teal"];
export const ARMREST = [-26.96, 21.53];
const LEGPIV = [[-1.17, 2.9], [1.04, 2.9]];
const SHOULDER = [-1.369, 1.266];
export type Meta = Record<string, { x: number; top: number; w: number; h: number }>;
export type Imgs = Record<string, HTMLImageElement>;

const PARTS = ["torso", "armA", "armB", "legA", "legB", "head_75_-3", "head_-75_-3", "head_83_-3", "head_-83_-3", "head_0_0"];
export function loadRig(): { imgs: Imgs; meta: () => Meta | null } {
  const imgs: Imgs = {};
  const ld = (k: string, src: string) => { const im = new Image(); im.src = src; imgs[k] = im; };
  ld("torsoSh", "/wobbly/torsoSh.png");
  COLORS.forEach((c) => PARTS.forEach((k) => ld(`${c}/${k}`, `/wobbly/${c}/${k}.png`)));
  let meta: Meta | null = null;
  fetch("/wobbly/parts.json").then((r) => r.json()).then((m) => { meta = m; });
  return { imgs, meta: () => meta };
}

export type Pose = {
  color: string; x: number; y: number; u: number; by: number;
  leg0: number; leg1: number; arm0: number; arm1: number; lean: number; roll: number; bob: number; sy: number; head: string;
  shadow?: string;
};

export function drawRig(ctx: CanvasRenderingContext2D, imgs: Imgs, m: Meta, p: Pose, ground = true) {
  const n = Math.cos(p.by * RA);
  const front = Math.abs(p.by) > 22 ? (p.by > 0 ? 0 : 1) : -1;
  const part = (k: string) => {
    const im = k === "torsoSh" ? imgs.torsoSh : imgs[p.color + "/" + k];
    const d = m[k];
    if (!im || !im.naturalWidth || !d) return;
    ctx.drawImage(im, d.x * S, -d.top * S, d.w * S, d.h * S);
  };
  const arm = (i: number, ang: number) => {
    const k = i ? "armB" : "armA";
    const im = imgs[p.color + "/" + k], d = m[k];
    if (!im || !im.naturalWidth || !d) return;
    ctx.save();
    ctx.translate(SHOULDER[i] * n * S, -4.7 * S);
    ctx.rotate(-ang * RA);
    ctx.drawImage(im, (d.x - SHOULDER[i]) * S, (4.7 - d.top) * S, d.w * S, d.h * S);
    ctx.restore();
  };
  ctx.save();
  ctx.translate(p.x, p.y);
  if (ground && p.shadow) {
    ctx.fillStyle = p.shadow;
    ctx.beginPath(); ctx.ellipse(0, 1, 3.2 * p.u, 5, 0, 0, 7); ctx.fill();
  }
  ctx.scale(p.u / S, p.u / S);
  ctx.scale(1 / Math.sqrt(p.sy), p.sy);
  ctx.translate(0, -p.bob * S);
  [p.leg0, p.leg1].forEach((ang, i) => {
    const B = LEGPIV[i][0] * S, hh = -LEGPIV[i][1] * S;
    ctx.save();
    ctx.translate(B * (n - 1), 0);
    ctx.translate(B, hh); ctx.rotate(ang * RA); ctx.translate(-B, -hh);
    part(i ? "legB" : "legA");
    ctx.restore();
  });
  ctx.save();
  ctx.translate(0, -2.3 * S); ctx.rotate(p.lean); ctx.translate(0, 2.3 * S);
  if (front !== 0) arm(0, p.arm0);
  if (front !== 1) arm(1, p.arm1);
  part("torsoSh"); part("torso");
  ctx.save();
  ctx.translate(0, -5.9 * S); ctx.rotate(p.roll); ctx.translate(0, 5.9 * S);
  part(p.head);
  ctx.restore();
  if (front === 0) arm(0, p.arm0);
  if (front === 1) arm(1, p.arm1);
  ctx.restore();
  ctx.restore();
}
