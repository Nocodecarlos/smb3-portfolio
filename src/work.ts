import './quickview.css';
import { initAnalytics, setContext, track } from './analytics';
import { setupAsk } from './ask';
import { setupViews } from './views';
import { setupFigures } from './figures';
import { cursorTrail } from './trail';
import { setupLocks } from './lock';
import { setupPadlockPlay } from './padlock';
import { setupExplainers } from './explainer';
import { makeFlow, pathD, shapeAt, START_X } from './flow';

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

// ---- Sign-up's thumbnail: a tangle of paths into one place; the ones to cut turn red and go, and the rest smooth out into a
// clear flow, then it starts over. Runs only while it is on screen; people who asked for less motion keep the tidy picture.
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
    let timer = 0, raf = 0;
    const later = (ms: number, fn: () => void) => (timer = window.setTimeout(fn, ms));
    const lines: SVGPathElement[] = [], dots: SVGCircleElement[] = [];
    const build = () => {
      g.replaceChildren(); dg.replaceChildren(); lines.length = dots.length = 0;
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
      later(3000, cutNext); // the tangle gets a moment to be seen
    };
    // the ones to cut, one after another, from the bottom of the count up
    const doomed = flow.map((p, i) => (p.keep ? -1 : i)).filter((i) => i >= 0);
    let left = total;
    const cutNext = () => {
      const i = doomed.pop();
      if (i === undefined) return tidy();
      lines[i].classList.add('gone'); dots[i].classList.add('gone');
      num.textContent = String(--left);
      later(i % 2 ? 70 : 110, cutNext);
    };
    const tidy = () => {
      later(500, () => {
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
            later(3400, () => { doomed.push(...flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0)); left = total; start(); });
          }
        };
        raf = requestAnimationFrame(step);
      });
    };
    later(900, () => { doomed.length = 0; doomed.push(...flow.map((p, i) => (p.keep ? -1 : i)).filter((j) => j >= 0).reverse()); start(); });
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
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
