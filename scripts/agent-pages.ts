import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { OutputChunk } from 'rollup';
import type { Plugin } from 'vite';
import type { Site, World } from '../src/content/types';
import { applyTemplate, TEMPLATES } from './case-study-template';
import { END, FLOW_H, FLOW_W, makeFlow, pathD, shapeAt, START_X } from '../src/flow.ts';

// The portfolio as plain, fast, text-first pages, written at build time from the
// same /content files the game reads. The game draws everything with JavaScript,
// so recruiters' AI tools and applicant-tracking systems, which mostly read raw
// HTML, see nothing of it. These files are what they read instead:
//
//   work/                 overview: who I am, selected work, experience (HTML)
//   work/<slug>/          one case study (HTML)
//   work/<slug>.md        the same case study in Markdown
//   resume.md             the resume, from content/resume.md
//   llms.txt              the map for AI assistants (llmstxt.org)
//   llms-full.txt         everything above in one file
//   robots.txt, sitemap.xml
//
// The game's own index.html also gets a JSON-LD Person record pointing here.
// No email address in any of these, nor written out in the pages: "Email me" in Say hi holds it reversed in a data
// attribute and src/work.ts makes the mailto link when someone reaches for it, so scrapers don't find it (Carlos, Dec 14, 2026).

const ROOT = process.cwd();
const LOCATION = 'Houston, Texas';

/** The /work overview's front door (content/work-index.json): the claim, the proof, clips and the smaller projects. */
interface WorkIndex {
  /** the first screen: the claim under the name, and the short story told under the Ask box */
  hero: { claim: string; story: string[] };
  /** each result with what it measures and the project it came from: no bare numbers */
  /** slug: the case study the number links to */
  metrics: { value: string; unit?: string; label: string; project: string; slug: string }[];
  /** a case study's thumbnail as a short clip, by slug */
  clips: Record<string, { video?: string; poster?: string; caption: string; light?: { video: string; poster: string }; frame?: 'iphone'; paths?: { total: number; kept: number; title: string; unit: string; cut: string } }>;
  /** a case study's whiteboard explainer video, by slug: `src` is the path without -light/-dark and the extension (.mp4 and .jpg poster) */
  explainers?: Record<string, { src: string; seconds: number }>;
  /** the case studies that lead the page, wide, by slug */
  featured: string[];
  /** case studies that sit with the smaller projects, at the start of their row, instead of in the grid, by slug */
  moved?: string[];
  /** a moved case study that sits after a smaller project instead of at the start of the row: its slug, and the title of the project it follows */
  movedAfter?: Record<string, string>;
  /** the hand of cards in the hero (src/hand.ts), from the middle out: a slug, or a smaller project's title. The first is the
   *  front card; the rest alternate left and right. Phones hold the first nine. An odd number keeps it symmetrical. */
  hand: string[];
  /** the picture on each card in the hand, by its name in "hand" (after a change: node scripts/hand-frost.mjs) */
  handFaces: Record<string, string>;
  /** a card whose picture moves: the path of its .webm and .mp4, without the ending; the picture above is its still */
  handClips?: Record<string, string>;
  /** a short name for the foot of a card, where the title is too long */
  handNames?: Record<string, string>;
  /** the headings over the featured case studies and over the side projects */
  featuredLabel: string;
  sideLabel: string;
  /** side projects that lead their section, wide like the featured ones, by slug */
  sideFeatured?: string[];
  moreLabel: string;
  /** linkLabel: the link's words, "See it on Contra" unless set */
  more: { title: string; line: string; image?: string; alt?: string; href?: string; linkLabel?: string; placeholder?: boolean; hidden?: boolean }[];
  /** case studies behind a password, after the featured ones: their card and page are public, their text is sealed (scripts/seal.ts) */
  locked?: Locked[];
}

/** A case study behind a password. Its words and pictures live in private/<slug>/ (never in the repo); only the sealed copy ships. */
interface Locked {
  slug: string;
  title: string;
  tagline: string;
  /** the line over the title and the role under it, both optional: the card can say as little as it likes */
  kicker?: string;
  role?: string;
  /** a soft, wordless crop the card's hover lens uncovers instead of the grid (a public file: nothing readable in it) */
  peek?: string;
  /** the sealed copy under public/, from `npm run seal <slug>` */
  sealed: string;
}

interface Content {
  site: Site;
  worlds: World[];
  resume: string;
  index: WorkIndex;
}

function load(): Content {
  const site = JSON.parse(readFileSync(join(ROOT, 'content/site.json'), 'utf8')) as Site;
  const dir = join(ROOT, 'content/worlds');
  const all = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as World);
  // the featured project first, then in the order the map numbers them (a world with no stop gives its own `order`)
  const mapOrder = (w: World) => {
    const n = site.map.nodes.find((n) => n.world === w.slug);
    return n?.number ?? w.order ?? 50;
  };
  const worlds = all.sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || mapOrder(a) - mapOrder(b));
  const resume = readFileSync(join(ROOT, 'content/resume.md'), 'utf8');
  const index = JSON.parse(readFileSync(join(ROOT, 'content/work-index.json'), 'utf8')) as WorkIndex;
  return { site, worlds, resume, index };
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** **bold**, `code` and [links](https://…) inside a line. */
export function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
}

// ---------- Pictures, and the articles' interactive pieces (see World.article) ----------

interface Pic {
  alt: string;
  src: string;
  caption: string;
}

/**
 * A block of pictures: "![alt](path)", each with its caption on the line under it if it has one
 * (otherwise the bracket is both alt and caption, as the older articles have it). Null if it isn't one.
 */
function picsOf(lines: string[]): Pic[] | null {
  const pics: Pic[] = [];
  let captioned = false;
  for (const raw of lines) {
    const l = raw.trim();
    const m = /^!\[(.*)\]\((.*)\)$/.exec(l);
    if (m) {
      pics.push({ alt: m[1], src: m[2], caption: m[1] });
      captioned = false;
    } else if (pics.length && !captioned && l) {
      pics[pics.length - 1].caption = l.replace(/^\*(.+)\*$/, '$1');
      captioned = true;
    } else return null;
  }
  return pics.length ? pics : null;
}

// an empty path is a picture that isn't added yet: the caption still says what it shows. Only Highlights
// loads its pictures lazily: the article's have no sizes until they load, so lazy ones would shift the page
// under "Jump to a section"
const picHtml = (p: Pic, rel: (src: string) => string, cls = '') =>
  p.src
    ? `<figure${cls ? ` class="${cls}"` : ''}><img src="${esc(rel(p.src))}" alt="${esc(p.alt)}"${cls === 'qv-hl-fig' ? ' loading="lazy"' : ''} tabindex="0"><figcaption>${inline(p.caption)}</figcaption></figure>`
    : `<figure${cls ? ` class="${cls}"` : ''}><figcaption>Image coming soon: ${inline(p.caption)}</figcaption></figure>`;

/** A ":::" block's kind, what follows it on its line, and its other lines. */
function directiveOf(block: string): { kind: string; arg: string; rest: string[] } | null {
  const lines = block.split('\n');
  const head = /^:::\s*(\w+)\s*(.*)$/.exec(lines[0].trim());
  return head ? { kind: head[1], arg: head[2].trim(), rest: lines.slice(1).map((l) => l.trim()).filter(Boolean) } : null;
}

/** "Step 1: welcome to name, continued | Free trial 44.57% | Control 54.6%": a group, and each series' name and value as written. */
function barsOf(rest: string[]) {
  const groups = rest
    .filter((l) => l.includes('|'))
    .map((l) => {
      const [name, ...series] = l.split('|').map((s) => s.trim());
      return {
        name,
        series: series.map((s) => {
          const m = /^(.*?)\s+(-?[\d.]+)%$/.exec(s);
          if (!m) throw new Error(`agent-pages: a ::: bars value must end in a percentage: "${s}"`);
          return { label: m[1], value: Number(m[2]), text: `${m[2]}%` };
        }),
      };
    });
  return { groups, caption: rest.find((l) => !l.includes('|')) };
}

/** "Aug | 30-35 | ~30 to 35%": a point's name, its value or range, and its label as written. */
function chartOf(rest: string[]) {
  const points = rest
    .filter((l) => l.includes('|'))
    .map((l) => {
      const [label, v, text] = l.split('|').map((s) => s.trim());
      const [lo, hi = lo] = v.split('-').map(Number);
      return { label, lo, hi, mid: (lo + hi) / 2, text: text ?? `${v}%` };
    });
  return { points, caption: rest.find((l) => !l.includes('|')) };
}

const n1 = (x: number) => Math.round(x * 10) / 10;

/**
 * The chart, drawn twice: wide (time across) for most screens, and tall (time down the page) for a phone,
 * where the wide one's labels would be too small to read. CSS shows one. Dots are single readings, bars are
 * ranges, the line runs through the middle of each, and the highest single reading wears a halo.
 */
function chartSvgs(label: string, points: ReturnType<typeof chartOf>['points']): string {
  const max = Math.ceil(Math.max(...points.map((p) => p.hi)) / 20) * 20;
  const ticks = Array.from({ length: max / 20 + 1 }, (_, i) => i * 20);
  const single = points.filter((p) => p.lo === p.hi);
  const peak = single.reduce((a, b) => (b.hi > a.hi ? b : a), single[0]);
  const aria = `role="img" aria-label="${esc(label)}"`;

  // wide: 0% at the bottom, time left to right
  const W = { x0: 95, x1: 570, top: 50, bottom: 250 };
  const wx = (i: number) => n1(W.x0 + (i * (W.x1 - W.x0)) / Math.max(1, points.length - 1));
  const wy = (v: number) => n1(W.bottom - (v / max) * (W.bottom - W.top));
  const wide = `<svg class="qv-chart-wide" viewBox="0 0 640 300" ${aria}>
      ${ticks.map((t) => `<line class="qv-chart-grid" x1="52" x2="620" y1="${wy(t)}" y2="${wy(t)}"/><text x="44" y="${wy(t) + 4}" text-anchor="end">${t}%</text>`).join('')}
      <polyline class="qv-chart-line" points="${points.map((p, i) => `${wx(i)},${wy(p.mid)}`).join(' ')}"/>
      ${points
        .map((p, i) => {
          const x = wx(i);
          const mark =
            p.lo === p.hi
              ? `${p === peak ? `<circle class="qv-chart-halo" cx="${x}" cy="${wy(p.hi)}" r="13"/>` : ''}<circle class="qv-chart-dot" cx="${x}" cy="${wy(p.hi)}" r="${p === peak ? 7 : 6}"/>`
              : `<rect class="qv-chart-range" x="${x - 7}" y="${wy(p.hi)}" width="14" height="${n1(wy(p.lo) - wy(p.hi))}" rx="${n1(Math.min(7, (wy(p.lo) - wy(p.hi)) / 2))}"/>`;
          // a long name ("Nov 15 to Dec") breaks at the space nearest its middle, so neighbours don't touch
          const spaces = [...p.label.matchAll(/ /g)].map((m) => m.index!);
          const cut = p.label.length > 8 && spaces.length ? spaces.reduce((a, b) => (Math.abs(b - p.label.length / 2) < Math.abs(a - p.label.length / 2) ? b : a)) : -1;
          const name = cut < 0 ? esc(p.label) : `<tspan x="${x}">${esc(p.label.slice(0, cut))}</tspan><tspan x="${x}" dy="15">${esc(p.label.slice(cut + 1))}</tspan>`;
          return `${mark}<text class="qv-chart-v" x="${x}" y="${wy(p.hi) - (p === peak ? 20 : 14)}" text-anchor="middle">${esc(p.text)}</text><text x="${x}" y="274" text-anchor="middle">${name}</text>`;
        })
        .join('')}
    </svg>`;

  // tall: 0% at the left, time top to bottom, each row's name on the left and its value after its mark
  const T = { x0: 118, x1: 290, row: 46, first: 54 };
  const tx = (v: number) => n1(T.x0 + (v / max) * (T.x1 - T.x0));
  const ty = (i: number) => T.first + i * T.row;
  const H = ty(points.length - 1) + 30;
  const tall = `<svg class="qv-chart-tall" viewBox="0 0 360 ${H}" ${aria}>
      ${ticks.map((t) => `<line class="qv-chart-grid" x1="${tx(t)}" x2="${tx(t)}" y1="30" y2="${H - 8}"/><text x="${tx(t)}" y="20" text-anchor="middle">${t}%</text>`).join('')}
      <polyline class="qv-chart-line" points="${points.map((p, i) => `${tx(p.mid)},${ty(i)}`).join(' ')}"/>
      ${points
        .map((p, i) => {
          const y = ty(i);
          const mark =
            p.lo === p.hi
              ? `${p === peak ? `<circle class="qv-chart-halo" cx="${tx(p.hi)}" cy="${y}" r="13"/>` : ''}<circle class="qv-chart-dot" cx="${tx(p.hi)}" cy="${y}" r="${p === peak ? 7 : 6}"/>`
              : `<rect class="qv-chart-range" x="${tx(p.lo)}" y="${y - 7}" width="${n1(tx(p.hi) - tx(p.lo))}" height="14" rx="7"/>`;
          return `<text x="106" y="${y + 4}" text-anchor="end">${esc(p.label)}</text>${mark}<text class="qv-chart-v" x="${tx(p.hi) + (p === peak ? 18 : 13)}" y="${y + 4}">${esc(p.text)}</text>`;
        })
        .join('')}
    </svg>`;
  return wide + tall;
}

/**
 * A block that is a picture (or pictures side by side) or one of the ":::" pieces, as HTML. Null for any other
 * block. The buttons are hidden until src/figures.ts wires them up; without it the text still reads in full.
 */
function figureHtml(block: string, rel: (src: string) => string): string | null {
  const d = directiveOf(block);
  if (!d) {
    const pics = picsOf(block.split('\n'));
    if (!pics) return null;
    return pics.length > 1 ? `<div class="qv-figs">${pics.map((p) => picHtml(p, rel)).join('')}</div>` : picHtml(pics[0], rel);
  }
  const { kind, arg, rest } = d;
  if (kind === 'paths') {
    // the tangle of 32 paths; the button cuts it down to the 13 that remain, with the animation from the overview's card
    // (src/pathcut.ts, run by src/figures.ts). Without scripts it stays the tangle, and the words still say it all.
    const [total, kept] = arg.split(/\s+/).map(Number);
    const [before, after, showAfter, showBefore] = rest;
    const flow = makeFlow(total, kept);
    const lines = flow.map((p) => `<path d="${pathD(p.a)}"/>`).join('');
    const dots = flow.map((p) => `<circle cx="${START_X}" cy="${p.a.y0.toFixed(2)}" r="1.1"/>`).join('');
    return `<div class="qv-paths" data-paths data-num-before="${total}" data-num-after="${kept}" data-before="${esc(before)}" data-after="${esc(after)}" data-show-before="${esc(showBefore)}" data-show-after="${esc(showAfter)}">
      <div class="qv-pt qv-pt-art" data-pt-art data-total="${total}" data-kept="${kept}" data-before="${esc(before)}" data-after="${esc(after)}">
        <svg class="qv-pt-flow" viewBox="0 0 ${FLOW_W} ${FLOW_H}" aria-hidden="true"><g class="qv-pt-lines">${lines}</g><g class="qv-pt-dots">${dots}</g><circle class="qv-pt-end" cx="${END[0]}" cy="${END[1]}" r="6"/><path class="qv-pt-tick" d="M${END[0] - 2.6} ${END[1]}l1.9 2l3.4 -4"/></svg>
        <p class="qv-pt-read" aria-live="polite"><span class="qv-pt-num">${total}</span><span class="qv-pt-unit">${esc(before)}</span></p>
      </div>
      <button class="qv-figbtn" type="button" aria-pressed="false" hidden>${esc(showAfter)}</button>
    </div>`;
  }
  if (kind === 'tall') {
    // a picture taller than the page is wide: it scrolls in its box until you ask to see all of it
    const [expand, collapse] = arg.split('|').map((s) => s.trim());
    const p = picsOf(rest)?.[0];
    if (!p) throw new Error('agent-pages: ::: tall needs a picture under it');
    return `<figure class="qv-tall-fig"><div class="qv-tall" data-tall><img src="${esc(rel(p.src))}" alt="${esc(p.alt)}" tabindex="0"></div><figcaption>${inline(p.caption)} <button class="qv-figbtn qv-tall-btn" type="button" aria-expanded="false" data-expand="${esc(expand)}" data-collapse="${esc(collapse)}" hidden>${esc(expand)}</button></figcaption></figure>`;
  }
  if (kind === 'bars') {
    const { groups, caption } = barsOf(rest);
    return `<figure class="qv-bars" aria-label="${esc(arg)}">
      <div class="qv-bars-card">${groups
        .map(
          (g) => `<div class="qv-bars-group"><p class="qv-bars-name">${inline(g.name)}</p>${g.series
            .map((s, i) => `<div class="qv-bar s${i}"><span class="qv-bar-label">${esc(s.label)}</span><span class="qv-bar-track"><span class="qv-bar-fill" style="width:${s.value}%"></span><span class="qv-bar-v">${esc(s.text)}</span></span></div>`)
            .join('')}</div>`,
        )
        .join('')}</div>
      ${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}
    </figure>`;
  }
  if (kind === 'chart') {
    const { points, caption } = chartOf(rest);
    return `<figure class="qv-chart"><div class="qv-chart-card">${chartSvgs(arg, points)}</div>${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`;
  }
  throw new Error(`agent-pages: unknown block ":::${kind}"`);
}

/** The same pieces as plain Markdown, for the .md files and llms-full.txt: the words as written, no widgets. */
function plainMd(md: string): string {
  return md
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const d = directiveOf(block);
      const pics = (lines: string[]) =>
        (picsOf(lines) ?? []).map((p) => (p.caption === p.alt ? `![${p.alt}](${p.src})` : `![${p.alt}](${p.src})\n\n*${p.caption}*`)).join('\n\n');
      if (!d) return block.startsWith('![') ? pics(block.split('\n')) || block : block;
      if (d.kind === 'paths') {
        const [total, kept] = d.arg.split(/\s+/);
        return `- **${total}** ${d.rest[0]}\n- **${kept}** ${d.rest[1]}`;
      }
      if (d.kind === 'tall') return pics(d.rest);
      if (d.kind === 'bars') {
        const { groups, caption } = barsOf(d.rest);
        const names = groups[0]?.series.map((s) => s.label) ?? [];
        const table = [`| | ${names.join(' | ')} |`, `| --- |${names.map(() => ' --- |').join('')}`, ...groups.map((g) => `| ${g.name} | ${g.series.map((s) => s.text).join(' | ')} |`)].join('\n');
        return caption ? `${table}\n\n${caption}` : table;
      }
      if (d.kind === 'chart') {
        const { points, caption } = chartOf(d.rest);
        const list = points.map((p) => `- ${p.label}: ${p.text}`).join('\n');
        return caption ? `${list}\n\n${caption}` : list;
      }
      return block;
    })
    .join('\n\n');
}

/**
 * The Markdown subset the articles use (see World.article): ## and ### headings,
 * "> " quotes, "- " and "1. " lists, | tables |, ![caption](path) images, **bold**.
 * `rel` turns a content path into a link from the page being written.
 */
export function mdHtml(md: string, rel: (src: string) => string, h2 = 'h2'): { html: string; toc: { id: string; label: string }[] } {
  const h3 = h2 === 'h2' ? 'h3' : 'h4';
  const toc: { id: string; label: string }[] = [];
  const html = md
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split('\n');
      const first = lines[0];
      if (first.startsWith('### ')) return `<${h3}>${inline(first.slice(4))}</${h3}>`;
      if (first.startsWith('## ')) {
        const text = first.slice(3);
        const label = text.replace(/^\d+\.\s*/, '').split(':')[0];
        const id = slugify(label);
        toc.push({ id, label });
        return `<${h2} id="${esc(id)}">${inline(text)}</${h2}>`;
      }
      const fig = figureHtml(block, rel);
      if (fig) return fig;
      if (lines.every((l) => l.startsWith('>'))) return `<blockquote>${inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</blockquote>`;
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
      if (lines.every((l) => /^\d+\.\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`).join('')}</ol>`;
      if (lines.every((l) => l.startsWith('|'))) {
        const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const [head, , ...rows] = lines;
        return `<div class="qv-table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`;
      }
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('\n');
  return { html, toc };
}

/** The first paragraph of the resume: the one-paragraph pitch. */
const pitchOf = (resume: string) => resume.trim().split(/\n{2,}/)[0];
/** The first n sentences of a paragraph (the page's opening line; the full pitch stays in the meta description and the AI files). */
// a sentence can end inside a quote: said "Get started." is one sentence, not a break before the quote mark
// and a point inside a number or an address (1.0, try-pause.com) doesn't end one
const firstSentences = (text: string, n: number) => (text.match(/(?:[^.!?]|[.!?](?=\w))+[.!?]+["'”’)]*(\s|$)/g) ?? [text]).slice(0, n).join('').trim();
const plain = (md: string) => md.replace(/\*\*(.+?)\*\*/g, '$1');

// ---------- structured data ----------

function personLd(c: Content, url: string) {
  const { site, worlds, resume } = c;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    jobTitle: site.title || site.roles[0],
    description: plain(pitchOf(resume)),
    url,
    address: { '@type': 'PostalAddress', addressLocality: 'Houston', addressRegion: 'TX', addressCountry: 'US' },
    sameAs: [site.contact.linkedin].filter(Boolean),
    knowsLanguage: ['English', 'Spanish'],
    knowsAbout: ['Product design', 'Design systems', 'UX strategy', 'User research', 'Usability testing', 'Growth design', 'Onboarding and retention', 'Prototyping', 'AI-assisted development', 'Claude Code', 'Figma', 'PostHog'],
    hasOccupation: { '@type': 'Occupation', name: 'Product Designer' },
    subjectOf: worlds.map((w) => ({ '@type': 'CreativeWork', name: w.title, description: w.tagline, url: `${url}work/${w.slug}/` })),
  };
}

const ldScript = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// ---------- HTML pages ----------
// The same markup and classes as the game's case studies (src/ui/overlays.ts, Quick view),
// styled by the same sheet (src/quickview.css), so the two look alike.

interface PageOpts {
  title: string;
  description: string;
  /** Path back to the site root from this page: "../" or "../../". */
  up: string;
  canonical: string;
  ld: object;
  /** Where the /work script and its stylesheet are served from. */
  assets: Assets;
  /** The front page uses the wide layout. */
  home?: boolean;
  /** The project this page is about, for the nav. */
  current?: string;
  /** A case study behind a password: kept out of search, and ready for the swoosh in from the card (src/lock.ts). */
  locked?: boolean;
  body: string;
}

interface Assets {
  script: string;
  css: string[];
}

// Pause 2.0's type: Source Serif 4 for headings and numbers, Bricolage Grotesque for text, DM Mono for labels
const FONTS =
  'https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600&family=DM+Mono:wght@400;500&display=swap';

// Icons are drawn, never typed: no arrow or emoji characters standing in for them
const svgIcon = (d: string) =>
  `<svg class="qv-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const DOWNLOAD_ICON = '<svg class="qv-key-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.5M4.75 7 8 10.25 11.25 7M3 13.25h10"/></svg>';

const ICON = {
  out: svgIcon('M7 17 17 7M8.5 7H17v8.5'), // opens somewhere else
  left: svgIcon('M19 12H5m6-6-6 6 6 6'),
  right: svgIcon('M5 12h14m-6-6 6 6-6 6'),
  close: svgIcon('M6 6l12 12M18 6 6 18'),
  play: '<svg class="qv-i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11.2-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2z"/></svg>',
};
/** The attributes src/explainer.ts reads to open the video; `href` is where the end screen sends people (none: they're already there). */
const watchAttrs = (w: { slug: string; title: string }, ex: { src: string; seconds: number }, src: string, href: string) =>
  `data-explainer="${esc(src)}" data-slug="${esc(w.slug)}" data-title="${esc(w.title)}" data-href="${esc(href)}" aria-label="Watch the ${ex.seconds}-second explainer: ${esc(w.title)}"`;

/** The "Watch" chip that sits on a card's picture and opens the video. */
const chipOf = (w: { slug: string; title: string }, ex: { src: string; seconds: number }, src: string, href: string, cta = '') =>
  `<button class="qv-watch" type="button" ${watchAttrs(w, ex, src, href)}${cta ? ` data-cta="${esc(cta)}"` : ''}>${ICON.play}<span>Watch</span><span class="qv-watch-time">${clock(ex.seconds)}</span></button>`;
const explainerOf = (slug: string) => (JSON.parse(readFileSync(join(ROOT, 'content/work-index.json'), 'utf8')) as WorkIndex).explainers?.[slug];

/** A world's picture for its card: its own thumb, or the article's first picture. */
const thumbOf = (w: World) => w.thumb || (w.article && /!\[.*\]\((.+)\)/.exec(w.article)?.[1]) || undefined;

/** "Commit and Reflect, Covenant Eyes": the employer never splits across lines, so a long one wraps after the comma. */
const whereOf = (project: string) => {
  const i = project.lastIndexOf(', ');
  return i < 0 ? esc(project) : `${esc(project.slice(0, i + 2))}<span class="qv-nowrap">${esc(project.slice(i + 2))}</span>`;
};
function topBar(c: Content, up: string, current?: string, home = false): string {
  const { site, worlds } = c;
  const k = site.contact;
  // a case study's header is slim and holds one button, Email me; the overview (current === '') keeps Email and Play the game
  const slim = current !== undefined && current !== '' && !!k.email;
  const mailIcon = '<svg class="qv-key-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="12" height="9" rx="1.8"/><path d="m2.6 5 5.4 4 5.4-4"/></svg>';
  const mailData = k.email ? esc([...k.email].reverse().join('')) : '';
  return `<header class="qv-top${slim ? ' qv-top-slim' : ''}">
  <div class="qv-top-in">
    ${current === '' ? '<span class="qv-who"></span>' : `<div class="qv-who">
      <p class="qv-wordmark"><a href="${up}work/">${esc(site.name)}</a></p>
      <p class="qv-roles">${esc(site.title || site.roles[0])}, ${LOCATION}</p>
    </div>`}
    <div class="qv-actions">
      <!-- every page keeps the header quiet, as the overview's always was: no Jump to (the projects are right below), and Resume is a plain link -->
      ${home ? '' : `<details class="qv-toc qv-jump">
        <summary>Jump to</summary>
        <nav aria-label="Projects">
          <a href="${up}work/"${current ? '' : ' aria-current="page"'}>All projects</a>
          ${worlds.map((w) => `<a href="${up}work/${esc(w.slug)}/"${w.slug === current ? ' aria-current="page"' : ''}>${esc(w.title)}</a>`).join('\n          ')}
          ${(c.index.locked ?? []).map((l) => `<a href="${up}work/${esc(l.slug)}/"${l.slug === current ? ' aria-current="page"' : ''}>${esc(l.title)}${LOCK_ICON}</a>`).join('\n          ')}
        </nav>
      </details>`}
      ${k.resume ? `<a class="${home ? 'qv-plain' : 'qv-key'}" href="${up}${esc(k.resume)}" download="Carlos-Velasquez-Resume.pdf"><svg class="qv-key-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.5M4.75 7 8 10.25 11.25 7M3 13.25h10"/></svg>Resume</a>` : ''}
      ${slim ? '' : home && k.email ? `<a class="qv-plain qv-mail" href="#" data-m="${mailData}">${mailIcon}Email</a>` : ''}
      ${slim
        ? `<a class="qv-key qv-mail-key" href="#" data-m="${mailData}">${mailIcon}Email me</a>`
        : `<a class="qv-close" href="${up}"><svg class="qv-play-icon" viewBox="0 0 14 18" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M1 1 13 9 1 17Z"/></svg>Play the game</a>`}
    </div>
  </div>
</header>`;
}

// ---------- Carved headings, as in Pause (Components/CarvedTitle.swift) ----------
// The serif headings look cut into the page: a dark wall inside the top of each letter, a faint lit floor, a lit lip
// below the cut and a soft ridge above it. Pause's values are for a 27 pt title, scaled by k = size / 27; CSS can't put a
// shadow inside text, so these are SVG filters, one per size step and theme (src/quickview.css picks them).
function carveFilter(id: string, k: number, dark: boolean): string {
  const n = (x: number) => +x.toFixed(2);
  const [wall, wallA, floor, floorA, lip, lipA, ridge, ridgeA] = dark
    ? ['#787272', 0.55, '#ffffff', 0.25, '#ffffff', 0.18, '#000000', 0.35]
    : ['#1a0c04', 0.8, '#fff4e2', 0.4, '#ffffff', 1, '#7a5a36', 0.25];
  // SwiftUI's shadow radius is about twice an SVG blur's standard deviation
  return `<filter id="${id}" x="-4%" y="-20%" width="108%" height="140%" color-interpolation-filters="sRGB">
      <feComponentTransfer in="SourceAlpha" result="out"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer>
      <feOffset in="out" dy="${n(2 * k)}"/><feGaussianBlur stdDeviation="${n(0.375 * k)}" result="w0"/>
      <feFlood flood-color="${wall}" flood-opacity="${wallA}"/><feComposite in2="w0" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="wall"/>
      <feOffset in="out" dy="${n(-k)}"/><feGaussianBlur stdDeviation="${n(0.125 * k)}" result="f0"/>
      <feFlood flood-color="${floor}" flood-opacity="${floorA}"/><feComposite in2="f0" operator="in"/><feComposite in2="SourceAlpha" operator="in" result="floor"/>
      <feOffset in="SourceAlpha" dy="${n(k)}" result="l0"/>
      <feFlood flood-color="${lip}" flood-opacity="${lipA}"/><feComposite in2="l0" operator="in" result="lip"/>
      <feOffset in="SourceAlpha" dy="${n(-k)}"/><feGaussianBlur stdDeviation="${n(0.25 * k)}" result="r0"/>
      <feFlood flood-color="${ridge}" flood-opacity="${ridgeA}"/><feComposite in2="r0" operator="in" result="ridge"/>
      <feMerge><feMergeNode in="ridge"/><feMergeNode in="lip"/><feMergeNode in="SourceGraphic"/><feMergeNode in="wall"/><feMergeNode in="floor"/></feMerge>
    </filter>`;
}
/** the hero's claim, the page titles and section headings (42 and 33), and card titles (21) */
const CARVE_STEPS: [string, number][] = [['xl', 72], ['l', 38], ['s', 21]];
const CARVE_FILTERS = `<svg class="qv-carve-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
    ${CARVE_STEPS.map(([name, size]) => `${carveFilter(`carve-${name}`, size / 27, false)}${carveFilter(`carve-${name}-dark`, size / 27, true)}`).join('\n    ')}
  </defs></svg>`;

// ---------- Case studies behind a password (content/work-index.json "locked") ----------
// The sealed copy is the case study's HTML, pictures inside, encrypted with AES-GCM under a key drawn from the
// password (PBKDF2), by scripts/seal.ts. The page holds no secret: src/lock.ts fetches the sealed copy and opens
// it in the browser with the password typed into the card. The password itself is never stored anywhere.

/** the small padlock beside a locked case study's name in menus */
const LOCK_ICON = `<svg class="qv-i qv-lock-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>`;

/**
 * The big padlock: a round combination lock made to look like a thing: a bright blue body lit from the top left (an SVG
 * lighting filter gives it a soft dome and a specular edge, with a fine grain), a chrome bezel, a recessed dial, a metal
 * shackle shaded like a tube. Colors come from --lk-* (src/quickview.css), one set per color scheme.
 * When the password is right its dial turns (right, a full circle left, a quarter right), then the shackle lifts and swings open (src/lock.ts).
 */
const padlock = (id: string) => {
  // the dial's ticks: 24 around its rim, every sixth a longer one
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const long = i % 6 === 0;
    return `<path d="M60 ${long ? 60 : 61}v${long ? 8 : 4.5}" transform="rotate(${i * 15} 60 96)" stroke-width="${long ? 2.2 : 1.4}" stroke-linecap="round"/>`;
  }).join('');
  const stop = (o: number, v: string) => `<stop offset="${o}" style="stop-color:var(${v})"/>`;
  const tube = 'M34 66V42a26 26 0 0 1 52 0v24';
  return `<svg class="qv-padlock" viewBox="0 0 120 150" aria-hidden="true">
  <defs>
    <linearGradient id="lkb-${id}" x1=".2" y1="0" x2=".8" y2="1">${stop(0, '--lk-b1')}${stop(1, '--lk-b2')}</linearGradient>
    <linearGradient id="lkd-${id}" x1="0" y1="0" x2="0" y2="1">${stop(0, '--lk-d1')}${stop(1, '--lk-d2')}</linearGradient>
    <linearGradient id="lkz-${id}" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#9aa6bb"/><stop offset=".62" stop-color="#e9edf4"/><stop offset="1" stop-color="#6f7b91"/></linearGradient>
    <radialGradient id="lkh-${id}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#d3d9e4"/><stop offset="1" stop-color="#8f9bb0"/></radialGradient>
    <filter id="lkf-${id}" x="-6%" y="-6%" width="112%" height="112%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="5.5" result="bl"/>
      <feSpecularLighting in="bl" surfaceScale="7" specularConstant=".85" specularExponent="26" lighting-color="#fff" result="sp"><fePointLight x="26" y="46" z="95"/></feSpecularLighting>
      <feComposite in="sp" in2="SourceAlpha" operator="in" result="sp2"/>
      <feComposite in="SourceGraphic" in2="sp2" operator="arithmetic" k1="0" k2="1" k3=".6" k4="0" result="lit"/>
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="nz"/>
      <feColorMatrix in="nz" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .26 -.07" result="gr"/>
      <feComposite in="gr" in2="SourceAlpha" operator="in" result="gr2"/>
      <feMerge><feMergeNode in="lit"/><feMergeNode in="gr2"/></feMerge>
    </filter>
    <filter id="lki-${id}" x="-10%" y="-10%" width="120%" height="120%">
      <feFlood flood-color="#000" flood-opacity=".6"/>
      <feComposite in2="SourceAlpha" operator="out"/>
      <feGaussianBlur stdDeviation="2.6"/>
      <feOffset dx="0" dy="3"/>
      <feComposite in2="SourceAlpha" operator="in" result="sh"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/></feMerge>
    </filter>
  </defs>
  <g class="lk-shackle">
    <path d="${tube}" fill="none" stroke="var(--lk-sh2)" stroke-width="11.5" stroke-linecap="round"/>
    <path d="${tube}" fill="none" stroke="var(--lk-shm)" stroke-width="9" stroke-linecap="round"/>
    <path d="${tube}" fill="none" stroke="var(--lk-sh1)" stroke-width="5.2" stroke-linecap="round" transform="translate(-1.1 -1.4)"/>
    <path d="${tube}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.7" stroke-linecap="round" transform="translate(-2.5 -2.6)"/>
  </g>
  <g class="lk-body">
    <circle cx="60" cy="96" r="52" fill="url(#lkb-${id})" filter="url(#lkf-${id})"/>
    <circle cx="60" cy="96" r="51.4" fill="none" stroke="var(--lk-rim)" stroke-width="1.2"/>
    <circle cx="60" cy="96" r="52" fill="none" stroke="var(--lk-edge)" stroke-width=".9"/>
    <circle cx="60" cy="96" r="43.6" fill="none" stroke="var(--lk-edge)" stroke-width="5.6" opacity=".55"/>
    <circle cx="60" cy="96" r="42" fill="none" stroke="url(#lkz-${id})" stroke-width="4.2"/>
    <circle cx="60" cy="96" r="39.6" fill="url(#lkd-${id})" filter="url(#lki-${id})"/>
    <g class="lk-dial">
      <g class="lk-ticks" fill="none" stroke="var(--lk-tick)">${ticks}</g>
      <circle cx="60" cy="96" r="15.5" fill="#000" opacity=".28" transform="translate(0 1.8)"/>
      <circle cx="60" cy="96" r="15" fill="url(#lkh-${id})" stroke="var(--lk-edge)" stroke-width=".8"/>
      <circle cx="60" cy="96" r="6.8" fill="var(--lk-d2)" stroke="var(--lk-edge)" stroke-width=".8"/>
      <ellipse cx="55.6" cy="90.2" rx="4.6" ry="2.4" fill="#fff" opacity=".7" transform="rotate(-30 55.6 90.2)"/>
      <path d="M60 80V69.5" stroke="var(--lk-mark)" stroke-width="3.2" stroke-linecap="round"/>
    </g>
    <path d="M55.2 43.4h9.6L60 51z" fill="url(#lkz-${id})" stroke="var(--lk-edge)" stroke-width=".6" stroke-linejoin="round"/>
  </g>
</svg>`;
};

/** The password, right on the card: type, Enter, in. Wrong answers get a line from src/lock.ts. */
function lockForm(l: Locked, up: string, linkedin: string | undefined, id: string, go: string): string {
  return `<form class="qv-lock" data-lock data-slug="${esc(l.slug)}" data-src="${esc(up + l.sealed)}" data-go="${esc(go)}" novalidate>
        <label class="qv-lock-label" for="qv-lock-${id}">Password</label>
        <div class="qv-lock-field">
          <input id="qv-lock-${id}" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Enter the password" aria-describedby="qv-lock-msg-${id}">
          <button class="qv-lock-send" type="submit" aria-label="Unlock">${ICON.right}</button>
        </div>
        <p class="qv-lock-msg" id="qv-lock-msg-${id}" aria-live="polite" data-hint="1">${linkedin ? `No password? <a href="${esc(linkedin)}">Ask me on LinkedIn</a>.` : 'No password? Ask me for one.'}</p>
      </form>
      <a class="qv-lock-read" href="${esc(go)}" hidden>Read the case study${ICON.right}</a>`;
}

/** A locked case study's card on the overview: wide, the padlock where the picture would be. */
function lockedTile(c: Content, l: Locked, up: string): string {
  const chip = '';
  return `<div class="qv-tile qv-tile-wide qv-lock-tile" data-lock-tile="${esc(l.slug)}">
      <div class="qv-card">
        <div class="qv-thumb qv-lock-pic">${padlock(`t-${l.slug}`)}<span class="qv-lock-badge">${LOCK_ICON}Password protected</span>${chip}</div>
        <div class="qv-card-body">
          <h3>${esc(l.title)}</h3>
          <p class="qv-card-line">${esc(l.tagline)}</p>
          ${l.role ? `<p class="qv-card-role">${esc(l.role)}</p>` : ''}
          ${lockForm(l, up, c.site.contact.linkedin, `t-${l.slug}`, `${l.slug}/`)}
        </div>
      </div>
    </div>`;
}

/** A locked case study's own page: the lock until the password opens it, then the case study, put in place by src/lock.ts. */
function lockedPage(c: Content, l: Locked, url: string, assets: Assets): string {
  const up = '../../';
  const next = c.worlds[0];
  const body = `
<main class="qv-inner">
  <article id="qv-${esc(l.slug)}" class="qv-locked">
    <a class="qv-back" href="../">${ICON.left}All projects</a>
    <h2>${esc(l.title)}</h2>
    <p class="qv-tagline">${esc(l.tagline)}</p>
    ${explainerPoster(l, (f) => up + f)}
    <div class="qv-lock-stage">
      <div class="qv-lock-card">
        ${padlock(`p-${l.slug}`)}
        <p class="qv-lock-why">This one's behind a password: the feature hasn't launched yet.</p>
        ${lockForm(l, up, c.site.contact.linkedin, `p-${l.slug}`, '')}
      </div>
    </div>
    <div class="qv-lock-content" hidden></div>
  </article>
  ${next ? `<a class="qv-next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)}${ICON.right}</a>` : ''}
  ${contactHtml(c, up)}
</main>`;
  return page(
    {
      title: `${l.title}: ${l.tagline} · ${c.site.name}`,
      description: l.tagline,
      up,
      canonical: `${url}work/${l.slug}/`,
      ld: { '@context': 'https://schema.org', '@type': 'CreativeWork', name: l.title, headline: l.tagline, url: `${url}work/${l.slug}/`, author: { '@type': 'Person', name: c.site.name, url: `${url}work/` } },
      assets,
      current: l.slug,
      locked: true,
      body,
    },
    c,
  );
}

function contactHtml(c: Content, up: string): string {
  const k = c.site.contact;
  return `<section class="qv-contact">
  <h2>Say hi</h2>
  <p>Thanks for reading. Email is the fastest way to reach me.</p>
  <p class="qv-contact-links">
    ${k.email ? `<a class="qv-cta" href="#" data-m="${esc([...k.email].reverse().join(''))}">Email me</a>` : ''}
    ${k.linkedin ? `<a href="${esc(k.linkedin)}">LinkedIn${ICON.out}</a>` : ''}
    ${k.resume ? `<a class="qv-plain" href="${up}${esc(k.resume)}" download="Carlos-Velasquez-Resume.pdf">${DOWNLOAD_ICON}Resume (PDF)</a>` : ''}
  </p>
</section>`;
}

/** The picture a shared /work link shows (public/share-work.jpg, 1200x630): the name, the claim, the results and three case studies. Absolute, from the page's own address. The game's own page has its own (public/share.jpg). */
const SHARE_ALT = 'Carlos Velasquez, Lead Product Designer. I design behavior change products people stick with. At Covenant Eyes, the Lessons widget lifted retention by 32% and Commit and Reflect lifted adoption by 26%.';
const shareImage = (canonical: string) => `${canonical.slice(0, Math.max(0, canonical.indexOf('/work/')) + 1) || canonical}share-work.jpg?v=2`;

function page(o: PageOpts, c: Content): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${esc(o.canonical)}">${o.locked ? `
<meta name="robots" content="noindex">
<!-- arriving from the card with the password already right: the lock stays out of sight while the case study opens (src/lock.ts) -->
<script>try{if(sessionStorage.getItem('qv-lock-swoosh'))document.documentElement.classList.add('qv-swooshing')}catch(e){}</script>
<style>.qv-swooshing .qv-lock-stage{visibility:hidden}</style>` : ''}
<link rel="alternate" type="text/plain" title="Portfolio for AI assistants" href="${o.up}llms.txt">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:type" content="profile">
<meta property="og:url" content="${esc(o.canonical)}">
<meta property="og:site_name" content="Carlos Velasquez">
<meta property="og:image" content="${esc(shareImage(o.canonical))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SHARE_ALT)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${esc(shareImage(o.canonical))}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${o.assets.css.map((h) => `<link rel="stylesheet" href="${esc(h)}">`).join('\n')}
${ldScript(o.ld)}
</head>
<body class="qv-page${o.home ? ' home' : ''}">
${CARVE_FILTERS}
${topBar(c, o.up, o.home ? '' : o.current, true)}
${o.body}
<script type="module" src="${esc(o.assets.script)}"></script>
</body>
</html>
`;
}

// ---------- /work index: status tags and index rows ----------
// A tag only where a project's own copy makes its state clear (sources in the Stage 2 summary); no tag otherwise.
type Status = 'Live' | 'Building' | 'Concept';
const STATUS: Record<string, Status> = { pause: 'Live', 'pause-christmas': 'Live', 'rhino-home-services': 'Live', capy: 'Live', ramblr: 'Live' };
const STATUS_MORE: Record<string, Status> = { 'Fitbod AI trainer prototype': 'Concept' };
const statusTag = (s?: Status) => (s ? `<span class="qv-status">${s}</span>` : '');
/** A name with its status tag beside it. The tag sits outside the heading so the heading's carved look stays on the name. */
const nameRow = (name: string, s?: Status) => `<div class="qv-namerow"><h3>${name}</h3>${statusTag(s)}</div>`;
/** The year or years in a timeline: "Q2 – Q4 2024" is 2024, "2025–2026" is 2025 to 2026. */
const yearOf = (t: string) => {
  const y = t.match(/\d{4}/g);
  return y ? (y[0] === y[y.length - 1] ? y[0] : `${y[0]} to ${y[y.length - 1]}`) : '';
};

const metaLine = (w: World) => `${esc(w.platform)}. ${esc(w.timeline)}`;

function overviewPage(c: Content, url: string, assets: Assets): string {
  const { site, worlds, index } = c;
  const up = '../';
  const rel = (src: string) => up + src;
  // a clip in a case study's thumbnail: poster first; src/work.ts loads and plays it once it's near the screen (never for reduced motion)
  // each file's URL carries its size and date, so a re-cut clip never plays from a stale cache
  const v = (src: string) => {
    try {
      const st = statSync(join(ROOT, 'public', src));
      return `${rel(src)}?v=${(st.size + st.mtimeMs).toString(36).slice(-8)}`;
    } catch {
      return rel(src);
    }
  };
  // a clip with a light version plays the one that matches the page's theme (src/work.ts picks)
  const lightAttr = (m: { light?: { video: string } }, ext: string) => (m.light ? ` data-src-light="${esc(v(m.light.video + ext))}"` : '');
  const clip = (m: WorkIndex['clips'][string]) => `<video class="qv-clip" data-clip muted loop playsinline preload="none" poster="${esc(v(m.poster!))}"${m.light ? ` data-poster-light="${esc(v(m.light.poster))}"` : ''} aria-hidden="true">
          <source data-src="${esc(v(m.video! + '.webm'))}"${lightAttr(m, '.webm')} type="video/webm">
          <source data-src="${esc(v(m.video! + '.mp4'))}"${lightAttr(m, '.mp4')} type="video/mp4">
        </video><span class="qv-visually-hidden">${esc(m.caption)}</span>`;
  // a portrait phone recording plays inside an iPhone (a mockup frame laid over it), on a soft blur of its own colors
  // the sign-up case study's thumbnail: the dots of its hero, cut down one by one (src/work.ts runs it; without that it rests on the result)
  const pathsThumb = (m: NonNullable<WorkIndex['clips'][string]['paths']>, caption: string) => {
    // at rest (and without the animation): the tidy flow, only the paths that remain
    const stay = makeFlow(m.total, m.kept).filter((p) => p.keep);
    const lines = stay.map((p) => `<path d="${pathD(shapeAt(p, 1))}"/>`).join('');
    const dots = stay.map((p) => `<circle cx="${START_X}" cy="${shapeAt(p, 1).y0.toFixed(2)}" r="1.1"/>`).join('');
    return `<div class="qv-pt" data-pt data-total="${m.total}" data-kept="${m.kept}">
          <p class="qv-pt-title">${esc(m.title)}</p>
          <svg class="qv-pt-flow" viewBox="0 0 ${FLOW_W} ${FLOW_H}" aria-hidden="true"><g class="qv-pt-lines">${lines}</g><g class="qv-pt-dots">${dots}</g><circle class="qv-pt-end" cx="${END[0]}" cy="${END[1]}" r="6"/><path class="qv-pt-tick" d="M${END[0] - 2.6} ${END[1]}l1.9 2l3.4 -4"/></svg>
          <p class="qv-pt-read" aria-hidden="true"><span class="qv-pt-num">${m.kept}</span><span class="qv-pt-unit">${esc(m.unit)}</span><span class="qv-pt-cut">${esc(m.cut)}</span></p>
        </div><span class="qv-visually-hidden">${esc(caption)}</span>`;
  };
  const framed = (m: WorkIndex['clips'][string]) =>
    m.paths
      ? pathsThumb(m.paths, m.caption)
      : m.frame === 'iphone'
      ? `<div class="qv-phone-stage" style="--stage: url('${esc(v(m.poster!))}')"><div class="qv-phone">${clip(m)}<img class="qv-phone-frame" src="${esc(v('content/work-index/iphone-frame.png'))}" alt=""></div></div>`
      : clip(m);
  const moved = index.moved ?? [];
  // the moved case studies, first in the smaller projects' row: their picture, their line, a link to the case study
  const after = index.movedAfter ?? {};
  const byRef = (slug: string) => worlds.find((w) => w.slug === slug);
  // Other projects: every project without a scene of its own, by its name in "handFaces"
  const followers = (title: string) => Object.keys(after).filter((slug) => after[slug] === title);
  const rest = [...moved.filter((slug) => !after[slug]), ...index.more.filter((m) => !m.hidden).flatMap((m) => [m.title, ...followers(m.title)])];
  // the case studies: the featured ones lead, wide; the rest keep the grid, the ones with a clip first
  const clipOrder = (w: World) => Object.keys(index.clips).indexOf(w.slug);
  const featured = index.featured.map((slug) => worlds.find((w) => w.slug === slug)).filter((w): w is World => !!w);
  const sideWide = (index.sideFeatured ?? []).map((slug) => worlds.find((w) => w.slug === slug)).filter((w): w is World => !!w);
  const others = worlds.filter((w) => !index.featured.includes(w.slug) && !moved.includes(w.slug) && !sideWide.includes(w));
  const restWork = [...others.filter((w) => index.clips[w.slug]).sort((a, b) => clipOrder(a) - clipOrder(b)), ...others.filter((w) => !index.clips[w.slug])];
  const tile = (w: World, wide: boolean, meta = '') => {
    const thumb = thumbOf(w);
    // with a facts line (meta), the role and the first result are in it, so they aren't said twice
    const rest = meta ? w.outcomes.slice(1) : w.outcomes;
    const outcomes = rest.length ? `<ul class="qv-card-outcomes">${rest.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : '';
    const text = `${nameRow(esc(w.cardTitle ?? w.title).replace(/sign-up/g, '<span class="qv-nowrap">sign-up</span>'), STATUS[w.slug])}
        <p class="qv-card-line">${esc(w.cardLine ?? w.tagline)}</p>
        ${meta ? '' : `<p class="qv-card-role">${esc(w.role)}</p>`}`;
    // a case study with an explainer: a "Watch" chip on its picture opens the video (src/explainer.ts); the rest of the card
    // is still one link to the case study, laid over the card so the chip, a button, can sit above it
    const ex = index.explainers?.[w.slug];
    const chip = ex ? chipOf(w, ex, rel(ex.src), `${w.slug}/`) : '';
    const pic = `<div class="qv-thumb${index.clips[w.slug]?.frame ? ' qv-thumb-phone' : ''}${index.clips[w.slug]?.paths ? ' qv-thumb-paths' : ''}">${index.clips[w.slug] ? framed(index.clips[w.slug]) : thumb ? `<img src="${esc(rel(thumb))}" alt="${esc(w.title)}">` : ''}${chip}</div>`;
    const open = ex ? `<div class="qv-card qv-card-split"><a class="qv-card-hit" href="${esc(w.slug)}/" aria-label="${esc(w.cardTitle ?? w.title)}: read the case study"></a>` : `<a class="qv-card" href="${esc(w.slug)}/">`;
    const shut = ex ? '</div>' : '</a>';
    // wide: the picture beside the words, outcomes under them, all one link; narrow: picture on top, outcomes below the link
    return wide
      ? `<div class="qv-tile qv-tile-wide">
      ${open}
        ${pic}
        <div class="qv-card-body">${text}${meta}${outcomes}</div>
      ${shut}
    </div>`
      : `<div class="qv-tile">
      ${open}
        ${pic}
        ${text}
      ${shut}
      ${outcomes}
    </div>`;
  };
  // the employer case studies: each arrives on its own, a full viewport, picture and words, with its facts in one line
  // (year, role, platform and one result, each read from the case study's own fields; a status only where the copy gives one)
  const meta = (w: World) => {
    const proof = w.outcomes[0];
    const f = (k: string, v: string) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
    return `<dl class="qv-meta">${f('Year', esc(yearOf(w.timeline)))}${f('Role', esc(w.role))}${f('Platform', esc(w.platform))}${f('Result', proof ? inline(proof) : '')}</dl>`;
  };
  // ---- the hand of cards and its scenes (src/hand.ts). Each big project is a scene: with motion on, they share one pinned
  // stage and the scroll deals them; without it (or without scripts) they are the same wide cards, one under the other
  const go = `<p class="qv-scene-go" aria-hidden="true">Read the case study${ICON.right}</p>`;
  const frost = JSON.parse(readFileSync(join(ROOT, 'content/hand-frost.json'), 'utf8')) as Record<string, string>;
  const scene = (slug: string, group: string, html: string) => `<div class="qv-entry qv-scene" data-scene="${esc(slug)}"${frost[slug] ? ` style="--frost:url('${frost[slug]}')"` : ''}>
      ${html.replace('<div class="qv-card-body">', `<div class="qv-card-body"><p class="qv-scene-group" aria-hidden="true">${esc(group)}</p>`)}
    </div>`;
  const project = (w: World, group: string, facts = '') => scene(w.slug, group, tile(w, true, facts).replace(/<\/div>\s*(<\/a>|<\/div>)\s*<\/div>$/, (m) => go + m));
  const side = [...sideWide, ...restWork];
  const locked = index.locked ?? [];
  // the cards themselves: a picture on the front, and what it is on the back
  interface Held { key: string; title: string; line: string; href: string; label: string; status?: Status; out: boolean; face: string }
  const face = (key: string) => {
    const src = index.handFaces[key];
    if (!src) throw new Error(`work-index.json "handFaces": no picture for "${key}"`);
    const clip = index.handClips?.[key];
    if (clip) return `<video muted loop playsinline disablepictureinpicture preload="none" poster="${esc(v(src))}" aria-hidden="true"><source src="${esc(v(`${clip}.webm`))}" type="video/webm"><source src="${esc(v(`${clip}.mp4`))}" type="video/mp4"></video>`;
    return `<img draggable="false" src="${esc(v(src))}" alt="">`;
  };
  const holdOf = (key: string): Held => {
    const w = byRef(key);
    if (w) return { key, title: w.cardTitle ?? w.title, line: w.cardLine ?? w.tagline, href: `${w.slug}/`, label: 'Read the case study', status: STATUS[w.slug], out: false, face: face(key) };
    const l = locked.find((x) => x.slug === key);
    if (l) return { key, title: l.title, line: l.tagline, href: `${l.slug}/`, label: 'Open with a password', out: false, face: `${face(key)}<div class="qv-lock-pic">${padlock(`h-${l.slug}`)}</div>` };
    const m = index.more.find((x) => x.title === key);
    if (!m?.href) throw new Error(`work-index.json "hand": no project called "${key}"`);
    return { key, title: m.title, line: m.line, href: m.href, label: m.linkLabel ?? 'See it on Contra', status: STATUS_MORE[m.title], out: true, face: face(key) };
  };
  const frostOf = (key: string) => (frost[key] ? ` style="--frost:url('${frost[key]}')"` : '');
  const card = (h: Held) => `<li class="qv-hcard" data-key="${esc(h.key)}"${frostOf(h.key)}><a href="${esc(h.href)}" draggable="false" aria-label="${esc(`${h.title}. ${h.line} ${h.label}`)}"><span class="qv-hturn">
        <span class="qv-hface qv-hfront">${h.face}<span class="qv-hname">${esc(index.handNames?.[h.key] ?? h.title)}</span></span>
        <span class="qv-hface qv-hback"><span class="qv-hback-t">${esc(h.title)}</span><span class="qv-hback-l">${esc(h.line)}</span><span class="qv-hback-go">${esc(h.label)}${h.out ? ICON.out : ICON.right}</span></span>
      </span></a></li>`;
  const more = `<section class="qv-more" aria-labelledby="qv-more-label">
    <div class="qv-more-head">
      <h2 id="qv-more-label">${esc(index.moreLabel)}</h2>
    </div>
    <!-- the cards without a scene, the same cards as in the hand (src/deck.ts) -->
    <ul class="qv-deck">
      ${rest.map(holdOf).map(card).join('\n      ')}
    </ul>
  </section>`;
  const body = `
<main class="qv-inner qv-home">
  <!-- with motion welcome, the page starts as the pinned stage from the first paint (src/hand.ts) -->
  <script>if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('qv-live')</script>
  <div class="qv-show" style="--scenes:${featured.length + locked.length + side.length}">
  <div class="qv-stage">
  <!-- his name and what he does, over the cards. Questions go to the companion in the corner (src/buddy.ts, src/ask.ts; answers
       from supabase/functions/ask). The grid lens follows the pointer over it (src/trail.ts), and hovering (or tapping) the
       name bubbles up his photo (src/work.ts) -->
  <section class="qv-ask-card qv-hero" data-ask data-photo="${esc(rel('content/about/carlos-bubble.jpg'))}">
    <div class="qv-hero-who">
      <h1><span class="qv-name" tabindex="0" data-photo="${esc(rel('content/about/carlos-bubble.jpg'))}">${esc(site.name)}</span></h1>
      <p class="qv-hero-role">${esc(site.title || site.roles[0])}</p>
    </div>
    <p class="qv-hero-claim">${esc(index.hero.claim)}</p>
    <!-- the results: each number with what it measures and where it came from -->
    <ul class="qv-metrics" style="--n:${index.metrics.length}">${index.metrics.map((m) => `<li><a href="${esc(m.slug)}/" aria-label="${esc(`${m.value}${m.unit ? ` ${m.unit}` : ''} ${m.label}, ${m.project}: read the case study`)}"><span class="qv-metric-num"><b>${esc(m.value)}</b>${m.unit ? `<em>${esc(m.unit)}</em>` : ''}</span><span class="qv-metric-label">${esc(m.label)}</span><span class="qv-metric-where">${whereOf(m.project)}</span></a></li>`).join('')}</ul>
    <!-- the other way in: a nudge to scroll down to the work -->
    <a class="qv-scroll-cue" href="#qv-work-label">See the work<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
  </section>
  <!-- the cards, dealt under the hero -->
  <ul class="qv-hand" aria-label="Every project, as a card">
      ${index.hand.map(holdOf).map(card).join('\n      ')}
  </ul>
  <!-- who he is, under the arch of the open hand -->
  <section class="qv-pitch" id="qv-read">
    <div class="qv-story">${index.hero.story.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
  </section>
  <section class="qv-work" aria-labelledby="qv-work-label">
    <h2 id="qv-work-label">${esc(index.featuredLabel)}</h2>
    ${featured.map((w) => project(w, index.featuredLabel, meta(w))).join('\n    ')}
    ${locked.map((l) => scene(l.slug, index.featuredLabel, lockedTile(c, l, up))).join('\n    ')}
  </section>
  <!-- side projects: below the day job -->
  <section class="qv-rest" aria-labelledby="qv-rest-label">
    <h2 id="qv-rest-label">${esc(index.sideLabel)}</h2>
    ${side.map((w) => project(w, index.sideLabel)).join('\n    ')}
  </section>
  <nav class="qv-ticks" aria-label="Projects">${[...featured, ...locked, ...side].map((w) => `<button type="button" aria-label="${esc(('cardTitle' in w && w.cardTitle) || w.title)}"></button>`).join('')}</nav>
  </div>
  </div>
  ${more}
  ${contactHtml(c, up)}
</main>`;
  return page(
    {
      title: `${site.name} · ${site.title || site.roles[0]} · Portfolio`,
      description: `${index.hero.claim} ${index.hero.story[1]}`,
      up,
      canonical: `${url}work/`,
      ld: personLd(c, url),
      assets,
      home: true,
      body,
    },
    c,
  );
}

// ---------- A case study's three views: In depth (the article), Highlights, Listen ----------

/** "6:31" */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/**
 * The article boiled down for skimming: the outcomes as big lines, then each section as a headline,
 * its first sentence, and its pictures with their captions. Deep dives stay in the In depth view.
 */
export function highlightsHtml(w: World, rel: (src: string) => string): string {
  if (!w.article) return '';
  interface Part {
    title?: string;
    lede?: string;
    points: string[];
    /** its pictures and charts, as HTML */
    images: string[];
  }
  const figure = (p: Pic) => picHtml(p, rel, 'qv-hl-fig');
  const parts: Part[] = [{ points: [], images: [] }];
  for (const block of w.article.trim().split(/\n{2,}/)) {
    const lines = block.split('\n');
    const first = lines[0];
    const part = parts[parts.length - 1];
    if (first.startsWith('## ')) {
      parts.push({ title: first.slice(3).replace(/^\d+\.\s*/, ''), points: [], images: [] });
      continue;
    }
    const d = directiveOf(block);
    // pictures one under another, each with its caption; a tall one shown whole; the charts and the dots as they are
    if (d?.kind === 'tall') part.images.push(...(picsOf(d.rest) ?? []).filter((p) => p.src).map(figure));
    else if (d) part.images.push(figureHtml(block, rel)!);
    else if (picsOf(lines)) part.images.push(...picsOf(lines)!.filter((p) => p.src).map(figure));
    else if (first.startsWith('### ')) continue; // a sub-heading: the lede comes from the paragraph under it
    else if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
      // a list of lessons: just their bold leads, or the whole lines when none of them has one
      if (part.lede === undefined && !part.points.length) {
        const leads = lines.map((l) => /\*\*(.+?)\*\*/.exec(l)?.[1]).filter((l): l is string => !!l);
        part.points.push(...(leads.length ? leads : lines.map((l) => l.replace(/^\s*[-•]\s+/, ''))));
      }
    } else if (part.lede === undefined && !first.startsWith('|') && !first.startsWith('>') && !/^\*\*[^*]+:\*\*/.test(first)) {
      part.lede = firstSentences(lines.join(' '), 1);
    }
  }
  const [intro, ...sections] = parts;
  const shown = sections.filter((p) => p.title && !/^deep dives?$/i.test(p.title));
  // what he learned: the case study's own lessons say it best, so they stand in for the section's first line
  for (const p of shown)
    if (/learn/i.test(p.title!) && w.lessons?.length) {
      p.lede = undefined;
      p.points = w.lessons;
    }
  return `<div class="qv-hl">
    ${w.outcomes.length ? `<ul class="qv-hl-outcomes">${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : ''}
    ${intro.images.join('\n')}
    ${shown
      .map(
        (p, i) => `<section class="qv-hl-part">
      <p class="qv-hl-num">${String(i + 1).padStart(2, '0')}</p>
      <h3>${inline(p.title!)}</h3>
      ${p.lede ? `<p class="qv-hl-lede">${inline(p.lede)}</p>` : ''}
      ${p.points.length ? `<ul class="qv-hl-points">${p.points.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>` : ''}
      ${p.images.join('\n')}
    </section>`,
      )
      .join('\n')}
  </div>`;
}

/** The interview about this project, with a player of its own (src/views.ts wires it up). */
export function listenHtml(w: World, rel: (src: string) => string): string {
  const e = w.episode!;
  return `<div class="qv-listen">
    <div class="qv-player" data-episode="${e.number}">
      <div class="qv-player-main">
        <p class="qv-player-kicker">Episode ${e.number}, ${clock(e.seconds)}</p>
        <h3 class="qv-player-title">${esc(w.title)}: the interview</h3>
        <p class="qv-player-sub">A conversation about my role on the project: what I did, the calls I made, and what I learned.</p>
        <div class="qv-player-controls">
          <button class="qv-player-skip" type="button" data-skip="-15" aria-label="Back 15 seconds">−15</button>
          <button class="qv-player-play" type="button" aria-label="Play episode"><svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg></button>
          <button class="qv-player-skip" type="button" data-skip="15" aria-label="Forward 15 seconds">+15</button>
          <button class="qv-player-rate" type="button" aria-label="Playback speed">1×</button>
        </div>
        <input class="qv-player-seek" type="range" min="0" max="${e.seconds}" step="1" value="0" aria-label="Position in the episode">
        <p class="qv-player-time"><span class="qv-player-at">0:00</span><span>${clock(e.seconds)}</span></p>
      </div>
      <audio preload="none" src="${esc(rel(e.src))}"></audio>
    </div>
  </div>`;
}

/** One option in a case study's three-way switch: an icon, with its name shown on hover (src/views.ts).
 *  The icon is one stroked path drawn three times: muted underneath, then the blue the selected
 *  tab wears and the brighter end of the thread, which src/views.ts trims to wind the blue
 *  out of one icon and into the next, as Pause's tab bar does. */
function viewTab(view: string, label: string, on: boolean, d: string) {
  return `<button type="button" role="tab" id="qv-tab-${view}" aria-controls="qv-view-${view}" aria-selected="${on}"${on ? '' : ' tabindex="-1"'} data-view="${view}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="qv-ic" d="${d}"/><path class="qv-ic-on" pathLength="1" d="${d}"/><path class="qv-ic-rope" pathLength="1" d="${d}"/></svg><span class="qv-views-label">${label}</span></button>`;
}

/**
 * The bar over a case study: the sections menu on the left; on the right, the switch between In depth, Highlights
 * and Listen (src/views.ts), when there's more than one way in. Also written into the sealed copy of a locked one.
 */
export function viewbarHtml(title: string, toc: { id: string; label: string }[], highlights: boolean, listen: boolean): string {
  return `<div class="qv-viewbar">
      ${toc.length ? `<details class="qv-toc"><summary>Jump to a section</summary><nav aria-label="${esc(title)} sections">${toc.map((t) => `<a href="#${esc(t.id)}">${esc(t.label)}</a>`).join('')}</nav></details>` : ''}
      ${
        highlights
          ? `<div class="qv-views" role="tablist" aria-label="How to take in this case study" hidden>
        ${viewTab('depth', 'In depth', true, 'M6 4h8.25l4.15 4.25V20H6zM9.4 11.25h5.25M9.4 15h5.25')}
        ${viewTab('highlights', 'Highlights', false, 'M7 4h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM7.5 20h9')}
        ${listen ? viewTab('listen', 'Listen', false, 'M4.5 14.25V12a7.5 7.5 0 0 1 15 0v2.25M4.5 14.25h2.6v6H5.6a1.1 1.1 0 0 1-1.1-1.1zM19.5 14.25h-2.6v6h1.5a1.1 1.1 0 0 0 1.1-1.1z') : ''}
      </div>
      <div class="qv-views-hint" hidden><p><b>Short on time?</b> Switch views.</p><button type="button" aria-label="Dismiss">×</button></div>`
          : ''
      }
    </div>`;
}

/** The explainer's poster at the top of a case study: a 16:9 picture, in the page's theme, that opens the video. */
function explainerPoster(w: { slug: string; title: string }, rel: (s: string) => string): string {
  const ex = explainerOf(w.slug);
  if (!ex) return '';
  const src = rel(ex.src);
  return `<button class="qv-explainer" type="button" ${watchAttrs(w, ex, src, '')}>
      <picture><source media="(prefers-color-scheme: dark)" srcset="${esc(src)}-dark.jpg"><img src="${esc(src)}-light.jpg" alt="" width="1280" height="720" loading="lazy"></picture>
      <span class="qv-explainer-play">${ICON.play}</span>
      <span class="qv-explainer-label">Watch the short version<span class="qv-watch-time">${clock(ex.seconds)}</span></span>
    </button>`;
}

function projectPage(c: Content, w: World, url: string, assets: Assets): string {
  const { site, worlds } = c;
  const up = '../../';
  const rel = (src: string) => up + src;
  let art = w.article ? mdHtml(w.article, rel, 'h3') : null;
  // the case study template (scripts/case-study-template.ts), on the pages that have been moved over to it
  const tpl = art && TEMPLATES[w.slug] ? applyTemplate(w, TEMPLATES[w.slug], art, { esc, inline }) : null;
  if (tpl) art = { html: tpl.html, toc: tpl.toc };
  const hl = highlightsHtml(w, rel);
  const next = worlds[(worlds.indexOf(w) + 1) % worlds.length];
  const links = w.links.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}${ICON.out}</a>`).join(' ');
  const list = (xs: string[]) => `<ul>${xs.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>`;
  const body = `
<main class="qv-inner">
  <article id="qv-${esc(w.slug)}">
    <a class="qv-back" href="../">${ICON.left}All projects</a>
    <h2>${esc(w.title)}</h2>
    <p class="qv-tagline">${esc(w.tagline)}</p>
    <p class="qv-meta">${metaLine(w)}</p>
    ${tpl ? tpl.spec : `<p class="qv-role"><b>Role:</b> ${esc(w.role)}${w.products ? `<br><b>Products:</b> ${esc(w.products)}` : ''}</p>`}
    ${explainerPoster(w, rel)}
    <!-- the sections menu on the left; on the right, three ways to take in the case study (src/views.ts) -->
    ${viewbarHtml(w.title, art?.toc ?? [], !!hl, !!w.episode)}
    <div class="qv-view" id="qv-view-depth" role="tabpanel" aria-labelledby="qv-tab-depth">
      ${tpl ? tpl.sidenav : ''}
      <section class="qv-summary">
        <h3>At a glance</h3>
        <p>${inline(w.summary)}</p>
        ${w.outcomes.length ? `<h4>Outcomes</h4>${list(w.outcomes)}` : ''}
      </section>
      <div class="qv-article">
        ${art ? art.html : w.beats.map((b) => (b.type === 'copy' ? `<h3>${esc(b.headline)}</h3>${mdHtml(b.body, rel, 'h3').html}` : '')).join('\n')}
      </div>
      ${w.lessons?.length || links ? `<section class="qv-summary">${w.lessons?.length ? `<h3>Lessons</h3>${list(w.lessons)}` : ''}${links ? `<p>${links}</p>` : ''}</section>` : ''}
    </div>
    ${hl ? `<div class="qv-view" id="qv-view-highlights" role="tabpanel" aria-labelledby="qv-tab-highlights" hidden>${hl}</div>` : ''}
    ${hl && w.episode ? `<div class="qv-view" id="qv-view-listen" role="tabpanel" aria-labelledby="qv-tab-listen" hidden>${listenHtml(w, rel)}</div>` : ''}
  </article>
  ${tpl ? '<div class="qv-progress" aria-hidden="true"><i></i></div>' : ''}
  ${tpl ? tpl.now(next && next !== w ? next : undefined, ICON.right) : next && next !== w ? `<a class="qv-next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)}${ICON.right}</a>` : ''}
  ${contactHtml(c, up)}
</main>`;
  return page(
    {
      title: `${w.title}: ${w.tagline} · ${site.name}`,
      description: `${w.tagline} ${w.summary}`.slice(0, 300),
      up,
      canonical: `${url}work/${w.slug}/`,
      ld: {
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: w.title,
        headline: w.tagline,
        abstract: w.summary,
        image: thumbOf(w) ? url + thumbOf(w) : undefined,
        url: `${url}work/${w.slug}/`,
        author: { '@type': 'Person', name: site.name, url: `${url}work/` },
      },
      assets,
      current: w.slug,
      body,
    },
    c,
  );
}

// ---------- Markdown and text files ----------

/** Content paths in an article, made absolute so the Markdown works wherever it is read. */
const absImages = (md: string, url: string) => md.replace(/!\[(.*)\]\((content\/[^)]+)\)/g, `![$1](${url}$2)`);

function projectMd(c: Content, w: World, url: string): string {
  const parts = [
    `# ${w.title}`,
    `> ${w.tagline}`,
    [
      `- **Designer:** ${c.site.name}`,
      `- **Role:** ${w.role}`,
      ...(w.products ? [`- **Products:** ${w.products}`] : []),
      `- **Timeline:** ${w.timeline}`,
      `- **Platform:** ${w.platform}`,
      ...w.links.map((l) => `- **Link:** [${l.label}](${l.url})`),
      `- **Web page:** ${url}work/${w.slug}/`,
    ].join('\n'),
    `## Summary\n\n${w.summary}`,
  ];
  if (w.outcomes.length) parts.push(`## Outcomes\n\n${w.outcomes.map((o) => `- ${o}`).join('\n')}`);
  if (w.lessons?.length) parts.push(`## Lessons\n\n${w.lessons.map((o) => `- ${o}`).join('\n')}`);
  if (w.article) parts.push(`## Full case study\n\n${absImages(plainMd(w.article), url).replace(/^(#{2,3}) /gm, '#$1 ')}`);
  return parts.join('\n\n') + '\n';
}

function resumeMd(c: Content, url: string): string {
  const k = c.site.contact;
  return [
    `# ${c.site.name}`,
    `${c.site.title || c.site.roles[0]} · ${LOCATION}`,
    [k.linkedin && `- LinkedIn: ${k.linkedin}`, `- Portfolio: ${url}work/`, k.resume && `- Resume (PDF): ${url}${k.resume}`].filter(Boolean).join('\n'),
    c.resume.trim(),
  ].join('\n\n') + '\n';
}

function llmsTxt(c: Content, url: string): string {
  const { site, worlds, resume } = c;
  return `# ${site.name}

> ${plain(pitchOf(resume))}

${site.name} is a ${site.title || site.roles[0]} based in ${LOCATION}, open to product design roles. ${site.contact.linkedin ? `Contact: LinkedIn, ${site.contact.linkedin}.` : ''}

The home page (${url}) is a playable, game-style portfolio drawn with JavaScript. Everything in it is also available as plain text through the links below; the Markdown files are the quickest to read.

## Profile

- [Resume](${url}resume.md): experience, results, skills, education and certifications
- [Portfolio overview](${url}work/): summary of every project with outcomes (HTML)

${c.index.hero.claim}

## Case studies

${worlds.map((w) => `- [${w.title}](${url}work/${w.slug}.md): ${w.tagline} Role: ${w.role}. ${w.timeline}.`).join('\n')}

## More projects

${c.index.more.filter((m) => !m.hidden).map((m) => `- ${m.href ? `[${m.title}](${m.href})` : m.title}: ${m.line}`).join('\n')}

## Optional

- [Everything in one file](${url}llms-full.txt): the resume and every case study in full
- [Interactive portfolio](${url}): the game version
`;
}

function llmsFull(c: Content, url: string): string {
  return [resumeMd(c, url), ...c.worlds.map((w) => projectMd(c, w, url).replace(/^# /, '# Case study: '))].join('\n\n---\n\n');
}

function files(c: Content, url: string, assets: Assets): Map<string, string> {
  const out = new Map<string, string>();
  out.set('work/index.html', overviewPage(c, url, assets));
  for (const w of c.worlds) {
    out.set(`work/${w.slug}/index.html`, projectPage(c, w, url, assets));
    out.set(`work/${w.slug}.md`, projectMd(c, w, url));
  }
  // the locked ones get a page and nothing else: no Markdown, and they stay out of llms.txt and the sitemap
  for (const l of c.index.locked ?? []) out.set(`work/${l.slug}/index.html`, lockedPage(c, l, url, assets));
  out.set('resume.md', resumeMd(c, url));
  out.set('llms.txt', llmsTxt(c, url));
  out.set('llms-full.txt', llmsFull(c, url));
  out.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`);
  // the text copies too, so crawlers and AI screeners find the resume without a link on the page
  const urls = [url, `${url}work/`, ...c.worlds.map((w) => `${url}work/${w.slug}/`), `${url}resume.md`, `${url}llms.txt`, `${url}llms-full.txt`];
  out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  return out;
}

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
};

export function agentPages(): Plugin {
  let base = '/';
  let siteUrl = '';
  return {
    name: 'agent-pages',
    configResolved(config) {
      base = config.base;
      // the address these files are read at, for links that must be absolute (llms.txt, sitemap)
      siteUrl = (process.env.SITE_URL || `http://localhost:${config.server.port ?? 5173}${base}`).replace(/\/?$/, '/');
    },

    // the game's page: who this is, for anything that reads it without running the game
    transformIndexHtml(html) {
      const c = load();
      return html.replace(
        '</head>',
        `    <link rel="alternate" type="text/html" title="Portfolio, text version" href="work/" />
    <link rel="alternate" type="text/plain" title="Portfolio for AI assistants" href="llms.txt" />
    ${ldScript(personLd(c, siteUrl))}
  </head>`,
      );
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let path = decodeURIComponent((req.url ?? '').split(/[?#]/)[0]).replace(base, '');
        if (path === 'work') {
          res.statusCode = 301;
          res.setHeader('Location', `${base}work/`);
          return res.end();
        }
        if (path.endsWith('/')) path += 'index.html';
        const body = files(load(), siteUrl, { script: '/src/work.ts', css: [] }).get(path);
        if (body === undefined) return next();
        res.setHeader('Content-Type', TYPES[path.split('.').pop()!] ?? 'text/plain');
        res.end(body);
      });
    },

    generateBundle(_, bundle) {
      const chunk = Object.values(bundle).find((b): b is OutputChunk => b.type === 'chunk' && b.isEntry && b.name === 'work');
      if (!chunk) this.error('agent-pages: the "work" entry (src/work.ts) is missing from build.rollupOptions.input');
      // a script entry's stylesheet isn't loaded by the script: the pages link it themselves
      const css = [...(chunk.viteMetadata?.importedCss ?? [])].map((f) => base + f);
      for (const [fileName, source] of files(load(), siteUrl, { script: base + chunk.fileName, css })) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
