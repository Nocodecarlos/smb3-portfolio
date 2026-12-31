// The Ask companion on /work: Carlos's face in the bottom right corner, from the first screen to the last. While the hero is up he says
// "Don't mind me, I'm just here if you need me."; past it he keeps quiet unless pointed at. The × sends the words away for the rest of
// the visit, and his face stays. A tap opens the conversation in a small panel in the same corner (src/ask.ts).
import { track } from './analytics';

const LINE = "Don't mind me, I'm just here if you need me.";
const KEY = 'qv-buddy-quiet';

/** open: a tap on him. near: a pointer or the keyboard has reached him, so a tap may follow. */
export function setupBuddy(photo: string, open: () => void, near: () => void) {
  const el = document.createElement('div');
  el.className = 'qv-buddy';
  el.innerHTML = `<button type="button" class="qv-buddy-face" aria-label="Ask me a question"><img src="${photo}" alt=""></button>
    <div class="qv-buddy-say"><button type="button" class="qv-buddy-line" tabindex="-1" aria-hidden="true">${LINE}</button><button type="button" class="qv-buddy-x" aria-label="Dismiss this message"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  document.body.append(el);
  const face = el.querySelector<HTMLButtonElement>('.qv-buddy-face')!;
  const tap = () => {
    track('ask_companion_opened');
    open();
  };
  face.addEventListener('click', tap);
  el.querySelector('.qv-buddy-line')!.addEventListener('click', tap);
  el.addEventListener('pointerenter', near, { once: true });
  face.addEventListener('focus', near, { once: true });

  const quiet = () => el.classList.add('is-quiet');
  try {
    if (sessionStorage.getItem(KEY)) quiet();
  } catch { /* private window: he says it again next time */ }
  el.querySelector('.qv-buddy-x')!.addEventListener('click', () => {
    quiet();
    try {
      sessionStorage.setItem(KEY, '1');
    } catch { /* only for this page */ }
    track('ask_companion_dismissed');
    face.focus({ preventScroll: true });
  });

  // on a phone the words sit on top of the cards, so he says them once and lets the cards have the room
  const phone = matchMedia('(max-width: 699px)').matches;
  let said = false;
  const say = () => el.classList.toggle('is-saying', !said && scrollY < innerHeight * 0.5);
  addEventListener('scroll', say, { passive: true });
  // he turns up once the cards are dealt, and speaks a moment later
  const late = scrollY < 10 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => el.classList.add('is-in'), late ? 1700 : 0);
  setTimeout(say, late ? 2300 : 0);
  if (phone) setTimeout(() => ((said = true), say()), 7000);
  return {
    face,
    hide: (h: boolean) => el.classList.toggle('is-busy', h),
  };
}
