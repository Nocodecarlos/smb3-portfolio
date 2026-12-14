# Design log

How Carlos's judgment shaped what the AI made. Newest first.

## Dec 14, 2026: Not a quiver, a bounce: only one or two strings

**[Designer's eye] [Motion] [Mistake]**

1. **What I had built:** every snip plucked all the blue strings left, with a tight quiver (2.8 times a second).
2. **What Carlos saw:** "ugh no if they all quiver it looks broken, let just one and two carry the animation, and the quiver is too tight, I want more of a bounce up and down as if the weight from the dead paper was pushing them down and they are bouncing back in place."
3. **What his eye caught:** when everything moves at once, the motion reads as a glitch, not a reaction. He also gave the motion a cause: weight. The paper lands on a string and pushes it down; the string springs back. That decides who moves (the strings under the cut) and how (down first, slow, then back).
4. **Result:** each snip weighs on only the one or two blue strings just under it. The first takes most of the weight. They dip, rebound past rest and settle in under a second, at about 1.4 bounces a second instead of 2.8. A new bounce waits until the last has mostly settled, so one or two strings move at a time (measured: one to three during the cutting, where all of them moved before). My first pass of this fix still let bounces pile up, with about 14 strings moving at once; the one-at-a-time gate fixed it.

## Dec 14, 2026: The blue strings quiver at each cut

**[Designer's eye] [Motion]**

1. **What I had built:** the blue paths held still while the red ones were snipped, and only moved afterwards, when they smoothed out into the tidy flow (which overlapped with the last strips still falling).
2. **What Carlos saw:** "I love the animation of the blue lines bouncing up and down as the other ones fall, lets make it subtle but they happen as the other gets cut."
3. **What his eye caught:** a movement I had made only as a transition. He saw that it could be a reaction: the strings that stay should feel each cut, so the scene reads as one connected system, not separate effects.
4. **Result:** every snip plucks the blue strings that are left. They quiver like plucked strings with their ends held at the dots, about 2.8 times a second, and settle within about a second. Strings near the cut move most, up to about 1.4 units in a 64-unit drawing, so it stays subtle. Quick cuts build on each other a little but are capped. The quiver stops when the tidy-up takes over.

## Dec 14, 2026: Softer red, shorter snip

**[Designer's eye] [Colour] [Motion]**

1. **What I had built:** the cut paths and their falling strips in a bright alarm red (#e0533d), with the cutting phase taking about 3 seconds and each strip about 2 seconds to fall.
2. **What Carlos asked for:** "make the red less bright more subtle and the animation a bit shorter."
3. **What his eye caught:** the bright red shouted "error" next to the calm blue paths, when the story is a considered cut, not a failure; and the loop had grown long enough to drag.
4. **Result:** a muted terracotta (#c98674 on sand, #b77b70 on midnight), with the cut lines at 85% opacity. Shorter everywhere: the tangle shows for 2.4s instead of 3, cuts come 100 to 140ms apart, the red holds 180ms before the snip, and strips fall in 1.1 to 1.5s over a shorter drop. The whole loop is about 2.5 seconds shorter.

## Dec 14, 2026: Finessing the snip: short strips that flutter

**[Designer's eye] [Motion] [Craft]**

1. **What I had built:** each cut path split in two; each half drooped from its end dot, then dropped straight down and faded.
2. **What Carlos asked for:** "the strips falling should be shorter and 'wave' through the air as they fall, a little more movement."
3. **What his eye caught:** half a path is a long stiff stick; it falls like a rod, not paper. Paper is light: it sways and tilts as it drifts.
4. **What I built, and a miss on the way:** each cut path now comes apart into 5 to 7 short strips, starting at the scissors and spreading outward. Each strip falls at a near-steady speed, swaying side to side and tilting with each swing like a leaf, then fades before the bottom. My first pass overdid it: about 100 strips tilting up to 45 degrees at once read as a pile of sticks. I eased the tilt to 10 to 20 degrees, slowed the cuts (150 to 200ms apart, so each snip can be seen), thinned the strips and staggered them more.

## Dec 14, 2026: Hero centered

**[Designer's eye] [Layout]**

1. **What I had built:** hero C left-aligned to the page column (name line, claim, full-width Ask box, starters), with "or read through" at the left under it.
2. **What Carlos asked for:** "Center align the hero opening and the read through cta."
3. **What changed:** the name and role line, the claim, the three starters and "or read through" are centered; the Ask box keeps the full column width he set, so it still ends where Play the game ends.
4. **Result:** the first screen reads as one centered statement with the Ask box under it, on desktop and phones.

## Dec 14, 2026: Snipping the sign-up paths; room between the groups; Pause goes wide

**[Designer's eye] [Motion] [Layout] [Craft]**

1. **What I had built:** in the sign-up thumbnail, the paths to cut turned red and faded away. On /work, Covenant Eyes, side projects and the smaller projects sat 112 and 56px apart, and Pause was one of three equal cards in the side projects grid.
2. **What Carlos asked for:** the cut paths should feel cut, "like someone clipping a string of paper with little red papers falling down below... falling onto the ground but fading out before they hit it", so the animation is "more appreciative of the cutting that we did". More breathing room between the main projects, the side projects and the other projects. And Pause full width "in the same format as the main ones", because "it's very cool work... very nicely designed", with the other two side by side below it.
3. **What his eye caught:** a fade says "removed"; a snip says "we chose to cut this", which is the story of the case study. On layout, the groups ran together, and the side project he's proudest of was weighted the same as the rest.
4. **What I built, and a miss on the way:** my first pass dropped both halves of each string together, so a still frame just showed whole red lines sliding down; the cut didn't read. Now each string turns red, splits where the scissors go in, each half droops from the end it still hangs on (the start dot, the end dot), lets go and falls, with three red scraps from the cut, all fading before the bottom. The groups sit 176px apart (112px on phones), each under a rule; Pause leads its section as a wide card; This Portfolio and Launch the Capy share a row under it.

## Dec 14, 2026: Email out of the hero, Ask box to the column edge

**[Designer's eye] [Layout] [Interaction]**

1. **What I built:** hero C with the full email address on the name line (the plan asked for it on the first screen), a blue key showing the address in Say hi, and the Ask box capped at 760px, so its third starter wrapped to a second row.
2. **What Carlos said:** hide the email "within a mail to link... just like email me", because "I don't want to get bombarded with spam", and remove it from the hero: "Don't think we need it there." And on wide screens, "stretch the input bar all the way to the end edge of the container, which is right where the play the game button ends", which "will give you the space to put in the [third] chip out on the same row".
3. **What his eye caught:** the address cost more than it earned: a spam magnet and clutter in the hero line. And the Ask box stopped short of the column the header already defines, leaving a ragged right edge and a wrapped starter.
4. **Result:** the name line is just name and role; Say hi has an "Email me" button whose address isn't in the page until someone reaches for it; the Ask box lines up with Play the game and the three starters sit on one row.

## Dec 14, 2026: Picking the hero, buttons and type for /work

**[Designer's eye] [Typography] [Layout] [Systems] [Craft]**

1. **What I proposed:** an options page (`docs/design-options/round-1.html`) with three hero layouts (stack, two columns, claim as headline), three button specs (key, flat ink, pill and link) and two type scales (editorial 52/36/25/18/15, compact 42/33/21/17/14 with sans card titles).
2. **What Carlos chose:** hero C, buttons A, type scale 2. Three changes of his own: "resume must be plain no boundbox" (Resume is a text link with an icon, not a key); card titles in "Source Serif 4, semi bold" instead of the sans I proposed; and "add the carved-in effect in both light and dark mode the same way we do in Pause Apps headings". Then: "I don't want to lose the hover colorful effect that we had before" (the pastel grid lens over the hero).
3. **What his eye caught:** my scale 2 split headings between serif and sans, which weakened the type system; he kept one heading face. The carve ties the site to Pause's craft instead of a generic emboss: I ported his own CarvedTitle values (dark wall, lit floor, lit lip, soft ridge, scaled by size / 27, the #787272 midnight wall he tuned) to SVG filters. And a Resume key next to "Play the game" competed with it; a plain link ranks it right.
4. **Result:** one heading face, one button spec, five type sizes plus the hero claim, headings carved in both themes, and the hero's grid lens kept.

**Also from him:** Commit and Reflect is "26% increase in adoption", not "26 percent adoption" as the hero first said.

## Dec 14, 2026: Hero facts checked against the resume

**[Designer's eye] [Voice]**

1. **What I proposed:** I flagged that the new hero copy and the site's resume disagreed (Academy sign-ups 28% vs 10%, Sysco start year, Rhino's founding year), and when I updated the resume I added the hero's Sysco Studio line to it.
2. **What Carlos said:** the hero was right on Academy (28%) and Sysco (2017, product design from 2019); Rhino was founded in 2018. On Sysco Studio: "drop it from the portfolio itself. I don't have anything on that to show."
3. **What he changed:** Sysco Studio came out of the hero and the site resume. I proposed a replacement line, "Earlier I was at Sysco, where I started in 2017 and moved into product design in 2019," and he approved it as written.
4. **Why it's better:** a claim with nothing behind it invites a question he can't answer with work. The portfolio now only names what it can show, and the hero, the resume and the Ask box all say the same thing.

**[Mistake]** I copied Sysco Studio into the resume because it was in the hero copy, without asking if he could back it up.

## Dec 14, 2026: Design feedback round 1 (mentor review of /work)

**[Designer's eye] [Systems] [Typography] [Voice]**

1. **What I had built (with Carlos, over earlier rounds):** a /work page that opened on a JFK parody quote over the Ask box, small caps DM Mono labels above every section and card, dot separated meta lines, about ten different button styles, bare percentages in a metrics strip, and the full resume folded at the bottom of the page.
2. **What was seen:** Adam Perlis, Carlos's mentor, said the site reads as AI produced at a glance, and named the tells: eyebrow labels, mono used as decoration, dot dividers and default looking buttons. He also said UI is Carlos's weakest point, and to use AI without letting it manage the design.
3. **What Carlos decided:** keep the game at the root and the Ask box in the hero (he sees the Ask box as a differentiator); replace the joke with a plain name, role and claim; put the email on the first screen; lead with Covenant Eyes and push side projects down; anchor every number to a named project. His catch on the resume: it was on the page for LLMs, not for people, so it moves to the machine readable files instead of being deleted.
4. **Why it's better:** each of those defaults was a model choice nobody had specified. The fix is a rule: every visual choice comes from a constraint a person wrote, and anything not covered is asked, not defaulted. Plan: `docs/design-feedback-round-1.md`.

**[Mistake]** The eyebrows, decorative mono, dot dividers and uncoordinated buttons were my defaults, carried from one round to the next without being questioned.
