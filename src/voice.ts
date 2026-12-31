// Carlos's own voice (his ElevenLabs clone) reading the Ask companion's answers aloud. The answer comes from the "ask" function a
// sentence at a time, each one signed; the "speak" function turns a signed sentence into sound. The next two sentences are
// always being fetched while one plays, so he doesn't pause to think between them.
//
// The hello is always the same words, so it is one recording that ships with the site (public/content/voice/hello.mp3): it starts at
// once and costs nothing per visitor. Its words are HELLO in src/ask.ts.
//
// Two switches, both on since Dec 30, 2026; set one to false to silence it. HELLO_READY: the recording is in place. ANSWERS_READY: the voice's key and id are set in
// Supabase and both functions are deployed. Locally, add ?voice to the address to try both; until the recording exists, a stand-in
// voice (public/content/voice/standin.m4a, never committed) says hello there.
const HELLO_READY = true;
const ANSWERS_READY = true;
const HELLO_URL = '../content/voice/hello.mp3';
const STANDIN_URL = '../content/voice/standin.m4a';
const SPEAK_URL = 'https://fcnpmjktltoagxxdquti.supabase.co/functions/v1/speak';

const TRYING = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('voice');
const HELLO = HELLO_READY || TRYING;
const ANSWERS = ANSWERS_READY || TRYING;
export const VOICE = HELLO || ANSWERS;

export interface Line {
  say: string;
  prev: string;
  exp: number;
  sig: string;
}

let ctx: AudioContext | null = null;
let meter: AnalyserNode | null = null;
let playing: AudioBufferSourceNode | null = null;
let queue: Promise<AudioBuffer | null>[] = [];
let waiting: Line[] = [];
let busy = false;
let round = 0; // goes up with every stop, so a sentence that arrives late knows it isn't wanted
let raf = 0;
let onLevel: (level: number) => void = () => {};

let on = true;
try {
  on = localStorage.getItem('qv-voice') !== 'off';
} catch { /* private window: on for this visit */ }
export const soundOn = () => VOICE && on;
/** the answers are read aloud too, not only the hello */
export const answersAloud = () => ANSWERS && on;
export function setSound(v: boolean) {
  on = v;
  try {
    localStorage.setItem('qv-voice', v ? 'on' : 'off');
  } catch { /* only for this visit */ }
  if (v) unlock();
  else hush();
}
/** how loud he is right now, 0 to 1, while he speaks (then one last 0) */
export const watchLevel = (fn: (level: number) => void) => (onLevel = fn);

/** Browsers only let a page make sound after a tap or a key: call this from one. */
export function unlock() {
  if (!soundOn()) return;
  ctx ??= new AudioContext();
  if (!meter) {
    meter = ctx.createAnalyser();
    meter.fftSize = 512;
    // the clone comes out quiet: louder, with a limiter so the peaks don't break up
    const lift = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    lift.gain.value = 2;
    limit.threshold.value = -6;
    limit.knee.value = 4;
    limit.ratio.value = 16;
    limit.attack.value = 0.002;
    meter.connect(lift).connect(limit).connect(ctx.destination);
  }
  void ctx.resume();
}

async function load(line: Line, mine: number): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(SPEAK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(line) });
    if (!res.ok || mine !== round || !ctx) return null;
    return await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    return null; // the words are on screen either way
  }
}
const fill = () => {
  while (queue.length < 2 && waiting.length) queue.push(load(waiting.shift()!, round));
};

export function speak(line: Line) {
  if (!answersAloud() || !ctx) return;
  waiting.push(line);
  fill();
  if (!busy) void run();
}

let hello: Promise<ArrayBuffer | null> | null = null;
/** Fetches the hello ahead of the tap that plays it. */
export function readyHello() {
  if (!HELLO || !on) return;
  const get = (url: string) =>
    fetch(url).then((r) => (r.ok && /audio|video|octet/.test(r.headers.get('content-type') ?? '') ? r.arrayBuffer() : null)).catch(() => null);
  hello ??= get(HELLO_URL).then((b) => b ?? (TRYING ? get(STANDIN_URL) : null));
}
/** He says hello. Call it from a tap, after unlock(). */
export function sayHello() {
  if (!HELLO || !soundOn() || !ctx) return;
  readyHello();
  hush();
  // decoding empties the bytes it is given, so it gets a copy and the original can play again
  queue.push(hello!.then((b) => (b && ctx ? ctx.decodeAudioData(b.slice(0)) : null)).catch(() => null));
  void run();
}

async function run() {
  busy = true;
  const mine = round;
  listen();
  while (queue.length && mine === round) {
    const sound = await queue.shift()!;
    fill();
    if (mine !== round) return;
    if (sound) await play(sound);
  }
  if (mine === round) busy = false;
}
const play = (sound: AudioBuffer) =>
  new Promise<void>((done) => {
    const s = ctx!.createBufferSource();
    s.buffer = sound;
    s.connect(meter!);
    s.onended = () => done();
    playing = s;
    s.start();
  });

/** Stops him mid-sentence: a new question, the microphone, the sound button, or the companion closing. */
export function hush() {
  round++;
  waiting = [];
  queue = [];
  busy = false;
  try {
    playing?.stop();
  } catch { /* already over */ }
  playing = null;
}

function listen() {
  if (raf) return;
  const wave = new Uint8Array(meter!.fftSize);
  let level = 0;
  const tick = () => {
    if (!busy) {
      raf = 0;
      return onLevel(0);
    }
    meter!.getByteTimeDomainData(wave);
    let sum = 0;
    for (const v of wave) sum += ((v - 128) / 128) ** 2;
    level += (Math.min(1, Math.sqrt(sum / wave.length) * 10) - level) * 0.25;
    onLevel(level);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
