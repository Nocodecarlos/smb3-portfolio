import './quickview.css';
import { initAnalytics, setContext, track } from './analytics';

// The plain /work pages (written at build time by scripts/agent-pages.ts) load
// only this: the case studies' look, a picture zoom like the game's, and the same
// PostHog setup as the game, tagged so the two can be told apart. Its click
// listener already reports the resume download, email, LinkedIn and outbound links.
setContext({ surface: 'work_page' });
void initAnalytics();

// ---- a picture, full size (as in the game's case studies)
let zoom: HTMLElement | null = null;
const closeZoom = () => {
  zoom?.remove();
  zoom = null;
};
function openZoom(img: HTMLImageElement) {
  track('image_enlarged', { src: img.getAttribute('src') ?? '' });
  zoom = document.createElement('div');
  zoom.className = 'qv-zoom';
  zoom.setAttribute('role', 'dialog');
  zoom.setAttribute('aria-label', 'Enlarged image');
  zoom.innerHTML = '<button class="qv-zoom-close" type="button" aria-label="Close image">✕</button><img>';
  const big = zoom.querySelector('img')!;
  big.src = img.currentSrc || img.src;
  big.alt = img.alt;
  zoom.addEventListener('click', (e) => {
    // the picture itself toggles between fitting the screen and its full size
    if (e.target === big) big.classList.toggle('full');
    else closeZoom();
  });
  document.body.appendChild(zoom);
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  // a click outside the open sections menu, or on one of its links, shuts it
  const menu = document.querySelector<HTMLDetailsElement>('details.qv-toc[open]');
  if (menu && (!menu.contains(t) || t.closest('.qv-toc a'))) menu.open = false;
  const pic = t.closest<HTMLImageElement>('.qv-inner figure img');
  if (pic) openZoom(pic);
});
document.addEventListener('keydown', (e) => {
  const pic = (e.target as HTMLElement).matches?.('.qv-inner figure img');
  if (pic && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    openZoom(e.target as HTMLImageElement);
  } else if (e.key === 'Escape') {
    if (zoom) closeZoom();
    else document.querySelector<HTMLDetailsElement>('details.qv-toc[open]')?.removeAttribute('open');
  }
});
