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
  ramblr: {
    "product": "Ramblr",
    "status": [
      "The Mac app is live as a free download",
      "The iPhone app is in App Review as I write this, with the launch planned for the middle of January"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "If I'm dictating, I'm in a hurry, so the short version should be the one that shows up first."
      },
      {
        "lead": "I asked for the whole keyboard to switch,",
        "rest": [
          "\"so that it is also clear evidence that now we're speaking in Spanish and recording in Spanish.\"",
          "If you picked the wrong one, you know before you start talking."
        ]
      },
      {
        "lead": "I kept pushing, we tested it on my phone, and there was a way: mute the mic between messages.",
        "rest": [
          "Now the dot shows up when you're talking and goes away when you're done, and in between Ramblr can't hear anything."
        ]
      },
      {
        "lead": "Whatever breaks, you shouldn't have to say it twice.",
        "rest": [
          "If a call comes in while you're talking, it says \"A call came in. Your words are saved.\" If the text doesn't land in the field, the keyboard offers to insert it again."
        ]
      },
      {
        "lead": "Give each language its own keys, so picking the language and starting to talk are the same move."
      },
      {
        "lead": "So I dropped the store and made it a download.",
        "rest": [
          "I tried the store version, and the text didn't paste by itself anymore, which is most of what makes it good."
        ]
      }
    ],
    "whereNow": [
      "The Mac app is live as a free download. The iPhone app is in App Review as I write this, with the launch planned for the middle of January.",
      "I don't have numbers from other people yet, and I'd rather tell you that than make something up."
    ]
  },
  thankfull: {
    "product": "Thankfull",
    "status": [
      "waiting for App Store review",
      "My family has the version with sharing on TestFlight"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "The app is free, there's no sign-in, and everything stays on your device and in your own iCloud."
      },
      {
        "lead": "I asked Claude to drop the bubble and spend that attention on something more fun:",
        "rest": [
          "\"As you switch between the apps, they get color in as if they were getting color in with crayons.\""
        ]
      },
      {
        "lead": "So the choices now open on the app's own paper, and you pick one by scribbling in a circle.",
        "rest": [
          "A few screens still belong to Apple, like the photo picker and the share sheet, and those stay."
        ]
      },
      {
        "lead": "I wanted more space on the board, but I didn't want an infinite canvas, because those get hard to drag around.",
        "rest": [
          "So I asked for a limit, and for something I'd seen in Strategyzer's boards: a little map in the bottom right corner, so you always know where you are."
        ]
      },
      {
        "lead": "It's a diary, and nobody's handwriting is the same, so I asked what it would look like to give people the choice.",
        "rest": [
          "There are four now, and you choose one each time you write."
        ]
      },
      {
        "lead": "So the Notes tab is gone.",
        "rest": [
          "When you invite someone, they can read your diary and see your vision board, and they decide if they want to share theirs back."
        ]
      }
    ],
    "whereNow": [
      "Version 1.0 has the diary and the vision board, and it's waiting for App Store review.",
      "My family has the version with sharing on TestFlight.",
      "I don't have numbers yet, and I'm not planning to market this one heavily."
    ]
  },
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
  "capy": {
    "product": "Launch the Capy",
    "status": [
      "live on the App Store",
      "The app is free and monetized by ads"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "So I divided the sky into seven zones.",
        "rest": [
          "It starts on the ground, moves up through the clouds, and gets darker and darker until you reach space and the moon."
        ]
      },
      {
        "lead": "So in Figma I made transition frames between the zones, and added extra cloud assets over the seams to hide where the stitching happened."
      },
      {
        "lead": "Prices have to be high enough that there's always a reason to play another run, but not so high that they feel impossible to reach."
      },
      {
        "lead": "Testing it, tilt felt a little too hard to maneuver.",
        "rest": [
          "So I added two options: an easy mode, where you move Capy with your finger, and a hard mode, which is tilt.",
          "So I shipped a second version with easy mode as the default. People can still pick hard if they want it."
        ]
      },
      {
        "lead": "I made three versions of the in-game jazz.",
        "rest": [
          "It starts slow, and as you go up, it gets frantically faster and more chaotic, to match the feeling that you're climbing and things are getting harder."
        ]
      },
      {
        "lead": "I knew I didn't want to be very forward with the ads.",
        "rest": [
          "I don't like games that put a banner in the game, or a carousel of ads. It's annoying. So I merged the ads with the game."
        ]
      }
    ],
    "whereNow": [
      "The app is free and monetized by ads. It doesn't have a lot of users, and I haven't marketed it much.",
      "I just wanted to see if I could create a video game, and I could."
    ]
  },
  "rhino-home-services": {
    "product": "Rhino Home Services",
    "status": [
      "It's still a side business for me",
      "This year we're close to half a million dollars again"
    ],
    "decisionsBefore": "where-it-stands-now",
    "decisions": [
      {
        "lead": "I told him no.",
        "rest": [
          "I didn't want the thousand dollars. I wanted to start the business with him instead. I'd build the website for free, and we'd split whatever we made, if we made anything."
        ]
      },
      {
        "lead": "So I put the price right on the hero.",
        "rest": [
          "First, it filtered. People who had no idea a system costs that much left without calling, and we stopped spending time on conversations that were never going to close."
        ]
      },
      {
        "lead": "So we stopped visiting most homes.",
        "rest": [
          "When a lead comes in now, we pull the address up on satellite view and ask two or three questions.",
          "There are exceptions. Acre lots and unusual properties still get a planned visit."
        ]
      },
      {
        "lead": "On the website we promise a quote in 24 hours or less.",
        "rest": [
          "We set it that way on purpose, to under promise and over deliver."
        ]
      },
      {
        "lead": "The regular hero won.",
        "rest": [
          "Most people who saw the AI price didn't continue the conversation, and most of the form submissions came from the control.",
          "So we took it down."
        ]
      }
    ],
    "whereNow": [
      "This year we're close to half a million dollars again.",
      "The business mostly runs itself, which is what we wanted back in 2018."
    ]
  },
  "sign-up": {
    "product": "Victory and Shield",
    "status": [
      "Everything I worked on up to October went live to 100% of traffic on Nov 18, and the work merged on Dec 7"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "I changed the button on the web sign-up to \"Start free trial\" and ran it as an A/B test against the old copy for about four weeks, from July 17 to August 14.",
        "rest": [
          "Because of the lift, the recommendation after the test was to push it to 100% of web traffic, and that happened in October."
        ]
      },
      {
        "lead": "So I streamlined it.",
        "rest": [
          "The goal was that every person, on every platform, goes through almost the same path."
        ]
      },
      {
        "lead": "Security questions are gone.",
        "rest": [
          "The email auth link is the main fallback for Member Care, with a backup if the email doesn't arrive."
        ]
      },
      {
        "lead": "Allies get their own path.",
        "rest": [
          "It shipped without email verification, which meant accepting some duplicate free accounts for one cycle. I'd rather ship a clear path with a known tradeoff."
        ]
      },
      {
        "lead": "Plan choice and payment are separate steps.",
        "rest": [
          "It's a standard subscription pattern, and it fixed the \"what am I paying?\" confusion."
        ]
      },
      {
        "lead": "On Oct 29 we dropped the test and went to a 100% rollout, measured against historical data."
      }
    ],
    "whereNow": [
      "Everything I worked on up to October went live to 100% of traffic on Nov 18, and the work merged on Dec 7.",
      "So I wouldn't say the design alone caused all of it. It was a real contributing factor, and leadership saw it the same way."
    ]
  },
  "covenant-eyes": {
    "product": "Covenant Eyes",
    "status": [
      "At the time of this writing, 29k users commit and reflect in the app every month"
    ],
    "decisionsBefore": "where-it-was-heading",
    "decisions": [
      {
        "lead": "We were building two versions of the same moment, so we merged them into one flow."
      },
      {
        "lead": "Marketing wanted to convert people from the start. Product wanted to attract and keep new, free users.",
        "rest": [
          "Working with marketing, research, and product, we agreed this feature could serve both the short and the long term."
        ]
      },
      {
        "lead": "Pledges resonated.",
        "rest": [
          "Power Ups fell flat because they were hard to grasp, so we kept going with pledges."
        ]
      },
      {
        "lead": "In the Christian world \"pledge\" holds too much weight to use lightly.",
        "rest": [
          "I sat down with the Director of Recovery, we brainstormed names, and \"pledge\" became \"commit.\""
        ]
      },
      {
        "lead": "I let people keep reading.",
        "rest": [
          "If they wanted more, they could go on to the next lesson. If they completed all the lessons, they reached a state showing just that.",
          "A usability test confirmed this was a familiar pattern. It also showed that the main call to action pulled some people away from the widget."
        ]
      }
    ],
    "whereNow": [
      "Commit and Reflect and Lessons were early pieces of a bigger plan for guided recovery in Victory, with a daily tracker and a clear view of your progress.",
      "At the time of this writing, 29k users commit and reflect in the app every month."
    ]
  },
  "mustard-seed": {
    "product": "Mustard Seed",
    "status": [
      "I stopped publishing it after a few weeks"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "I wanted something clean and simple.",
        "rest": [
          "I also realized that parents would be the ones using this most, even though it was for kids. So I went with a muted yellow and a darker green, and built the splash screen from that."
        ]
      },
      {
        "lead": "I couldn't ship an App Store update every Sunday, so the content had to live outside the app.",
        "rest": [
          "That meant a server-side CMS where I could get the readings for the next Sunday, turn them into kid-friendly words, and paste them in, so anyone opening the app would see it updated."
        ]
      },
      {
        "lead": "I speak Spanish with my kids, and my kids mainly speak Spanish, so I knew I wanted the app in at least two languages.",
        "rest": [
          "That meant the admin needed an English side and a Spanish side, where I'd put in both versions of everything."
        ]
      },
      {
        "lead": "It's gentle.",
        "rest": [
          "There are no streaks to feel bad about, just a plant that gets bigger."
        ]
      },
      {
        "lead": "In the end I stopped supporting the app and stopped posting the readings.",
        "rest": [
          "I wrote to the few users I had, six people, and apologized."
        ]
      }
    ],
    "whereNow": [
      "In the end I stopped supporting the app and stopped posting the readings.",
      "That's what I later went on to solve with Pause."
    ]
  },
  "pause": {
    "product": "Pause",
    "status": [
      "launched on the App Store the first week of August",
      "Version 1.7, out Nov 1, is the test"
    ],
    "decisionsBefore": "what-i-m-learning",
    "decisions": [
      {
        "lead": "I went with a quick puzzle instead.",
        "rest": [
          "It's enough to interrupt autopilot without locking anyone out. Opening Instagram becomes a choice you make, not a reflex."
        ]
      },
      {
        "lead": "One shell, many games.",
        "rest": [
          "The puzzles change and everything around them stays the same, so you learn it once."
        ]
      },
      {
        "lead": "Don't collect what I don't need.",
        "rest": [
          "Analytics are counts only. Which apps you block and anything you type stay on your phone."
        ]
      },
      {
        "lead": "So I put $1,000 into ads, split evenly between Reddit and Apple Search Ads.",
        "rest": [
          "Reddit brought 0 installs. Apple brought all 134 installs."
        ]
      },
      {
        "lead": "Testing and secondary research show that people who use a free version rarely convert.",
        "rest": [
          "So for the second test run, I'm still keeping a free version of the app, but only after the free trial has passed and the user hasn't subscribed."
        ]
      },
      {
        "lead": "A different free version.",
        "rest": [
          "Before, free meant one puzzle, Word Jumble, on up to three apps. Now it's three puzzles on one app, so people see more of the variety. I want to learn whether variety is a better reason to stay than blocking more apps."
        ]
      },
      {
        "lead": "Before launch I wrote down what a win looks like, so I can't explain the result away afterward.",
        "rest": [
          "The question is whether these changes move Day 7 retention."
        ]
      }
    ],
    "whereNow": [
      "Version 1.7, out Nov 1, is the test.",
      "Since the Day 7 retention issue was identified and the fix was released in November, the issue has been fixed, and the improvements turned into real results."
    ]
  },
  "portfolio": {
    "product": "This Portfolio",
    "status": [
      "Since the reading page went up, 12 of 13 new visitors read the case studies there, and 3 played the game"
    ],
    "decisionsBefore": "what-i-learned",
    "decisions": [
      {
        "lead": "It sets you on a path from point A to point B, so you don't have to choose where to go.",
        "rest": [
          "You just go through the levels and walk through the work. I guide you, and it feels like a guided experience."
        ]
      },
      {
        "lead": "So I moved everything to felt: plush heroes, stitched blocks, knitted hills and wool clouds."
      },
      {
        "lead": "I left Cmd out on purpose.",
        "rest": [
          "Cmd+W closes the tab, and I didn't want anyone to lose their game by accident."
        ]
      },
      {
        "lead": "So I kept the game and built a plain website next to it.",
        "rest": [
          "Every case study is a normal page with text, images and results.",
          "The game is now a button at the top, \"Play the game,\" for anyone who wants it."
        ]
      },
      {
        "lead": "The switch started with text labels. I made it icons only, with labels on hover."
      },
      {
        "lead": "So I read the scripts out loud and recorded them.",
        "rest": [
          "Muse passed my recordings to ElevenLabs, which cleaned up the sound and used them to clone my voice. Now every new episode is read in my own voice."
        ]
      },
      {
        "lead": "The clips are muted, they loop, and they only load when you scroll to them.",
        "rest": [
          "If your device asks for less motion, they stay still."
        ]
      },
      {
        "lead": "And I took the question box out, so the first screen has one job."
      },
      {
        "lead": "My fix was to let the cards start closing from the first scroll, but a lot slower.",
        "rest": [
          "The page always answers your hand, and you still have time to read."
        ]
      },
      {
        "lead": "A cloned voice also needs guardrails.",
        "rest": [
          "Mine only reads sentences my own site wrote, and only for a few minutes after they're written, so nobody can send it words to say in my voice."
        ]
      }
    ],
    "whereNow": [
      "Since the reading page went up, 12 of 13 new visitors read the case studies there, and 3 played the game.",
      "The game is now a button at the top, \"Play the game,\" for anyone who wants it."
    ]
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
    return `<h3 id="${id}"><span class="qv-secnum">${n}</span>${text.replace(/^\d+\.\s*/, '')}</h3>`;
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
      ${row('Status', t.status.map((s) => esc(s.charAt(0).toUpperCase() + s.slice(1).replace(/[.!?]+$/, '')) + '.').join(' '))}
      ${row('Outcome', `<ul>${w.outcomes.map((o) => `<li>${inline(o)}</li>`).join('')}</ul>`)}
      ${tools ? row('Tools', tools[1]) : ''}
    </tbody></table>`;

  // the side nav names each section by its whole heading ("Part one: changing what the button promises"), not the shortened menu label
  const heading = (id: string, fallback: string) => {
    const m = new RegExp(`<h3 id="${id}"><span class="qv-secnum">\\d+</span>(.*?)</h3>`).exec(html);
    return m ? m[1].replace(/<[^>]+>/g, '') : esc(fallback);
  };
  const sidenav = `<nav class="qv-sidenav" aria-label="Sections"><ol>${toc
    .map((e, i) => `<li><a href="#${esc(e.id)}"><span class="qv-secnum">${i + 1}</span>${heading(e.id, e.label)}</a></li>`)
    .join('')}</ol></nav>`;

  const now = (next: { slug: string; title: string } | undefined, nextIcon: string) => `<section class="qv-now" aria-labelledby="qv-now-h">
    <h3 id="qv-now-h">Where it is now</h3>
    ${t.whereNow.map((s) => `<p>${esc(s)}</p>`).join('')}
    ${next ? `<a class="qv-next" href="../${esc(next.slug)}/"><span>Next project</span>${esc(next.title)}${nextIcon}</a>` : ''}
  </section>`;

  return { html, toc, spec, sidenav, now };
}
