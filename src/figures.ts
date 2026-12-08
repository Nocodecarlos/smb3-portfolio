import { track } from './analytics';

// The interactive pieces an article can hold (written by scripts/agent-pages.ts from its ":::" blocks).
// Their buttons arrive hidden: without this script the words still read in full, the dots show where it
// started, and a tall picture still scrolls in its box.

export function setupFigures() {
  // ---- ::: paths: a grid of dots; the button greys out the ones that went away, and says so
  for (const box of document.querySelectorAll<HTMLElement>('[data-paths]')) {
    const btn = box.querySelector<HTMLButtonElement>('.qv-figbtn');
    const num = box.querySelector<HTMLElement>('.qv-paths-num');
    const label = box.querySelector<HTMLElement>('.qv-paths-label');
    if (!btn || !num || !label) continue;
    const d = box.dataset;
    btn.hidden = false;
    btn.addEventListener('click', () => {
      const after = box.classList.toggle('after');
      btn.setAttribute('aria-pressed', String(after));
      num.textContent = (after ? d.numAfter : d.numBefore) ?? '';
      label.textContent = (after ? d.after : d.before) ?? '';
      btn.textContent = (after ? d.showBefore : d.showAfter) ?? '';
      track('paths_toggled', { after });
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
