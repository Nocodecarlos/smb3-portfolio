import { track } from './analytics';
import { cursorTrail } from './trail';

// "Ask not what you can do for this candidate, but what this candidate can do for you."
// The hero on /work holds the question box itself. Sending opens a full-screen overlay where the answer streams
// in from the Supabase Edge Function in supabase/functions/ask, which writes it from Carlos's own material, and
// the conversation carries on there.

const ASK_URL = 'https://fcnpmjktltoagxxdquti.supabase.co/functions/v1/ask';
const MAX_QUESTION = 600;
// each suggestion has a short label for the pills under the hero's question box; picking one asks the full question
const SUGGESTED: { label: string; q: string }[] = [
  { label: 'Users drop off after week one', q: 'Users sign up but stop using our app after the first week. How would you approach it?' },
  { label: 'Rebuilding our design system', q: "We're rebuilding our design system with a small team. Where would you start?" },
  { label: 'Mobile checkout converts poorly', q: 'Our checkout converts poorly on mobile. What would you look at first?' },
];
const SUGGESTIONS = SUGGESTED.map((s) => s.q);

interface Turn {
  q: string;
  a: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The answer's Markdown: paragraphs, "- " bullets, **bold** and links (http only). Escaped first. */
function render(md: string): string {
  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return md
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.every((l) => /^\s*[-*] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('');
}

/** This browser's own random id, so limits apply per person and not to a whole office sharing one IP. */
function clientId(): string {
  try {
    let id = localStorage.getItem('qv-ask-id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('qv-ask-id', id);
    }
    return id;
  } catch {
    return '';
  }
}

export function setupAsk() {
  const card = document.querySelector<HTMLElement>('[data-ask]');
  if (!card) return;
  const photo = card.dataset.photo ?? '';
  // the hero's own question box and suggestions; the card around them is for the cursor trail
  const heroForm = card.querySelector<HTMLFormElement>('.qv-hero-form')!;
  const heroInput = heroForm.querySelector('textarea')!;
  const thread: Turn[] = [];
  let overlay: HTMLElement | null = null;
  let busy = false;

  function build(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'qv-ask';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'qv-ask-title');
    el.innerHTML = `
      <div class="qv-ask-bar">
        <p class="qv-label">Ask what I can do for you</p>
        <button class="qv-ask-close" type="button" aria-label="Close">✕</button>
      </div>
      <div class="qv-ask-scroll">
        <div class="qv-ask-col">
          <div class="qv-ask-hello">
            ${photo ? `<img class="qv-ask-face" src="${esc(photo)}" alt="">` : ''}
            <h2 id="qv-ask-title">Go ahead, ask how I'd help your team.</h2>
            <p>Describe a real or hypothetical challenge at your company, and I'll answer from my actual work. If it's outside what I've done, I'll say so.</p>
            <div class="qv-ask-chips">${SUGGESTIONS.map((s) => `<button type="button" class="qv-ask-chip">${esc(s)}</button>`).join('')}</div>
          </div>
          <div class="qv-ask-thread" aria-live="polite"></div>
        </div>
      </div>
      <form class="qv-ask-form">
        <div class="qv-ask-input">
          <label class="qv-visually-hidden" for="qv-ask-q">Your question</label>
          <textarea id="qv-ask-q" rows="1" maxlength="${MAX_QUESTION}" placeholder="Describe a challenge, or ask how I'd help…"></textarea>
          <button class="qv-ask-send" type="submit" aria-label="Ask">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
        <p class="qv-ask-note">Answers are written by AI from my case studies and resume, so they may miss nuance. Questions are saved so I can keep improving them.</p>
      </form>`;
    const input = el.querySelector('textarea')!;
    const grow = () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
    };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        el.querySelector('form')!.requestSubmit();
      }
    });
    el.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      void ask(input.value);
    });
    el.querySelectorAll<HTMLButtonElement>('.qv-ask-chip').forEach((b) => b.addEventListener('click', () => void ask(b.textContent ?? '')));
    el.querySelector('.qv-ask-close')!.addEventListener('click', () => history.back());
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') history.back();
      // keep Tab inside the overlay
      if (e.key === 'Tab') {
        const f = [...el.querySelectorAll<HTMLElement>('button, textarea, a[href]')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent);
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    // the same lens as the card, under everything in the overlay
    cursorTrail(el, null);
    return el;
  }

  function open() {
    overlay ??= build();
    if (overlay.isConnected) return;
    document.body.appendChild(overlay);
    document.documentElement.classList.add('qv-ask-open');
    // the back button (or gesture) closes the overlay instead of leaving the page
    history.pushState({ qvAsk: true }, '');
    track('ask_opened');
    requestAnimationFrame(() => overlay!.querySelector('textarea')!.focus());
  }
  function close() {
    if (!overlay?.isConnected) return;
    overlay.remove();
    document.documentElement.classList.remove('qv-ask-open');
    heroInput.focus();
  }
  window.addEventListener('popstate', close);

  // the hero: type and press Enter (Shift+Enter for a new line), or pick a suggestion
  const heroAsk = (q: string) => {
    if (q.trim().length < 3) return heroInput.focus();
    heroInput.value = '';
    heroGrow();
    open();
    void ask(q);
  };
  const heroGrow = () => {
    heroInput.style.height = 'auto';
    heroInput.style.height = `${Math.min(heroInput.scrollHeight, 180)}px`;
  };
  heroInput.addEventListener('input', heroGrow);
  heroInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      heroForm.requestSubmit();
    }
  });
  heroForm.addEventListener('submit', (e) => {
    e.preventDefault();
    heroAsk(heroInput.value);
  });
  const chips = heroForm.querySelector<HTMLElement>('.qv-hero-chips')!;
  chips.innerHTML = SUGGESTED.map((s) => `<button type="button" class="qv-ask-chip" title="${esc(s.q)}">${esc(s.label)}</button>`).join('');
  chips.querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => b.addEventListener('click', () => heroAsk(SUGGESTED[i].q)));
  cursorTrail(card, 'form');

  async function ask(raw: string) {
    const question = raw.trim().slice(0, MAX_QUESTION);
    if (!overlay || busy || question.length < 3) return;
    busy = true;
    const input = overlay.querySelector('textarea')!;
    const send = overlay.querySelector<HTMLButtonElement>('.qv-ask-send')!;
    input.value = '';
    input.style.height = 'auto';
    send.disabled = true;
    overlay.classList.add('has-thread');

    const turn = document.createElement('div');
    turn.className = 'qv-ask-turn';
    turn.innerHTML = `<p class="qv-ask-q">${esc(question)}</p>
      <div class="qv-ask-a">${photo ? `<img class="qv-ask-avatar" src="${esc(photo)}" alt="">` : ''}<div class="qv-ask-text"><span class="qv-ask-typing" aria-label="Thinking"><i></i><i></i><i></i></span></div></div>`;
    overlay.querySelector('.qv-ask-thread')!.appendChild(turn);
    const out = turn.querySelector<HTMLElement>('.qv-ask-text')!;
    const scroller = overlay.querySelector<HTMLElement>('.qv-ask-scroll')!;
    const follow = () => {
      // keep the newest words in view, unless the reader scrolled up
      if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160) scroller.scrollTop = scroller.scrollHeight;
    };
    turn.scrollIntoView({ block: 'start', behavior: 'smooth' });
    track('ask_sent', { length: question.length, followup: thread.length > 0 });

    let answer = '';
    try {
      const res = await fetch(ASK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history: thread.slice(-3), page: location.pathname, client: clientId() }),
      });
      if (!res.ok || !res.body) {
        const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null);
        throw new Error(msg || 'Something went wrong on my end. Try again in a minute.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        out.innerHTML = render(answer);
        follow();
      }
      thread.push({ q: question, a: answer });
    } catch (e) {
      // a network failure (offline, blocked) arrives as a TypeError with a browser's wording
      const msg = e instanceof TypeError ? "I can't be reached right now. Check your connection and try again." : e instanceof Error ? e.message : String(e);
      out.innerHTML = `<p class="qv-ask-error">${esc(msg)}</p>`;
    } finally {
      busy = false;
      send.disabled = false;
      input.focus();
    }
  }
}
