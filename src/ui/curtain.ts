// The SMB3 opening: a felt curtain covers the screen while the game loads.
// A sign on it says who this is; its Play button (or any key) raises the curtain
// to reveal the title, and its other button goes to the /work case studies.

let raised = false;
/** How long the sign takes to fade away before the curtain rises (the .marquee.gone transition in style.css). */
const SIGN_FADE_MS = 400;

// Play (or a key) pressed while the game is still loading: remembered, and the curtain rises as soon as it's ready
let wantsPlay = false;
const early = (e: Event) => {
  if (raised) return;
  if (e instanceof KeyboardEvent ? e.key === 'Tab' || e.key === 'Shift' || (e.target as HTMLElement).closest?.('.marquee a') : !(e.target as HTMLElement).closest?.('.marquee-btn.play')) return;
  wantsPlay = true;
  document.querySelector('.marquee-btn.play')?.classList.add('waiting');
};
window.addEventListener('keydown', early, true);
window.addEventListener('pointerdown', early, true);

// The game listens for mouse and touch presses on the whole window, not just its canvas, so a press on the
// curtain would also land on whatever is behind it: on the title, the hero under the Play button, which starts
// the game and skips choosing one. Presses on the curtain stay on the curtain.
const curtainEl = document.getElementById('curtain');
for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend']) curtainEl?.addEventListener(type, (e) => e.stopPropagation());

/** Lift the curtain (only the first time; later title visits skip it). */
export function raiseCurtain(delay = 500) {
  if (raised) return;
  raised = true;
  window.removeEventListener('keydown', early, true);
  window.removeEventListener('pointerdown', early, true);
  const curtain = document.getElementById('curtain');
  if (!curtain) return;
  const lift = () => {
    window.removeEventListener('keydown', hurry, true);
    window.removeEventListener('pointerdown', hurry, true);
    // the sign goes first (it fades away), and then the curtain rises on its own
    if (sign) {
      sign.classList.add('gone');
      window.setTimeout(() => curtain.classList.add('up'), SIGN_FADE_MS);
    } else curtain.classList.add('up');
    // only the curtain's own rise (or fade, with reduced motion): the sign's buttons have quick transitions of their
    // own, and theirs bubble up here too, which removed the curtain the moment Play was pressed
    const done = (e: TransitionEvent) => {
      if (e.target !== curtain) return;
      curtain.removeEventListener('transitionend', done);
      curtain.remove();
    };
    curtain.addEventListener('transitionend', done);
  };
  // with the sign on it, the curtain waits for Play (or a key) instead of rising on its own
  const sign = curtain.querySelector<HTMLElement>('.marquee');
  const timer = sign ? 0 : window.setTimeout(lift, delay);
  // the key or click that hurries the curtain shouldn't also pick a hero behind it
  const hurry = (e: Event) => {
    // the case-studies link leaves for /work, and Tab moves between the sign's two buttons
    if ((e.target as HTMLElement).closest?.('.marquee a') || (e instanceof KeyboardEvent && (e.key === 'Tab' || e.key === 'Shift'))) return;
    // on the sign, only its Play button lifts the curtain
    if (e.type === 'pointerdown' && sign?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.marquee-btn.play')) return;
    e.stopPropagation();
    window.clearTimeout(timer);
    // with the sign, Play lets the curtain rise at its own pace, on to choosing a hero; without it, a press hurries it
    if (!sign) curtain.classList.add('fast');
    lift();
  };
  window.addEventListener('keydown', hurry, true);
  window.addEventListener('pointerdown', hurry, true);
  if (wantsPlay) lift();
}
