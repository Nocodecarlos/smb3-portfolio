import { makeFlow, pathD, segment, shapeAt, splitAt, START_X } from './flow';

// Sign-up's paths, cut down: a tangle of paths into one place; the ones to cut turn red and get snipped like paper strings
// (Carlos, Dec 14, 2026): each one splits where the scissors go in, both halves drop with a few red scraps, and they fade
// before they reach the bottom. Then the rest smooth out into a clear flow.
// Two users: the card's thumbnail on /work (loops while it is on screen) and the case study's own block (a tap plays it once;
// the tap back draws the tangle in again). Both run this same code.
const NS = 'http://www.w3.org/2000/svg';

export interface Cutter {
  /** the tangle in place at once (no draw-in), ready to be cut */
  rest(): void;
  /** the whole cut, from where it is now, ending on the tidy flow */
  cut(): void;
  /** the tangle draws in again */
  tangle(): void;
  /** the end state at once, no motion (for people who asked for less) */
  settled(after: boolean): void;
  stop(): void;
}

export function createCutter(box: HTMLElement, opts: { loop: boolean; onDone?: () => void }): Cutter {
const total = Number(box.dataset.total) || 32;
  const kept = Number(box.dataset.kept) || 0;
  const flow = makeFlow(total, kept);
  const g = box.querySelector<SVGGElement>('.qv-pt-lines')!;
  const dg = box.querySelector<SVGGElement>('.qv-pt-dots')!;
  const num = box.querySelector<HTMLElement>('.qv-pt-num')!;
  const rest = { lines: g.innerHTML, dots: dg.innerHTML, num: num.textContent };
  // the snipped pieces fall in their own layer, over the lines
  const fall = document.createElementNS(NS, 'g');
  fall.classList.add('qv-pt-fall');
  dg.after(fall);
  const snips = new Set<number>();
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  // gravity: starts slow, speeds up; fades out before the bottom
  const drop = (el: SVGElement, dx: number, dy: number, turn: number, ms: number) =>
    el.animate(
      [
        { transform: 'translate(0px, 0px) rotate(0deg)', opacity: 1 },
        { opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg)`, opacity: 0 },
      ],
      { duration: ms, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' },
    ).finished.then(() => el.remove(), () => el.remove());
  // one short strip of paper fluttering down: it sways side to side and tilts with each swing, like a leaf, falls at
  // a near-steady speed (air holds paper up) and fades out before the bottom
  const flutter = (el: SVGElement, delay: number) => {
    const ms = rnd(950, 1300), fallBy = rnd(22, 28), sway = rnd(2, 4), waves = rnd(1.2, 2), phase = rnd(0, Math.PI * 2);
    const tilt = rnd(10, 20), spin = rnd(-20, 20);
    const frames: Keyframe[] = [];
    for (let k = 0; k <= 12; k++) {
      const p = k / 12, w = p * Math.PI * 2 * waves + phase;
      const x = sway * (Math.sin(w) - Math.sin(phase)) * Math.min(1, p * 4); // eases into the sway after letting go
      const y = fallBy * (0.35 * p * p + 0.65 * p);
      const r = (tilt * Math.cos(w) - tilt * Math.cos(phase)) * Math.min(1, p * 3) + spin * p;
      frames.push({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${r.toFixed(1)}deg)`, opacity: p < 0.5 ? 1 : Math.max(0, 1 - (p - 0.5) / 0.4) });
    }
    el.animate(frames, { duration: ms, delay, easing: 'linear', fill: 'both' }).finished.then(() => el.remove(), () => el.remove());
  };
  // each snip weighs down the one or two blue strings just under it, as if the cut paper landed on them: they dip,
  // ends held at their dots, and bounce back into place (Carlos, Dec 14, 2026: only one or two, a bounce, not a quiver)
  const amp = new Float32Array(flow.length), plucked = new Float32Array(flow.length);
  let quiverRaf = 0;
  const DECAY = 4.2, HZ = 1.4; // one slow dip and rebound, settled in under a second
  const ampAt = (j: number, now: number) => amp[j] * Math.exp((-(now - plucked[j]) / 1000) * DECAY);
  const isBlue = (j: number) => !lines[j].classList.contains('gone');
  const quiver = (now: number) => {
    let moving = false;
    flow.forEach((p, j) => {
      if (!amp[j] || !isBlue(j)) return;
      const a = ampAt(j, now);
      if (a < 0.06) { amp[j] = 0; lines[j].setAttribute('d', pathD(p.a)); return; }
      const off = a * Math.sin(((now - plucked[j]) / 1000) * Math.PI * 2 * HZ); // down first (SVG y grows down), then back up past rest, and settles
      lines[j].setAttribute('d', pathD({ ...p.a, c1: [p.a.c1[0], p.a.c1[1] + off], c2: [p.a.c2[0], p.a.c2[1] + off * 0.7] }));
      moving = true;
    });
    quiverRaf = moving ? requestAnimationFrame(quiver) : 0;
  };
  const pluck = (y: number) => {
    const now = performance.now();
    // one bounce at a time: a new cut only weighs on the strings once the last bounce has mostly settled
    if (flow.some((_, j) => amp[j] && isBlue(j) && ampAt(j, now) > 0.3)) return;
    const midY = (j: number) => (flow[j].a.c1[1] + flow[j].a.c2[1]) / 2;
    const blue = flow.map((_, j) => j).filter(isBlue);
    // the strings just under the cut, where the paper falls; if none are under it, the nearest ones
    const under = blue.filter((j) => midY(j) >= y).sort((a, b) => midY(a) - midY(b));
    const hit = (under.length ? under : blue.sort((a, b) => Math.abs(midY(a) - y) - Math.abs(midY(b) - y))).slice(0, 2);
    hit.forEach((j, k) => {
      const push = k === 0 ? 2.2 : 1.2; // the first takes most of the weight
      if (ampAt(j, now) < push) { amp[j] = push; plucked[j] = now; }
    });
    if (!quiverRaf && hit.length) quiverRaf = requestAnimationFrame(quiver);
  };
  const settle = () => {
    cancelAnimationFrame(quiverRaf); quiverRaf = 0;
    flow.forEach((p, j) => { if (amp[j]) { amp[j] = 0; lines[j]?.setAttribute('d', pathD(p.a)); } });
  };
  const snip = (i: number) => {
    const shape = flow[i].a;
    const at = 0.3 + ((i * 0.37) % 0.4); // where the scissors go in, different on each string
    const cut = splitAt(shape, at);
    lines[i].classList.add('snipped');
    pluck(cut.at[1]);
    // the string comes apart into short strips, from the cut outward, and each flutters down on its own
    const marks = [0];
    for (let t = rnd(0.17, 0.26); t < 0.9; t += rnd(0.17, 0.26)) marks.push(t); // about 4 strips a string (Carlos: a quarter fewer)
    marks.push(1);
    for (let k = 0; k < marks.length - 1; k++) {
      const seg = segment(shape, marks[k], marks[k + 1]);
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', seg.d);
      el.classList.add('strip');
      fall.append(el);
      const fromCut = Math.abs((marks[k] + marks[k + 1]) / 2 - at);
      flutter(el, fromCut * 550 + rnd(0, 60)); // the strips nearest the scissors go first
    }
    // a few scraps from the cut itself
    for (let k = 0; k < 2; k++) {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', (cut.at[0] - 0.8).toFixed(2));
      r.setAttribute('y', (cut.at[1] - 0.4).toFixed(2));
      r.setAttribute('width', '1.6');
      r.setAttribute('height', '0.8');
      fall.append(r);
      void drop(r, rnd(-5, 5), rnd(18, 26), rnd(-280, 280), rnd(700, 1000));
    }
  };
  let timer = 0, raf = 0;
  const later = (ms: number, fn: () => void) => (timer = window.setTimeout(fn, ms));
  const lines: SVGPathElement[] = [], dots: SVGCircleElement[] = [];
  const build = (fresh = true) => {
    settle();
    g.replaceChildren(); dg.replaceChildren(); fall.replaceChildren(); lines.length = dots.length = 0;
    flow.forEach((p, i) => {
      const l = document.createElementNS(NS, 'path');
      l.setAttribute('d', pathD(p.a));
      l.setAttribute('pathLength', '1');
      if (fresh) {
        l.classList.add('fresh');
        l.style.transitionDelay = `${(i * 0.012).toFixed(3)}s, 0s, 0s`;
      }
      const d = document.createElementNS(NS, 'circle');
      d.setAttribute('cx', String(START_X));
      d.setAttribute('cy', p.a.y0.toFixed(2));
      d.setAttribute('r', '1.1');
      g.append(l); dg.append(d); lines.push(l); dots.push(d);
    });
  };
  const start = (thenCut = true) => {
    box.classList.add('running');
    box.classList.remove('done');
    build();
    num.textContent = String(total);
    void g.getBoundingClientRect();
    lines.forEach((l) => l.classList.remove('fresh')); // draws in
    if (thenCut) later(2000, cutNext); // the tangle gets a moment to be seen
  };
  // the ones to cut, one after another, from the bottom of the count up
  const doomed = flow.map((p, i) => (p.keep ? -1 : i)).filter((i) => i >= 0);
  let left = total;
  const cutNext = () => {
    const i = doomed.pop();
    if (i === undefined) return tidy();
    lines[i].classList.add('gone'); dots[i].classList.add('gone');
    amp[i] = 0; lines[i].setAttribute('d', pathD(flow[i].a)); // it stops quivering once it's marked
    // red first, so you see which one goes, then the snip
    const t = window.setTimeout(() => { snips.delete(t); snip(i); }, 150);
    snips.add(t);
    num.textContent = String(--left);
    later(i % 2 ? 80 : 115, cutNext); // slow enough to see each snip
  };
  const tidy = () => {
    later(400, () => {
      settle(); // the tidy-up takes over the shapes
      const t0 = performance.now(), D = 1100;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / D);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        flow.forEach((p, i) => {
          if (!p.keep) return;
          const s = shapeAt(p, e);
          lines[i].setAttribute('d', pathD(s));
          dots[i].setAttribute('cy', s.y0.toFixed(2));
        });
        if (k < 1) raf = requestAnimationFrame(step);
        else {
          box.classList.add('done');
          if (opts.loop) later(2400, () => { doomed.push(...flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0)); left = total; start(); });
          else opts.onDone?.();
        }
      };
      raf = requestAnimationFrame(step);
    });
  };
  const doomedAll = () => flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0);
  const label = box.querySelector<HTMLElement>('.qv-pt-unit');
  const setLabel = (after: boolean) => { if (label && box.dataset.before) label.textContent = (after ? box.dataset.after : box.dataset.before) ?? ''; };
  const halt = () => {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    snips.forEach((t) => clearTimeout(t));
    snips.clear();
    settle();
    fall.replaceChildren();
  };
  if (opts.loop) later(900, () => { doomed.length = 0; doomed.push(...doomedAll().reverse()); start(); });
  return {
    rest() {
      halt();
      box.classList.add('running');
      box.classList.remove('done');
      build(false);
      num.textContent = String(total);
      setLabel(false);
    },
    cut() {
      halt();
      box.classList.add('running');
      box.classList.remove('done');
      if (!lines.length) build(false);
      doomed.length = 0;
      doomed.push(...doomedAll().reverse());
      left = total;
      num.textContent = String(total);
      cutNext();
    },
    tangle() {
      halt();
      box.classList.remove('done');
      doomed.length = 0;
      doomed.push(...doomedAll().reverse());
      left = total;
      start(false);
      setLabel(false);
    },
    settled(after) {
      halt();
      box.classList.add('running');
      box.classList.toggle('done', after);
      g.replaceChildren(); dg.replaceChildren(); lines.length = dots.length = 0;
      flow.forEach((p) => {
        if (after && !p.keep) return;
        const s = shapeAt(p, after ? 1 : 0);
        const l = document.createElementNS(NS, 'path');
        l.setAttribute('d', pathD(s));
        const d = document.createElementNS(NS, 'circle');
        d.setAttribute('cx', String(START_X));
        d.setAttribute('cy', s.y0.toFixed(2));
        d.setAttribute('r', '1.1');
        g.append(l); dg.append(d);
      });
      num.textContent = String(after ? kept : total);
      setLabel(after);
    },
    stop() {
      halt();
      cancelAnimationFrame(quiverRaf);
      fall.remove();
      box.classList.remove('running', 'done');
      g.innerHTML = rest.lines; dg.innerHTML = rest.dots; num.textContent = rest.num;
      setLabel(false);
    },
  };
}
