// Seals a locked case study: `npm run seal covenant-eyes-work`
//
// Reads private/<slug>/case-study.md and its pictures (private/ never enters the repo, which is public),
// turns them into the same HTML the other case studies use (scripts/agent-pages.ts), pictures inside,
// and encrypts it under the password you type: PBKDF2 (SHA-256) for the key, AES-GCM for the text.
// Writes the sealed copy to the "sealed" path in content/work-index.json. src/lock.ts opens it in the browser.
//
// The password comes from a hidden prompt (asked twice), or from SEAL_PASSWORD. It is not saved anywhere:
// changing it means sealing again, and anyone who had the old one no longer gets in.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, basename } from 'node:path';
import { webcrypto } from 'node:crypto';
import { inline, mdHtml, highlightsHtml, listenHtml, viewbarHtml } from './agent-pages.ts';
import type { World } from '../src/content/types.ts';

const ROOT = process.cwd();
const ITERATIONS = 600_000;
const MAGIC = 'LCK1';

const slug = process.argv[2];
if (!slug) throw new Error('Usage: npm run seal <slug>   (e.g. covenant-eyes-work)');
const index = JSON.parse(readFileSync(join(ROOT, 'content/work-index.json'), 'utf8')) as { locked?: { slug: string; sealed: string; episode?: number }[] };
const entry = index.locked?.find((l) => l.slug === slug);
if (!entry) throw new Error(`No "${slug}" under "locked" in content/work-index.json`);
const dir = join(ROOT, 'private', slug);

// ---- the words: the case study as written, less what's for me only

let md = readFileSync(join(dir, 'case-study.md'), 'utf8').replace(/\r\n/g, '\n');
md = md.split(/\n---\n---\n/)[0]; // the appendices (image list, notes before publishing) are mine, not the reader's
const title = /^# (.+)$/m.exec(md)?.[1] ?? slug;
md = md
  .replace(/^# .*\n/m, '') // the title and subtitle are on the page already, outside the seal
  .replace(/^### .*\n/m, '')
  .replace(/^\*\[Swap in.*\]\*$/gm, '') // a note to self
  .replace(/^---$/gm, '');

// pictures are written as "lk:<file>" and travel once, beside the HTML; src/lock.ts swaps in the real ones
const images: Record<string, string> = {};
// "The short version" comes first, right under the status line and before the picture: it says what the reader is about to see
const SHORT = /## The short version\n\n[\s\S]*?\n(?=\n## |$)/;
const shortVersion = SHORT.exec(md)?.[0];
if (shortVersion) {
  md = md.replace(shortVersion, '');
  md = md.replace(/^\*\*(.+ · .+)\*\*$/m, (line) => `${line}\n\n${shortVersion.trim()}`);
}

const picture = (src: string) => {
  const name = basename(src);
  if (!images[name]) {
    const file = join(dir, 'images', name);
    const type = /\.png$/i.test(file) ? 'image/png' : /\.webp$/i.test(file) ? 'image/webp' : 'image/jpeg';
    images[name] = `data:${type};base64,${readFileSync(file).toString('base64')}`;
  }
  return `lk:${name}`;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fig = (alt: string, src: string, caption = '') =>
  `<figure><img src="${picture(src)}" alt="${esc(alt)}" tabindex="0">${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`;
// *italics* (the renderer knows **bold** only); bold is already <strong> by now
const italics = (html: string) => html.replace(/(^|[^*\w])\*([^*\s<][^*<]*?)\*(?![*\w])/g, '$1<em>$2</em>');
const ROW = /<div class="row">\s*([\s\S]*?)\s*<\/div>\s*\n\s*\n\*(.+)\*\n/g;
const FACTS = /^\| \| \|\n\|---\|---\|\n((?:\|.*\|\n?)+)/m;
const STATUS = /^\*\*(.+ · .+)\*\*$/m;
const RAW_HTML = /^<(p|div)[\s>]/;

// ---- In depth: the whole article. The pieces the shared renderer doesn't know become HTML here, held aside as tokens while it runs

const raw: string[] = [];
const hold = (html: string) => `@@RAW${raw.push(html) - 1}@@`;
// the in-depth version opens with the facts card, then an Overview (the short version is for Highlights)
const FACTS_BLOCK = /^\| \| \|\n\|---\|---\|\n(?:\|.*\|\n?)+/m;
let depthMd = md.replace('## The short version', '## Overview');
const factsBlock = FACTS_BLOCK.exec(depthMd)?.[0];
if (factsBlock) {
  depthMd = depthMd.replace(factsBlock, '');
  depthMd = depthMd.replace(STATUS, (line) => `${line}\n\n${factsBlock.trimEnd()}\n`);
}
let depth = depthMd
  // pictures side by side with one caption under them all
  .replace(ROW, (_, pics: string, caption: string) => {
    const figs = [...pics.matchAll(/!\[(.*?)\]\((.+?)\)/g)].map((m) => fig(m[1], m[2])).join('');
    return `${hold(`<figure class="qv-lock-row"><div class="qv-figs">${figs}</div><figcaption>${inline(caption)}</figcaption></figure>`)}\n`;
  })
  // the facts table (| | | with an empty head) as a list of facts
  .replace(FACTS, (_, rows: string) => {
    const items = rows
      .trim()
      .split('\n')
      .map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
      .map(([k, v]) => `<div><dt>${inline(k.replace(/\*\*/g, ''))}</dt><dd>${inline(v)}</dd></div>`)
      .join('');
    return `${hold(`<dl class="qv-facts">${items}</dl>`)}\n`;
  })
  // the line under the title: where, what, when, and where it stands
  .replace(STATUS, (_, line: string) => hold(`<p class="qv-lock-status">${inline(line)}</p>`));
// HTML written into the Markdown (the note, the big statement, the funnel) passes through as written
depth = depth
  .split(/\n{2,}/)
  .map((b) => (RAW_HTML.test(b.trim()) ? hold(b.trim()) : b))
  .join('\n\n');
const { html: depthBody, toc } = mdHtml(depth, picture, 'h3');
const depthHtml = italics(depthBody.replace(/<p>@@RAW(\d+)@@<\/p>|@@RAW(\d+)@@/g, (_, a, b) => raw[Number(a ?? b)]));

// ---- Highlights: each section's headline, first line and pictures (scripts/agent-pages.ts), from the article less its
// facts, status line, note, statement and funnel; the pictures side by side become pictures one under another

const hlMd = md
  .replace(ROW, (_, pics: string, caption: string) => `${[...pics.matchAll(/!\[(.*?)\]\((.+?)\)/g)].map((m) => m[0]).join('\n')}\n*${caption}*\n`)
  .replace(FACTS, '')
  .replace(STATUS, '')
  .split(/\n{2,}/)
  .filter((b) => !RAW_HTML.test(b.trim()))
  .join('\n\n');
// what he learned: the bold lead of each lesson
const learned = /## \d+\.\s*What I learned\n([\s\S]*?)(?:\n## |$)/.exec(md)?.[1] ?? '';
const lessons = [...learned.matchAll(/^\*\*(.+?)\*\*/gm)].map((m) => m[1]);
const hlHtml = italics(highlightsHtml({ article: hlMd, outcomes: [], lessons } as unknown as World, picture));

// ---- Listen: the interview, if there is one (private/<slug>/episode.mp3), sealed on its own beside the rest

const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const mp3 = join(dir, 'episode.mp3');
const audioPath = existsSync(mp3) ? entry.sealed.replace(/\.bin$/, '-audio.bin') : null;
const seconds = audioPath ? Math.round(Number(/estimated duration: ([\d.]+)/.exec(execFileSync('afinfo', [mp3], { encoding: 'utf8' }))?.[1] ?? 0)) : 0;
const listen = audioPath
  ? listenHtml({ title, episode: { number: entry.episode ?? 1, src: 'lk:audio', seconds } } as unknown as World, (s) => s)
  : '';

// ---- The overview video (private/<slug>/overview-light.mp4 and -dark.mp4, with a poster .jpg each): the poster travels
// inside the seal, the videos are sealed on their own and only download when someone presses play. It lives nowhere else.

const themes = ['light', 'dark'] as const;
const hasVideo = themes.every((t) => existsSync(join(dir, `overview-${t}.mp4`)) && existsSync(join(dir, `overview-${t}.jpg`)));
const videoPath = (t: string) => entry.sealed.replace(/\.bin$/, `-overview-${t}.bin`);
const videoSeconds = hasVideo ? Math.round(Number(/estimated duration: ([\d.]+)/.exec(execFileSync('afinfo', [join(dir, 'overview-light.mp4')], { encoding: 'utf8' }))?.[1] ?? 0)) : 0;
if (hasVideo) for (const t of themes) images[`overview-${t}.jpg`] = `data:image/jpeg;base64,${readFileSync(join(dir, `overview-${t}.jpg`)).toString('base64')}`;
const PLAY = '<svg class="qv-i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11.2-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2z"/></svg>';
const overviewHtml = hasVideo
  ? `<button class="qv-explainer" type="button" data-sealed-video data-slug="${esc(slug)}-overview" data-title="${esc(title)}" aria-label="Watch the ${videoSeconds}-second overview: ${esc(title)}">
      <picture><source media="(prefers-color-scheme: dark)" srcset="lk:overview-dark.jpg"><img src="lk:overview-light.jpg" alt="" width="1280" height="720"></picture>
      <span class="qv-explainer-play">${PLAY}</span>
      <span class="qv-explainer-label">Watch the short version<span class="qv-watch-time">${clock(videoSeconds)}</span></span>
    </button>`
  : '';

// ---- the three views, as on any case study page

const html = `${overviewHtml}${viewbarHtml(title, toc, true, !!audioPath)}
    <div class="qv-view" id="qv-view-depth" role="tabpanel" aria-labelledby="qv-tab-depth"><div class="qv-article">${depthHtml}</div></div>
    <div class="qv-view" id="qv-view-highlights" role="tabpanel" aria-labelledby="qv-tab-highlights" hidden>${hlHtml}</div>
    ${audioPath ? `<div class="qv-view" id="qv-view-listen" role="tabpanel" aria-labelledby="qv-tab-listen" hidden>${listen}</div>` : ''}`;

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

// ---- seal: "LCK1", the iteration count, salt, iv, then the encrypted bytes. The case study is JSON { v, html, toc, images };
// the episode, if there is one, is sealed on its own so it only downloads when someone presses play.

const { subtle, getRandomValues } = webcrypto;
const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
async function seal(data: Uint8Array, to: string) {
  const salt = getRandomValues.call(webcrypto, new Uint8Array(16));
  const iv = getRandomValues.call(webcrypto, new Uint8Array(12));
  const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const head = new Uint8Array(8);
  head.set(new TextEncoder().encode(MAGIC));
  new DataView(head.buffer).setUint32(4, ITERATIONS);
  const out = join(ROOT, 'public', to);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.concat([head, salt, iv, sealed]));
  return sealed.length;
}

const size = await seal(new TextEncoder().encode(JSON.stringify({ v: 2, head: { title, tagline: 'Unreleased work, shared on request.', kicker: 'Covenant Eyes · Mobile app and web · 2025–2026', bullets: ['A five-day sprint prototype became a production feature'] }, html, toc, images, audio: audioPath, seconds, video: hasVideo ? { light: videoPath('light'), dark: videoPath('dark') } : null })), entry.sealed);
console.log(`Sealed ${slug}: ${toc.length} sections, ${Object.keys(images).length} pictures, ${(size / 1024 / 1024).toFixed(2)} MB -> public/${entry.sealed}`);
if (audioPath && !process.env.SKIP_AUDIO) {
  const n = await seal(readFileSync(mp3), audioPath);
  console.log(`Sealed the episode (${clock(seconds)}): ${(n / 1024 / 1024).toFixed(1)} MB -> public/${audioPath}`);
}
if (hasVideo) {
  for (const t of themes) {
    const n = await seal(readFileSync(join(dir, `overview-${t}.mp4`)), videoPath(t));
    console.log(`Sealed the ${t} overview video (${clock(videoSeconds)}): ${(n / 1024 / 1024).toFixed(1)} MB -> public/${videoPath(t)}`);
  }
}
