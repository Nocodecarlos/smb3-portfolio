import { track } from './analytics';
import { cursorTrail } from './trail';

// "Ask not what you can do for this candidate, but what this candidate can do for you."
// The hero on /work holds the question box itself. Sending opens a full-screen overlay where the answer streams
// in from the Supabase Edge Function in supabase/functions/ask, which writes it from Carlos's own material, and
// the conversation carries on there.

const ASK_URL = 'https://fcnpmjktltoagxxdquti.supabase.co/functions/v1/ask';
const MAX_QUESTION = 600;
// thought starters: real questions a hiring team might ask. On the hero they type themselves into the question box,
// one after another; pressing Ask with the box empty asks the one showing. In the Ask overlay they are pills.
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
// an outlined microphone (capsule, cradle, stem: drawn in that order), the loose thread, and the line it becomes
const MIC_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g class="qv-mic-shape"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/></g><path class="qv-mic-ply" stroke-width="1" opacity="0.55" d=""/><path class="qv-mic-thread" d=""/><path class="qv-mic-wave" d=""/></svg>';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// the same ease and pacing as the view switch's thread (src/views.ts), so the two feel like one family
const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.5);
const span = (t: number, start: number, length: number) => clamp01((t - start) / length);
const steady = (u: number) => 0.55 * u + 0.45 * easeOut(u);

type P = { x: number; y: number };
const LINE = { from: 4, to: 20, y: 12 }; // the thread's resting place: a line across the middle
const TURN = 1.05; // seconds, each way
// the phases of one turn, as fractions of it
const PH = { unwind: [0, 0.48], head: [0.2, 0.42], tail: [0.36, 0.42], fill: [0.46, 0.5] } as const;

/** The microphone's animation, in the spirit of the view switch's thread (src/views.ts). Listening: the mic
 *  unwinds stroke by stroke, its line pulls away as a loose twisted thread that swirls through a cursive loop,
 *  lands on the middle and draws out into a straight line, which then waves (livelier while words come in).
 *  Stopping: the wave calms, the line unwinds into the thread, which loops back and winds the mic in again. */
function micMorph(svg: SVGSVGElement) {
  const mic = [...svg.querySelectorAll<SVGPathElement>('.qv-mic-shape path')];
  const thread = svg.querySelector<SVGPathElement>('.qv-mic-thread')!;
  const ply = svg.querySelector<SVGPathElement>('.qv-mic-ply')!;
  const wave = svg.querySelector<SVGPathElement>('.qv-mic-wave')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lens: number[] = [];
  let total = 0;
  const measure = () => {
    lens = mic.map((m) => m.getTotalLength());
    total = lens.reduce((x, y) => x + y, 0);
  };

  // show the stretch [a, b] of the mic's whole line (0 to 1, across capsule, cradle and stem in turn)
  const showMic = (a: number, b: number) => {
    if (!total) measure();
    let at = 0;
    mic.forEach((m, i) => {
      const l = lens[i];
      const s0 = Math.min(l, Math.max(0, a * total - at));
      const s1 = Math.min(l, Math.max(0, b * total - at));
      at += l;
      if (s1 - s0 < 0.05) {
        m.style.opacity = '0';
        return;
      }
      m.style.opacity = '1';
      m.style.strokeDasharray = s1 - s0 >= l - 0.01 ? '' : `${s1 - s0} ${l + 1}`;
      m.style.strokeDashoffset = s1 - s0 >= l - 0.01 ? '' : String(-s0);
    });
  };
  // the line across the middle, drawn from x0 to x1, waving by amp
  let phase = 0;
  const showLine = (x0: number, x1: number, amp: number) => {
    if (x1 - x0 < 0.2) return wave.setAttribute('d', '');
    let d = '';
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const x = x0 + u * (x1 - x0);
      const k = (x - LINE.from) / (LINE.to - LINE.from); // where along the full line, so the wave doesn't slide
      const env = Math.sin(Math.PI * clamp01(k)); // calm at the ends, tallest in the middle
      const y = LINE.y + amp * env * (Math.sin(k * 9 + phase) * 0.7 + Math.sin(k * 15 - phase * 1.6) * 0.3);
      d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    wave.setAttribute('d', d);
  };
  // the loose thread from A to B with one cursive loop, its stretch [tail, head]; t twists its plies
  const showThread = (A: P, B: P, tail: number, head: number, up: boolean, t: number) => {
    if (head - tail < 0.01) {
      thread.setAttribute('d', '');
      ply.setAttribute('d', '');
      return;
    }
    const dir = B.x >= A.x ? 1 : -1;
    const point = (s: number): P => {
      const bx = A.x + (B.x - A.x) * s, by = A.y + (B.y - A.y) * s;
      const arc = 3 * Math.sin(s * Math.PI);
      const ang = span(s, 0.18, 0.5) * 2 * Math.PI;
      const rx = 3.6, ry = 5; // a loop that swirls just past the icon, not over the words beside it
      const lift = ry * (1 - Math.cos(ang));
      const swing = 1.5 * rx * Math.sin(ang);
      return { x: bx + dir * (swing + 0.25 * lift), y: by - (up ? 1 : -1) * (arc + lift) };
    };
    const pts: P[] = [];
    for (let k = 0; k <= 48; k++) pts.push(point(tail + ((head - tail) * k) / 48));
    let d = '', dp = '';
    pts.forEach((p, k) => {
      const prev = pts[Math.max(0, k - 1)], next = pts[Math.min(pts.length - 1, k + 1)];
      let nx = -(next.y - prev.y), ny = next.x - prev.x;
      const len = Math.max(0.001, Math.hypot(nx, ny));
      nx /= len;
      ny /= len;
      const tw = Math.sin(k * 1.1 + t * 18) * 0.9; // a fine ply twisting around the thread
      const c = k ? 'L' : 'M';
      d += `${c}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      dp += `${c}${(p.x + nx * tw).toFixed(2)} ${(p.y + ny * tw).toFixed(2)}`;
    });
    thread.setAttribute('d', d);
    ply.setAttribute('d', dp);
  };
  const clearThread = () => showThread({ x: 0, y: 0 }, { x: 0, y: 0 }, 0, 0, true, 0);

  // where things start and end: the mic's line ends at the foot of its stem and starts at the top of the capsule
  const STEM_FOOT = { x: 12, y: 21 }, CAPSULE_TOP = { x: 12, y: 3 };
  const LINE_START = { x: LINE.from, y: LINE.y }, LINE_END = { x: LINE.to, y: LINE.y };

  type Mode = 'mic' | 'in' | 'wave' | 'calm' | 'out';
  let mode: Mode = 'mic';
  let on = false;
  let t = 0; // seconds into a turn
  let amp = 0;
  let lively = 0;
  let frame = 0;
  let last = 0;

  const drawIn = (u: number) => {
    // the mic empties from its start; the thread crosses from its stem to the line; the line draws out
    showMic(steady(span(u, ...PH.unwind)), 1);
    const head = easeOut(span(u, ...PH.head)), tail = easeOut(span(u, ...PH.tail));
    showThread(STEM_FOOT, LINE_START, tail, head, true, u * TURN);
    showLine(LINE.from, LINE.from + (LINE.to - LINE.from) * steady(span(u, ...PH.fill)), 0);
  };
  const drawOut = (u: number) => {
    // the line empties from its start; the thread crosses from its end back to the top of the mic; the mic fills
    showLine(LINE.from + (LINE.to - LINE.from) * steady(span(u, ...PH.unwind)), LINE.to, 0);
    const head = easeOut(span(u, ...PH.head)), tail = easeOut(span(u, ...PH.tail));
    showThread(LINE_END, CAPSULE_TOP, tail, head, false, u * TURN);
    showMic(0, steady(span(u, ...PH.fill)));
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    lively = Math.max(0, lively - dt * 1.2);
    phase += dt * (7 + lively * 5);
    if (mode === 'mic' && on) {
      mode = 'in';
      t = 0;
    }
    if (mode === 'in') {
      t += dt;
      drawIn(t / TURN);
      if (t >= TURN) {
        mode = 'wave';
        clearThread();
        amp = 0;
      }
    }
    if (mode === 'wave' || mode === 'calm') {
      if (mode === 'wave' && !on) mode = 'calm';
      if (mode === 'calm' && on) mode = 'wave';
      const target = mode === 'wave' ? 2.4 + lively * 3 : 0;
      amp += (target - amp) * Math.min(1, dt * (mode === 'wave' ? 6 : 12));
      showLine(LINE.from, LINE.to, amp);
      if (mode === 'calm' && amp < 0.15) {
        mode = 'out';
        t = 0;
      }
    }
    if (mode === 'out') {
      t += dt;
      drawOut(t / TURN);
      if (t >= TURN) {
        mode = 'mic';
        clearThread();
        showLine(0, 0, 0);
        showMic(0, 1);
      }
    }
    if (mode !== 'mic' || on) frame = requestAnimationFrame(tick);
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
        // for people who asked for less motion: straight to a still line with a gentle bend, and back
        showMic(0, 0);
        showLine(LINE.from, LINE.to, 2);
        return;
      }
      run();
    },
    stop() {
      on = false;
      if (still) {
        showLine(0, 0, 0);
        showMic(0, 1);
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
    if (!on) input.classList.remove('qv-dictating');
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
    r.onresult = (e) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      input.value = [before, said.trim()].filter(Boolean).join(' ').slice(0, MAX_QUESTION);
      // the box grows a line at a time as the words come in (its top stays put); past its tallest, it scrolls
      input.dispatchEvent(new Event('input'));
      input.scrollTop = input.scrollHeight;
      input.classList.toggle('qv-dictating', input.scrollHeight > input.clientHeight + 1);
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
        <p class="qv-ask-bar-title">Ask what I can do for you</p>
        <button class="qv-ask-close" type="button" aria-label="Close"><svg class="qv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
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
  // the hero is centered on the screen; once laid out, its top (the name line) is pinned where centering put it, so a growing
  // question box pushes things down rather than everything sliding up. Re-pinned when the window changes size.
  const pinHero = () => {
    if (heroInput.value) return;
    card.style.justifyContent = card.style.paddingTop = '';
    const first = card.querySelector<HTMLElement>('.qv-hero-who')!;
    const top = first.getBoundingClientRect().top - card.getBoundingClientRect().top;
    card.style.justifyContent = 'flex-start';
    card.style.paddingTop = `${top}px`;
  };
  pinHero();
  void document.fonts?.ready.then(pinHero);
  addEventListener('resize', pinHero);
  heroInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      heroForm.requestSubmit();
    }
  });
  heroForm.addEventListener('submit', (e) => {
    e.preventDefault();
    heroAsk(heroInput.value.trim() ? heroInput.value : showing());
  });
  const showing = typeExamples(heroForm, heroInput);
  liveCaret(heroForm, heroInput);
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
      // once per answered question: the exchange itself, next to ask_sent (which also counts the ones that fail)
      track('ask_answered', { question, answer, followup: thread.length > 1, length: question.length });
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

/** Types the example questions into the hero's box, one at a time: types it, holds it, erases it, types the next.
 *  Runs only while the box is empty, unfocused and on screen; returns the question fully showing (or ''). */
function typeExamples(form: HTMLFormElement, input: HTMLTextAreaElement): () => string {
  const ghost = form.querySelector<HTMLElement>('.qv-ask-ghost');
  const text = ghost?.querySelector<HTMLElement>('.qv-ask-ghost-text');
  if (!ghost || !text || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => '';
  const placeholder = input.placeholder;
  let n = 0, shown = 0, erasing = false, timer = 0, onScreen = true;
  const phrases = SUGGESTED.map((s) => s.label);
  const idle = () => !input.value && document.activeElement !== input && onScreen && !document.hidden;
  const tick = () => {
    timer = 0;
    if (!idle()) return;
    const phrase = phrases[n];
    let wait: number;
    if (!erasing) {
      shown++;
      wait = shown >= phrase.length ? ((erasing = true), 1900) : 38 + Math.random() * 46 + (phrase[shown - 1] === ' ' ? 40 : 0);
    } else {
      shown--;
      wait = shown <= 0 ? ((erasing = false), (n = (n + 1) % phrases.length), 450) : 22;
    }
    text.textContent = phrase.slice(0, Math.max(0, shown));
    ghost.scrollLeft = ghost.scrollWidth; // on a narrow box, the end being typed stays in view
    ghost.classList.toggle('scrolled', ghost.scrollLeft > 0); // and the start fades out at the left edge
    ghost.classList.toggle('typing', shown > 0 && shown < phrase.length);
    timer = window.setTimeout(tick, wait);
  };
  const sync = () => {
    const on = idle();
    ghost.hidden = !on;
    input.placeholder = on ? '' : placeholder;
    if (on && !timer) timer = window.setTimeout(tick, 300);
    if (!on && timer) { clearTimeout(timer); timer = 0; }
  };
  for (const ev of ['focus', 'blur', 'input']) input.addEventListener(ev, sync);
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(form);
  sync();
  return () => (!input.value && !erasing && shown === phrases[n].length ? SUGGESTED[n].q : '');
}

/** The gradient I-beam, drawn where the reader's own caret is in the hero box, in place of the browser's.
 *  A hidden copy of the box, with the same font, width and wrapping, finds where the caret falls. */
function liveCaret(form: HTMLFormElement, input: HTMLTextAreaElement) {
  const caret = form.querySelector<HTMLElement>('.qv-ask-caret-live');
  const box = input.parentElement;
  if (!caret || !box) return;
  const mirror = document.createElement('div');
  mirror.setAttribute('aria-hidden', 'true');
  box.append(mirror);
  const marker = document.createElement('span');
  input.classList.add('qv-own-caret');
  let raf = 0;
  const place = () => {
    raf = 0;
    const on = document.activeElement === input && input.selectionStart === input.selectionEnd;
    caret.hidden = !on;
    if (!on) return;
    const cs = getComputedStyle(input);
    Object.assign(mirror.style, {
      position: 'absolute', visibility: 'hidden', top: '0', left: '0', overflow: 'hidden',
      whiteSpace: 'pre-wrap', overflowWrap: 'break-word', boxSizing: cs.boxSizing,
      width: `${input.clientWidth}px`, padding: cs.padding, border: '0',
      font: cs.font, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight,
    });
    mirror.textContent = input.value.slice(0, input.selectionStart ?? 0);
    marker.textContent = '\u200b';
    mirror.append(marker);
    const lineH = parseFloat(cs.lineHeight) || marker.offsetHeight;
    const h = caret.offsetHeight;
    const x = input.offsetLeft + marker.offsetLeft - 4 + 2; // the stem sits at the middle of the 9px I-beam, 2px clear of the last letter
    const y = input.offsetTop + marker.offsetTop - input.scrollTop + (lineH - h) / 2 - 2; // up 2px: centered on the letters, not on the line box with its room for descenders
    caret.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(place); };
  for (const ev of ['input', 'focus', 'blur', 'keydown', 'keyup', 'pointerup', 'select', 'scroll']) input.addEventListener(ev, soon);
  document.addEventListener('selectionchange', () => { if (document.activeElement === input) soon(); });
  addEventListener('resize', soon);
}
