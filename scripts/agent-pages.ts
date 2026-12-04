import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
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

interface Content {
  site: Site;
  worlds: World[];
  resume: string;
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
  return { site, worlds, resume };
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
          ? `<figure><img loading="lazy" src="${esc(rel(img[2]))}" alt="${esc(img[1])}"><figcaption>${inline(img[1])}</figcaption></figure>`
          : `<p class="missing">[Image: ${inline(img[1])}]</p>`;
      }
      if (lines.every((l) => l.startsWith('>'))) return `<blockquote>${inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</blockquote>`;
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
      if (lines.every((l) => /^\d+\.\s+/.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`).join('')}</ol>`;
      if (lines.every((l) => l.startsWith('|'))) {
        const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const [head, , ...rows] = lines;
        return `<div class="table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows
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

const CSS = `
:root{--ink:#16181d;--muted:#5b6170;--line:#e4e6eb;--accent:#2f5bd3;--bg:#fff;--soft:#f6f7f9}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}
a{color:var(--accent)}
.wrap{max-width:760px;margin:0 auto;padding:40px 22px 80px}
header.top{border-bottom:1px solid var(--line);padding-bottom:24px;margin-bottom:32px}
header.top .name{font-size:15px;font-weight:700;color:var(--ink);text-decoration:none}
h1{font-size:34px;line-height:1.15;margin:6px 0 6px;letter-spacing:-.01em}
h2{font-size:23px;line-height:1.25;margin:44px 0 12px}
h3{font-size:18px;margin:28px 0 6px}
.kicker{color:var(--muted);font-size:14px;margin:0}
.lede{font-size:19px;margin:12px 0 0}
.contact{display:flex;flex-wrap:wrap;gap:8px 18px;margin:16px 0 0;padding:0;list-style:none;font-size:15px}
.meta{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:18px 0 0;font-size:15px}
.meta dt{color:var(--muted)}.meta dd{margin:0}
.glance{background:var(--soft);border-radius:12px;padding:6px 22px 14px;margin:28px 0}
.glance h2{font-size:17px;margin:16px 0 4px}
.project{border-top:1px solid var(--line);padding:22px 0 6px}
.project h3{font-size:21px;margin:2px 0 4px}
.project h3 a{color:var(--ink);text-decoration:none}.project h3 a:hover{text-decoration:underline}
.project p{margin:6px 0}
.project ul{margin:8px 0 0;padding-left:20px}
.more{font-weight:600;font-size:15px}
figure{margin:28px 0}figure img{max-width:100%;height:auto;border-radius:8px;border:1px solid var(--line)}
figcaption{color:var(--muted);font-size:14px;margin-top:6px}
blockquote{margin:22px 0;padding:4px 0 4px 18px;border-left:3px solid var(--accent);font-size:19px}
.table{overflow-x:auto}table{border-collapse:collapse;font-size:15px;margin:16px 0}th,td{border-bottom:1px solid var(--line);padding:8px 12px 8px 0;text-align:left;vertical-align:top}
.missing{color:var(--muted);font-style:italic}
nav.toc{font-size:15px;margin:22px 0}nav.toc ol{padding-left:20px;margin:6px 0}
.next{display:block;margin-top:48px;padding:18px 20px;border:1px solid var(--line);border-radius:12px;text-decoration:none;color:var(--ink)}
.next span{display:block;color:var(--muted);font-size:14px}
footer{border-top:1px solid var(--line);margin-top:56px;padding-top:20px;color:var(--muted);font-size:14px}
footer a{color:var(--muted)}
@media (max-width:560px){body{font-size:16px}h1{font-size:28px}.meta{grid-template-columns:1fr}.meta dt{margin-top:8px}}
`;

interface PageOpts {
  title: string;
  description: string;
  /** Path back to the site root from this page: "../" or "../../". */
  up: string;
  canonical: string;
  ld: object;
  script: string;
  body: string;
}

function page(o: PageOpts): string {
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
<style>${CSS.trim()}</style>
${ldScript(o.ld)}
</head>
<body>
<div class="wrap">
${o.body}
</div>
<script type="module" src="${esc(o.script)}"></script>
</body>
</html>
`;
}

function contactList(c: Content, up: string): string {
  const k = c.site.contact;
  return `<ul class="contact">
  ${k.linkedin ? `<li><a href="${esc(k.linkedin)}">LinkedIn</a></li>` : ''}
  ${k.resume ? `<li><a href="${up}${esc(k.resume)}" download="Carlos-Velasquez-Resume.pdf">Resume (PDF)</a></li>` : ''}
  <li><a href="${up}">Play the interactive version</a></li>
</ul>`;
}

function footer(up: string): string {
  return `<footer>
<p>This is the text version of a portfolio that is also <a href="${up}">a playable game</a>. For AI assistants: <a href="${up}llms.txt">llms.txt</a> · <a href="${up}llms-full.txt">llms-full.txt</a> · <a href="${up}resume.md">resume.md</a></p>
</footer>`;
}

const metaLine = (w: World) => [w.role, w.timeline, w.platform].filter(Boolean).map(esc).join(' · ');

function overviewPage(c: Content, url: string, script: string): string {
  const { site, worlds, resume } = c;
  const up = '../';
  const rel = (src: string) => up + src;
  const pitch = pitchOf(resume);
  const rest = resume.trim().slice(pitch.length);
  const title = `${site.name} · ${site.title || site.roles[0]} · Portfolio`;
  const body = `
<header class="top">
  <h1>${esc(site.name)}</h1>
  <p class="kicker">${esc(site.title || site.roles.join(' · '))} · ${LOCATION}</p>
  <p class="lede">${inline(pitch)}</p>
  ${contactList(c, up)}
</header>

<main>
<h2 id="work">Selected work</h2>
${worlds
  .map(
    (w) => `<section class="project" id="${esc(w.slug)}">
  <p class="kicker">${metaLine(w)}</p>
  <h3><a href="${esc(w.slug)}/">${esc(w.title)}</a></h3>
  <p><strong>${esc(w.tagline)}</strong></p>
  <p>${inline(w.summary)}</p>
  ${w.outcomes.length ? `<ul>${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : ''}
  <p><a class="more" href="${esc(w.slug)}/">Read the ${esc(w.title)} case study →</a></p>
</section>`,
  )
  .join('\n')}

${mdHtml(rest, rel).html}
</main>
${footer(up)}`;
  return page({
    title,
    description: plain(pitch),
    up,
    canonical: `${url}work/`,
    ld: personLd(c, url),
    script,
    body,
  });
}

function projectPage(c: Content, w: World, url: string, script: string): string {
  const { site, worlds } = c;
  const up = '../../';
  const rel = (src: string) => up + src;
  const art = w.article ? mdHtml(w.article, rel) : null;
  const next = worlds[(worlds.indexOf(w) + 1) % worlds.length];
  const links = w.links.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join(' · ');
  const body = `
<header class="top">
  <a class="name" href="../">← ${esc(site.name)} · all work</a>
  <h1>${esc(w.title)}</h1>
  <p class="lede">${esc(w.tagline)}</p>
  <dl class="meta">
    <dt>Role</dt><dd>${esc(w.role)}</dd>
    <dt>Timeline</dt><dd>${esc(w.timeline)}</dd>
    <dt>Platform</dt><dd>${esc(w.platform)}</dd>
    ${links ? `<dt>Links</dt><dd>${links}</dd>` : ''}
  </dl>
</header>

<main>
<section class="glance">
  <h2>Summary</h2>
  <p>${inline(w.summary)}</p>
  ${w.outcomes.length ? `<h2>Outcomes</h2><ul>${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : ''}
  ${w.lessons?.length ? `<h2>Lessons</h2><ul>${w.lessons.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>` : ''}
</section>

${art && art.toc.length > 2 ? `<nav class="toc" aria-label="Sections"><strong>Sections</strong><ol>${art.toc.map((t) => `<li><a href="#${esc(t.id)}">${esc(t.label)}</a></li>`).join('')}</ol></nav>` : ''}

<article>
${art ? art.html : w.beats.filter((b) => b.type === 'copy').map((b) => (b.type === 'copy' ? `<h2>${esc(b.headline)}</h2>${mdHtml(b.body, rel).html}` : '')).join('\n')}
</article>

${next && next !== w ? `<a class="next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)} →</a>` : ''}

<h2>Get in touch</h2>
${contactList(c, up)}
</main>
${footer(up)}`;
  return page({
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
      url: `${url}work/${w.slug}/`,
      author: { '@type': 'Person', name: site.name, url: `${url}work/` },
      creativeWorkStatus: 'Published',
    },
    script,
    body,
  });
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

## Case studies

${worlds.map((w) => `- [${w.title}](${url}work/${w.slug}.md): ${w.tagline} Role: ${w.role}. ${w.timeline}.`).join('\n')}

## Optional

- [Everything in one file](${url}llms-full.txt): the resume and every case study in full
- [Interactive portfolio](${url}): the game version
`;
}

function llmsFull(c: Content, url: string): string {
  return [resumeMd(c, url), ...c.worlds.map((w) => projectMd(c, w, url).replace(/^# /, '# Case study: '))].join('\n\n---\n\n');
}

function files(c: Content, url: string, script: string): Map<string, string> {
  const out = new Map<string, string>();
  out.set('work/index.html', overviewPage(c, url, script));
  for (const w of c.worlds) {
    out.set(`work/${w.slug}/index.html`, projectPage(c, w, url, script));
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
        const body = files(load(), siteUrl, '/src/work.ts').get(path);
        if (body === undefined) return next();
        res.setHeader('Content-Type', TYPES[path.split('.').pop()!] ?? 'text/plain');
        res.end(body);
      });
    },

    generateBundle(_, bundle) {
      const chunk = Object.values(bundle).find((b) => b.type === 'chunk' && b.isEntry && b.name === 'work');
      if (!chunk) this.error('agent-pages: the "work" entry (src/work.ts) is missing from build.rollupOptions.input');
      for (const [fileName, source] of files(load(), siteUrl, `${base}${chunk.fileName}`)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
