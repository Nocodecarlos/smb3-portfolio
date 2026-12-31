import { track } from './analytics';
import { setupBuddy } from './buddy';
import { cursorTrail } from './trail';
import { VOICE, answersAloud, hush, readyHello, sayHello, setSound, soundOn, speak, unlock, watchLevel, type Line } from './voice';
import { voiceWaves } from './waves';

// "Ask not what you can do for this candidate, but what this candidate can do for you."
// His face waits in the corner of /work (src/buddy.ts). A tap opens this conversation in a small panel, beside the page and not
// over it. The answer streams in from the Supabase Edge Function in supabase/functions/ask, which writes it from Carlos's own
// material, and is read aloud in his voice (src/voice.ts).

const ASK_URL = 'https://fcnpmjktltoagxxdquti.supabase.co/functions/v1/ask';
const MAX_QUESTION = 600;
// thought starters: real questions a hiring team might ask
const SUGGESTIONS = ['How do we keep new users coming back?', 'Where would you start a design system?', 'Why does our mobile checkout leak?'];

// what he says when the panel opens. The recording (src/voice.ts) says the same words, so change them together
const HELLO = [
  "Hey, I'm right here if you need me.",
  "Tell me what you're working on, or ask me anything about my work, and I'll help any way I can. You can chat with me or talk to me, and I'll answer either way.",
];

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

/** Puts a microphone before the send button in a question box; returns a cancel function (or a no-op).
 *  talking(): when they're talking with him, a pause in what they say sends it, as in a conversation.
 *  onListen: the microphone went on or off. */
function addMic(form: HTMLFormElement, input: HTMLTextAreaElement, talking: () => boolean = () => false, onListen: (on: boolean) => void = () => {}): () => void {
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
  let pause = 0;
  // stop keeps the last words, which arrive as it ends; cancel (on send) drops anything still on its way
  const stop = () => rec?.stop();
  const cancel = () => {
    clearTimeout(pause);
    if (!rec) return;
    rec.onresult = null;
    rec.stop();
  };
  const set = (on: boolean) => {
    if (on) morph.start();
    else morph.stop();
    mic.classList.toggle('listening', on);
    onListen(on);
    if (!on) input.classList.remove('qv-dictating');
    mic.setAttribute('aria-pressed', String(on));
    mic.setAttribute('aria-label', on ? 'Stop listening' : 'Speak your question');
    mic.title = mic.disabled ? BLOCKED : on ? 'Stop listening' : 'Speak your question';
  };
  mic.addEventListener('click', () => {
    if (rec) return stop();
    hush(); // he stops to listen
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
      clearTimeout(pause);
      if (talking() && input.value.trim().length >= 3) pause = window.setTimeout(() => rec && form.requestSubmit(), 1800);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        mic.disabled = true;
        mic.title = BLOCKED;
      }
    };
    r.onend = () => {
      clearTimeout(pause);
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
  const thread: Turn[] = [];
  let overlay: HTMLElement | null = null;
  let busy = false;

  function build(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'qv-ask is-mini';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-labelledby', 'qv-ask-title');
    el.innerHTML = `
      <div class="qv-ask-bar">
        <p class="qv-ask-bar-title">Ask what I can do for you</p>
        ${VOICE ? `<button class="qv-ask-sound" type="button"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 9H3v6h3.5L11 19Z"/><g class="on"><path d="M15 9.2a4 4 0 0 1 0 5.6"/><path d="M17.8 6.5a8 8 0 0 1 0 11"/></g><path class="off" d="m15.5 9.5 5 5m0-5-5 5"/></svg></button>` : ''}
        <button class="qv-ask-close" type="button" aria-label="Close"><svg class="qv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="qv-ask-scroll" data-lenis-prevent>
        <div class="qv-ask-col">
          <div class="qv-ask-hello">
            ${photo ? `<${VOICE ? 'button type="button" aria-label="Hear me say hello again"' : 'div'} class="qv-ask-me"><img class="qv-ask-face" src="${esc(photo)}" alt=""></${VOICE ? 'button' : 'div'}>` : ''}
            <h2 id="qv-ask-title">${HELLO[0]}</h2>
            <p>${HELLO[1]}</p>
            ${Speech ? `<button type="button" class="qv-ask-talk"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/></svg><span>Talk to me</span></button>` : ''}
            <div class="qv-ask-chips">${SUGGESTIONS.map((s) => `<button type="button" class="qv-ask-chip">${esc(s)}</button>`).join('')}</div>
          </div>
          <div class="qv-ask-thread" aria-live="polite"></div>
        </div>
      </div>
      <form class="qv-ask-form">
        <div class="qv-ask-input">
          <label class="qv-visually-hidden" for="qv-ask-q">Your question</label>
          <textarea id="qv-ask-q" rows="1" maxlength="${MAX_QUESTION}" placeholder="Ask me a question…"></textarea>
          <button class="qv-ask-send" type="submit" aria-label="Ask">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
        <p class="qv-ask-note">Answers are written by AI from my case studies and resume, so they may miss nuance.${VOICE ? '<span class="qv-ask-note-voice"> The voice is an AI copy of mine.</span>' : ''} Questions are saved so I can keep improving them.${Speech ? ' Speaking uses your browser&#39;s speech service.' : ''}</p>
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
    el.querySelector('.qv-ask-close')!.addEventListener('click', close);
    const sound = el.querySelector<HTMLButtonElement>('.qv-ask-sound');
    if (sound) {
      const show = () => {
        sound.classList.toggle('is-off', !soundOn());
        sound.title = soundOn() ? 'Turn my voice off' : 'Turn my voice on';
        sound.setAttribute('aria-label', sound.title);
      };
      show();
      sound.addEventListener('click', () => {
        setSound(!soundOn());
        track('ask_sound', { on: soundOn() });
        show();
      });
      const me = el.querySelector<HTMLElement>('.qv-ask-me');
      const waves = me ? voiceWaves(me) : () => {};
      watchLevel((v) => {
        el.style.setProperty('--voice', v.toFixed(3));
        waves(v);
      });
      // a tap on his photo: hello again (and it brings the sound back, if it was off)
      me?.addEventListener('click', () => {
        setSound(true);
        show();
        sayHello();
      });
    }
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
    // "Talk to me" is the same microphone, hands free: a pause sends the question
    const talk = el.querySelector<HTMLButtonElement>('.qv-ask-talk');
    let handsFree = false;
    addMic(el.querySelector('form')!, input, () => handsFree || answersAloud(), (on) => {
      if (!on) handsFree = false;
      if (!talk) return;
      talk.classList.toggle('is-on', on);
      talk.querySelector('span')!.textContent = on ? "I'm listening" : 'Talk to me';
    });
    talk?.addEventListener('click', () => {
      handsFree = true;
      const mic = el.querySelector<HTMLButtonElement>('.qv-ask-mic')!;
      if (mic.disabled) talk.querySelector('span')!.textContent = 'Your microphone is blocked';
      mic.click();
    });
    return el;
  }

  const mouse = matchMedia('(hover: hover)').matches;
  let greeted = false;
  function open() {
    overlay ??= build();
    if (overlay.isConnected) return;
    document.body.appendChild(overlay);
    buddy.hide(true);
    // he says hello the first time; after that, a tap on his photo does it
    if (!greeted) {
      greeted = true;
      unlock();
      sayHello();
    }
    // on a touch screen the keyboard waits until they tap the box, so the ideas are seen first
    if (mouse) requestAnimationFrame(() => overlay!.querySelector('textarea')!.focus({ preventScroll: true }));
  }
  function close() {
    if (!overlay?.isConnected) return;
    hush();
    overlay.remove();
    buddy.hide(false);
    buddy.face.focus({ preventScroll: true });
  }
  // a phone's keyboard covers the bottom of the window: the small panel stands on top of it
  const view = window.visualViewport;
  const lift = () => overlay?.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - view!.height - view!.offsetTop))}px`);
  view?.addEventListener('resize', lift);
  view?.addEventListener('scroll', lift);
  const buddy = setupBuddy(photo, open, readyHello);
  cursorTrail(card, null);

  async function ask(raw: string) {
    const question = raw.trim().slice(0, MAX_QUESTION);
    if (!overlay || busy || question.length < 3) return;
    busy = true;
    const aloud = answersAloud();
    hush();
    if (aloud) unlock();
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
    scroller.scrollBy({ top: turn.getBoundingClientRect().top - scroller.getBoundingClientRect().top, behavior: 'smooth' });
    track('ask_sent', { length: question.length, followup: thread.length > 0 });

    let answer = '';
    try {
      const res = await fetch(ASK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history: thread.slice(-3), page: location.pathname, client: clientId(), ...(aloud ? { voice: true } : {}) }),
      });
      if (!res.ok || !res.body) {
        const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null);
        throw new Error(msg || 'Something went wrong on my end. Try again in a minute.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      // a spoken answer arrives as lines of JSON: {t} is text to show, {say, ...} a finished sentence to read out
      const lines = (res.headers.get('content-type') ?? '').includes('ndjson');
      let part = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (lines) {
          const all = (part + text).split('\n');
          part = all.pop()!;
          for (const l of all) {
            if (!l) continue;
            const m = JSON.parse(l) as { t?: string } & Partial<Line>;
            if (m.t) answer += m.t;
            else if (m.say && overlay.isConnected) speak(m as Line);
          }
        } else answer += text;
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
      if (overlay.isConnected && mouse) input.focus({ preventScroll: true });
    }
  }
}
