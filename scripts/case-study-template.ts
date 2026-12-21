// The case study template (layout rework, Stage 3): a spec table under the title, numbered sections and figures,
// a Decisions and trade offs section, a side nav, a progress cue and a "Where it is now" footer.
//
// Content is frozen, so everything the template shows is either read from the case study's own fields or is a passage
// copied from its article. Each page lists its passages below, and `sourced()` refuses to build if one is not in
// the page's own words. A field with no source on the page is left out; it is never filled in.
import type { World } from '../src/content/types';

export interface Decision {
  /** The decision, in the page's own words (shown bold). */
  lead: string;
  /** What follows it in the page's own words, in the page's order. */
  rest?: string[];
}

export interface Template {
  /** The product this belongs to, as the page names it. */
  product: string;
  /** Pieces of the page's own words that say where the project stands (spec "Status"), joined as sentences. */
  status: string[];
  /** The Decisions and trade offs section, and the section it goes in front of (its heading id). */
  decisions: Decision[];
  decisionsBefore: string;
  /** The page's closing words about where the project is, for the "Where it is now" block. */
  whereNow: string[];
}

export const TEMPLATES: Record<string, Template> = {
  'pause-christmas': {
    product: 'Pause',
    status: ['The theme goes live on December 1', 'Results in January'],
    decisionsBefore: 'what-i-learned',
    decisions: [
      {
        lead: 'I kept the clay and changed everything around it.',
        rest: ['Deeper colors like oxblood, antique gold and ivory, quieter shapes, and a script font, but only for big one-word moments. The script never goes on buttons or body text, so everything stays easy to read.'],
      },
      {
        lead: 'Light mode and dark mode share one garland, just lit differently for the dark side: white and gold and a little shiny.',
        rest: ['Same decoration, two moods, and it feels like one app instead of two.'],
      },
      {
        lead: 'I also kept an eye on how heavy each color felt.',
        rest: ['Red is saved for the main button and the ornaments, and the big Your Week card went calm.'],
      },
      {
        lead: 'So for Christmas I made the ornaments as different from each other as I could,',
        rest: ['and I added red and green velvet bands to some of them, so even when two are the same color, or close, you can still tell them apart.'],
      },
      {
        lead: 'So before I committed, I asked for the opposite on purpose: a calm, grown-up version made of paper and velvet.',
        rest: ["It felt way too modern, but putting the two side by side made the trade-off easy to see. I kept a few of the paper version's ideas, like how the cards sit, and went back to the clay for the rest."],
      },
      {
        lead: "I picked DM Serif Display, which wasn't the one Claude recommended.",
        rest: ['The carving is what makes it look handmade, and its sharper lines keep everything feeling grown up.'],
      },
      {
        lead: 'Instead of fixing screens one by one, we wrote the rules once:',
        rest: ["which font goes where, which colors swap for which, every card and button turned into clay, and the garland placed under each screen's first line. When something broke, we fixed the rule and not the screen, which saved me a ton of time."],
      },
      {
        lead: 'For the whole month of December, Pause Premium is free for everybody.',
        rest: [
          'Every puzzle, as many apps as you want, no ads, no card, and nothing to cancel.',
          "I looked at Apple's offer codes and a month-long free trial, but a simple date switch inside the app was the only way to make it truly free without needing anything from Apple.",
        ],
      },
      { lead: 'I also threw out one of my own ideas (the string of lights) the moment I saw it.' },
    ],
    whereNow: [
      "The theme goes live on December 1, so I don't have results yet, and I'd rather tell you that than make something up.",
      "I'll come back and update this page in January with the real numbers.",
    ],
  },
};

const norm = (s: string) =>
  s.replace(/\*\*/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase().replace(/[.,:;]+$/, '');

/** Throws unless `text` is, word for word, somewhere in the page's own copy. */
function sourced(w: World, text: string, where: string) {
  const corpus = norm([w.title, w.tagline, w.summary, ...w.outcomes, ...(w.lessons ?? []), w.article ?? ''].join(' \n '));
  if (!corpus.includes(norm(text))) throw new Error(`case-study-template: "${text}" (${where}) is not in ${w.slug}'s own copy`);
}

interface Helpers {
  esc: (s: string) => string;
  inline: (s: string) => string;
}

export interface Templated {
  /** The article's HTML with numbered sections and figures, Decisions inserted, and the Tools line moved to the spec. */
  html: string;
  toc: { id: string; label: string }[];
  spec: string;
  sidenav: string;
  now: (next: { slug: string; title: string } | undefined, nextIcon: string) => string;
}

export function applyTemplate(w: World, t: Template, article: { html: string; toc: { id: string; label: string }[] }, h: Helpers): Templated {
  const { esc, inline } = h;
  // check every passage against the page
  sourced(w, t.product, 'product');
  t.status.forEach((s) => sourced(w, s, 'status'));
  t.whereNow.forEach((s) => sourced(w, s, 'where it is now'));
  for (const d of t.decisions) [d.lead, ...(d.rest ?? [])].forEach((s) => sourced(w, s, 'decision'));

  let html = article.html;

  // the Tools line moves into the spec table
  const tools = /<p><strong>Tools:<\/strong>\s*(.*?)<\/p>/.exec(html);
  if (tools) html = html.replace(tools[0], '');

  // the Decisions section goes in front of its target section
  const decId = 'decisions-and-trade-offs';
  const decisions = `<h3 id="${decId}">Decisions and trade offs</h3>
<ul class="qv-decisions">${t.decisions
    .map((d) => `<li><strong>${inline(d.lead)}</strong>${d.rest?.length ? ' ' + d.rest.map(inline).join(' ') : ''}</li>`)
    .join('')}</ul>`;
  const at = html.indexOf(`<h3 id="${t.decisionsBefore}"`);
  if (at < 0) throw new Error(`case-study-template: no section "${t.decisionsBefore}" in ${w.slug}`);
  html = html.slice(0, at) + decisions + '\n' + html.slice(at);
  const toc = [...article.toc];
  const ti = toc.findIndex((e) => e.id === t.decisionsBefore);
  toc.splice(ti < 0 ? toc.length : ti, 0, { id: decId, label: 'Decisions and trade offs' });

  // numbered sections: 01, 02, ... in the order they sit. The article's own "1." is replaced by the number.
  let n = 0;
  html = html.replace(/<h3 id="([^"]+)">(.*?)<\/h3>/g, (_m, id: string, text: string) => {
    n += 1;
    return `<h3 id="${id}"><span class="qv-secnum">${String(n).padStart(2, '0')}</span>${text.replace(/^\d+\.\s*/, '')}</h3>`;
  });

  // numbered figures: "3 / 19" in front of each caption
  const total = (html.match(/<figcaption>/g) ?? []).length;
  let f = 0;
  html = html.replace(/<figcaption>/g, () => `<figcaption><span class="qv-fignum">${++f} / ${total}</span> `);

  const row = (k: string, v: string) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  const spec = `<table class="qv-spec"><tbody>
      ${row('Role', esc(w.role))}
      ${row('Product', esc(t.product))}
      ${row('Platforms', esc(w.platform))}
      ${row('Status', t.status.map((s) => esc(s) + '.').join(' '))}
      ${row('Outcome', `<ul>${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>`)}
      ${tools ? row('Tools', tools[1]) : ''}
    </tbody></table>`;

  const sidenav = `<nav class="qv-sidenav" aria-label="Sections"><ol>${toc
    .map((e, i) => `<li><a href="#${esc(e.id)}"><span class="qv-secnum">${String(i + 1).padStart(2, '0')}</span>${esc(e.label)}</a></li>`)
    .join('')}</ol></nav>`;

  const now = (next: { slug: string; title: string } | undefined, nextIcon: string) => `<section class="qv-now" aria-labelledby="qv-now-h">
    <h3 id="qv-now-h">Where it is now</h3>
    ${t.whereNow.map((s) => `<p>${esc(s)}</p>`).join('')}
    ${next ? `<a class="qv-next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)}${nextIcon}</a>` : ''}
  </section>`;

  return { html, toc, spec, sidenav, now };
}
