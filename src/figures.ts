import { track } from './analytics';
import { createCutter } from './pathcut';

// The interactive pieces an article can hold (written by scripts/agent-pages.ts from its ":::" blocks).
// Their buttons arrive hidden: without this script the words still read in full, the dots show where it
// started, and a tall picture still scrolls in its box.

export function setupFigures() {
  // ---- ::: paths: the tangle of paths; the button plays the overview card's cut (src/pathcut.ts) down to the ones that
  // remain, and the button back draws the tangle in again. For people who asked for less motion it swaps the two at once.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const box of document.querySelectorAll<HTMLElement>('[data-paths]')) {
    const btn = box.querySelector<HTMLButtonElement>('.qv-figbtn');
    const pt = box.querySelector<HTMLElement>('[data-pt-art]');
    if (!btn || !pt) continue;
    const d = box.dataset;
    btn.hidden = false;
    const label = (after: boolean) => {
      box.classList.toggle('after', after);
      btn.setAttribute('aria-pressed', String(after));
      btn.textContent = (after ? d.showBefore : d.showAfter) ?? '';
    };
    const cutter = createCutter(pt, {
      loop: false,
      onDone: () => {
        const unit = pt.querySelector('.qv-pt-unit');
        if (unit) unit.textContent = d.after ?? '';
        label(true);
        btn.disabled = false;
      },
    });
    cutter.rest();
    btn.addEventListener('click', () => {
      const after = !box.classList.contains('after');
      track('paths_toggled', { after });
      if (calm) {
        cutter.settled(after);
        label(after);
      } else if (after) {
        btn.disabled = true; // it plays through before it can be flipped back
        cutter.cut();
      } else {
        cutter.tangle();
        label(false);
      }
    });
  }

  // ---- ::: tall: a picture that scrolls in its box until you ask to see all of it
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.qv-tall-btn')) {
    const box = btn.closest('figure')?.querySelector<HTMLElement>('[data-tall]');
    if (!box) continue;
    // the button only shows while the box actually cuts the picture off (on a phone the whole board fits)
    const fit = () => {
      if (!box.classList.contains('open')) btn.hidden = box.scrollHeight <= box.clientHeight + 4;
    };
    box.querySelector('img')?.addEventListener('load', fit);
    new ResizeObserver(fit).observe(box);
    fit();
    btn.addEventListener('click', () => {
      const open = box.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = (open ? btn.dataset.collapse : btn.dataset.expand) ?? '';
      // folding it back up: keep the picture's top in view, not wherever its long bottom left you
      if (!open && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
      if (!open) box.scrollTop = 0;
      track('image_expanded', { open });
    });
  }
}
