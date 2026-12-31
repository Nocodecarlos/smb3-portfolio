// /work's opening: a hand of cards the scroll plays (Carlos's idea, Dec 30, 2026).
//   arc     his name, his statement and the results, with five of the best looking cards peeking up from the bottom of the screen
//   fan     scrolling brings them up whole and spreads the deck along that same curve, the way a magician does; the other cards
//           slide out from the ends, and who he is comes up under the arch
//   drift   the arc is never still: from the moment it's open every bit of scroll closes it a little, so the page always answers
//   stack   then it folds up the way it opened, into one deck, which sets off for its place
//   scenes  the stack slides over and grows until the top card is the project's picture, its words beside it; each
//           further scroll throws that card away and the next one is underneath
// Everything is a function of how far the page has scrolled, so it runs backwards too. The scenes are the ordinary wide
// cards in the page (scripts/agent-pages.ts); this only places them. With prefers-reduced-motion nothing is pinned: the
// arc lies still under the hero and the projects follow one under the other.
import { track } from './analytics';
import { arcThrough, clamp, hits, io, lerp, onArc, out, span, type Pose } from './arc';
import { glideTo } from './motion';

const show = document.querySelector<HTMLElement>('.qv-show');
if (show) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  calm.addEventListener('change', () => location.reload());
  const live = !calm.matches;

  const stage = show.querySelector<HTMLElement>('.qv-stage')!;
  const hero = show.querySelector<HTMLElement>('.qv-hero')!;
  const hand = show.querySelector<HTMLElement>('.qv-hand')!;
  const metrics = hero.querySelector<HTMLElement>('.qv-metrics')!;
  const story = show.querySelector<HTMLElement>('.qv-pitch')!;
  const ticks = [...show.querySelectorAll<HTMLButtonElement>('.qv-ticks button')];
  const scenes = [...show.querySelectorAll<HTMLElement>('.qv-scene')].map((el) => ({
    el,
    key: el.dataset.scene!,
    pic: el.querySelector<HTMLElement>('.qv-thumb')!,
    body: el.querySelector<HTMLElement>('.qv-card-body')!,
  }));

  // the timeline, in stage heights of scroll (the CSS height of .qv-show adds up to the same: --qv-lead, --qv-step)
  const FAN = 0.9; // the deck is spread
  const REST = 1.65; // it folds for good; until then it only drifts shut, and there's time to read
  const STACK = 2.35; // one deck
  const HELD = 2.38; // it sets off for its place almost at once, so the scroll is never without an answer
  const LAND = 3.35; // the first project is in place
  const STEP = 0.95; // one project
  const HOLD = 0.5; // of which it rests this long

  const TURNS = FAN * 0.8; // the drift starts while the last of the opening eases out, so there's no dead spot between them
  const DRIFT = 0.3; // how far shut it has drifted by REST
  /** how far shut the arc is, 0 to 1: a slow, even drift that picks up into the fold without a seam */
  const shutAt = (p: number) => {
    if (p <= TURNS) return 0;
    const pace = DRIFT / (REST - TURNS); // per stage height
    if (p <= REST) return pace * (p - TURNS);
    const u = clamp((p - REST) / (STACK - REST)), u2 = u * u, u3 = u2 * u;
    return DRIFT * (2 * u3 - 3 * u2 + 1) + pace * (STACK - REST) * (u3 - 2 * u2 + u) + (3 * u2 - 2 * u3);
  };

  const mix = (a: Pose, b: Pose, t: number): Pose => ({
    x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), r: lerp(a.r, b.r, t), s: lerp(a.s, b.s, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), dim: lerp(a.dim, b.dim, t),
  });

  interface Card { el: HTMLElement; link: HTMLAnchorElement; clip: HTMLVideoElement | null; i: number; pos: number; k: number; now: Pose; z: number }
  const all = [...hand.querySelectorAll<HTMLElement>('.qv-hcard')];
  let cards: Card[] = [];
  let W = 0, H = 0, cw = 0, ch = 0, max = 1;
  // an arc: its top middle, how round it is (R), the angle between two cards, how big the cards are and how many show each side
  interface Arc { y: number; R: number; step: number; s: number; n: number }
  let tidy: Arc = { y: 0, R: 1, step: 0, s: 1, n: 3 }, fan: Arc = tidy;
  let deckS = 1;
  let land = { x: 0, y: 0, w: 1, h: 1 };
  let start = 0; // the page scroll at which the stage pins

  const measure = () => {
    // pinned, the stage is the window; still, only the pile is as wide as that
    W = live ? stage.clientWidth : document.documentElement.clientWidth;
    const phone = W < 700;
    // phones hold nine cards, wider screens all of them. The first is the middle one; the rest alternate left and right
    const inHand = all.filter((el, i) => !(el.hidden = phone && i >= 9));
    const order = [...scenes.map((s) => s.key), ...inHand.map((el) => el.dataset.key!).filter((k) => !scenes.some((s) => s.key === k))];
    cards = inHand.map((el, i) => ({
      el, link: el.querySelector('a')!, clip: el.querySelector('video'), i,
      pos: i === 0 ? 0 : Math.ceil(i / 2) * (i % 2 ? -1 : 1),
      k: order.indexOf(el.dataset.key!),
      now: { x: 0, y: 0, r: 0, s: 1, w: 0, h: 0, dim: 0 }, z: 0,
    }));
    for (const c of cards) {
      c.el.classList.toggle('is-right', c.pos > 0);
      c.el.classList.toggle('is-top', c.k === 0);
    }
    max = Math.max(1, ...cards.map((c) => Math.abs(c.pos)));
    H = live ? stage.clientHeight : innerHeight;
    cw = clamp(Math.min(W * 0.17, H * 0.29), Math.min(W * 0.36, 150), 260);
    ch = cw * 1.4;
    // the first screen's arc: held close together, as wide as the results above it (a phone lets it run off the sides)
    const half = 2;
    const reach = 0.5; // between two cards, in card widths
    const sag = 0.22; // how far the outer cards hang below the middle one, in card widths
    const { angle, R } = arcThrough(reach * half, sag);
    const size = clamp((phone ? W * 1.16 : metrics.offsetWidth) / (2 * reach * half + 1.2), 96, 272);
    let top = 24;
    if (live) {
      // the cards peek up from the bottom edge, and the words share out the room that's left over them
      hero.style.setProperty('--air', '0px');
      const words = metrics.offsetTop + metrics.offsetHeight, gap = phone ? 32 : 48;
      const free = Math.max(0, H - size * 1.4 * (phone ? 0.78 : 0.64) - gap - words);
      hero.style.setProperty('--air', `${(free * 0.5).toFixed(1)}px`);
      top = words + gap + free * 0.75;
    }
    tidy = { y: top + size * 0.7, R: R * size, step: angle / half, s: size / cw, n: half };
    if (!live) {
      hand.style.height = `${top + size * (0.7 + sag + 0.7 * Math.cos(angle) + 0.5 * Math.sin(angle)) + 24}px`;
      return;
    }
    // the spread: as wide as the window allows, with who he is under the arch. If that doesn't fit, the cards get smaller
    // and the arch flatter. Each paragraph clears the arch by its own width, so a short first line can sit up inside it
    const box = story.getBoundingClientRect(), range = document.createRange();
    const paras = [...story.querySelectorAll('p')].filter((el) => el.offsetHeight).map((el) => {
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { half: r.width / 2 + 24, down: r.top - box.top };
    });
    const th = story.offsetHeight, floor = H - (phone ? 96 : 24);
    for (let s = 1.04; ; s -= 0.04) {
      const w = cw * s, h = ch * s;
      const X = Math.max(w, Math.min(W / 2 - (phone ? 16 : w), H * 0.95));
      const D = clamp(H * 0.76 - w * 1.6, w * 0.3, X * 0.6) * lerp(0.6, 1, clamp((s - 0.66) / 0.38));
      const a = arcThrough(X, D), inner = a.R - h / 2;
      let y = 24 + h * 0.55;
      const low = y + D + (h * Math.cos(a.angle) + w * Math.sin(a.angle)) / 2; // the lowest corner
      const arch = Math.max(y + h / 2 + 32, ...paras.map((q) => q.half < inner ? y + a.R - Math.sqrt(inner * inner - q.half * q.half) + 16 - q.down : Infinity));
      let t = Math.min(arch, low + 24);
      if (t + th > floor && s > 0.66) continue;
      const slack = Math.max(0, floor - Math.max(low, t + th)) * 0.4;
      y += slack;
      t += slack;
      fan = { y, R: a.R, step: a.angle / max, s, n: max };
      story.style.top = `${t.toFixed(1)}px`;
      break;
    }
    deckS = clamp((H * 0.6) / ch, 1, 1.5);
    // where the pictures land: every scene has the same layout, so the first one speaks for all
    const pic = scenes[0].pic;
    const old = pic.style.transform;
    pic.style.transform = 'none';
    const r = pic.getBoundingClientRect(), o = stage.getBoundingClientRect();
    pic.style.transform = old;
    land = { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width, h: r.height };
    start = show.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(stage).top) || 0);
  };

  // ---- the poses
  /** a card at an angle on an arc; everything between two arcs is an arc too, so cards travel along the curve and not across it */
  const on = (a: Pick<Arc, 'y' | 'R' | 's'>, angle: number, rise = 0): Pose => ({ ...onArc(W / 2, a.y, a.R, angle, rise), s: a.s, w: cw, h: ch, dim: 0 });
  /** t: 0 the first screen's arc, 1 the whole spread; shut: how far it has already drifted closed again */
  const spread = (c: Card, t: number, shut: number): Pose => {
    // cards that aren't in the first arc wait under its outer ones
    const from = clamp(c.pos, -tidy.n, tidy.n) * tidy.step, to = c.pos * fan.step * (1 - shut);
    const a = { y: lerp(tidy.y, fan.y, t), R: lerp(tidy.R, fan.R, t), s: lerp(tidy.s, fan.s, t) };
    // the whole hand opens at once, the same to the left and to the right, rising a little on the way
    const q = on(a, lerp(from, to, t), (Math.sin(t * Math.PI) + Math.sin(shut * Math.PI)) * cw * 0.14);
    q.x += drift.x * 5 * (1 - t);
    q.y += drift.y * 3 * (1 - t);
    return q;
  };
  /** the spread folding up the way it opened: t is how open a card still is, d how far the hand has become the deck */
  const fold = (c: Card, t: number, d: number): Pose => {
    const q = on({ y: lerp(fan.y, H * 0.49, d), R: fan.R, s: lerp(fan.s, deckS, d) }, c.pos * fan.step * t, Math.sin(t * Math.PI) * cw * 0.14);
    q.x += (c.k - cards.length / 2) * 1.6 * d;
    q.y += (c.k - cards.length / 2) * 2.4 * d;
    q.dim = Math.min(c.k, 6) * 0.03 * d;
    return q;
  };
  /** in the projects: 0 is the card on show, 1 the next one under it; below 0 it is being thrown away */
  const TURN = [0, 2.6, -2.2, 1.4, 0];
  const dealt = (d: number): Pose => {
    if (d < 0) {
      const t = -d;
      return { x: land.x - t * (land.x + land.w * 0.75), y: land.y - Math.sin(t * Math.PI * 0.5) * H * 0.1, r: -14 * t, s: 1, w: land.w, h: land.h, dim: 0 };
    }
    const e = Math.min(d, 4), i = Math.min(3, Math.floor(e));
    return { x: land.x + e * 3, y: land.y + e * 9, r: lerp(TURN[i], TURN[i + 1], e - i), s: 1 - e * 0.025, w: land.w, h: land.h, dim: Math.min(e, 3) * 0.14 };
  };

  // ---- one frame
  const drift = { x: 0, y: 0, tx: 0, ty: 0 };
  let dealtAt = -1; // when the first deal began; -1 before it, Infinity once it's over
  let p = 0;
  let active: Card | null = null;
  let heldAt = 0; // the scroll at which it was lifted
  let lastScene = -1;
  let raf = 0;
  const DEAL = 1500;

  const put = (c: Card, q: Pose, z: number) => {
    c.now = q;
    const s = c.el.style;
    const w = Math.round(q.w), h = Math.round(q.h);
    s.width = `${w}px`;
    s.height = `${h}px`;
    s.transform = `translate3d(${(q.x - w / 2).toFixed(2)}px, ${(q.y - h / 2).toFixed(2)}px, 0) rotate(${q.r.toFixed(3)}deg) scale(${q.s.toFixed(4)})`;
    s.setProperty('--dim', q.dim.toFixed(3));
    s.setProperty('--r', `${q.r.toFixed(1)}deg`);
    s.setProperty('--s', q.s.toFixed(2));
    // lifted, a card that runs off the bottom of the screen comes all the way up
    s.setProperty('--up', `${live ? Math.max(24, (q.y + q.h * q.s * 0.55 - H + 16) / q.s).toFixed(0) : 24}px`);
    c.z = z;
    s.zIndex = String(c === active ? 200 : z);
  };

  const render = (t: number) => {
    raf = 0;
    let again = false;
    p = live ? Math.max(0, (scrollY - start) / H) : 0;

    // the mouse leans the arc a little
    drift.x += (drift.tx - drift.x) * 0.08;
    drift.y += (drift.ty - drift.y) * 0.08;
    if (p < FAN && Math.abs(drift.tx - drift.x) + Math.abs(drift.ty - drift.y) > 0.004) again = true;

    // how many projects have been dealt away, in between while one is changing
    let f = 0;
    for (let i = 0; i < scenes.length - 1; i++) f += io(span(p, LAND + i * STEP + HOLD, LAND + (i + 1) * STEP));

    const opening = span(p, 0, FAN), shut = shutAt(p), landing = io(span(p, HELD, LAND));
    const deal = dealtAt === Infinity || !live ? 1 : clamp((t - dealtAt) / DEAL);
    if (deal < 1) again = true;
    for (const c of cards) {
      const d = Math.abs(c.pos);
      let q: Pose;
      let z = 100 - d * 2 - (c.pos > 0 ? 1 : 0);
      let seen = true;
      if (p < FAN) {
        const go = io(opening);
        q = spread(c, go, shut);
        seen = d <= tidy.n || go > 0.002;
        if (deal < 1) {
          // the first deal: one deck comes up from below, then opens into the arc
          const a = out(span(deal, 0.3, 1)), up = out(span(deal, 0, 0.6));
          q = on(tidy, clamp(c.pos, -tidy.n, tidy.n) * tidy.step * a);
          q.y += (1 - up) * (H - tidy.y + ch);
        }
      } else if (p < STACK) {
        // the same move, played back
        const d = io(span(p, lerp(REST, STACK, 0.4), STACK));
        q = fold(c, 1 - shut, d);
        if (d > 0.9) z = 100 - c.k;
      } else {
        q = mix(fold(c, 0, 1), dealt(c.k - f), landing);
        z = 100 - c.k;
      }
      put(c, q, z);
      const hidden = !seen || (p > HELD && landing === 1 && (c.k - f > 4.5 || c.k - f <= -1));
      c.el.style.visibility = hidden ? 'hidden' : '';
      // a picture that moves does so only while its card is in the open hand
      if (c.clip && live) {
        const play = !hidden && p < REST;
        if (play && c.clip.paused) void c.clip.play().catch(() => {});
        else if (!play && !c.clip.paused) c.clip.pause();
      }
    }
    if (dealtAt !== Infinity && !again && dealtAt >= 0) dealtAt = Infinity;
    if (!live) return;

    // the hero leaves upwards as the cards come up
    const gone = span(p, 0.06, 0.5);
    hero.style.opacity = String(1 - gone);
    hero.style.transform = `translate3d(0, ${(-gone * H * 0.2).toFixed(1)}px, 0)`;
    hero.inert = gone > 0.6;
    // who he is: there while the arc is open, gone as it folds
    const told = Math.min(span(p, FAN * 0.72, FAN), 1 - span(p, REST, REST + 0.25));
    story.style.opacity = told.toFixed(3);
    story.style.visibility = told ? '' : 'hidden';
    // he comes up with the arc and keeps rising a little with the scroll
    const rise = (1 - span(p, FAN * 0.72, FAN)) * 24 - span(p, FAN, REST + 0.25) * 16;
    story.style.transform = `translate3d(-50%, ${rise.toFixed(1)}px, 0)`;

    // the projects: the real picture rides on its card, the words cross over beside it
    const now = p >= LAND - 0.12 ? Math.round(f) : -1;
    scenes.forEach((s, i) => {
      const d = i - f;
      const near = p > HELD && Math.abs(d) < 1;
      s.el.classList.toggle('is-off', !near);
      s.el.classList.toggle('is-on', i === now);
      s.el.style.zIndex = String(20 - i);
      if (!near) {
        // a jump down the page skips the frames in between, so this has to finish the job
        s.pic.style.opacity = s.body.style.opacity = '0';
        return;
      }
      const q = dealt(d);
      s.pic.style.transform = `translate3d(${(q.x - land.x).toFixed(2)}px, ${(q.y - land.y).toFixed(2)}px, 0) rotate(${q.r.toFixed(3)}deg) scale(${q.s.toFixed(4)})`;
      s.pic.style.opacity = String(span(landing, 0.955, 0.985));
      const words = Math.min(clamp(1 - Math.abs(d) * 2.4), span(p, LAND - 0.22, LAND));
      s.body.style.opacity = String(words);
      s.body.style.transform = `translate3d(0, ${(d * 96 + (1 - span(p, LAND - 0.3, LAND)) * 32).toFixed(1)}px, 0)`;
    });
    hand.classList.toggle('is-away', p > REST);
    hand.classList.toggle('is-deck', p > STACK);
    show.classList.toggle('is-dealing', now >= 0);
    if (now !== lastScene) {
      lastScene = now;
      ticks.forEach((b, i) => (i === now ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
      if (now >= 0) track('hand_scene', { slug: scenes[now].key });
    }
    // scrolling puts a lifted card back (one reached with the keyboard stays up while the page glides to it)
    if (active && (p > REST || Math.abs(p - heldAt) > 0.04)) hold(null);
    if (again) wake();
  };
  const wake = () => void (raf ||= requestAnimationFrame(render));

  // ---- holding a card: the mouse over it (or a tap, or the keyboard) lifts it out and turns it over
  const hold = (c: Card | null) => {
    if (c === active) return;
    if (active) {
      active.el.classList.remove('is-held');
      active.el.style.zIndex = String(active.z);
    }
    active = c;
    heldAt = p;
    stage.classList.toggle('is-holding', !!c);
    if (!c) return;
    c.el.classList.add('is-held');
    c.el.style.zIndex = '200';
  };
  // which card is under the pointer goes by where the cards rest, not by the lifted one, so moving along the hand
  // turns each card in order instead of getting stuck behind the one that's up
  const under = (e: MouseEvent): Card | null => {
    const o = hand.getBoundingClientRect();
    const x = e.clientX - o.left, y = e.clientY - o.top;
    for (const c of [...cards].sort((a, b) => b.z - a.z)) if (c.el.style.visibility !== 'hidden' && hits(c.now, x, y)) return c;
    // off the resting cards but still on the lifted one: it stays up, so its words can be read and clicked
    if (active) {
      const q = active.now, up = parseFloat(active.el.style.getPropertyValue('--up')) || 0;
      if (hits({ ...q, y: q.y - up * q.s, r: q.r * 0.25, s: q.s * 1.1 }, x, y)) return active;
    }
    return null;
  };
  const playing = () => p < REST;
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !playing()) return;
    const o = stage.getBoundingClientRect();
    drift.tx = ((e.clientX - o.left) / W) * 2 - 1;
    drift.ty = ((e.clientY - o.top) / H) * 2 - 1;
    // the words in front of the pile keep the pointer to themselves
    hold((e.target as Element).closest('.qv-metrics a, .qv-scroll-cue') ? null : under(e));
    if (live) wake();
  });
  stage.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hold(null));
  let touch = false;
  addEventListener('pointerdown', (e) => {
    touch = e.pointerType !== 'mouse';
    if (touch && !(e.target as Element).closest('.qv-hand')) hold(null);
  });
  hand.addEventListener('click', (e) => {
    if (e.detail === 0) return; // Enter on a focused card: the link does its thing
    const c = under(e) ?? active;
    if (!c) return;
    // a finger turns the card over first, and a second tap opens it
    if (touch && c !== active) {
      e.preventDefault();
      hold(c);
      return;
    }
    track('hand_open', { slug: c.el.dataset.key ?? '' });
    if ((e.target as Element).closest('a') === c.link) return;
    e.preventDefault();
    c.link.click();
  });
  hand.addEventListener('focusin', (e) => {
    const c = cards.find((x) => x.link === e.target);
    if (!c?.link.matches(':focus-visible')) return;
    // a card that isn't on the first screen: go to where the whole hand is open
    if (live && (!playing() || (p < FAN && Math.abs(c.pos) > tidy.n))) glideTo(start + FAN * H);
    hold(c);
    heldAt = NaN;
  });
  hand.addEventListener('focusout', () => hold(null));
  // a result over the hand lifts the card it came from
  metrics.addEventListener('pointerover', (e) => {
    const slug = (e.target as Element).closest('a')?.getAttribute('href')?.replace('/', '');
    all.forEach((el) => el.classList.toggle('is-named', !!slug && el.dataset.key === slug));
  });
  metrics.addEventListener('pointerleave', () => all.forEach((el) => el.classList.remove('is-named')));

  // ---- getting around: the marks under the projects, the cue under the hero, and the keyboard
  const goScene = (i: number) => glideTo(start + (LAND + i * STEP + (i ? HOLD * 0.4 : 0.1)) * H);
  ticks.forEach((b, i) => b.addEventListener('click', () => goScene(i)));
  if (live) {
    scenes.forEach((s, i) => s.el.addEventListener('focusin', (e) => i !== lastScene && (e.target as Element).matches(':focus-visible') && goScene(i)));
    addEventListener('scroll', wake, { passive: true });
  }

  const layout = () => {
    measure();
    render(performance.now());
  };
  layout();
  show.classList.add('is-set');
  // the first deal waits for the pictures it can wait for; a visitor who arrives further down never sees it
  if (live && p < 0.05) {
    dealtAt = performance.now() + 60000; // held below the screen till then
    render(performance.now());
    const deal = () => {
      dealtAt = performance.now() + 150;
      wake();
    };
    void Promise.race([Promise.all([...hand.querySelectorAll('img')].slice(0, 6).map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 900))]).then(deal);
  } else dealtAt = Infinity;
  void document.fonts?.ready.then(layout);
  let seen = '';
  new ResizeObserver(() => {
    const size = `${stage.clientWidth}x${stage.clientHeight}x${metrics.offsetTop + metrics.offsetHeight}`;
    if (size === seen) return;
    seen = size;
    layout();
  }).observe(stage);
}
