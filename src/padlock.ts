// The padlock is a toy: press it for a click; drag it and the body follows your finger a little on a rubber band and
// springs back; swirl round the wheel and the wheel turns, all the way round and more, ticking, and keeps coasting if you
// flick it. It never opens anything. Sound follows the site's mute setting.
import { lockClick } from './game/sfx';

const REACH = 34; // how far (px) the body can be pulled
const STEP = 15; // degrees of wheel turn per tick
const HEAT_LIMIT = 16; // how much rattling in HEAT_WINDOW counts as brute force
const HEAT_WINDOW = 5000;
const SCOLD = [
  'Hey, watch it. You can’t brute-force your way in. Just message me.',
  'Rattling it harder won’t help. Just message me.',
  'That’s a lot of effort for a padlock that isn’t going to open. Message me instead.',
  'Easy, safecracker. There’s a faster way in: message me.',
  'I can hear you jiggling it. Message me and I’ll hand over the key.',
  'Nice try. It’s not that kind of lock. Message me.',
  'This padlock has a black belt in not opening. Message me.',
];

export function setupPadlockPlay() {
  for (const lock of document.querySelectorAll<SVGElement>('.qv-padlock')) play(lock);
}

function play(lock: SVGElement) {
  const dial = lock.querySelector<SVGElement>('.lk-dial');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the body: pulled off its spot (x, y); the wheel: turned (deg) with speed (vd)
  let id = -1, x = 0, y = 0, vx = 0, vy = 0, deg = 0, vd = 0, raf = 0, ticked = 0;
  let sx = 0, sy = 0, last = 0, lastT = 0, moved = false, wheelDrag = false;
  let heat: [number, number][] = [], quietUntil = 0, said = -1, scold: HTMLElement | null = null, hideTimer = 0, dirX = 0, swingX = 0;

  // brute force: a lot of grabbing, shaking and wheel-spinning in a few seconds earns a snarky line, in red, under the lock
  const warm = (by: number, now: number) => {
    heat = heat.filter(([t]) => now - t < HEAT_WINDOW);
    heat.push([now, by]);
    if (now < quietUntil || heat.reduce((n, [, w]) => n + w, 0) < HEAT_LIMIT) return;
    heat = [];
    quietUntil = now + 9000;
    let i = Math.floor(Math.random() * SCOLD.length);
    if (i === said) i = (i + 1) % SCOLD.length;
    said = i;
    scolding(SCOLD[i]);
  };
  const scolding = (text: string) => {
    if (!scold) {
      scold = document.createElement('p');
      scold.className = 'qv-lock-scold';
      scold.setAttribute('role', 'status');
      lock.after(scold);
    }
    const m = /[Mm]essage me/.exec(text);
    const linkedin = lock.closest('[data-lock-tile], .qv-lock-card')?.querySelector<HTMLAnchorElement>('.qv-lock-msg a');
    if (m) { // the words "message me" are a link to where to ask, when there is one
      const [a, b] = [text.slice(0, m.index), text.slice(m.index + m[0].length)];
      const link = linkedin ? Object.assign(document.createElement('a'), { href: linkedin.href, textContent: m[0] }) : document.createTextNode(m[0]);
      scold.replaceChildren(a, link, b);
    }
    scold.classList.remove('is-on');
    void scold.offsetWidth;
    scold.classList.add('is-on');
    lock.classList.remove('lk-no');
    void (lock as unknown as HTMLElement).getBoundingClientRect();
    lock.classList.add('lk-no'); // the padlock shakes its head
    lockClick(0.7, 1.2);
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => scold?.classList.remove('is-on'), 6500);
  };

  const drawBody = () => {
    lock.style.translate = `${x}px ${y}px`;
    lock.style.rotate = `${Math.max(-16, Math.min(16, x * 0.3))}deg`; // a slight lean, never a turn
  };
  const drawWheel = () => {
    if (dial) dial.style.rotate = `${deg}deg`;
    const n = Math.floor(deg / STEP);
    if (n !== ticked) { lockClick(1 + (Math.abs(n) % 3) * 0.12, 0.8); ticked = n; }
  };
  const rubber = (d: number) => REACH * Math.tanh(d / (REACH * 1.6));
  // the wheel's centre on screen (it sits at 60,96 of the 120x150 drawing)
  const centre = () => {
    const r = lock.getBoundingClientRect();
    return [r.left + r.width * 0.5 - x, r.top + r.height * 0.64 - y]; // where it rests, not where it is pulled to
  };

  const settle = () => {
    cancelAnimationFrame(raf);
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.033, (now - prev) / 1000);
      prev = now;
      if (reduce) { x = y = vx = vy = 0; } else {
        vx += (-170 * x - 11 * vx) * dt; // the body springs back home
        vy += (-170 * y - 11 * vy) * dt;
        x += vx * dt; y += vy * dt;
      }
      if (Math.abs(vd) > 8) { deg += vd * dt; vd *= Math.max(0, 1 - 1.6 * dt); drawWheel(); } else vd = 0; // the wheel coasts to a stop
      drawBody();
      if (Math.abs(x) + Math.abs(y) + Math.abs(vx) + Math.abs(vy) + Math.abs(vd) > 0.5) raf = requestAnimationFrame(step);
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
    try { lock.setPointerCapture(id); } catch { /* the pointer is gone already */ }
    cancelAnimationFrame(raf);
    vd = 0;
    sx = e.clientX - x; sy = e.clientY - y; moved = false;
    const [cx, cy] = centre();
    last = Math.atan2(e.clientY - cy, e.clientX - cx);
    lastT = e.timeStamp;
    lock.style.cursor = 'grabbing';
    dirX = 0; swingX = 0;
    warm(1, e.timeStamp);
    lockClick(0.8, 1.1); // the clunk of picking it up
  });
  lock.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    x = rubber(dx); y = rubber(dy);
    drawBody();
    const mx = e.movementX || 0; // shaking it: the pull keeps changing direction
    if (Math.sign(mx) && Math.sign(mx) !== dirX) { if (Math.abs(swingX) > 8) warm(1, e.timeStamp); dirX = Math.sign(mx); swingX = 0; }
    swingX += mx;
    // swirling round the wheel turns it: the change in the angle of your finger, round the wheel's centre
    const [cx, cy] = centre();
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > 10) {
      const a = Math.atan2(e.clientY - cy, e.clientX - cx);
      let d = a - last;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      last = a;
      const by = (d * 180) / Math.PI;
      deg += by;
      const dt = Math.max(0.008, (e.timeStamp - lastT) / 1000);
      vd = vd * 0.6 + (by / dt) * 0.4;
      wheelDrag = true;
      drawWheel();
      warm(Math.abs(by) / 60, e.timeStamp); // spinning it round and round
    }
    lastT = e.timeStamp;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    lock.style.cursor = 'grab';
    if (!moved) { deg += 45; drawWheel(); lockClick(1.15); y = -6; vy = -90; vd = 0; } // a plain tap: the wheel clicks round and it hops
    else {
      if (e.timeStamp - lastT > 90 || !wheelDrag) vd = 0; // only a flick keeps the wheel going
      vd = Math.max(-1800, Math.min(1800, vd));
      lockClick(1.3, 0.9);
    }
    wheelDrag = false;
    settle();
  };
  lock.addEventListener('pointerup', end);
  lock.addEventListener('pointercancel', end);
  lock.addEventListener('dragstart', (e) => e.preventDefault());
}
