// Voice for an explainer: node gen-audio.mjs <slug>   (reads scripts-<slug>.json, writes audio/<slug>/speech.mp3 + words.json)
// The ElevenLabs key and voice id come from the Pause project's .env, are used here only, and are never printed.
import fs from 'fs';
const slug = process.argv[2];
const { scenes } = JSON.parse(fs.readFileSync(`scripts-${slug}.json`, 'utf8'));
const envFile = process.env.ELEVEN_ENV || `${process.env.HOME}/Documents/Carlos/Pause.Me/Marketing/reels/.env`;
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${env.ELEVENLABS_VOICE_ID}/with-timestamps?output_format=mp3_44100_128`, {
  method: 'POST',
  headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ text: scenes.join(' '), model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true, speed: 1.05 } }),
});
if (!r.ok) { console.error(r.status, (await r.text()).slice(0, 200)); process.exit(1); }
const j = await r.json();
fs.mkdirSync(`audio/${slug}`, { recursive: true });
fs.writeFileSync(`audio/${slug}/speech.mp3`, Buffer.from(j.audio_base64, 'base64'));
const a = j.alignment, words = []; let cur = '', start = null;
a.characters.forEach((c, i) => { if (/\s/.test(c)) { if (cur) { words.push({ w: cur, s: start, e: a.character_end_times_seconds[i - 1] }); cur = ''; start = null; } } else { if (start === null) start = a.character_start_times_seconds[i]; cur += c; } });
if (cur) words.push({ w: cur, s: start, e: a.character_end_times_seconds.at(-1) });
const counts = scenes.map((s) => s.split(/\s+/).length);
fs.writeFileSync(`audio/${slug}/words.json`, JSON.stringify({ scenes, counts, words }, null, 1));
console.log('words', words.length, 'expected', counts.reduce((x, y) => x + y), 'ends at', words.at(-1).e.toFixed(1) + 's');
