import { track } from './analytics';
import { cursorTrail } from './trail';

// "Ask not what you can do for this candidate, but what this candidate can do for you."
// The hero on /work holds the question box itself. Sending opens a full-screen overlay where the answer streams
// in from the Supabase Edge Function in supabase/functions/ask, which writes it from Carlos's own material, and
// the conversation carries on there.

const ASK_URL = 'https://fcnpmjktltoagxxdquti.supabase.co/functions/v1/ask';
const MAX_QUESTION = 600;
// thought starters: real questions a hiring team might ask, shown as pills under the hero's question box.
// Picking one asks it as written.
const SUGGESTED: { label: string; q: string }[] = [
  'How do we keep new users coming back?',
  'Where would you start a design system?',
  'Why does our mobile checkout leak?',
].map((q) => ({ label: q, q }));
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

// ---- Voice: a microphone in the question box. The browser's own speech recognition writes what people say
// into the box as they talk (Chrome, Edge and Safari; Firefox has none, so no microphone appears there).
// They review it and press send themselves: recognition can mishear names and jargon.
interface SpeechResultList {
  length: number;
  [i: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognizerCtor = new () => Recognizer;
const Speech: RecognizerCtor | undefined =
  (window as unknown as { SpeechRecognition?: RecognizerCtor }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: RecognizerCtor }).webkitSpeechRecognition;
// an outlined microphone, and the thread it turns into while listening (drawn by micMorph below)
const MIC_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g class="qv-mic-shape"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></g><path class="qv-mic-wave" d=""/></svg>';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** The microphone's animation. Listening: the mic squashes down onto a single thread across the middle, and the
 *  thread starts to wave, livelier while words are coming in. Stopping runs it backwards: the wave calms to a flat
 *  thread, which shrinks away as the mic grows back. */
function micMorph(svg: SVGSVGElement) {
  const shape = svg.querySelector<SVGGElement>('.qv-mic-shape')!;
  const wave = svg.querySelector<SVGPathElement>('.qv-mic-wave')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let p = 0; // 0 = microphone, 1 = thread
  let on = false;
  let amp = 0; // the wave's height, easing toward its target
  let lively = 0; // a boost when speech arrives, fading out
  let phase = 0;
  let frame = 0;
  let last = 0;

  const draw = () => {
    // 0 to 0.45: the mic squashes flat; 0.25 to 0.7: the thread runs out from the middle; 0.6 to 1: it may wave
    const squash = ease(clamp01(p / 0.45));
    shape.style.transform = `scaleY(${Math.max(0.04, 1 - squash)})`;
    shape.style.opacity = String(1 - ease(clamp01((p - 0.3) / 0.15)));
    const half = 8 * ease(clamp01((p - 0.25) / 0.45));
    const waving = ease(clamp01((p - 0.6) / 0.4)) * amp;
    if (half < 0.2) {
      wave.setAttribute('d', '');
      return;
    }
    let d = '';
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const x = 12 - half + u * half * 2;
      const env = Math.sin(Math.PI * u); // calm at the ends, tallest in the middle
      const y = 12 + waving * env * (Math.sin(u * 9 + phase) * 0.7 + Math.sin(u * 15 - phase * 1.6) * 0.3);
      d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    wave.setAttribute('d', d);
  };

  const tick = (t: number) => {
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
    last = t;
    // in over 0.42 s; out over 0.42 s too, but only once the wave has calmed
    if (on) p = Math.min(1, p + dt / 0.42);
    else if (amp < 0.3) p = Math.max(0, p - dt / 0.42);
    const target = on && p > 0.6 ? 2.2 + lively * 3 : 0;
    amp += (target - amp) * Math.min(1, dt * (on ? 6 : 10));
    lively = Math.max(0, lively - dt * 1.2);
    phase += dt * (still ? 0 : 7 + lively * 5);
    draw();
    if (on || p > 0) frame = requestAnimationFrame(tick);
    else frame = 0;
  };
  const run = () => {
    if (!frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  };
  return {
    start() {
      on = true;
      if (still) {
        // no morph for people who asked for less motion: straight to a still wave
        p = 1;
        amp = 2.2;
        draw();
        return;
      }
      run();
    },
    stop() {
      on = false;
      if (still) {
        p = 0;
        amp = 0;
        draw();
        return;
      }
      run();
    },
    /** words just came in: the wave picks up for a moment */
    speech() {
      lively = 1;
    },
  };
}

const BLOCKED = 'Microphone access is blocked. Allow it in your browser to speak your question.';

/** Puts a microphone before the send button in a question box; returns a cancel function (or a no-op). */
function addMic(form: HTMLFormElement, input: HTMLTextAreaElement): () => void {
  if (!Speech) return () => {};
  const mic = document.createElement('button');
  mic.type = 'button';
  mic.className = 'qv-ask-mic';
  mic.setAttribute('aria-label', 'Speak your question');
  mic.setAttribute('aria-pressed', 'false');
  mic.title = 'Speak your question';
  mic.innerHTML = MIC_ICON;
  form.querySelector('.qv-ask-send')!.before(mic);
  const morph = micMorph(mic.querySelector('svg')!);

  let rec: Recognizer | null = null;
  // stop keeps the last words, which arrive as it ends; cancel (on send) drops anything still on its way
  const stop = () => rec?.stop();
  const cancel = () => {
    if (!rec) return;
    rec.onresult = null;
    rec.stop();
  };
  const set = (on: boolean) => {
    if (on) morph.start();
    else morph.stop();
    mic.classList.toggle('listening', on);
    input.classList.toggle('qv-dictating', on);
    mic.setAttribute('aria-pressed', String(on));
    mic.setAttribute('aria-label', on ? 'Stop listening' : 'Speak your question');
    mic.title = mic.disabled ? BLOCKED : on ? 'Stop listening' : 'Speak your question';
  };
  mic.addEventListener('click', () => {
    if (rec) return stop();
    const r = new Speech();
    rec = r;
    r.lang = document.documentElement.lang || navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    // what was already typed stays; the spoken words follow it
    const before = input.value.trim();
    // the box keeps its height while the words come in (no jumping): it scrolls to show the newest ones instead
    input.style.height = getComputedStyle(input).height;
    r.onresult = (e) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      input.value = [before, said.trim()].filter(Boolean).join(' ').slice(0, MAX_QUESTION);
      input.scrollTop = input.scrollHeight;
      morph.speech();
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        mic.disabled = true;
        mic.title = BLOCKED;
      }
    };
    r.onend = () => {
      rec = null;
      set(false);
      input.focus();
    };
    try {
      r.start();
      set(true);
      track('ask_voice_started');
    } catch {
      rec = null;
    }
  });
  // sending, or Escape, ends the listening
  form.addEventListener('submit', cancel, true);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rec) {
      e.stopPropagation();
      stop();
    }
  });
  return cancel;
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
        <p class="qv-ask-note">Answers are written by AI from my case studies and resume, so they may miss nuance. Questions are saved so I can keep improving them.${Speech ? ' Speaking uses your browser&#39;s speech service.' : ''}</p>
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
    addMic(el.querySelector('form')!, input);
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
    heroMicStop();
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
  const heroMicStop = addMic(heroForm, heroInput);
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
