// Timing for an explainer: node build-data.mjs <slug>  ->  build/<slug>-data.js (scene starts, durations, word times) and build/<slug>-voice.wav
import fs from 'fs';
import { execFileSync } from 'child_process';
const slug = process.argv[2];
const { counts, words } = JSON.parse(fs.readFileSync(`audio/${slug}/words.json`));
const LEAD = 0.05, TAIL = 2.2;
// a beat of silence after a scene, in seconds, by scene number: the payoff gets room
const HOLD = JSON.parse(process.env.HOLD || '{}');
let idx = 0; const starts = [], firsts = [];
counts.forEach((c) => { firsts.push(idx); starts.push(Math.max(0, words[idx].s - LEAD)); idx += c; });
const T0 = starts[0]; const scenes = [];
counts.forEach((c, i) => {
  const st = starts[i] - T0, next = i < counts.length - 1 ? starts[i + 1] - T0 : null;
  const ws = words.slice(firsts[i], firsts[i] + c).map((w) => ({ w: w.w, s: w.s - T0 - st, e: w.e - T0 - st }));
  const speechEnd = ws.at(-1).e;
  scenes.push({ n: i + 1, start: st, dur: next !== null ? next - st : speechEnd + TAIL, speechEnd, words: ws });
});
// the holds push later scenes back
let shift = 0;
scenes.forEach((sc) => { sc.start += shift; const h = HOLD[sc.n] ?? 0; sc.dur += h; shift += h; });
const total = scenes.at(-1).start + scenes.at(-1).dur;
fs.writeFileSync(`build/${slug}-data.js`, 'window.REEL=' + JSON.stringify({ total, scenes }) + ';');
// the voice, cut at each scene and padded by its hold, over a quiet lofi bed that fades out at the end
const lofi = process.env.LOFI || `${process.env.HOME}/Documents/Carlos/Pause.Me/Marketing/reels/build/lofi4.wav`;
const cuts = starts.map((t, i) => [t, i < starts.length - 1 ? starts[i + 1] : t + 600]);
const segs = cuts.map(([a, b], i) => `[0:a]atrim=start=${a.toFixed(3)}:end=${b.toFixed(3)},asetpts=PTS-STARTPTS,apad=pad_dur=${(HOLD[i + 1] ?? 0) + (i === cuts.length - 1 ? TAIL + 1 : 0)}[s${i}]`);
const fc = `${segs.join(';')};${cuts.map((_, i) => `[s${i}]`).join('')}concat=n=${cuts.length}:v=0:a=1,atrim=0:${total.toFixed(3)}[v];[1:a]volume=0.2,atrim=0:${total.toFixed(3)},afade=t=in:d=0.8,afade=t=out:st=${(total - 1.6).toFixed(2)}:d=1.6[b];[v][b]amix=inputs=2:duration=first:normalize=0[o]`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `audio/${slug}/speech.mp3`, '-stream_loop', '-1', '-i', lofi, '-filter_complex', fc, '-map', '[o]', '-ar', '44100', '-ac', '2', `build/${slug}-voice.wav`]);
console.log('total', total.toFixed(1) + 's', scenes.map((s) => s.start.toFixed(1) + '+' + s.dur.toFixed(1)).join(' '));
