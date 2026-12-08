import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { OutputChunk } from 'rollup';
import type { Plugin } from 'vite';
import type { Site, World } from '../src/content/types';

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
// No email address in any of these: contact goes through LinkedIn.

const ROOT = process.cwd();
const LOCATION = 'Houston, Texas';

/** The /work overview's front door (content/work-index.json): the claim, the proof, clips and the smaller projects. */
interface WorkIndex {
  claim: string;
  metricsLabel: string;
  metrics: { value: string; label: string }[];
  /** a case study's thumbnail as a short clip, by slug */
  clips: Record<string, { video: string; poster: string; caption: string; light?: { video: string; poster: string }; frame?: 'iphone' }>;
  more: { title: string; line: string; image?: string; alt?: string; href?: string; placeholder?: boolean; hidden?: boolean }[];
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
  // the featured project first, then in the order the map numbers them
  const mapOrder = (w: World) => {
    const n = site.map.nodes.find((n) => n.world === w.slug);
    return n?.number ?? 50;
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
function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
}

/**
 * The Markdown subset the articles use (see World.article): ## and ### headings,
 * "> " quotes, "- " and "1. " lists, | tables |, ![caption](path) images, **bold**.
 * `rel` turns a content path into a link from the page being written.
 */
function mdHtml(md: string, rel: (src: string) => string, h2 = 'h2'): { html: string; toc: { id: string; label: string }[] } {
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
      const img = /^!\[(.*)\]\((.*)\)$/.exec(first);
      if (img) {
        // an empty path is a picture that isn't added yet: the caption still says what it shows
        return img[2]
          ? `<figure><img src="${esc(rel(img[2]))}" alt="${esc(img[1])}" tabindex="0"><figcaption>${inline(img[1])}</figcaption></figure>`
          : `<figure><figcaption>Image coming soon: ${inline(img[1])}</figcaption></figure>`;
      }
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
const firstSentences = (text: string, n: number) => (text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text]).slice(0, n).join('').trim();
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
const ICON = {
  out: svgIcon('M7 17 17 7M8.5 7H17v8.5'), // opens somewhere else
  left: svgIcon('M19 12H5m6-6-6 6 6 6'),
  right: svgIcon('M5 12h14m-6-6 6 6-6 6'),
};

/** A world's picture for its card: its own thumb, or the article's first picture. */
const thumbOf = (w: World) => w.thumb || (w.article && /!\[.*\]\((.+)\)/.exec(w.article)?.[1]) || undefined;

function topBar(c: Content, up: string, current?: string, home = false): string {
  const { site, worlds } = c;
  const k = site.contact;
  return `<header class="qv-top">
  <div class="qv-top-in">
    <div class="qv-who">
      <h1><a href="${up}work/">${esc(site.name)}</a></h1>
      <p class="qv-roles">${esc(site.title || site.roles.join(' · '))} · ${LOCATION}</p>
    </div>
    <div class="qv-actions">
      <!-- the overview keeps its header quiet: no Jump to (the projects are right below), and Resume is a plain link -->
      ${home ? '' : `<details class="qv-toc qv-jump">
        <summary>Jump to</summary>
        <nav aria-label="Projects">
          <a href="${up}work/"${current ? '' : ' aria-current="page"'}>All projects</a>
          ${worlds.map((w) => `<a href="${up}work/${esc(w.slug)}/"${w.slug === current ? ' aria-current="page"' : ''}>${esc(w.title)}</a>`).join('\n          ')}
        </nav>
      </details>`}
      ${k.resume ? `<a class="${home ? 'qv-plain' : 'qv-key'}" href="${up}${esc(k.resume)}" download="Carlos-Velasquez-Resume.pdf"><svg class="qv-key-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.5M4.75 7 8 10.25 11.25 7M3 13.25h10"/></svg>Resume</a>` : ''}
      <a class="qv-close" href="${up}"><svg class="qv-play-icon" viewBox="0 0 14 18" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M1 1 13 9 1 17Z"/></svg>Play the game</a>
    </div>
  </div>
</header>`;
}

function contactHtml(c: Content, up: string): string {
  const k = c.site.contact;
  return `<section class="qv-contact">
  <h2>Say hi</h2>
  <p>Thanks for reading. The best way to reach me is LinkedIn.</p>
  <p class="qv-contact-links">
    ${k.linkedin ? `<a class="qv-cta" href="${esc(k.linkedin)}">LinkedIn${ICON.out}</a>` : ''}
    ${k.resume ? `<a href="${up}${esc(k.resume)}" download="Carlos-Velasquez-Resume.pdf">Resume (PDF)</a>` : ''}
    <a href="${up}">Play the interactive version</a>
  </p>
  <p class="qv-foot">For AI assistants: <a href="${up}llms.txt">llms.txt</a> · <a href="${up}llms-full.txt">llms-full.txt</a> · <a href="${up}resume.md">resume.md</a></p>
</section>`;
}

function page(o: PageOpts, c: Content): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${esc(o.canonical)}">
<link rel="alternate" type="text/plain" title="Portfolio for AI assistants" href="${o.up}llms.txt">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:type" content="profile">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${o.assets.css.map((h) => `<link rel="stylesheet" href="${esc(h)}">`).join('\n')}
${ldScript(o.ld)}
</head>
<body class="qv-page${o.home ? ' home' : ''}">
${topBar(c, o.up, o.current, o.home)}
${o.body}
<script type="module" src="${esc(o.assets.script)}"></script>
</body>
</html>
`;
}

const kicker = (w: World) => `${esc(w.platform)} · ${esc(w.timeline)}`;

function overviewPage(c: Content, url: string, assets: Assets): string {
  const { site, worlds, resume, index } = c;
  const up = '../';
  const rel = (src: string) => up + src;
  const pitch = pitchOf(resume);
  const rest = resume.trim().slice(pitch.length);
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
  const clip = (m: WorkIndex['clips'][string]) => `<video class="qv-clip" data-clip muted loop playsinline preload="none" poster="${esc(v(m.poster))}"${m.light ? ` data-poster-light="${esc(v(m.light.poster))}"` : ''} aria-hidden="true">
          <source data-src="${esc(v(m.video + '.webm'))}"${lightAttr(m, '.webm')} type="video/webm">
          <source data-src="${esc(v(m.video + '.mp4'))}"${lightAttr(m, '.mp4')} type="video/mp4">
        </video><span class="qv-visually-hidden">${esc(m.caption)}</span>`;
  // a portrait phone recording plays inside an iPhone (a mockup frame laid over it), on a soft blur of its own colors
  const framed = (m: WorkIndex['clips'][string]) =>
    m.frame === 'iphone'
      ? `<div class="qv-phone-stage" style="--stage: url('${esc(v(m.poster))}')"><div class="qv-phone">${clip(m)}<img class="qv-phone-frame" src="${esc(v('content/work-index/iphone-frame.png'))}" alt=""></div></div>`
      : clip(m);
  // the smaller projects, one line each; the ones with case studies are above
  const more = `<section class="qv-more" aria-labelledby="qv-more-label">
    <div class="qv-more-head">
      <p class="qv-label" id="qv-more-label">More I've built</p>
      <!-- the carousel's arrows (src/work.ts); without them it still scrolls sideways -->
      <div class="qv-more-nav" hidden>
        <button type="button" data-dir="-1" aria-label="Previous projects">${ICON.left}</button>
        <button type="button" data-dir="1" aria-label="Next projects">${ICON.right}</button>
      </div>
    </div>
    <ul class="qv-more-row">
      ${index.more
        .filter((m) => !m.hidden)
        .map(
          (m) => `<li class="qv-more-card">
        <div class="qv-more-pic${m.placeholder ? ' soon' : ''}">${m.image ? `<img loading="lazy" src="${esc(rel(m.image))}" alt="${esc(m.alt ?? '')}">` : '<span aria-hidden="true">Clip coming soon</span>'}</div>
        <h3>${esc(m.title)}</h3>
        <p>${esc(m.line)}</p>
        ${m.href ? `<a href="${esc(m.href)}">See it on Contra${ICON.out}</a>` : ''}
      </li>`,
        )
        .join('\n      ')}
    </ul>
  </section>`;
  const body = `
<main class="qv-inner qv-home">
  <!-- the hero is the ask, centered on the first screen: the quote, then the question box itself, ready to type in.
       Sending (or picking a suggestion) opens the ask overlay with the answer streaming (src/ask.ts; answers from
       supabase/functions/ask). The grid lens follows the pointer over it (src/trail.ts), and hovering (or tapping)
       the name bubbles up his photo (src/work.ts) -->
  <section class="qv-ask-card qv-hero" data-ask data-photo="${esc(rel('content/about/carlos-bubble.jpg'))}">
    <h2 class="qv-ask-quote">“Ask not what you can do for this candidate, but what this candidate can do for you.”</h2>
    <p class="qv-ask-by">— <span class="qv-name" tabindex="0" data-photo="${esc(rel('content/about/carlos-bubble.jpg'))}">Carlos Velasquez</span> (JFK inspired)</p>
    <form class="qv-ask-form qv-hero-form">
      <div class="qv-ask-input">
        <label class="qv-visually-hidden" for="qv-hero-q">Ask how I'd help your team</label>
        <textarea id="qv-hero-q" rows="1" maxlength="600" placeholder="Ask how I'd help your team…"></textarea>
        <button class="qv-ask-send" type="submit" aria-label="Ask">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="qv-ask-chips qv-hero-chips"></div>
    </form>
    <!-- the other way in: a nudge to scroll down to the work -->
    <a class="qv-scroll-cue" href="#qv-read">or read through<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
  </section>
  <!-- the claim, then its proof; these came from team work, so the label says where -->
  <section class="qv-pitch" id="qv-read">
    <p class="qv-claim">${esc(index.claim)}</p>
    <div class="qv-metrics">
      <ul>${index.metrics.map((m) => `<li><b>${esc(m.value)}</b> ${esc(m.label)}</li>`).join('')}</ul>
      <p>${esc(index.metricsLabel)}</p>
    </div>
  </section>
  <p class="qv-label">Case studies</p>
  <div class="qv-grid">
    ${[...worlds.filter((w) => index.clips[w.slug]).sort((a, b) => Object.keys(index.clips).indexOf(a.slug) - Object.keys(index.clips).indexOf(b.slug)), ...worlds.filter((w) => !index.clips[w.slug])]
      .map((w) => {
        const thumb = thumbOf(w);
        return `<div class="qv-tile">
      <a class="qv-card" href="${esc(w.slug)}/">
        <div class="qv-thumb${index.clips[w.slug]?.frame ? ' qv-thumb-phone' : ''}">${index.clips[w.slug] ? framed(index.clips[w.slug]) : thumb ? `<img loading="lazy" src="${esc(rel(thumb))}" alt="${esc(w.title)}">` : ''}</div>
        <p class="qv-kicker">${kicker(w)}</p>
        <h2>${esc(w.title)}</h2>
        <p class="qv-card-line">${esc(w.tagline)}</p>
        <p class="qv-card-role">${esc(w.role)}</p>
      </a>
      ${w.outcomes.length ? `<ul class="qv-card-outcomes">${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : ''}
    </div>`;
      })
      .join('\n    ')}
  </div>
  <!-- the resume, folded: the cards above are the page for people; the full text is here for anyone who opens it, and for AI tools, which read it either way -->
  <details class="qv-cv">
    <summary>Full resume: experience, skills and education</summary>
    <p class="qv-intro">${inline(pitch)}</p>
    ${mdHtml(rest, rel, 'h3').html}
  </details>
  ${more}
  ${contactHtml(c, up)}
</main>`;
  return page(
    {
      title: `${site.name} · ${site.title || site.roles[0]} · Portfolio`,
      description: plain(pitch),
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
function highlightsHtml(w: World, rel: (src: string) => string): string {
  if (!w.article) return '';
  interface Part {
    title?: string;
    lede?: string;
    points: string[];
    images: { src: string; caption: string }[];
  }
  const parts: Part[] = [{ points: [], images: [] }];
  for (const block of w.article.trim().split(/\n{2,}/)) {
    const lines = block.split('\n');
    const first = lines[0];
    const part = parts[parts.length - 1];
    if (first.startsWith('## ')) {
      parts.push({ title: first.slice(3).replace(/^\d+\.\s*/, ''), points: [], images: [] });
      continue;
    }
    const img = /^!\[(.*)\]\((.+)\)$/.exec(first);
    if (img) part.images.push({ src: img[2], caption: img[1] });
    else if (first.startsWith('### ')) continue; // a sub-heading: the lede comes from the paragraph under it
    else if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
      // a list of lessons: just their bold leads
      if (part.lede === undefined && !part.points.length)
        for (const l of lines) {
          const lead = /\*\*(.+?)\*\*/.exec(l)?.[1];
          if (lead) part.points.push(lead);
        }
    } else if (part.lede === undefined && !first.startsWith('|') && !first.startsWith('>') && !/^\*\*[^*]+:\*\*/.test(first)) {
      part.lede = firstSentences(lines.join(' '), 1);
    }
  }
  const figure = (i: { src: string; caption: string }) =>
    `<figure class="qv-hl-fig"><img src="${esc(rel(i.src))}" alt="${esc(i.caption)}" loading="lazy" tabindex="0"><figcaption>${inline(i.caption)}</figcaption></figure>`;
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
    ${intro.images.map(figure).join('\n')}
    ${shown
      .map(
        (p, i) => `<section class="qv-hl-part">
      <p class="qv-hl-num">${String(i + 1).padStart(2, '0')}</p>
      <h3>${inline(p.title!)}</h3>
      ${p.lede ? `<p class="qv-hl-lede">${inline(p.lede)}</p>` : ''}
      ${p.points.length ? `<ul class="qv-hl-points">${p.points.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>` : ''}
      ${p.images.map(figure).join('\n')}
    </section>`,
      )
      .join('\n')}
  </div>`;
}

/** The interview about this project, with a player of its own (src/views.ts wires it up). */
function listenHtml(w: World, rel: (src: string) => string): string {
  const e = w.episode!;
  return `<div class="qv-listen">
    <div class="qv-player" data-episode="${e.number}">
      <div class="qv-player-main">
        <p class="qv-player-kicker">Episode ${e.number} · ${clock(e.seconds)}</p>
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

function projectPage(c: Content, w: World, url: string, assets: Assets): string {
  const { site, worlds } = c;
  const up = '../../';
  const rel = (src: string) => up + src;
  const art = w.article ? mdHtml(w.article, rel, 'h3') : null;
  const hl = highlightsHtml(w, rel);
  const next = worlds[(worlds.indexOf(w) + 1) % worlds.length];
  const links = w.links.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}${ICON.out}</a>`).join(' ');
  const list = (xs: string[]) => `<ul>${xs.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>`;
  const body = `
<main class="qv-inner">
  <article id="qv-${esc(w.slug)}">
    <a class="qv-back" href="../">${ICON.left}All projects</a>
    <p class="qv-kicker">${kicker(w)}</p>
    <h2>${esc(w.title)}</h2>
    <p class="qv-tagline">${esc(w.tagline)}</p>
    <p class="qv-role"><b>Role:</b> ${esc(w.role)}</p>
    <!-- the sections menu on the left; on the right, three ways to take in the case study (src/views.ts) -->
    <div class="qv-viewbar">
      ${art && art.toc.length ? `<details class="qv-toc"><summary>Jump to a section</summary><nav aria-label="${esc(w.title)} sections">${art.toc.map((t) => `<a href="#${esc(t.id)}">${esc(t.label)}</a>`).join('')}</nav></details>` : ''}
      ${
        hl
          ? `<div class="qv-views" role="tablist" aria-label="How to take in this case study" hidden>
        ${viewTab('depth', 'In depth', true, 'M6 4h8.25l4.15 4.25V20H6zM9.4 11.25h5.25M9.4 15h5.25')}
        ${viewTab('highlights', 'Highlights', false, 'M7 4h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM7.5 20h9')}
        ${w.episode ? viewTab('listen', 'Listen', false, 'M4.5 14.25V12a7.5 7.5 0 0 1 15 0v2.25M4.5 14.25h2.6v6H5.6a1.1 1.1 0 0 1-1.1-1.1zM19.5 14.25h-2.6v6h1.5a1.1 1.1 0 0 0 1.1-1.1z') : ''}
      </div>
      <div class="qv-views-hint" hidden><p><b>Short on time?</b> Switch views.</p><button type="button" aria-label="Dismiss">×</button></div>`
          : ''
      }
    </div>
    <div class="qv-view" id="qv-view-depth" role="tabpanel" aria-labelledby="qv-tab-depth">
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
  ${next && next !== w ? `<a class="qv-next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)}${ICON.right}</a>` : ''}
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
      `- **Timeline:** ${w.timeline}`,
      `- **Platform:** ${w.platform}`,
      ...w.links.map((l) => `- **Link:** [${l.label}](${l.url})`),
      `- **Web page:** ${url}work/${w.slug}/`,
    ].join('\n'),
    `## Summary\n\n${w.summary}`,
  ];
  if (w.outcomes.length) parts.push(`## Outcomes\n\n${w.outcomes.map((o) => `- ${o}`).join('\n')}`);
  if (w.lessons?.length) parts.push(`## Lessons\n\n${w.lessons.map((o) => `- ${o}`).join('\n')}`);
  if (w.article) parts.push(`## Full case study\n\n${absImages(w.article, url).replace(/^(#{2,3}) /gm, '#$1 ')}`);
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

${c.index.claim}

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
  out.set('resume.md', resumeMd(c, url));
  out.set('llms.txt', llmsTxt(c, url));
  out.set('llms-full.txt', llmsFull(c, url));
  out.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`);
  const urls = [url, `${url}work/`, ...c.worlds.map((w) => `${url}work/${w.slug}/`)];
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
