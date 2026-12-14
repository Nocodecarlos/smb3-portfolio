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
/** A shape split at t (0 to 1) into the piece before the cut and the piece after it, each as an SVG path (de Casteljau). */
export function splitAt(s: Shape, t: number): { before: string; after: string; at: [number, number] } {
  type P = [number, number];
  const mix = (a: P, b: P): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const p0: P = [START_X, s.y0], p3: P = [END_X, s.y1];
  const a = mix(p0, s.c1), b = mix(s.c1, s.c2), c = mix(s.c2, p3);
  const d = mix(a, b), e = mix(b, c), m = mix(d, e);
  const f = (q: P) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`;
  return { before: `M${f(p0)}C${f(a)} ${f(d)} ${f(m)}`, after: `M${f(m)}C${f(e)} ${f(c)} ${f(p3)}`, at: m };
}
/** The part of a shape between t0 and t1 (0 to 1) as an SVG path, and its middle point. */
export function segment(s: Shape, t0: number, t1: number): { d: string; mid: [number, number] } {
  type P = [number, number];
  const mix = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  // the first part, up to t, of the curve p0..p3
  const head = (p0: P, p1: P, p2: P, p3: P, t: number): [P, P, P, P] => {
    const a = mix(p0, p1, t), b = mix(p1, p2, t), c = mix(p2, p3, t), d = mix(a, b, t), e = mix(b, c, t);
    return [p0, a, d, mix(d, e, t)];
  };
  const [q0, q1, q2, q3] = head([START_X, s.y0], s.c1, s.c2, [END_X, s.y1], t1);
  // then the last part of that, from t0: reverse it, take its head, reverse back
  const [r0, r1, r2, r3] = head(q3, q2, q1, q0, 1 - t0 / t1);
  const f = (q: P) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`;
  const mid = head([START_X, s.y0], s.c1, s.c2, [END_X, s.y1], (t0 + t1) / 2)[3];
  return { d: `M${f(r3)}C${f(r2)} ${f(r1)} ${f(r0)}`, mid };
}
export const pathD = (s: Shape) =>
  `M${START_X} ${s.y0.toFixed(2)}C${s.c1[0].toFixed(2)} ${s.c1[1].toFixed(2)} ${s.c2[0].toFixed(2)} ${s.c2[1].toFixed(2)} ${END_X} ${s.y1.toFixed(2)}`; // runs into the middle of the end dot, which sits on top and hides the join
