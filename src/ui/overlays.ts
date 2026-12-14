import { track } from '../analytics';
import { getSite, getWorlds, resolveSrc } from '../content/store';
import type { World } from '../content/types';
import { PHONE, setEasy, ui } from '../game/state';
import { sfx } from '../game/sfx';
import { isTyping } from './typing';

// DOM overlays drawn on top of the game screen. Reading long copy in real
// text beats rendering it on the canvas, and it stays selectable/accessible.

const overlay = () => document.getElementById('overlay')!;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Paragraphs and "- " bullet lines → HTML. */
export function richText(s: string): string {
  return s
    .split(/\n{2,}/)
    .map((p) => {
      const lines = p.split('\n');
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${esc(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(esc).join('<br>')}</p>`;
    })
    .join('');
}

const CLOSE_KEYS = new Set([' ', 'Enter', 'Escape', 'x', 'X', 'z', 'Z']);

/** Mount an overlay node, grab the keyboard, resolve when it closes. */
function open<T = void>(
  node: HTMLElement,
  onKey: (e: KeyboardEvent, close: (v: T) => void) => void,
): Promise<T> {
  ui.blocking = true;
  overlay().appendChild(node);
  return new Promise<T>((resolve) => {
    let done = false;
    const close = (v: T) => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', handler, true);
      node.remove();
      ui.blocking = overlay().children.length > 0;
      resolve(v);
    };
    const handler = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      e.stopImmediatePropagation();
      onKey(e, close);
      if (e.key !== 'Tab') e.preventDefault();
    };
    // Capture phase on window runs before Phaser's own key listener.
    window.addEventListener('keydown', handler, true);
    node.querySelectorAll<HTMLElement>('[data-close]').forEach((b) =>
      b.addEventListener('click', () => close(b.dataset.close as T)),
    );
  });
}

function el(html: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild as HTMLElement;
}

/** SMB3-style text box. Paragraph pages type out; Space advances, Esc closes. */
export function showDialog(title: string, body: string, kicker?: string): Promise<void> {
  const pages = body.split(/\n{2,}/).filter(Boolean);
  const node = el(`
    <div class="ov ov-dialog" role="dialog" aria-label="${esc(title)}">
      <div class="dlg">
        ${kicker ? `<div class="dlg-kicker">${esc(kicker)}</div>` : ''}
        <div class="dlg-title">${esc(title)}</div>
        <div class="dlg-body"></div>
        <div class="dlg-foot"><span class="dlg-page"></span><span class="dlg-next"><svg viewBox="0 0 10 8" fill="currentColor" aria-hidden="true"><path d="M0 0h10L5 8Z"/></svg></span></div>
      </div>
    </div>`);
  const bodyEl = node.querySelector<HTMLElement>('.dlg-body')!;
  const pageEl = node.querySelector<HTMLElement>('.dlg-page')!;
  let page = 0;
  let typing = 0;
  let full = '';

  const render = () => {
    full = richText(pages[page] ?? '');
    pageEl.textContent = pages.length > 1 ? `${page + 1}/${pages.length}` : '';
    // Type out the plain text, then swap in the formatted HTML.
    const plain = (pages[page] ?? '').replace(/^\s*[-•]\s+/gm, '• ');
    let i = 0;
    window.clearInterval(typing);
    bodyEl.textContent = '';
    typing = window.setInterval(() => {
      i += 3;
      bodyEl.textContent = plain.slice(0, i);
      if (i >= plain.length) finish();
    }, 16);
  };
  const finish = () => {
    window.clearInterval(typing);
    typing = 0;
    bodyEl.innerHTML = full;
  };
  render();
  node.addEventListener('click', () => advance());
  let closeFn: (() => void) | null = null;
  const advance = () => {
    if (typing) return finish();
    if (page < pages.length - 1) {
      page++;
      sfx.select();
      render();
    } else closeFn?.();
  };
  return open<void>(node, (e, close) => {
    closeFn = () => close();
    if (e.key === 'Escape') return close();
    if (e.key === 'ArrowLeft' && page > 0) {
      page--;
      render();
    } else if (CLOSE_KEYS.has(e.key) || e.key === 'ArrowRight') advance();
  }).finally(() => window.clearInterval(typing));
}

export interface StoryCard {
  /** Chapter name or the decision's question. */
  kicker: string;
  title: string;
  body: string;
  image?: { src: string; caption: string; alt?: string };
  /** e.g. "3 / 11 stories". */
  progress?: string;
  /** A button in the footer, e.g. to download the resume (`download` is the saved file's name). */
  link?: { label: string; href: string; download?: string };
}

/** From this width-to-height ratio on, a reading card's picture goes across the top (desktop only: phones always stack). Below it, the picture
 * stands full height beside the text: the 16:9 screen is short on height, so even a 16:10 screenshot comes out bigger there. */
const WIDE_PICTURE = 2;

/**
 * Felt reading card for a story block (Figma: ui-felt/dialog-box). The game
 * is paused underneath; one idea per card, no typing effect, closes on
 * Space / Enter / L / Esc or a click.
 */
export function showStory(c: StoryCard): Promise<void> {
  const img = c.image;
  const node = el(`
    <div class="ov ov-story" role="dialog" aria-label="${esc(c.title)}">
      <article class="story ${img ? 'has-img' : ''}">
        <header class="story-head"><span>${esc(c.kicker)}</span>${c.progress ? `<span class="story-progress">${esc(c.progress)}</span>` : ''}</header>
        ${
          img
            ? `<figure class="story-img">${img.src ? `<img src="${esc(resolveSrc(img.src))}" alt="${esc(img.alt || img.caption)}">` : placeholder(img.caption)}${img.src ? `<figcaption>${esc(img.caption)}</figcaption>` : ''}</figure>`
            : ''
        }
        <div class="story-text">
          <h2 class="story-title">${esc(c.title)}</h2>
          <div class="story-body">${richText(c.body)}</div>
          ${img?.src ? `<p class="story-caption">${esc(img.caption)}</p>` : ''}
        </div>
        <footer class="story-foot">${
          c.link
            ? `<a class="story-btn story-link" href="${esc(resolveSrc(c.link.href))}"${c.link.download ? ` download="${esc(c.link.download)}"` : ''} target="_blank" rel="noopener">${esc(c.link.label)}</a>`
            : ''
        }${PHONE ? 'A to keep playing' : 'SPACE or L to keep playing'}</footer>
      </article>
    </div>`);
  node.addEventListener('click', () => node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  // the link downloads without closing the card
  node.querySelector('.story-link')?.addEventListener('click', (e) => e.stopPropagation());
  const text = node.querySelector<HTMLElement>('.story-text')!;
  // a wide picture goes across the top of the card; anything narrower stands full height beside the text
  const picture = node.querySelector<HTMLImageElement>('.story-img img');
  const fit = () => {
    node.querySelector('.story')!.classList.toggle('is-wide', picture!.naturalWidth / picture!.naturalHeight >= WIDE_PICTURE);
  };
  // the picture and the fonts settle after the card opens, so measure again whenever the text box changes size
  if (PHONE && picture) new ResizeObserver(() => shrinkToText(picture, text)).observe(text);
  if (picture?.complete) fit();
  else picture?.addEventListener('load', fit);
  return open<void>(node, (e, close) => {
    // longer pieces scroll: arrows or W/S
    const scroll = { ArrowDown: 1, s: 1, S: 1, ArrowUp: -1, w: -1, W: -1 }[e.key];
    if (scroll) text.scrollBy({ top: scroll * 40, behavior: 'smooth' });
    else if (CLOSE_KEYS.has(e.key) || e.key === 'l' || e.key === 'L') close();
  });
}

/**
 * On the Game Boy the picture stacks above the text and the card is short, so a picture at full size leaves
 * room for three lines. Shrink it until all the text fits, but no smaller than a strip you can still make out.
 */
function shrinkToText(img: HTMLImageElement, text: HTMLElement) {
  const smallest = 48;
  // offsetHeight, not the on-screen size: the card unfolds with a transform as it opens
  let h = img.offsetHeight;
  while (text.scrollHeight > text.clientHeight + 1 && h > smallest) {
    h = Math.max(smallest, h - 6);
    img.style.maxHeight = `${h}px`;
  }
}

/** Stand-in for an image that hasn't been added yet (empty `src`). */
const placeholder = (caption: string) => `<div class="img-placeholder" role="img" aria-label="${esc(caption)}"><span>IMAGE COMING SOON</span>${esc(caption)}</div>`;

export function showImage(src: string, caption: string, alt = ''): Promise<void> {
  const node = el(`
    <div class="ov ov-image" role="dialog" aria-label="${esc(caption)}">
      <figure>
        ${src ? `<img src="${esc(resolveSrc(src))}" alt="${esc(alt || caption)}">` : placeholder(caption)}
        <figcaption>${esc(caption)}</figcaption>
      </figure>
      <div class="hint">${PHONE ? 'Press A to close' : 'Press SPACE to close'}</div>
    </div>`);
  node.addEventListener('click', () => node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  return open<void>(node, (e, close) => {
    if (CLOSE_KEYS.has(e.key)) close();
  });
}

export function showEndCard(world: World, iconUrl: string): Promise<void> {
  sfx.clear();
  const node = el(`
    <div class="ov ov-end ov-story" role="dialog" aria-label="Course clear">
      <article class="story end-story">
        <header class="story-head"><span>COURSE CLEAR!</span><img class="end-icon" src="${iconUrl}" alt=""></header>
        <div class="story-text">
          <h2 class="story-title">${esc(world.title)}</h2>
          <div class="story-body">
            ${richText(world.summary)}
            ${world.outcomes.length ? `<h3>What happened</h3><ul>${world.outcomes.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
            ${world.lessons?.length ? `<h3>What I learned</h3><ul>${world.lessons.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
          </div>
          ${world.links.length ? `<div class="end-links">${world.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<svg class="ico-out" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg></a>`).join('')}</div>` : ''}
        </div>
        <footer class="story-foot"><button class="story-btn" data-close="map">Back to map ›</button></footer>
      </article>
    </div>`);
  return open<void>(node, (e, close) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') close();
  });
}

/**
 * The welcome card: who I am and how the portfolio works. Shown over the map
 * when a session starts, and again from the About house. Its text is the
 * site's `about`.
 */
export function showIntro(): Promise<void> {
  const about = getSite().about;
  // on a phone there's no "Read the case studies" button to point at (START does it), and a wider screen plays better
  const body = PHONE ? about.body.replace(/Tap [“"]Read the case studies[^.]*\.[”"]?/, 'Press START anytime.') : about.body;
  const node = el(`
    <div class="ov ov-story" role="dialog" aria-label="${esc(about.title)}">
      <article class="story intro-story">
        <header class="story-head"><span>WELCOME</span></header>
        <div class="story-text">
          <h2 class="story-title">${esc(about.title)}</h2>
          <div class="story-body">${richText(body)}${PHONE ? `<p class="intro-wide">This portfolio is better played on a wider screen. <button class="intro-send" type="button">Send to desktop?</button></p>` : ''}</div>
        </div>
        <footer class="story-foot"><button class="story-btn" data-close="">ok let's a-go</button>${PHONE ? '' : '<p class="intro-easy"></p>'}</footer>
      </article>
    </div>`);
  // a keyboard note: E turns Easy mode on (the hero walks on their own, so all there is to do is jump)
  const easyNote = node.querySelector<HTMLElement>('.intro-easy');
  const showEasy = () => {
    if (easyNote) easyNote.innerHTML = ui.easy ? 'Easy mode is on. Press <kbd>E</kbd> to turn it off.' : 'Want to play on easy mode? Press <kbd>E</kbd>.';
  };
  showEasy();
  node.querySelector<HTMLElement>('.intro-send')?.addEventListener('click', (e) => void sendToDesktop(e.currentTarget as HTMLElement));
  const shown = performance.now();
  return open<void>(node, (e, close) => {
    // the Enter that left the title screen can still be repeating: ignore keys for a moment
    if (performance.now() - shown < 500) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') close();
    else if ((e.key === 'e' || e.key === 'E') && easyNote && !e.repeat) {
      setEasy(!ui.easy);
      track('easy_mode', { on: ui.easy });
      showEasy();
    }
  });
}

/** Gets the site's link off the phone: the share sheet, or the clipboard, or at worst the link itself to copy by hand. */
async function sendToDesktop(btn: HTMLElement) {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, text: 'Play this portfolio on a computer', url });
      track('send_to_desktop', { method: 'share' });
      return;
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url);
    track('send_to_desktop', { method: 'copy' });
    btn.textContent = 'Link copied!';
  } catch {
    btn.textContent = url;
  }
}

export function showLetter(): Promise<void> {
  const c = getSite().contact;
  const node = el(`
    <div class="ov ov-story" role="dialog" aria-label="Letter">
      <article class="story letter-story">
        <header class="story-head"><span>LET'S CHAT</span></header>
        <div class="story-text">
          <div class="story-body">${richText(c.letter)}</div>
          <div class="letter-sign">${esc(c.signoff)}</div>
          <div class="letter-links">
            ${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}
            ${c.email ? `<button class="letter-copy" type="button">Copy email</button>` : ''}
            ${c.linkedin ? `<a href="${esc(c.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ''}
            ${c.resume ? `<a href="${esc(resolveSrc(c.resume))}" download="Carlos-Velasquez-Resume.pdf">Resume</a>` : ''}
          </div>
        </div>
        <footer class="story-foot"><button class="story-btn" data-close="">back to the castle</button></footer>
      </article>
    </div>`);
  const copy = node.querySelector<HTMLButtonElement>('.letter-copy');
  copy?.addEventListener('click', async () => {
    track('contact_clicked', { channel: 'email_copy' });
    try {
      await navigator.clipboard.writeText(c.email);
      copy.textContent = 'Copied!';
    } catch {
      copy.textContent = c.email;
    }
  });
  return open<void>(node, (e, close) => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close();
  });
}

// ---------- The case studies: the plain /work pages ----------

/**
 * The case studies' address: /work/, or one project's own page. A real path with no
 * #hash, so the link works for anything that reads it, AI tools and link previews included.
 */
export function workUrl(slug?: string): string {
  const known = !!slug && getWorlds().some((w) => w.slug === slug);
  return `${import.meta.env.BASE_URL}work/${known ? `${slug}/` : ''}`;
}

/** Leave the game for the case studies, at this project's page when there is one. */
export function openCaseStudies(focus?: string, source = 'other') {
  track('case_studies_opened', { source, focus }, { beacon: true });
  location.href = workUrl(focus);
}
