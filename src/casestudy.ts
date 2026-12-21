// The case study template's two moving parts: the reading progress line and the side nav's current section.
// Both only follow where the reader is; nothing animates, so reduced motion needs no separate path.
const article = document.querySelector<HTMLElement>('.qv-article');
const bar = document.querySelector<HTMLElement>('.qv-progress i');

if (article && bar) {
  let ticking = false;
  const update = () => {
    ticking = false;
    const r = article.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    // the progress line follows the story; it rests at zero while another view (Highlights, Listen) is showing
    const p = r.height === 0 ? 0 : Math.min(1, Math.max(0, -r.top / Math.max(span, 1)));
    bar.style.transform = `scaleX(${p})`;
  };
  const on = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', on, { passive: true });
  window.addEventListener('resize', on);
  update();
}

const links = [...document.querySelectorAll<HTMLAnchorElement>('.qv-sidenav a')];
if (article && links.length) {
  const heads = links.map((a) => document.getElementById(a.getAttribute('href')!.slice(1)));
  let queued = false;
  // a section is current from when its heading passes the top quarter of the window until the next one does
  const mark = () => {
    queued = false;
    let cur = -1;
    heads.forEach((h, i) => {
      if (h && h.getBoundingClientRect().top < window.innerHeight * 0.25) cur = i;
    });
    links.forEach((a, i) => (i === cur ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(mark);
    }
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  mark();
}
