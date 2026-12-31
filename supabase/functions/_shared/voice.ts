// Spoken answers: what "ask" and "speak" share.
//
// "ask" writes an answer and signs each sentence of it; "speak" reads a sentence aloud in Carlos's voice only when the
// signature is right and fresh. So nobody can make his voice say something this site didn't write.

export interface Line {
  say: string; // the sentence to read
  prev: string; // the one before it, so the voice carries on instead of starting over
  exp: number; // when the signature runs out (ms)
}

const key = crypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(`voice|${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`),
  { name: 'HMAC', hash: 'SHA-256' },
  false,
  ['sign', 'verify'],
);
const bytes = (l: Line) => new TextEncoder().encode(JSON.stringify([l.say, l.prev, l.exp]));

export async function sign(l: Line): Promise<string> {
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', await key, bytes(l)));
  return [...s].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verify(l: Line, sig: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(sig) || l.exp < Date.now()) return false;
  const raw = new Uint8Array(sig.match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify('HMAC', await key, raw, bytes(l));
}

/** Markdown as it should sound: links become their words, marks and bare addresses go. */
export const spoken = (md: string): string =>
  md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#]/g, '')
    .replace(/^\s*[-•] /gm, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Cuts text that arrives in pieces into sentences long enough to read well; `rest` comes back at the end. */
export function sentences() {
  let held = '';
  return {
    push(text: string): string[] {
      held += text;
      const out: string[] = [];
      let from = 0;
      for (const m of held.matchAll(/[.!?…]["'”’)]*\s+|\n{2,}/g)) {
        const end = m.index! + m[0].length;
        const piece = held.slice(from, end);
        // never inside a link that is still being written, and not for a scrap like "Yes."
        if (/\[[^\]]*$|\]\([^)]*$/.test(piece) || spoken(piece).length < 24) continue;
        out.push(piece);
        from = end;
      }
      held = held.slice(from);
      return out;
    },
    rest(): string {
      const r = held;
      held = '';
      return r;
    },
  };
}
