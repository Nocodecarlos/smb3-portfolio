// The padlock is a toy: press it for a click; drag it and it follows your finger a little, and swirling round it spins
// the lock all the way (a full 360 and more, with the dial ticking); let go and it keeps spinning, then settles upright.
// It never opens anything. Sound follows the site's mute setting.
import { lockClick } from './game/sfx';

const REACH = 26; // how far (px) it can be pulled off its spot
const TICK = 30; // px of dragging per dial tick
const STEP = 30; // degrees of spin per tick while it turns

export function setupPadlockPlay() {
  for (const lock of document.querySelectorAll<SVGElement>('.qv-padlock')) play(lock);
}

function play(lock: SVGElement) {
  const dial = lock.querySelector<SVGElement>('.lk-dial');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let id = -1, x = 0, y = 0, vx = 0, vy = 0, rot = 0, vr = 0, raf = 0;
  let sx = 0, sy = 0, hx = 0, hy = 0, last = 0, lastT = 0, lx = 0, ly = 0, path = 0, moved = false, tickN = 0, spinN = 0, dialDeg = 0;

  const draw = () => {
    lock.style.translate = `${x}px ${y}px`;
    lock.style.rotate = `${rot}deg`;
  };
  const turnDial = (by: number) => {
    dialDeg += by;
    if (dial) dial.style.rotate = `${dialDeg}deg`;
  };
  const rubber = (d: number) => REACH * Math.tanh(d / (REACH * 1.6));
  const ticking = () => { // a click for every STEP degrees it has turned
    const n = Math.floor(rot / STEP);
    if (n !== spinN) { lockClick(1 + (Math.abs(n) % 3) * 0.12, 0.7); turnDial(-(n - spinN) * 10); spinN = n; }
  };

  const settle = () => {
    cancelAnimationFrame(raf);
    if (reduce) { x = y = 0; rot = 0; draw(); lock.style.translate = lock.style.rotate = ''; return; }
    let prev = performance.now(), landed = false;
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - prev) / 1000);
      prev = now;
      vx += (-170 * x - 11 * vx) * dt; // the pull springs back home
      vy += (-170 * y - 11 * vy) * dt;
      x += vx * dt; y += vy * dt;
      if (Math.abs(vr) > 120) { // still spinning: it coasts, slowing down
        rot += vr * dt;
        vr *= Math.max(0, 1 - 1.5 * dt);
      } else { // slow enough: it swings round to the nearest upright and settles
        const target = Math.round(rot / 360) * 360;
        vr += (-150 * (rot - target) - 12 * vr) * dt;
        rot += vr * dt;
        if (!landed && Math.abs(rot - target) < 4) { landed = true; lockClick(0.9, 0.8); }
      }
      ticking();
      draw();
      const target = Math.round(rot / 360) * 360;
      if (Math.abs(x) + Math.abs(y) + Math.abs(vx) + Math.abs(vy) + Math.abs(rot - target) + Math.abs(vr) > 0.5) raf = requestAnimationFrame(step);
      else { x = y = rot = vr = 0; spinN = 0; lock.style.translate = lock.style.rotate = ''; }
    };
    raf = requestAnimationFrame(step);
  };

  lock.style.cursor = 'grab';
  lock.style.touchAction = 'none';
  lock.style.pointerEvents = 'auto';
  lock.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    try { lock.setPointerCapture(id); } catch { /* the pointer is gone already */ }
    cancelAnimationFrame(raf);
    const r = lock.getBoundingClientRect(); // its spot, as it is now; the turn is measured round where it rests
    hx = r.left + r.width / 2 - x; hy = r.top + r.height / 2 - y;
    sx = e.clientX - x; sy = e.clientY - y;
    last = Math.atan2(e.clientY - hy, e.clientX - hx);
    lx = e.clientX; ly = e.clientY; lastT = e.timeStamp; path = 0; tickN = 0; vr = 0; moved = false;
    lock.style.cursor = 'grabbing';
    lockClick(0.8, 1.1); // the clunk of picking it up
  });
  lock.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    x = rubber(dx); y = rubber(dy);
    // swirling round the lock turns it: the change in the angle of your finger, round its centre
    if (Math.hypot(e.clientX - hx, e.clientY - hy) > 14) {
      const a = Math.atan2(e.clientY - hy, e.clientX - hx);
      let d = a - last;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      last = a;
      const deg = (d * 180) / Math.PI;
      rot += deg;
      const dt = Math.max(0.008, (e.timeStamp - lastT) / 1000);
      vr = vr * 0.6 + (deg / dt) * 0.4;
    }
    path += Math.hypot(e.clientX - lx, e.clientY - ly);
    lx = e.clientX; ly = e.clientY; lastT = e.timeStamp;
    draw();
    ticking();
    const t = Math.floor(path / TICK);
    if (t !== tickN) { turnDial(15 * (t - tickN)); if (!spinN) lockClick(1 + (t % 3) * 0.12, 0.8); tickN = t; }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    lock.style.cursor = 'grab';
    if (!moved) { turnDial(45); lockClick(1.15); y = -6; vy = -90; } // a plain tap: the dial clicks round and it hops
    else { // let go: it carries on spinning if you flicked it, and the pull snaps back
      if (e.timeStamp - lastT > 90) vr = 0;
      vr = Math.max(-1800, Math.min(1800, vr));
      lockClick(1.3, 0.9);
    }
    settle();
  };
  lock.addEventListener('pointerup', end);
  lock.addEventListener('pointercancel', end);
  lock.addEventListener('dragstart', (e) => e.preventDefault());
}
