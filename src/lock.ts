import { track } from './analytics';
import { setupViews } from './views';
import { cursorTrail } from './trail';
import { openExplainer } from './explainer';

// Case studies behind a password (scripts/agent-pages.ts writes the card and the page, scripts/seal.ts the sealed copy).
// The password field sits right on the card: type it, press Enter. Right, and the padlock's keyhole turns, its shackle
// lifts, and the card swooshes open into the case study. Wrong, and the padlock shakes its head with a line to match.
// Nothing secret is in the page: the sealed copy only opens with the right password, here in the browser.
// Once it's open, this tab remembers it (sessionStorage) so the way back and forth doesn't ask again.

const MAGIC = 'LCK1';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, still() ? 0 : ms));
const keyOf = (slug: string) => `qv-lock:${slug}`;

const NOPE = [
  'Nope. The padlock didn’t even flinch.',
  'Wrong password. I’d say “so close,” but I’d be lying.',
  'Still locked. Bold guess, though.',
  'Denied. The padlock is a little embarrassed for both of us.',
  'Not it. Have you tried asking me on LinkedIn? Works every time.',
  'That’s the password to something, just not this.',
];
const EMPTY = 'Type something first. The padlock can’t read minds. Yet.';

type Sealed = { head?: { title: string; tagline: string; kicker: string; bullets?: string[] }; html: string; toc: { id: string; label: string }[]; images: Record<string, string>; audio: string | null; seconds: number; video?: { light: string; dark: string } | null };

const fetched = new Map<string, Promise<ArrayBuffer>>();
const fetchSealed = (src: string) => {
  if (!fetched.has(src)) {
    const p = fetch(src).then((r) => {
      if (!r.ok) throw new Error(`sealed copy: ${r.status}`);
      return r.arrayBuffer();
    });
    p.catch(() => fetched.delete(src));
    fetched.set(src, p);
  }
  return fetched.get(src)!;
};

/** The sealed bytes' plain text, or null if the password is wrong. */
async function open(src: string, password: string): Promise<ArrayBuffer | null> {
  const buf = await fetchSealed(src);
  const bytes = new Uint8Array(buf);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC) throw new Error('sealed copy: not one of ours');
  const iterations = new DataView(buf).getUint32(4);
  const salt = bytes.subarray(8, 24);
  const iv = bytes.subarray(24, 36);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.subarray(36));
  } catch {
    return null; // the tag didn't check out: wrong password
  }
}

/** The case study, or null if the password is wrong. */
async function unseal(src: string, password: string): Promise<Sealed | null> {
  const plain = await open(src, password);
  return plain && (JSON.parse(new TextDecoder().decode(plain)) as Sealed);
}

const remembered = (slug: string) => {
  try {
    return sessionStorage.getItem(keyOf(slug));
  } catch {
    return null;
  }
};
const remember = (slug: string, password: string) => {
  try {
    sessionStorage.setItem(keyOf(slug), password);
  } catch {
    /* private mode: it just asks again next time */
  }
};

/** Replays a CSS animation that's keyed to a class. */
const replay = (el: Element, cls: string) => {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
};

/** The card grows to fill the screen in the page's own colors, then the case study takes over. */
async function swoosh(from: HTMLElement) {
  if (still()) return;
  const r = from.getBoundingClientRect();
  const cover = document.createElement('div');
  cover.className = 'qv-swoosh';
  cover.setAttribute('aria-hidden', 'true');
  Object.assign(cover.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  document.body.appendChild(cover);
  const anim = cover.animate(
    [
      { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: '18px' },
      { left: '0px', top: '0px', width: `${innerWidth}px`, height: `${innerHeight}px`, borderRadius: '0px' },
    ],
    { duration: 620, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'forwards' },
  );
  await anim.finished;
}

/** The case study, in place of the lock on its own page: its three views, its pictures, and the episode (opened only on play). */
function show(article: HTMLElement, sealed: Sealed, arriving: boolean, src: string, password: string) {
  const content = article.querySelector<HTMLElement>('.qv-lock-content')!;
  // the pictures travel once in the sealed copy; the page refers to them as lk:<file>
  content.innerHTML = sealed.html.replace(/lk:([\w.\-]+)/g, (m, name: string) => sealed.images[name] ?? m);
  // the name was kept off the page until now: it appears with the case study
  if (sealed.head) {
    const h2 = article.querySelector('h2')!;
    h2.textContent = sealed.head.title;
    const tag = article.querySelector('.qv-tagline');
    if (tag) tag.textContent = sealed.head.tagline;
    if (!article.querySelector('.qv-kicker')) {
      const k = document.createElement('p');
      k.className = 'qv-kicker';
      k.textContent = sealed.head.kicker;
      h2.before(k);
    }
    document.title = `${sealed.head.title} · ${document.title.split(' · ').slice(1).join(' · ')}`;
  }
  article.querySelector('.qv-lock-stage')?.remove();
  // the wordless video that anyone can watch gives way to the overview, which lives only in here, sealed
  const overview = content.querySelector<HTMLElement>('[data-sealed-video]');
  if (overview && sealed.video) article.querySelector(':scope > .qv-explainer')?.remove();
  content.hidden = false;
  if (overview && sealed.video) {
    const blobs = new Map<string, string>();
    overview.addEventListener('click', async () => {
      if (overview.classList.contains('is-loading')) return;
      const theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      const poster = overview.querySelector('img')!.currentSrc;
      let video = blobs.get(theme);
      if (!video) {
        overview.classList.add('is-loading');
        try {
          const bytes = await open(src.replace(/[^/]*$/, sealed.video![theme].split('/').pop()!), password);
          if (!bytes) return;
          video = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
          blobs.set(theme, video);
        } finally {
          overview.classList.remove('is-loading');
        }
      }
      openExplainer(overview, { video, poster });
    });
  }
  document.documentElement.classList.remove('qv-swooshing');
  setupViews();
  for (const player of content.querySelectorAll<HTMLElement>('.qv-player')) cursorTrail(player, 'button, input');
  const audio = content.querySelector<HTMLAudioElement>('.qv-player audio');
  if (audio && sealed.audio) {
    const url = src.replace(/[^/]*$/, sealed.audio.split('/').pop()!);
    const box = audio.closest<HTMLElement>('.qv-player')!;
    box.dataset.state = 'sealed';
    // the first press of play opens the episode, then lets the press through
    box.addEventListener(
      'click',
      async (e) => {
        if (audio.src.startsWith('blob:') || !(e.target as HTMLElement).closest('.qv-player-play, .qv-player-skip')) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        box.classList.add('is-loading');
        try {
          const bytes = await open(url, password);
          if (!bytes) return;
          audio.src = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
          box.dataset.state = 'ready';
          if ((e.target as HTMLElement).closest('.qv-player-play')) void audio.play().catch(() => {});
        } finally {
          box.classList.remove('is-loading');
        }
      },
      true,
    );
  }
  if (!still()) replay(content, arriving ? 'qv-arrive' : 'qv-reveal');
  // a link to a section (#the-problem) works once the section exists
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}

export function setupLocks() {
  const page = document.querySelector<HTMLElement>('article.qv-locked');

  // on the overview: a card already opened in this tab skips straight to a link
  for (const tile of document.querySelectorAll<HTMLElement>('[data-lock-tile]')) {
    if (!remembered(tile.dataset.lockTile!)) continue;
    tile.classList.add('is-held-open'); // the padlock stays, open, and the lens still works; no replay of the unlock
    tile.querySelector<HTMLElement>('form[data-lock]')!.hidden = true;
    tile.querySelector<HTMLElement>('.qv-lock-read')!.hidden = false;
    // and the card says what it is: the name and the line (the padlock stays, open)
    const slug = tile.dataset.lockTile!;
    const src = tile.querySelector<HTMLElement>('form[data-lock]')!.dataset.src!;
    void unseal(src, remembered(slug)!).then((s) => {
      if (!s?.head) return;
      const card = tile.querySelector<HTMLElement>('.qv-card-body')!;
      card.querySelector('h2')!.textContent = s.head.title;
      card.querySelector('.qv-card-line')!.textContent = s.head.tagline;
      let k = card.querySelector('.qv-kicker');
      if (!k) {
        k = document.createElement('p');
        k.className = 'qv-kicker';
        card.prepend(k);
      }
      k.textContent = s.head.kicker;
      // the short list, like the other cards'
      if (s.head.bullets?.length && !card.querySelector('.qv-card-outcomes')) {
        const ul = document.createElement('ul');
        ul.className = 'qv-card-outcomes';
        for (const b of s.head.bullets) ul.append(Object.assign(document.createElement('li'), { textContent: b }));
        card.querySelector('.qv-card-line')!.after(ul);
      }
      tile.classList.add('is-revealed');
    });
  }

  // on its own page: opened from the card (or earlier in this tab), it reads at once
  if (page) {
    const form = page.querySelector<HTMLFormElement>('form[data-lock]')!;
    const known = remembered(form.dataset.slug!);
    let arriving = false;
    try {
      arriving = !!sessionStorage.getItem('qv-lock-swoosh');
      sessionStorage.removeItem('qv-lock-swoosh');
    } catch {
      /* no storage: no swoosh */
    }
    if (known) {
      void unseal(form.dataset.src!, known).then((s) => {
        if (s) show(page, s, arriving, form.dataset.src!, known);
        else document.documentElement.classList.remove('qv-swooshing'); // sealed again with a new password since
      });
    } else document.documentElement.classList.remove('qv-swooshing');
  }

  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-lock]')) {
    const input = form.querySelector('input')!;
    const msg = form.querySelector<HTMLElement>('.qv-lock-msg')!;
    const hint = msg.innerHTML;
    const holder = form.closest<HTMLElement>('.qv-lock-tile, .qv-lock-card')!;
    const lock = holder.querySelector<SVGElement>('.qv-padlock')!;
    let misses = 0;
    let busy = false;

    const say = (text: string, kind: 'nope' | 'hint' = 'nope') => {
      if (kind === 'hint') msg.innerHTML = hint;
      else msg.textContent = text;
      msg.dataset.hint = kind === 'hint' ? '1' : '';
    };

    // fetch the sealed copy as soon as someone heads for the field, so Enter is quick
    input.addEventListener('focus', () => void fetchSealed(form.dataset.src!).catch(() => {}), { once: true });
    input.addEventListener('input', () => {
      form.classList.remove('is-wrong');
      if (!msg.dataset.hint) say('', 'hint');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const password = input.value;
      if (!password) {
        say(EMPTY);
        replay(form, 'is-wrong');
        replay(lock, 'lk-no');
        input.focus();
        return;
      }
      if (!crypto?.subtle) {
        say('This page needs a secure connection (https) to open. Try the address with https.');
        return;
      }
      busy = true;
      holder.classList.add('is-checking');
      let sealed: Sealed | null = null;
      try {
        // a beat for the keyhole to jiggle, even when the check is instant
        [sealed] = await Promise.all([unseal(form.dataset.src!, password), wait(380)]);
      } catch {
        holder.classList.remove('is-checking');
        busy = false;
        say('The case study didn’t load. Check your connection and try again.');
        return;
      }
      holder.classList.remove('is-checking');

      if (!sealed) {
        busy = false;
        track('lock_attempt', { slug: form.dataset.slug, ok: false });
        say(NOPE[misses++ % NOPE.length]);
        replay(form, 'is-wrong');
        replay(lock, 'lk-no');
        input.select();
        return;
      }

      track('lock_attempt', { slug: form.dataset.slug, ok: true });
      remember(form.dataset.slug!, password);
      input.blur();
      msg.textContent = 'You’re in.';
      holder.classList.add('is-open');
      await wait(2650); // the dial turns right, left, right; then the shackle lifts

      if (page) {
        show(page, sealed, false, form.dataset.src!, password);
        page.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
        return;
      }
      try {
        sessionStorage.setItem('qv-lock-swoosh', '1');
      } catch {
        /* fine without */
      }
      await swoosh(holder);
      location.href = form.dataset.go!;
    });
  }

  // back from the case study (the page restored from the back/forward cache): put the swoosh away
  addEventListener('pageshow', (e) => {
    if (e.persisted) document.querySelectorAll('.qv-swoosh').forEach((s) => s.remove());
  });
}
