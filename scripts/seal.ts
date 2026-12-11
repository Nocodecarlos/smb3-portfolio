// Seals a locked case study: `npm run seal accountability-groups`
//
// Reads private/<slug>/case-study.md and its pictures (private/ never enters the repo, which is public),
// turns them into the same HTML the other case studies use (scripts/agent-pages.ts), pictures inside,
// and encrypts it under the password you type: PBKDF2 (SHA-256) for the key, AES-GCM for the text.
// Writes the sealed copy to the "sealed" path in content/work-index.json. src/lock.ts opens it in the browser.
//
// The password comes from a hidden prompt (asked twice), or from SEAL_PASSWORD. It is not saved anywhere:
// changing it means sealing again, and anyone who had the old one no longer gets in.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { webcrypto } from 'node:crypto';
import { inline, mdHtml } from './agent-pages.ts';

const ROOT = process.cwd();
const ITERATIONS = 600_000;
const MAGIC = 'LCK1';

const slug = process.argv[2];
if (!slug) throw new Error('Usage: npm run seal <slug>   (e.g. accountability-groups)');
const index = JSON.parse(readFileSync(join(ROOT, 'content/work-index.json'), 'utf8')) as { locked?: { slug: string; sealed: string }[] };
const entry = index.locked?.find((l) => l.slug === slug);
if (!entry) throw new Error(`No "${slug}" under "locked" in content/work-index.json`);
const dir = join(ROOT, 'private', slug);

// ---- the words: the case study as written, less what's for me only

let md = readFileSync(join(dir, 'case-study.md'), 'utf8').replace(/\r\n/g, '\n');
md = md.split(/\n---\n---\n/)[0]; // the appendices (image list, notes before publishing) are mine, not the reader's
md = md
  .replace(/^# .*\n/m, '') // the title and subtitle are on the page already, outside the seal
  .replace(/^### .*\n/m, '')
  .replace(/^\*\[Swap in.*\]\*$/gm, '') // a note to self
  .replace(/^---$/gm, '');

const picture = (src: string) => {
  const file = join(dir, 'images', basename(src));
  const type = /\.png$/i.test(file) ? 'image/png' : /\.webp$/i.test(file) ? 'image/webp' : 'image/jpeg';
  return `data:${type};base64,${readFileSync(file).toString('base64')}`;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fig = (alt: string, src: string, caption = '') =>
  `<figure><img src="${picture(src)}" alt="${esc(alt)}" tabindex="0">${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`;

// the pieces the shared renderer doesn't know become HTML here, held aside as tokens while it runs
const raw: string[] = [];
const hold = (html: string) => `@@RAW${raw.push(html) - 1}@@`;

// pictures side by side with one caption under them all
md = md.replace(/<div class="row">\s*([\s\S]*?)\s*<\/div>\s*\n\s*\n\*(.+)\*\n/g, (_, pics: string, caption: string) => {
  const figs = [...pics.matchAll(/!\[(.*?)\]\((.+?)\)/g)].map((m) => fig(m[1], m[2])).join('');
  return `${hold(`<figure class="qv-lock-row"><div class="qv-figs">${figs}</div><figcaption>${inline(caption)}</figcaption></figure>`)}\n`;
});
// the facts table (| | | with an empty head) as a list of facts
md = md.replace(/^\| \| \|\n\|---\|---\|\n((?:\|.*\|\n?)+)/m, (_, rows: string) => {
  const items = rows
    .trim()
    .split('\n')
    .map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
    .map(([k, v]) => `<div><dt>${inline(k.replace(/\*\*/g, ''))}</dt><dd>${inline(v)}</dd></div>`)
    .join('');
  return `${hold(`<dl class="qv-facts">${items}</dl>`)}\n`;
});
// the line under the title: where, what, when, and where it stands
md = md.replace(/^\*\*(.+ · .+)\*\*$/m, (_, line: string) => hold(`<p class="qv-lock-status">${inline(line)}</p>`));
// HTML written into the Markdown (the note, the big statement, the funnel) passes through as written
md = md
  .split(/\n{2,}/)
  .map((b) => (/^<(p|div)[\s>]/.test(b.trim()) ? hold(b.trim()) : b))
  .join('\n\n');

const { html: body, toc } = mdHtml(md, picture, 'h3');
const html = body
  .replace(/<p>@@RAW(\d+)@@<\/p>|@@RAW(\d+)@@/g, (_, a, b) => raw[Number(a ?? b)])
  // *italics* (the renderer knows **bold** only); bold is already <strong> by now
  .replace(/(^|[^*\w])\*([^*\s<][^*<]*?)\*(?![*\w])/g, '$1<em>$2</em>');

// ---- the password

async function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const stdin = process.stdin;
  stdin.setRawMode?.(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let typed = '';
    const on = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off('data', on);
          process.stdout.write('\n');
          return resolve(typed);
        }
        if (c === '\u0003') process.exit(1);
        if (c === '\u007f') typed = typed.slice(0, -1);
        else typed += c;
      }
    };
    stdin.on('data', on);
  });
}

let password = process.env.SEAL_PASSWORD ?? '';
if (!password) {
  password = await ask('Password for this case study: ');
  if ((await ask('Again, to be sure: ')) !== password) throw new Error('The two passwords differ. Nothing sealed.');
}
if (password.length < 4) throw new Error('Pick a password of at least 4 characters.');

// ---- seal: "LCK1", the iteration count, salt, iv, then the encrypted JSON { v, html, toc }

const { subtle, getRandomValues } = webcrypto;
const salt = getRandomValues.call(webcrypto, new Uint8Array(16));
const iv = getRandomValues.call(webcrypto, new Uint8Array(12));
const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const plain = new TextEncoder().encode(JSON.stringify({ v: 1, html, toc }));
const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));

const head = new Uint8Array(8);
head.set(new TextEncoder().encode(MAGIC));
new DataView(head.buffer).setUint32(4, ITERATIONS);
const out = join(ROOT, 'public', entry.sealed);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([head, salt, iv, sealed]));
console.log(`Sealed ${slug}: ${toc.length} sections, ${(sealed.length / 1024 / 1024).toFixed(2)} MB -> public/${entry.sealed}`);
