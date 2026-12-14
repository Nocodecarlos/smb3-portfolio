# Design feedback round 1: plan of action

Written Dec 14, 2026, from `portfolio-action-plan.md` (the 101 portfolio study, Adam Perlis's mentor feedback, Carlos's direction) mapped onto the code as it stands at `c0f8ae3`.

Scope: Phase 1 only. Phase 2 (flagship Accountability Groups story, principles, scope block) and Phase 3 (writing page, testimonials) start after Phase 1 ships.

## Where things live

| What | File |
|---|---|
| /work page, case study pages, llms.txt, llms-full.txt, resume.md, sitemap.xml (all generated at build) | `scripts/agent-pages.ts` (`overviewPage` ~L667, `topBar` ~L435, `contactHtml` ~L605, `files` ~L1114) |
| /work styles | `src/quickview.css` (fonts at L45 to 47, label style L101, Ask hero ~L740) |
| /work index content: claim, metrics strip, featured, side projects | `content/work-index.json` |
| Case study cards: kicker, outcomes | `content/worlds/*.json` |
| Resume text | `content/resume.md` (PDF at `public/content/bonus/resume.pdf`) |
| Ask box answers | `supabase/functions/ask/index.ts` reads the live `llms-full.txt`, which already contains the full resume |
| Game's "Skip" button | `index.html:76`, `content/site.json` about body, `src/ui/overlays.ts:255` (a regex that matches the button's words) |

## Blockers: decisions Carlos needs to make first

The plan says to stop and ask rather than default. These need an answer before the build.

1. **Hero copy vs resume facts. RESOLVED Dec 14, 2026 (Carlos):**
   - Academy Favorites: sign-ups up **28%** (the resume's +10% was wrong). An Academy case study exists in his portfolio material and can be built later.
   - Sysco: joined in **2017**, moved into product design in **March 2019**. Hero copy stands.
   - Rhino Home Services: founded in **2018**. The hero copy's "started in 2019" changes to **2018**.
   - Rhino Home Services is the irrigation business listed under CAVA Ventures.
   - Streaks: Covenant Eyes work. Stays.
   - Sysco Studio: dropped from the portfolio (hero and site resume). Nothing to show for it; it may stay as a line on his tailored resumes.
   - Team of 5 designers and 2 researchers: fine. His resume is tailored per application, so it is sometimes in, sometimes out; the site's resume.md includes it so the Ask box matches the hero.
   `content/resume.md` is updated to match. Carlos copies the same lines back into his master resume and the PDF.
2. **No Academy or Sysco case studies exist. RESOLVED Dec 14, 2026 (Carlos):** order Covenant Eyes first, then side projects. The Academy case study (Favorites) goes in after Covenant Eyes once it's built; Sysco appears only in the hero and metrics.
3. **The button spec.** The plan asks for one deliberate spec but gives no values. The page has about 10 button styles today (`qv-cta`, `qv-key`, `qv-plain`, `qv-close`, `qv-watch`, `qv-figbtn`, `qv-lock-send`, `qv-ask-send`, chips, player controls). I'll propose two or three specs side by side (radius, weight, padding, hover/focus/pressed) and Carlos picks one.
4. **Hero layout.** Name, role, claim, four paragraphs, email and the Ask box must all fit on the first screen. On a 1440x900 laptop that is tight with the copy as one column. Options to show him: (a) name, role, claim and the Ask box first, the four paragraphs right under, email beside the name; (b) two columns, copy on the left, Ask box on the right; (c) the paragraphs shortened (would change the "exact copy", so only if he wants).
5. **The name twice.** The top bar already has the name as the `h1`. With the hero leading with the name, the top bar becomes a quieter wordmark or drops the name on /work. Which?
6. **The JFK line.** Drop it, or reuse it once below the work (for example above the contact section). Default: drop.
7. **Visible "For AI assistants" footer line.** Task 1.6 says the text versions are not linked in the visual page. Removing the footer line keeps them findable through `<link rel="alternate">`, robots.txt, the sitemap and llms.txt. Default: remove it.

## Phase 1 tasks, mapped to code

### 1.1 New /work hero
- `scripts/agent-pages.ts` `overviewPage`: replace the `.qv-hero` quote and "(JFK inspired)" byline with: `h1` name, role line, claim, the four paragraphs, email as a `mailto:` link. The Ask form stays inside the same section, directly under, unchanged in behavior (`data-ask`, chips, `src/ask.ts`). Keep the name's photo bubble (`.qv-name`, `data-photo`).
- Hero copy corrections:
  - "a business I started in 2019" becomes "a business I started in 2018".
  - Sysco Studio comes out. Replacement approved by Carlos Dec 14, 2026: "Before that, at Academy, I led the Favorites work that lifted sign ups by 28 percent. Earlier I was at Sysco, where I started in 2017 and moved into product design in 2019."
- Move the hero copy into `content/work-index.json` (new `hero` block) so the generator stays content driven and llms.txt can reuse it.
- Remove the old `.qv-pitch` claim ("Designing and shipping behavior change products end to end.") since the new claim replaces it.
- `topBar`: per decision 5.
- Ask placeholder "Ask how I'd help your team…" and the "or read through" cue stay.

### 1.2 Anti slop pass on /work
Applies to the /work index and, since they share the CSS and generator, the case study pages. Layout skeleton stays.
- **Eyebrows out.** `.qv-label` ("Case studies", "Additional work", "Other projects (building makes me happy)") become real headings. `.qv-kicker` above card titles ("Web, iOS, Android · July to December 2026") is removed from cards; platform and timeline move to a quiet line under the title, or into the case study page only. Same for the locked tile and locked page kicker, `.qv-player-kicker`, `.qv-summary h4`.
- **Mono only for code and data.** 19 uses of `--qv-mono` in `src/quickview.css`. Keep: `.qv-article code`, chart axis text (L474), player time (L596). Move to the body sans with weight and size doing the work: the label style (L101), metrics label, back link, lock label and status, facts `dt`, chips, bar labels, highlight numbers, `.qv-ask-by` (goes with the hero), player buttons. No uppercase tracking on what remains sans.
- **Dot dividers out.** `topBar` role line (`Lead Product Designer · Houston`), card `kicker()` (`platform · timeline`), footer AI line, and the platform strings in `content/worlds/*.json` ("iOS · SwiftUI", "Web · Phaser · Claude API"). Replace with commas, line breaks or spacing. `<title>` tags keep their separators (not visible design).
- **One button spec** from decision 3, applied to every button and button-like link on /work and the case study pages, with hover, focus-visible, pressed and disabled states.
- **Type scale.** Tighten to a small set of sizes (to confirm with Carlos alongside the button spec): serif for headings and numbers, sans for everything else.

### 1.3 Contact path
**Changed by Carlos, Dec 14, 2026:** no email on the first screen and no address written out anywhere on /work, to avoid spam. Say hi has an "Email me" button; the address sits reversed in a data attribute and `src/work.ts` turns it into the mailto link on hover, focus or touch. The acceptance check "email on the first screen" is dropped.

- Email in the hero (1.1) and in `contactHtml`: "Say hi" section shows the email as the primary link, LinkedIn as the secondary. Copy "The best way to reach me is LinkedIn." changes to point at email (new copy for Carlos to approve, no em dashes).
- Locked-page "No password? Ask me on LinkedIn" can stay or switch to email: ask.

### 1.4 Index order and the resume
- `content/work-index.json`: `featured` becomes Covenant Eyes first (`sign-up`, `covenant-eyes`, plus the locked `covenant-eyes-work` tile). `pause` leaves `featured`.
- New "Side projects" section with its own heading, visibly secondary (smaller cards, below the Covenant Eyes block): Pause, Launch the Capy, This Portfolio, Fitbod concept, then the Contra items. This merges today's "Additional work" grid and "Other projects" row. Mustard Seed and Pause: Christmas stay where `moved` puts them.
- Delete the `<details class="qv-cv">` resume block from `overviewPage`. The PDF download stays in the top bar and the contact section.

### 1.5 Anchor the metrics
- `content/work-index.json` metrics strip, anchored with words already in the resume:
  - Lessons: retention up 32 percent (Covenant Eyes)
  - Commit and Reflect: adoption up 26 percent (Covenant Eyes)
  - Sysco B2B platforms: conversion up 70 percent
  - plus Academy Favorites once decision 1 settles the number.
  `metricsLabel` and the strip render need a project slot per metric.
- Card outcomes already name their project ("The Lessons widget boosted retention by 32%", "32 pathways became 13, a 59% reduction"). Recheck every card after the reorder.
- Out of page but same rule: `SHARE_ALT` (L620) and the `share-work.jpg` image show bare "+32% retention, +26% feature adoption, +70% B2B conversion". Update the alt text now; the image needs a re-render (ask whether in this round).
- The resume's first paragraph has bare percentages too; it leaves the page in 1.4, and the PDF is out of scope.

### 1.6 Resume readable by LLMs, invisible to people
Most of this already exists: `resume.md` and `llms-full.txt` (resume plus every case study) are generated and linked from `llms.txt`; the Ask function reads `llms-full.txt`.
- `files()` sitemap: add `resume.md`, `llms.txt`, `llms-full.txt` URLs (today it lists only HTML pages).
- `llms.txt`: make sure `resume.md` is listed in the main section, not only through llms-full.
- Footer AI line: per decision 7.
- Update `content/resume.md` to match the confirmed hero facts (decision 1), so the PDF, the Markdown and the Ask box agree. The PDF itself needs Carlos's re-export if facts change.
- Ask box check: it reads the live site, so verify after deploy with three questions (Academy result, years at Sysco, team size at Covenant Eyes).

### "Skip" framing (acceptance check)
The root game stays the root. Only the words change.
- `index.html:76` button "Skip the game, read the case studies" becomes a straight door, for example "Read the case studies" (wording for Carlos). Keep the id `qv-btn` and the orbit animation.
- `content/site.json` about body: rewrite the last line without "Skip".
- `src/ui/overlays.ts:255` regex matches the old words for the phone version; update it in the same change or the phone about text breaks.
- `src/main.ts:126` analytics event name `skip_button`: keep, so PostHog history stays continuous.
- `content/worlds/portfolio.json` article sections 2 and 10 describe the old button and the JFK hero in the present tense. Update after the hero ships (also its `work-hero.jpg` screenshot). Section 9's "skip link" is history and can stay.

## Order of work
1. Carlos answers the blockers above.
2. Content first: `work-index.json` (hero, metrics, order, side projects), `resume.md`, worlds platform strings.
3. Generator: hero, order, side projects section, resume block out, footer, sitemap.
4. CSS pass: eyebrows, mono, dots, type scale, button spec.
5. Game wording: "Skip" button, about text, overlay regex.
6. Verify locally (`npm run dev`, then `npm run build`): /work first screen at 1440x900, 1280x800 and phone; every percentage on /work has its project; no `qv-label`, `qv-kicker` or `·` in the rendered /work HTML; resume.md, llms.txt and sitemap.xml contents; the game loads, starts, enters World 1 and the case studies button opens /work.
7. Ask Carlos before the commit and push to main (it deploys). Then check the Ask box on the live site.
8. Design log entry for each round of his reactions (`docs/design-log.md`).

## Acceptance checks (from the action plan)
- First screen of /work: name, role, claim, email, Ask box. No joke, no eyebrow, no mono decoration, no dot dividers.
- "Skip" does not frame the case studies anywhere.
- No bare percentage on /work without its project and measure.
- Resume on the page only as a PDF download; full text in resume.md and llms-full.txt, reachable from llms.txt and the sitemap; the Ask box still answers resume questions accurately.
- The game at the root loads and plays as before.
- llms.txt and the Ask box still work.
