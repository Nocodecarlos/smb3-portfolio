import './quickview.css';
import { initAnalytics, setContext, track } from './analytics';
import { setupAsk } from './ask';
import { setupViews } from './views';
import { setupFigures } from './figures';
import { cursorTrail } from './trail';
import { setupLocks } from './lock';
import { setupPadlockPlay } from './padlock';
import { setupExplainers } from './explainer';
import { makeFlow, pathD, segment, shapeAt, splitAt, START_X } from './flow';

// The plain /work pages (written at build time by scripts/agent-pages.ts) load
// only this: the case studies' look, a picture zoom like the game's, and the same
// PostHog setup as the game, tagged so the two can be told apart. Its click
// listener already reports the resume download, email, LinkedIn and outbound links.
setContext({ surface: 'work_page' });
void initAnalytics();

// ---- a picture, full size (as in the game's case studies)
let zoom: HTMLElement | null = null;
const closeZoom = () => {
  zoom?.remove();
  zoom = null;
};
function openZoom(img: HTMLImageElement) {
  track('image_enlarged', { src: img.getAttribute('src') ?? '' });
  zoom = document.createElement('div');
  zoom.className = 'qv-zoom';
  zoom.setAttribute('role', 'dialog');
  zoom.setAttribute('aria-label', 'Enlarged image');
  zoom.innerHTML = '<button class="qv-zoom-close" type="button" aria-label="Close image"><svg class="qv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><img>';
  const big = zoom.querySelector('img')!;
  big.src = img.currentSrc || img.src;
  big.alt = img.alt;
  zoom.addEventListener('click', (e) => {
    // the picture itself toggles between fitting the screen and its full size
    if (e.target === big) big.classList.toggle('full');
    else closeZoom();
  });
  document.body.appendChild(zoom);
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  // a click outside an open menu (Jump to, the sections), or on one of its links, shuts it
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.qv-toc[open]')) {
    if (!menu.contains(t) || t.closest('.qv-toc a')) menu.open = false;
  }
  const pic = t.closest<HTMLImageElement>('.qv-inner figure img');
  if (pic) openZoom(pic);
});
document.addEventListener('keydown', (e) => {
  const pic = (e.target as HTMLElement).matches?.('.qv-inner figure img');
  if (pic && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    openZoom(e.target as HTMLImageElement);
  } else if (e.key === 'Escape') {
    if (zoom) closeZoom();
    else document.querySelectorAll('details.qv-toc[open]').forEach((m) => m.removeAttribute('open'));
  }
});

// ---- the name in the greeting: hover it (or tap it) and his photo bubbles up out of it
const name = document.querySelector<HTMLElement>('.qv-name[data-photo]');
if (name) {
  const photo = name.dataset.photo!;
  new Image().src = photo; // ready before the first bubble
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let live = 0;
  let stream = 0;
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const bubble = () => {
    if (live >= 16) return;
    live++;
    const b = document.createElement('span');
    b.className = 'qv-bubble';
    b.setAttribute('aria-hidden', 'true');
    const size = Math.round(rand(26, 76));
    const dur = rand(1.7, 2.8);
    b.style.cssText = `--s:${size}px; --x:${rand(0, 100)}%; --dx:${rand(-90, 90)}px; --rise:${rand(110, 230)}px; --wob:${rand(6, 16)}px; --t:${dur}s; --r:${rand(-14, 14)}deg`;
    b.innerHTML = `<img src="${photo}" alt="">`;
    name.appendChild(b);
    window.setTimeout(() => {
      b.remove();
      live--;
    }, dur * 1000 + 50);
  };
  const burst = (n: number) => {
    for (let i = 0; i < n; i++) window.setTimeout(bubble, i * 90);
  };
  const start = () => {
    if (stream) return;
    track('name_bubbles');
    if (still.matches) return burst(1);
    burst(3);
    stream = window.setInterval(bubble, 220);
  };
  const stop = () => {
    window.clearInterval(stream);
    stream = 0;
  };
  // a mouse keeps them coming while it rests on the name; a tap or the keyboard sends up one burst
  name.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && start());
  name.addEventListener('pointerleave', stop);
  name.addEventListener('pointerdown', (e) => e.pointerType !== 'mouse' && burst(still.matches ? 1 : 7));
  name.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), burst(still.matches ? 1 : 7)));
  name.addEventListener('focus', () => name.matches(':focus-visible') && burst(still.matches ? 1 : 5));
}

// ---- "what this candidate can do for you": the ask overlay
setupAsk();
setupViews();
setupFigures();
setupLocks();
setupPadlockPlay();
setupExplainers();
// the At a glance box (the first summary of the In depth view) gets the ask card's grid lens
const glance = document.querySelector<HTMLElement>('#qv-view-depth > .qv-summary');
if (glance) cursorTrail(glance, null);
// a locked case study's card: the same lens, uncovering a sneak peek (a soft, wordless crop) instead of the grid
// (only over the picture panel with the padlock, not the words beside it)
for (const tile of document.querySelectorAll<HTMLElement>('.qv-lock-tile[data-peek]')) {
  const pic = tile.querySelector<HTMLElement>('.qv-lock-pic');
  if (pic) cursorTrail(pic, null, tile.dataset.peek);
}
// so does the Listen player; the lens steps aside over its buttons and seek bar
for (const player of document.querySelectorAll<HTMLElement>('.qv-player')) cursorTrail(player, 'button, input');

// ---- "Email me": the address sits reversed in data-m and only becomes a mailto link when someone reaches for the
// link (hover, focus, touch), so it never appears written out in the page for scrapers to collect
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[data-m]')) {
  const arm = () => { a.href = `mailto:${[...a.dataset.m!].reverse().join('')}`; };
  for (const ev of ['pointerenter', 'focus', 'touchstart', 'mousedown']) a.addEventListener(ev, arm, { once: true, passive: true });
}

// ---- The hero fills the first screen less the header, so the case studies peek in below it
const top = document.querySelector<HTMLElement>('.qv-top');
if (top) {
  const setTop = () => document.documentElement.style.setProperty('--qv-top-h', `${top.offsetHeight}px`);
  setTop();
  new ResizeObserver(setTop).observe(top);
}

// ---- The clips in the case-study thumbnails load only near the screen, play muted on a loop, and pause off it.
// People who asked for less motion keep the poster frame and nothing is downloaded. A clip with a light version
// (data-src-light, data-poster-light) plays the one that matches the page's theme, and swaps when the theme does.
const clips = document.querySelectorAll<HTMLVideoElement>('video[data-clip]');
const darkTheme = matchMedia('(prefers-color-scheme: dark)');
const themed = (v: HTMLVideoElement) => {
  const light = !darkTheme.matches;
  v.dataset.poster ??= v.getAttribute('poster') ?? '';
  const poster = (light && v.dataset.posterLight) || v.dataset.poster;
  if (v.getAttribute('poster') !== poster) v.setAttribute('poster', poster);
  if (!v.dataset.loaded) return;
  let changed = false;
  for (const s of v.querySelectorAll<HTMLSourceElement>('source[data-src]')) {
    const src = (light && s.dataset.srcLight) || s.dataset.src!;
    if (s.getAttribute('src') !== src) {
      s.src = src;
      changed = true;
    }
  }
  if (changed) {
    v.load();
    if (v.dataset.visible) void v.play().catch(() => {});
  }
};
clips.forEach(themed);
darkTheme.addEventListener('change', () => clips.forEach(themed));
// a decoder hiccup (seen with WebM when the tab loads in the background) leaves the card stuck on its poster:
// drop the WebM and play the MP4 instead, which goes through a different decoder
clips.forEach((v) =>
  v.addEventListener('error', () => {
    const webm = v.querySelector('source[type="video/webm"]');
    if (!webm) return;
    webm.remove();
    v.load();
    if (v.dataset.visible) void v.play().catch(() => {});
  }),
);
if (clips.length && !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const v = target as HTMLVideoElement;
        if (isIntersecting) {
          v.dataset.visible = '1';
          if (!v.dataset.loaded) {
            v.dataset.loaded = '1';
            themed(v);
          }
          void v.play().catch(() => {});
        } else {
          delete v.dataset.visible;
          v.pause();
        }
      }
    },
    { rootMargin: '200px 0px' },
  );
  clips.forEach((v) => watch.observe(v));
}

// ---- More I've built: the carousel's arrows scroll it a card at a time, and grey out at either end
const moreRow = document.querySelector<HTMLElement>('.qv-more-row');
const moreNav = document.querySelector<HTMLElement>('.qv-more-nav');
if (moreRow && moreNav) {
  const [prev, next] = moreNav.querySelectorAll<HTMLButtonElement>('button');
  const step = () => (moreRow.querySelector('li')?.getBoundingClientRect().width ?? 230) + 14;
  const sync = () => {
    prev.disabled = moreRow.scrollLeft <= 2;
    next.disabled = moreRow.scrollLeft + moreRow.clientWidth >= moreRow.scrollWidth - 2;
    // nothing to scroll: no arrows
    moreNav.hidden = moreRow.scrollWidth <= moreRow.clientWidth + 2;
  };
  for (const b of [prev, next]) b.addEventListener('click', () => moreRow.scrollBy({ left: Number(b.dataset.dir) * step() }));
  moreRow.addEventListener('scroll', sync, { passive: true });
  new ResizeObserver(sync).observe(moreRow);
  sync();
}

// ---- Sign-up's thumbnail: a tangle of paths into one place; the ones to cut turn red and get snipped like paper strings
// (Carlos, Dec 14, 2026): each one splits where the scissors go in, both halves drop with a few red scraps, and they fade
// before they reach the bottom. Then the rest smooth out into a clear flow, and it starts over. Runs only while it is on screen; people who asked for less motion keep the tidy picture.
const dotBoxes = document.querySelectorAll<HTMLElement>('[data-pt]');
if (dotBoxes.length && !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const NS = 'http://www.w3.org/2000/svg';
  const run = (box: HTMLElement) => {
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
    const build = () => {
      settle();
      g.replaceChildren(); dg.replaceChildren(); fall.replaceChildren(); lines.length = dots.length = 0;
      flow.forEach((p, i) => {
        const l = document.createElementNS(NS, 'path');
        l.setAttribute('d', pathD(p.a));
        l.setAttribute('pathLength', '1');
        l.classList.add('fresh');
        l.style.transitionDelay = `${(i * 0.012).toFixed(3)}s, 0s, 0s`;
        const d = document.createElementNS(NS, 'circle');
        d.setAttribute('cx', String(START_X));
        d.setAttribute('cy', p.a.y0.toFixed(2));
        d.setAttribute('r', '1.1');
        g.append(l); dg.append(d); lines.push(l); dots.push(d);
      });
    };
    const start = () => {
      box.classList.add('running');
      box.classList.remove('done');
      build();
      num.textContent = String(total);
      void g.getBoundingClientRect();
      lines.forEach((l) => l.classList.remove('fresh')); // draws in
      later(2000, cutNext); // the tangle gets a moment to be seen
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
            later(2400, () => { doomed.push(...flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0)); left = total; start(); });
          }
        };
        raf = requestAnimationFrame(step);
      });
    };
    later(900, () => { doomed.length = 0; doomed.push(...flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0).reverse()); start(); });
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(quiverRaf);
      snips.forEach((t) => clearTimeout(t));
      snips.clear();
      fall.remove();
      box.classList.remove('running', 'done');
      g.innerHTML = rest.lines; dg.innerHTML = rest.dots; num.textContent = rest.num;
    };
  };
  const stops = new Map<Element, () => void>();
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && !stops.has(target)) stops.set(target, run(target as HTMLElement));
      else if (!isIntersecting && stops.has(target)) {
        stops.get(target)!();
        stops.delete(target);
      }
    }
  });
  dotBoxes.forEach((b) => seen.observe(b));
}
