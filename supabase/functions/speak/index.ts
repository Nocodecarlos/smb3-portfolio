// Reads one sentence of an answer aloud in Carlos's own voice (his ElevenLabs clone). The Ask companion on /work calls this for
// each sentence the "ask" function wrote and signed; anything unsigned, changed or older than a few minutes is refused.
//
// Secrets, set by Carlos in the Supabase dashboard:
//   ELEVENLABS_API_KEY    a key limited to Text to Speech, with a monthly credit limit
//   ELEVENLABS_VOICE_ID   the id of his voice
//   ELEVENLABS_MODEL      optional; eleven_flash_v2_5 (quick, half the price) when not set
import { verify } from '../_shared/voice.ts';

const ORIGINS = ['https://nocodecarlos.co', 'https://www.nocodecarlos.co', 'https://nocodecarlos.github.io', 'http://localhost:5173', 'http://localhost:4173'];

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    Vary: 'Origin',
  };
  const no = (status: number, why: string) => new Response(why, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return no(405, 'Use POST.');
  if (origin && !ORIGINS.includes(origin)) return no(403, 'Not allowed from this site.');

  const apiKey = Deno.env.get('ELEVENLABS_API_KEY'), voice = Deno.env.get('ELEVENLABS_VOICE_ID');
  if (!apiKey || !voice) return no(503, 'The voice is not set up yet.');

  let b: { say?: unknown; prev?: unknown; exp?: unknown; sig?: unknown };
  try {
    b = await req.json();
  } catch {
    return no(400, 'Send JSON.');
  }
  if (typeof b?.say !== 'string' || typeof b.prev !== 'string' || typeof b.exp !== 'number' || typeof b.sig !== 'string' || !b.say) return no(400, 'Nothing to say.');
  if (!(await verify({ say: b.say, prev: b.prev, exp: b.exp }, b.sig))) return no(403, 'Not a sentence of mine.');

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      text: b.say,
      previous_text: b.prev || undefined,
      model_id: Deno.env.get('ELEVENLABS_MODEL') || 'eleven_flash_v2_5',
    }),
  });
  if (!res.ok || !res.body) {
    console.error('elevenlabs', res.status, (await res.text()).slice(0, 500));
    return no(502, 'The voice is resting.');
  }
  return new Response(res.body, { headers: { ...headers, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
});
