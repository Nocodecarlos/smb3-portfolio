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

  function show(view: View, how: 'start' | 'click' | 'key') {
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
