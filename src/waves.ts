// The waves round his photo while he talks: three soft rings that swell and ripple with how loud he is, and settle back behind the
// photo when he stops. With reduced motion, one still ring says he's talking.
const RINGS = 3;
const POINTS = 72;

/** Draws the rings behind the first element in `host`; returns a function to call with his loudness, 0 to 1. */
export function voiceWaves(host: HTMLElement): (level: number) => void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'qv-waves');
  svg.setAttribute('viewBox', '-100 -100 200 200'); // the photo is a circle of 50
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<path/>'.repeat(RINGS);
  host.prepend(svg);
  const rings = [...svg.querySelectorAll('path')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let target = 0, level = 0, open = 0, raf = 0, last = 0, t = 0;

  const draw = () => {
    rings.forEach((ring, i) => {
      const n = i + 1;
      const r = 48 + open * n * 8 + level * n * 9;
      const ripple = open * (1.4 + level * 9) * (0.6 + n * 0.3);
      let d = '';
      for (let k = 0; k < POINTS; k++) {
        const a = (k / POINTS) * Math.PI * 2;
        const w = Math.sin(a * 3 + t * 2.1 + i * 1.7) * 0.5 + Math.sin(a * 5 - t * 2.9 + i) * 0.32 + Math.sin(a * 8 + t * 4.3 - i * 2) * 0.18;
        d += `${k ? 'L' : 'M'}${(Math.cos(a) * (r + ripple * w)).toFixed(2)} ${(Math.sin(a) * (r + ripple * w)).toFixed(2)}`;
      }
      ring.setAttribute('d', `${d}Z`);
      ring.style.opacity = (open * (0.42 - i * 0.12)).toFixed(3);
    });
  };
  const tick = (now: number) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    t += dt * (0.8 + level);
    level += (target - level) * Math.min(1, dt * 14);
    // open for as long as he talks: the gaps between words don't close it
    if (target > 0.02) quiet = 0;
    else quiet += dt;
    open += ((quiet < 0.5 ? 1 : 0) - open) * Math.min(1, dt * 7);
    draw();
    raf = quiet >= 0.5 && open < 0.004 ? 0 : requestAnimationFrame(tick);
  };
  let quiet = 1;
  return (v) => {
    target = v;
    if (still) {
      open = v > 0 ? 1 : 0;
      return draw();
    }
    if (v > 0.02 && !raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
}
