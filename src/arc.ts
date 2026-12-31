// The one way cards lie on /work, in the hero (src/hand.ts) and in Other projects (src/deck.ts): along an arc, like cards held in a
// hand. Opening and closing only change the angle between them, so they always travel along the curve.

export const clamp = (t: number, a = 0, b = 1) => Math.min(b, Math.max(a, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** slow, fast, slow */
export const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** fast, then settling */
export const out = (t: number) => 1 - Math.pow(1 - t, 4);
/** how far p is from a to b, 0 to 1 */
export const span = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

/** where a card is: its center, turn in degrees, scale, size, and how far it has sunk into the background */
export interface Pose { x: number; y: number; r: number; s: number; w: number; h: number; dim: number }

/** the pose at an angle (radians from the top) on a circle whose top is at x, y */
export const onArc = (x: number, y: number, R: number, angle: number, rise = 0) => ({
  x: x + Math.sin(angle) * (R + rise),
  y: y + R - Math.cos(angle) * (R + rise),
  r: (angle * 180) / Math.PI,
});

/** the circle through a top middle and an end that is X to the side and D lower */
export const arcThrough = (X: number, D: number) => {
  const angle = 2 * Math.atan(D / X);
  return { angle, R: X / Math.sin(angle) };
};

/** is a point on a card? */
export const hits = (q: Pose, x: number, y: number) => {
  const a = (-q.r * Math.PI) / 180, dx = (x - q.x) / q.s, dy = (y - q.y) / q.s;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < q.w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < q.h / 2;
};
