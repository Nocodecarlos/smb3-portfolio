// The SMB3 opening: a felt curtain covers the screen while the game loads.
// A sign on it says who this is; its Play button (or any key) raises the curtain
// to reveal the title, and its other button goes to the /work case studies.

let raised = false;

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
    curtain.classList.add('up');
    curtain.addEventListener('transitionend', () => curtain.remove(), { once: true });
  };
  // with the sign on it, the curtain waits for Play (or a key) instead of rising on its own
  const sign = curtain.querySelector('.marquee');
  const timer = sign ? 0 : window.setTimeout(lift, delay);
  // the key or click that hurries the curtain shouldn't also pick a hero behind it
  const hurry = (e: Event) => {
    // the case-studies link leaves for /work, and Tab moves between the sign's two buttons
    if ((e.target as HTMLElement).closest?.('.marquee a') || (e instanceof KeyboardEvent && (e.key === 'Tab' || e.key === 'Shift'))) return;
    // on the sign, only its Play button lifts the curtain
    if (e.type === 'pointerdown' && sign?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.marquee-btn.play')) return;
    e.stopPropagation();
    window.clearTimeout(timer);
    curtain.classList.add('fast');
    lift();
  };
  window.addEventListener('keydown', hurry, true);
  window.addEventListener('pointerdown', hurry, true);
  if (wantsPlay) {
    curtain.classList.add('fast');
    lift();
  }
}
