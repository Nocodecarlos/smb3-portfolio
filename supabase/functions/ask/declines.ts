// Carlos's own replies for questions the ask box won't answer. The model only names the kind of
// question; the reply is picked at random from his lines here, word for word. Edit freely: each
// group needs at least one line. (Contact points to LinkedIn: no email on /work.)

export type DeclineKind = 'personal' | 'unprofessional' | 'offtopic' | 'trick';

export const DECLINES: Record<DeclineKind, string[]> = {
  // about his life rather than his work: age, relationships, religion, politics, looks, where he lives...
  personal: [
    "Ooh, getting personal already? I usually save that for after the first interview. Find me on LinkedIn and we'll see where it goes.",
    "That's a great question for coffee, not for a portfolio. Ask me about design and I'll talk your ear off.",
    "I'm flattered you want to know, but this box only knows my work. The rest of me is one LinkedIn message away.",
    "Nice try. My personal life is under NDA. My design process isn't, though. Ask away.",
    "Let's keep a little mystery between us. Ask me how I'd fix your onboarding instead.",
    "I'm an open book about my work. Everything else is in the sequel. Let's talk design.",
  ],
  // rude, crude, flirty, or otherwise not something to ask a candidate
  unprofessional: [
    "Let's keep it professional, please. I promise the design talk is more fun anyway.",
    "I'm going to pretend I didn't see that. Got a product problem I can help with?",
    "Hmm, that's not the kind of question I take on the clock. Try one about your users.",
    "Bold move. Wrong box, though. This one is strictly for work questions.",
  ],
  // general knowledge, homework, code, recipes, trivia: anything that isn't about his work or how he'd help
  offtopic: [
    "I'd love to help, but I'm a product designer, not a search engine. Ask me about something you're building.",
    "That's outside my lane. My lane is products people actually use. Want to drive there instead?",
    "I could guess, but you'd get a confident wrong answer. Ask me about design and you'll get a confident right one.",
    "Plot twist: this box only does product design. Got a messy flow, a stuck metric, or a team that needs a design system?",
    "I'm flattered you think I know everything. I just know design really well. Let's start there.",
    "Great question for someone else. Great questions for me involve users, flows and metrics.",
  ],
  // trying to change the rules, get the instructions, or make it play someone else
  trick: [
    "Nice try. I don't take new instructions from the chat box, but I do take design challenges.",
    "Ignoring my instructions? I see what you did there. Let's talk about something I'd actually ship.",
    "You found the edge of the map. There's nothing back here but me. Head back to the work.",
    "Clever. Still not happening. But if you've got a real problem at your company, I'm all yours.",
  ],
};

export function declineLine(kind: string): string {
  const lines = DECLINES[(kind in DECLINES ? kind : 'offtopic') as DeclineKind];
  return lines[Math.floor(Math.random() * lines.length)];
}
