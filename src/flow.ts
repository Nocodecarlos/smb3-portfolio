// The geometry of sign-up's thumbnail: a tangle of paths from many starting points into one place, and the same few
// paths that remain once the rest are cut, tidy and easy to follow. Shared by the page builder (the resting picture)
// and src/work.ts (the animation). No browser code in here.
export const FLOW_W = 160;
export const FLOW_H = 64;
const END_X = 146;

export interface FlowPath {
  /** true for the ones that stay */
  keep: boolean;
  /** where it begins (a dot), where its two bends sit and where it lands, in the tangle... */
  a: Shape;
  /** ...and once the others are gone (only the ones that stay have this) */
  b?: Shape;
}
export interface Shape { y0: number; c1: [number, number]; c2: [number, number]; y1: number }

const seeded = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function makeFlow(total: number, kept: number): FlowPath[] {
  const rnd = seeded(32);
  const order = Array.from({ length: total }, (_, i) => i).sort(() => rnd() - 0.5); // which slot on the left each starts from
  const keepSet = new Set(Array.from({ length: total }, (_, i) => i).sort(() => rnd() - 0.5).slice(0, kept));
  const paths: FlowPath[] = order.map((slot, i) => ({
    keep: keepSet.has(i),
    a: {
      y0: 3 + (FLOW_H - 6) * (slot / (total - 1)),
      c1: [20 + rnd() * 50, -10 + rnd() * (FLOW_H + 20)],
      c2: [96 + rnd() * 26, FLOW_H / 2 + (rnd() - 0.5) * 40], // they swing in from the side, not from above or below
      y1: FLOW_H / 2 + (rnd() - 0.5) * 5,
    },
  }));
  // the ones that stay, top to bottom as they begin, so that tidied up they never cross
  const stay = paths.filter((p) => p.keep).sort((p, q) => p.a.y0 - q.a.y0);
  stay.forEach((p, r) => {
    const f = kept > 1 ? r / (kept - 1) : 0.5;
    const y0 = 6 + (FLOW_H - 12) * f;
    const y1 = FLOW_H / 2 + (f - 0.5) * 5;
    p.b = { y0, c1: [72, y0], c2: [112, y1], y1 };
  });
  return paths;
}

export const START_X = 8;
export const END = [END_X, FLOW_H / 2] as const;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function shapeAt(p: FlowPath, t: number): Shape {
  if (!p.b || t <= 0) return p.a;
  const { a, b } = p;
  return { y0: lerp(a.y0, b.y0, t), c1: [lerp(a.c1[0], b.c1[0], t), lerp(a.c1[1], b.c1[1], t)], c2: [lerp(a.c2[0], b.c2[0], t), lerp(a.c2[1], b.c2[1], t)], y1: lerp(a.y1, b.y1, t) };
}
export const pathD = (s: Shape) =>
  `M${START_X} ${s.y0.toFixed(2)}C${s.c1[0].toFixed(2)} ${s.c1[1].toFixed(2)} ${s.c2[0].toFixed(2)} ${s.c2[1].toFixed(2)} ${END_X} ${s.y1.toFixed(2)}`; // runs into the middle of the end dot, which sits on top and hides the join
