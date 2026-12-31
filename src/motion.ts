// The one motion system (layout rework, Stage 5): smooth scroll, one fade and rise reveal on sections and images,
// and a light parallax on a case study's hero image. The curve and the durations are the CSS tokens
// (--qv-ease, --qv-dur-3 in src/quickview.css); this file reads them, so there is one set of numbers.
//
// With prefers-reduced-motion set, none of it starts: no smooth scroll, no reveal classes, no parallax, and the
// page is the plain page. Turning the setting on or off while the page is open starts or stops it live.
import Lenis from 'lenis';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const smoothable = matchMedia('(hover: hover) and (pointer: fine)').matches;
let running = false;

/** The CSS curve, cubic-bezier(x1, y1, x2, y2), as a function of progress. */
function bezier(css: string): (t: number) => number {
  const m = /cubic-bezier\(([^)]+)\)/.exec(css);
  const [x1, y1, x2, y2] = m ? m[1].split(',').map(Number) : [0.22, 1, 0.36, 1];
  const ax = 3 * x1 - 3 * x2 + 1, bx = 3 * x2 - 6 * x1, cx = 3 * x1;
  const ay = 3 * y1 - 3 * y2 + 1, by = 3 * y2 - 6 * y1, cy = 3 * y1;
  const X = (s: number) => ((ax * s + bx) * s + cx) * s;
  const Y = (s: number) => ((ay * s + by) * s + cy) * s;
  return (t) => {
    let lo = 0, hi = 1, s = t;
    for (let i = 0; i < 24; i++) {
      s = (lo + hi) / 2;
      X(s) < t ? (lo = s) : (hi = s);
    }
    return Y(s);
  };
}

const token = (name: string) => getComputedStyle(document.body).getPropertyValue(name).trim();
const ms = (name: string) => parseFloat(token(name)) || 700;

let lenis: Lenis | null = null;
let raf = 0;
let io: IntersectionObserver | null = null;
let sizer: ResizeObserver | null = null;
let clicker: ((e: MouseEvent) => void) | null = null;
let heroes: { box: HTMLElement; img: HTMLElement }[] = [];

// what rises: a case study's section headings, pictures and blocks, and /work's groups. The hero stays put.
const RISE = [
  '.qv-article > h3[id]',
  '.qv-article > figure',
  '.qv-article > .qv-figs',
  '.qv-decisions',
  '.qv-now',
  '.qv-summary',
  '.qv-work > h2',
  '.qv-index',
  '.qv-tile:not(.qv-lock-tile)',
  '.qv-rest > h2',
  '.qv-more-head',
  '.qv-entry',
  '.qv-contact',
].join(',');

function parallax() {
  for (const { box, img } of heroes) {
    const r = box.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue;
    // -1 when the picture is at the bottom of the window, 1 at the top; it drifts a few pixels against the scroll
    const p = Math.max(-1, Math.min(1, ((r.top + r.height / 2 - innerHeight / 2) / innerHeight) * 2));
    img.style.setProperty('--qv-py', `${(p * 14).toFixed(2)}px`);
  }
}

function start() {
  if (calm.matches || running) return;
  running = true;
  document.documentElement.classList.add('qv-motion');

  const ease = bezier(token('--qv-ease'));
  const top = document.querySelector<HTMLElement>('.qv-top');
  // smooth scrolling is for a mouse wheel or trackpad. A finger already scrolls smoothly, and on iPhone and iPad the
  // collapsing toolbar resizes the page mid scroll, which makes a scroll library jump; touch keeps the browser's own
  if (smoothable) {
  lenis = new Lenis({
    // the wheel follows closely: a short catch up, not a long glide, so scrolling never feels behind the hand
    lerp: 0.18,
    wheelMultiplier: 1,
    // overlays, boxes that scroll by themselves and the menus keep their own scrolling
    prevent: (node) => !!node.closest?.('.qv-ask, .qv-zoom, .qv-vid, .qv-tall, .qv-toc nav, .qv-sidenav, .qv-mback, textarea'),
  });
  // a link to a place on this page glides there, and stops where the browser's own jump would, clear of the sticky header
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element).closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    const id = a?.getAttribute('href')?.slice(1);
    const el = id ? document.getElementById(decodeURIComponent(id)) : null;
    if (!a || !el || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    // a section still waiting to rise sits 24px low; measure where it will rest
    const waiting = el.classList.contains('qv-rise') && !el.classList.contains('is-in') ? 24 : 0;
    const y = el.getBoundingClientRect().top + window.scrollY - waiting - (parseFloat(getComputedStyle(el).scrollMarginTop) || (top?.offsetHeight ?? 64) + 24);
    lenis?.scrollTo(Math.max(0, y), { duration: ms('--qv-dur-3') / 1000, easing: ease });
    history.replaceState(null, '', `#${id}`);
  };
  document.addEventListener('click', onClick);
  clicker = onClick;
  const frame = (t: number) => {
    lenis?.raf(t);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  lenis.on('scroll', parallax);
  // the page grows as pictures and clips load; Lenis has to know how far it can scroll
  sizer = new ResizeObserver(() => lenis?.resize());
  sizer.observe(document.body);
  } else addEventListener('scroll', parallax, { passive: true });

  // the hero picture of a case study (the poster under the title) drifts
  heroes = [...document.querySelectorAll<HTMLElement>('.qv-explainer')].flatMap((box) => {
    const img = box.querySelector<HTMLElement>('img');
    return img ? [{ box, img }] : [];
  });
  parallax();

  // the reveal: anything not already on the first screen rises in once, then is left alone
  io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io?.unobserve(el);
        el.classList.add('is-in');
        window.setTimeout(() => el.classList.remove('qv-rise', 'is-in'), parseFloat(getComputedStyle(el).transitionDuration) * 1000 + 100);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
  );
  for (const el of document.querySelectorAll<HTMLElement>(RISE)) {
    if (el.closest('.qv-hero, .qv-show, [hidden]') || el.getBoundingClientRect().top < innerHeight * 0.92) continue;
    if (el.matches('.qv-tile') && el.closest('.qv-entry')) continue; // the entry carries its tile
    el.classList.add('qv-rise');
    io.observe(el);
  }
}

function stop() {
  running = false;
  removeEventListener('scroll', parallax);
  document.documentElement.classList.remove('qv-motion');
  cancelAnimationFrame(raf);
  lenis?.destroy();
  lenis = null;
  io?.disconnect();
  io = null;
  sizer?.disconnect();
  sizer = null;
  if (clicker) document.removeEventListener('click', clicker);
  clicker = null;
  document.querySelectorAll('.qv-rise').forEach((el) => el.classList.remove('qv-rise', 'is-in'));
  heroes.forEach(({ img }) => img.style.removeProperty('--qv-py'));
  heroes = [];
}

/** Glide to a place on the page: through the smooth scroll when it's running, the browser's own when it isn't. */
export function glideTo(y: number) {
  if (lenis) lenis.scrollTo(y, { duration: ms('--qv-dur-4') / 1000, easing: bezier(token('--qv-ease')) });
  else window.scrollTo({ top: y, behavior: calm.matches ? 'auto' : 'smooth' });
}

start();
calm.addEventListener('change', () => (calm.matches ? stop() : start()));
