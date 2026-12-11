// The padlock is a toy: press it for a click, drag it and it follows your finger on a rubber band, ticking like a
// combination dial, and springs back when you let go. It never opens anything. Sound follows the site's mute setting.
import { lockClick } from './game/sfx';

const REACH = 46; // how far (px) it can be pulled
const TICK = 22; // px of pulling per dial tick

export function setupPadlockPlay() {
  for (const lock of document.querySelectorAll<SVGElement>('.qv-padlock')) play(lock);
}

function play(lock: SVGElement) {
  const dial = lock.querySelector<SVGElement>('.lk-dial');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let id = -1, sx = 0, sy = 0, x = 0, y = 0, vx = 0, vy = 0, moved = false, ticks = 0, spin = 0, raf = 0;

  const draw = () => {
    lock.style.translate = `${x}px ${y}px`;
    lock.style.rotate = `${Math.max(-16, Math.min(16, x * 0.3))}deg`;
  };
  const turn = (by: number) => {
    spin += by;
    if (dial) dial.style.rotate = `${spin}deg`;
  };
  const rubber = (d: number) => REACH * Math.tanh(d / (REACH * 1.6));

  const spring = () => {
    cancelAnimationFrame(raf);
    if (reduce) { x = y = 0; draw(); return; }
    let last = performance.now(), rattled = 0;
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      vx += (-170 * x - 11 * vx) * dt; // a damped spring back home
      vy += (-170 * y - 11 * vy) * dt;
      x += vx * dt;
      y += vy * dt;
      if (Math.abs(x) + Math.abs(y) < 14 && rattled < 2 && Math.abs(vx) + Math.abs(vy) > 40) { lockClick(0.9 + rattled * 0.2, 0.7); rattled++; }
      draw();
      if (Math.abs(x) + Math.abs(y) + Math.abs(vx) + Math.abs(vy) > 0.4) raf = requestAnimationFrame(step);
      else { x = y = 0; lock.style.translate = lock.style.rotate = ''; }
    };
    raf = requestAnimationFrame(step);
  };

  lock.style.cursor = 'grab';
  lock.style.touchAction = 'none';
  lock.style.pointerEvents = 'auto';
  lock.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    lock.setPointerCapture(id);
    cancelAnimationFrame(raf);
    sx = e.clientX - x; sy = e.clientY - y; moved = false; ticks = 0;
    lock.style.cursor = 'grabbing';
    lockClick(0.8, 1.1); // the clunk of picking it up
  });
  lock.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    const nx = rubber(dx), ny = rubber(dy);
    vx = nx - x; vy = ny - y; // so a flick keeps its speed on release (per frame, scaled below)
    x = nx; y = ny;
    draw();
    const t = Math.floor(Math.hypot(dx, dy) / TICK);
    if (t !== ticks) {
      turn((t - ticks) * 15);
      lockClick(1 + (t % 3) * 0.12, 0.8);
      ticks = t;
    }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    lock.style.cursor = 'grab';
    if (!moved) { turn(45); lockClick(1.15); y = -6; vy = -90; } // a plain tap: the dial clicks round and it hops
    else { vx *= 40; vy *= 40; lockClick(1.3, 0.9); } // let go: it snaps back
    spring();
  };
  lock.addEventListener('pointerup', end);
  lock.addEventListener('pointercancel', end);
  lock.addEventListener('dragstart', (e) => e.preventDefault());
}
