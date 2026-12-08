import { track } from './analytics';

// A case study on /work, three ways (the markup is written by scripts/agent-pages.ts):
//   In depth:   the full article, as it always was
//   Highlights: headlines, one line each, and the pictures with their captions
//   Listen:     the podcast episode about the project, in a player of its own
// The choice is remembered, so the next case study opens the same way. A link to a section
// (#the-problem) always opens In depth, since that's where the sections are.

type View = 'depth' | 'highlights' | 'listen';
const KEY = 'qv-view';

export function setupViews() {
  const bar = document.querySelector<HTMLElement>('.qv-views');
  if (!bar) return;
  const tabs = [...bar.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const has = (v: string): v is View => tabs.some((t) => t.dataset.view === v);
  const world = document.querySelector('article')?.id.replace(/^qv-/, '') ?? '';
  const toc = document.querySelector<HTMLElement>('.qv-viewbar .qv-toc');
  const audio = document.querySelector<HTMLAudioElement>('.qv-player audio');
  bar.hidden = false;
  const thread = threadSwitch(bar, tabs);
  let current: View | null = null;

  function show(view: View, how: 'start' | 'click' | 'key') {
    if (how !== 'start' && current && current !== view) {
      thread(tabs.findIndex((t) => t.dataset.view === current), tabs.findIndex((t) => t.dataset.view === view));
    }
    current = view;
    for (const t of tabs) {
      const on = t.dataset.view === view;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !on;
    }
    // the sections menu only makes sense next to the full article
    if (toc) toc.style.display = view === 'depth' ? '' : 'none';
    // leaving Listen pauses the episode: its controls are gone
    if (view !== 'listen' && audio && !audio.paused) audio.pause();
    if (how !== 'start') {
      try {
        localStorage.setItem(KEY, view);
      } catch {}
      track('case_view', { view, world });
    }
  }

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  const deepLink = location.hash.length > 1 && !!document.getElementById(location.hash.slice(1));
  show(!deepLink && saved && has(saved) ? saved : 'depth', 'start');

  bar.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('[role="tab"]');
    if (t && t.getAttribute('aria-selected') !== 'true') show(t.dataset.view as View, 'click');
  });
  // arrow keys move between the tabs, as in any tab list
  bar.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    e.preventDefault();
    tabs[to].focus();
    show(tabs[to].dataset.view as View, 'key');
  });
  // a section link (from the menu, or anywhere) brings back the full article
  window.addEventListener('hashchange', () => {
    if (document.getElementById(location.hash.slice(1))) show('depth', 'click');
  });

  hint(bar, world);
  if (audio) setupPlayer(audio, world);
}

// Once a visit, a small bubble under the switch points it out: "Short on time? Switch how you read".
// It goes when they use the switch, close it, or after a few seconds.
function hint(bar: HTMLElement, world: string) {
  const tip = document.querySelector<HTMLElement>('.qv-views-hint');
  const SEEN = 'qv-views-hint';
  try {
    if (!tip || sessionStorage.getItem(SEEN)) return;
    sessionStorage.setItem(SEEN, '1');
  } catch {
    return;
  }
  let gone = false;
  const close = (why: string) => {
    if (gone) return;
    gone = true;
    tip.classList.add('out');
    setTimeout(() => (tip.hidden = true), 260);
    track('views_hint_closed', { why, world });
  };
  setTimeout(() => {
    if (gone) return;
    // the arrow points at the middle of the switch
    const b = bar.getBoundingClientRect();
    const v = tip.parentElement!.getBoundingClientRect();
    tip.style.setProperty('--qv-hint-x', `${Math.max(12, v.right - (b.left + b.width / 2) - 7)}px`);
    tip.hidden = false;
    setTimeout(() => close('timeout'), 9000);
  }, 700);
  tip.querySelector('button')?.addEventListener('click', () => close('dismissed'));
  bar.addEventListener('click', () => close('switched'));
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function setupPlayer(audio: HTMLAudioElement, world: string) {
  const box = audio.closest<HTMLElement>('.qv-player')!;
  const play = box.querySelector<HTMLButtonElement>('.qv-player-play')!;
  const seek = box.querySelector<HTMLInputElement>('.qv-player-seek')!;
  const at = box.querySelector<HTMLElement>('.qv-player-at')!;
  const rate = box.querySelector<HTMLButtonElement>('.qv-player-rate')!;
  const episode = Number(box.dataset.episode);
  const RATES = [1, 1.25, 1.5, 2];
  let dragging = false;
  let started = false;
  const marks = new Set<number>();

  const paint = () => {
    const d = audio.duration || Number(seek.max);
    seek.max = String(Math.round(d));
    if (!dragging) seek.value = String(audio.currentTime);
    at.textContent = clock(Number(seek.value));
    seek.style.setProperty('--at', `${(Number(seek.value) / d) * 100}%`);
  };

  play.addEventListener('click', () => {
    if (audio.paused) void audio.play();
    else audio.pause();
  });
  audio.addEventListener('play', () => {
    box.classList.add('playing');
    play.setAttribute('aria-label', 'Pause episode');
    if (!started) {
      started = true;
      track('episode_played', { world, episode });
    }
  });
  audio.addEventListener('pause', () => {
    box.classList.remove('playing');
    play.setAttribute('aria-label', 'Play episode');
  });
  audio.addEventListener('timeupdate', () => {
    paint();
    // how far people listen: a quarter, half, three quarters
    const share = audio.currentTime / (audio.duration || 1);
    for (const m of [25, 50, 75]) {
      if (share * 100 >= m && !marks.has(m)) {
        marks.add(m);
        track('episode_progress', { world, episode, percent: m });
      }
    }
  });
  audio.addEventListener('loadedmetadata', paint);
  audio.addEventListener('ended', () => {
    track('episode_finished', { world, episode });
    audio.currentTime = 0;
    paint();
  });

  seek.addEventListener('input', () => {
    dragging = true;
    paint();
  });
  seek.addEventListener('change', () => {
    dragging = false;
    audio.currentTime = Number(seek.value);
    paint();
  });
  box.querySelectorAll<HTMLButtonElement>('[data-skip]').forEach((b) =>
    b.addEventListener('click', () => {
      audio.currentTime = Math.max(0, Math.min((audio.duration || Infinity) - 0.5, audio.currentTime + Number(b.dataset.skip)));
      paint();
    }),
  );
  rate.addEventListener('click', () => {
    const next = RATES[(RATES.indexOf(audio.playbackRate) + 1) % RATES.length];
    audio.playbackRate = next;
    rate.textContent = `${next}×`;
  });
  paint();
}

// The switch's blue moves like the thread in Pause's tab bar (Pause/Navigation/ClayTabBar.swift):
// on a switch it pulls out of the old icon stroke by stroke, leaving it empty, crosses as a
// twisted thread with one loop, then winds into the new icon, filling it. Same timing and ease
// as the app; four flight paths taken in turn so it never feels mechanical.
const PHASE = {
  unwind: [0, 0.45], // the old icon empties
  head: [0.27, 0.414], // the thread's front crosses
  tail: [0.432, 0.414], // its end follows
  fill: [0.63, 0.95], // the new icon fills
} as const;
const DURATION = 1.65;
const ease = (x: number) => 1 - Math.pow(1 - x, 2.5);
const unit = (t: number, [start, length]: readonly [number, number]) => Math.min(1, Math.max(0, (t - start) / length));
const phase = (t: number, p: readonly [number, number]) => ease(unit(t, p));
// through an icon the thread keeps a steadier pace, so the outline fills visibly
const steady = (t: number, p: readonly [number, number]) => 0.55 * unit(t, p) + 0.45 * ease(unit(t, p));

type Pt = { x: number; y: number };
const NS = 'http://www.w3.org/2000/svg';

function threadSwitch(bar: HTMLElement, tabs: HTMLButtonElement[]) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'qv-views-thread');
  svg.setAttribute('aria-hidden', 'true');
  const layer = (width: number, opacity: number, fill = false) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('stroke-width', String(width));
    p.setAttribute('opacity', String(opacity));
    if (fill) p.setAttribute('style', 'fill: var(--qv-link); stroke: none');
    svg.append(p);
    return p;
  };
  // a faint core, two fine plies twisting around it, a few loose fibres, rounded ends
  const core = layer(2.1, 0.35), plyA = layer(1.1, 1), plyB = layer(1, 0.8), hairs = layer(0.6, 0.55), ends = layer(0, 1, true);
  bar.append(svg);

  const parts = tabs.map((t) => ({
    base: t.querySelector<SVGPathElement>('.qv-ic')!,
    on: t.querySelector<SVGPathElement>('.qv-ic-on')!,
    rope: t.querySelector<SVGPathElement>('.qv-ic-rope')!,
  }));
  // show the part of an icon's line from a to b (0 to 1); an empty stretch is hidden, since a
  // zero-length dash with round ends would still leave a dot
  const trim = (el: SVGPathElement, a: number, b: number) => {
    el.style.opacity = b - a > 0.001 ? '1' : '0';
    el.style.strokeDasharray = `${Math.max(0, b - a)} 2`;
    el.style.strokeDashoffset = String(-a);
  };
  const reset = () => {
    for (const p of parts) for (const el of [p.on, p.rope]) el.style.strokeDasharray = el.style.strokeDashoffset = el.style.opacity = '';
    for (const el of [core, plyA, plyB, hairs, ends]) el.setAttribute('d', '');
  };
  // where an icon's line starts or ends, and its middle, in the switch's own pixels
  const box = (i: number) => parts[i].base.ownerSVGElement!.getBoundingClientRect();
  const onBar = (i: number, at: 'start' | 'end'): Pt => {
    const path = parts[i].base;
    const q = path.getPointAtLength(at === 'end' ? path.getTotalLength() : 0);
    const r = box(i), b = bar.getBoundingClientRect(), z = zoom(), k = r.width / 24;
    return { x: (r.left - b.left + q.x * k) / z, y: (r.top - b.top + q.y * k) / z };
  };
  const middle = (i: number): Pt => {
    const r = box(i), b = bar.getBoundingClientRect(), z = zoom();
    return { x: (r.left - b.left + r.width / 2) / z, y: (r.top - b.top + r.height / 2) / z };
  };
  // the thread is drawn in the switch's own units, whatever the page is zoomed to
  const zoom = () => bar.getBoundingClientRect().width / bar.offsetWidth || 1;

  let variant = 0;
  let raf = 0;

  return function run(from: number, to: number) {
    cancelAnimationFrame(raf);
    reset();
    if (calm.matches || from < 0 || to < 0 || from === to) return;
    const S = box(0).width / zoom() / 24; // the app's icons are 24 pt; loops scale with ours
    const a = onBar(from, 'end'), b = onBar(to, 'start'), c0 = middle(from);
    const dir = b.x > a.x ? 1 : -1;
    const v = variant++ % 4;
    const lerp = (p: Pt, q: Pt, s: number): Pt => ({ x: p.x + (q.x - p.x) * s, y: p.y + (q.y - p.y) * s });
    // a handwriting loop, like a cursive "l" above the line or a "g" below it
    const cursive = (s: number, up: boolean, w0: number, w1: number): Pt => {
      const base = lerp(a, b, s);
      const arc = 3 * S * Math.sin(s * Math.PI);
      const angle = Math.min(1, Math.max(0, (s - w0) / (w1 - w0))) * 2 * Math.PI;
      const rx = 6.5 * S, ry = 9.5 * S;
      const lift = ry * (1 - Math.cos(angle));
      const swing = 1.6 * rx * Math.sin(angle);
      return { x: base.x + dir * (swing + 0.25 * lift), y: base.y - (up ? 1 : -1) * (arc + lift) };
    };
    const point = (s: number): Pt => {
      if (v === 1) {
        // a lap around the old icon, then off along a low arc
        const split = 0.45, R = 14 * S;
        const start = Math.atan2(a.y - c0.y, a.x - c0.x), r0 = Math.hypot(a.x - c0.x, a.y - c0.y);
        if (s < split) {
          const u = s / split, ang = start + dir * 2 * Math.PI * u, r = r0 + (R - r0) * Math.sin((u * Math.PI) / 2);
          return { x: c0.x + r * Math.cos(ang), y: c0.y + r * Math.sin(ang) };
        }
        const q = { x: c0.x + R * Math.cos(start), y: c0.y + R * Math.sin(start) };
        const u = (s - split) / (1 - split), base = lerp(q, b, u);
        return { x: base.x, y: base.y - 7 * S * Math.sin(u * Math.PI) };
      }
      if (v === 2) return cursive(s, false, 0.35, 0.72);
      if (v === 3) {
        // an S-shaped wave, settling into the new icon
        const base = lerp(a, b, s);
        return { x: base.x, y: base.y - 8 * S * Math.sin(s * 2 * Math.PI) * (1 - s * 0.3) };
      }
      return cursive(s, true, 0.12, 0.5);
    };

    const t0 = performance.now();
    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= DURATION) return reset();
      // the icons: the old one empties from its start, the new one fills from its start
      parts.forEach((p, i) => {
        if (i === from) {
          const u = steady(t, PHASE.unwind);
          trim(p.on, u, 1);
          if (u > 0 && u < 1) trim(p.rope, u, Math.min(1, u + 0.16));
          else trim(p.rope, 0, 0);
        } else if (i === to) {
          const f = steady(t, PHASE.fill);
          trim(p.on, 0, f);
          if (f > 0 && f < 1) trim(p.rope, Math.max(0, f - 0.16), f);
          else trim(p.rope, 0, 0);
        } else {
          trim(p.on, 0, 0);
          trim(p.rope, 0, 0);
        }
      });
      // the loose thread between them
      const head = phase(t, PHASE.head), tail = phase(t, PHASE.tail);
      if (head > tail + 0.005) {
        const pts: Pt[] = [];
        for (let k = 0; k <= 64; k++) pts.push(point(tail + ((head - tail) * k) / 64));
        let dA = '', dB = '', dC = '', dH = '';
        pts.forEach((p, k) => {
          const prev = pts[Math.max(0, k - 1)], next = pts[Math.min(pts.length - 1, k + 1)];
          let nx = -(next.y - prev.y), ny = next.x - prev.x;
          const len = Math.max(0.001, Math.hypot(nx, ny));
          nx /= len;
          ny /= len;
          const tw = Math.sin(k * 1.15 + t * 18) * 0.8;
          const cmd = k ? 'L' : 'M';
          dA += `${cmd}${(p.x + nx * tw).toFixed(2)} ${(p.y + ny * tw).toFixed(2)}`;
          dB += `${cmd}${(p.x - nx * tw).toFixed(2)} ${(p.y - ny * tw).toFixed(2)}`;
          dC += `${cmd}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
        });
        for (let k = 5; k < pts.length - 2; k += 9) {
          const p = pts[k], n = pts[k + 1];
          const ang = Math.atan2(n.y - p.y, n.x - p.x) + (k % 2 ? -0.9 : 0.9);
          dH += `M${p.x.toFixed(2)} ${p.y.toFixed(2)}l${(2.2 * Math.cos(ang)).toFixed(2)} ${(2.2 * Math.sin(ang)).toFixed(2)}`;
        }
        const r = 1.15;
        const dot = (p: Pt) => `M${p.x - r} ${p.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
        core.setAttribute('d', dC);
        plyA.setAttribute('d', dA);
        plyB.setAttribute('d', dB);
        hairs.setAttribute('d', dH);
        ends.setAttribute('d', dot(pts[0]) + dot(pts[pts.length - 1]));
      } else {
        for (const el of [core, plyA, plyB, hairs, ends]) el.setAttribute('d', '');
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
}
