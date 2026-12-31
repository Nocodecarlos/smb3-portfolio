// Other projects: the cards that didn't get a scene of their own, the same glass cards as the opening (src/hand.ts), on the same arc.
// They arrive as one deck that opens when the section scrolls into view. Pointing at a card lifts it out and turns it over; a click
// opens the project. On touch screens and narrower windows they stand in a row that scrolls sideways: a tap turns one over, a second
// tap opens it. With prefers-reduced-motion the arc is already open. Without scripts the cards sit in a plain wrapping row.
import { track } from './analytics';
import { arcThrough, hits, io, onArc, span, type Pose } from './arc';

const deck = document.querySelector<HTMLElement>('.qv-deck');
if (deck) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = deck.children.length, half = (n - 1) / 2;
  const cards = ([...deck.children] as HTMLElement[]).map((el, i) => ({
    el, link: el.querySelector('a')!, pos: i - half,
    z: 100 - Math.round(Math.abs(i - half) * 2) - (i > half ? 1 : 0),
    now: { x: 0, y: 0, r: 0, s: 1, w: 0, h: 0, dim: 0 } as Pose,
  }));
  type Card = (typeof cards)[number];
  cards.forEach((c) => c.el.classList.toggle('is-right', c.pos > 0));

  const REACH = 0.74, SAG = 0.5; // between two cards, and how far the ends hang, in card widths
  let row = false;
  let open = calm ? 1 : 0;
  let active: Card | null = null;

  const layout = () => {
    if (row) return;
    const W = deck.clientWidth;
    const w = Math.min(224, W / (2 * REACH * half + 1.24)), h = w * 1.4;
    const { angle, R } = arcThrough(REACH * half * w, SAG * w);
    const y = h / 2 + 32;
    for (const c of cards) {
      // the ends of the hand leave the deck last
      const t = io(span(open, 0.2 * (1 - Math.abs(c.pos) / half), 1));
      const q = (c.now = { ...onArc(W / 2, y, R, (c.pos / half) * angle * t), s: 1, w, h, dim: 0 });
      const s = c.el.style;
      s.width = `${w}px`;
      s.height = `${h}px`;
      s.transform = `translate3d(${(q.x - w / 2).toFixed(2)}px, ${(q.y - h / 2).toFixed(2)}px, 0) rotate(${q.r.toFixed(3)}deg)`;
      s.setProperty('--r', `${q.r.toFixed(1)}deg`);
      s.zIndex = String(c === active ? 200 : c.z);
    }
    deck.style.height = `${y + SAG * w + (h * Math.cos(angle) + w * Math.sin(angle)) / 2 + 16}px`;
  };

  const hold = (c: Card | null) => {
    if (c === active) return;
    active?.el.classList.remove('is-held');
    if (active) active.el.style.zIndex = row ? '' : String(active.z);
    active = c;
    deck.classList.toggle('is-holding', !!c);
    c?.el.classList.add('is-held');
    if (c) c.el.style.zIndex = '200';
  };
  // which card is under the pointer goes by where the cards rest, not by the lifted one (as in the hand)
  const under = (e: MouseEvent): Card | null => {
    if (row) return cards.find((c) => c.el.contains(e.target as Node)) ?? null;
    const o = deck.getBoundingClientRect();
    return [...cards].sort((a, b) => b.z - a.z).find((c) => hits(c.now, e.clientX - o.left, e.clientY - o.top)) ?? null;
  };
  deck.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && hold(under(e)));
  deck.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hold(null));
  let touch = false;
  addEventListener('pointerdown', (e) => {
    touch = e.pointerType !== 'mouse';
    if (touch && !deck.contains(e.target as Node)) hold(null);
  });
  deck.addEventListener('click', (e) => {
    if (e.detail === 0) return; // Enter on a focused card: the link does its thing
    const c = under(e) ?? active;
    if (!c) return;
    // a finger turns the card over first, and a second tap opens it
    if (touch && c !== active) {
      e.preventDefault();
      return hold(c);
    }
    track('deck_open', { slug: c.el.dataset.key ?? '' });
    if ((e.target as Element).closest('a') === c.link) return;
    e.preventDefault();
    c.link.click();
  });
  deck.addEventListener('focusin', (e) => {
    const c = cards.find((x) => x.link === e.target);
    if (c?.link.matches(':focus-visible')) hold(c);
  });
  deck.addEventListener('focusout', () => hold(null));

  const narrow = matchMedia('(max-width: 1023px), (hover: none)');
  const setMode = () => {
    row = narrow.matches;
    hold(null);
    deck.classList.toggle('is-row', row);
    deck.classList.toggle('is-arc', !row);
    if (row) {
      deck.style.height = '';
      for (const { el } of cards) {
        el.style.width = el.style.height = el.style.transform = el.style.zIndex = '';
        el.style.setProperty('--r', '0deg');
      }
    } else layout();
  };
  setMode();
  narrow.addEventListener('change', setMode);
  let width = deck.clientWidth;
  new ResizeObserver(() => {
    if (deck.clientWidth === width) return;
    width = deck.clientWidth;
    layout();
  }).observe(deck);

  // the deck opens once, and a picture that moves plays only while the section is on screen
  const clips = [...deck.querySelectorAll('video')];
  const start = () => {
    const from = performance.now();
    const tick = (t: number) => {
      open = span(t, from, from + 1300);
      layout();
      if (open < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!calm) {
    let started = false;
    new IntersectionObserver(
      ([e]) => {
        if (e.intersectionRatio >= 0.35 && !started) {
          started = true;
          start();
        }
        for (const v of clips) e.isIntersecting ? void v.play().catch(() => {}) : v.pause();
      },
      { threshold: [0, 0.35] },
    ).observe(deck);
  }
}
