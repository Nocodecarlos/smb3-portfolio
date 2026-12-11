import { track } from './analytics';

// A case study's whiteboard explainer, in an overlay. A "Watch" chip on its card, or its poster on the case study's own
// page, carries data-explainer (the path of the files, scripts/agent-pages.ts): <path>-light.mp4 / -dark.mp4, with a
// matching .jpg poster, whichever fits the page's color scheme. Nothing downloads until someone taps.
// It plays with sound at once (the tap allows it; the captions are in the picture). Esc, the X or a tap outside closes it,
// and when it ends the screen offers the way on: to the case study (or, from its own page, back to reading) or to watch again.

const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** `urls` stands in for the public files: a sealed video (src/lock.ts) is opened with the password and handed over as a blob. */
export function openExplainer(from: HTMLElement, urls?: { video: string; poster: string }) {
  open(from, urls);
}

function open(from: HTMLElement, urls?: { video: string; poster: string }) {
  const { explainer: base = '', slug = '', title = '', href = '', cta = 'Read the case study' } = from.dataset;
  const theme = dark() ? 'dark' : 'light';
  const poster = urls?.poster ?? `${base}-${theme}.jpg`;
  const videoSrc = urls?.video ?? `${base}-${theme}.mp4`;
  const root = document.createElement('div');
  root.className = 'qv-vid';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', `${title}: the short version, a video`);
  root.innerHTML = `
    <div class="qv-vid-box">
      <video playsinline controls controlslist="nodownload" preload="auto"></video>
      <button class="qv-vid-x" type="button" aria-label="Close the video"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="qv-vid-end" hidden>
        ${href ? `<a class="qv-vid-go" href="${href}">${cta}<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>` : `<button class="qv-vid-go" type="button" data-close>Keep reading</button>`}
        <button class="qv-vid-again" type="button">Watch again</button>
      </div>
    </div>`;
  document.body.appendChild(root);
  document.documentElement.classList.add('qv-vid-open');

  const video = root.querySelector('video')!;
  video.poster = poster;
  video.src = videoSrc;
  const end = root.querySelector<HTMLElement>('.qv-vid-end')!;
  const x = root.querySelector<HTMLButtonElement>('.qv-vid-x')!;

  const close = () => {
    track('explainer_close', { slug, at: Math.round(video.currentTime) });
    video.pause();
    root.remove();
    document.documentElement.classList.remove('qv-vid-open');
    document.removeEventListener('keydown', keys, true);
    from.focus({ preventScroll: true });
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      // keep the focus inside the overlay
      const items = [...root.querySelectorAll<HTMLElement>('button, a[href], video')].filter((el) => !el.closest('[hidden]'));
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    }
  };
  document.addEventListener('keydown', keys, true);
  x.addEventListener('click', close);
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === root || t.closest('[data-close]')) close();
  });
  root.querySelector('.qv-vid-again')!.addEventListener('click', () => {
    end.hidden = true;
    video.currentTime = 0;
    void video.play();
  });
  video.addEventListener('play', () => (end.hidden = true));
  video.addEventListener('ended', () => {
    end.hidden = false;
    track('explainer_done', { slug });
    root.querySelector<HTMLElement>('.qv-vid-go')!.focus();
  });

  track('explainer_play', { slug, theme });
  void video.play().catch(() => video.focus()); // blocked somehow: the controls are there to press
  x.focus({ preventScroll: true });
}

export function setupExplainers() {
  document.addEventListener('click', (e) => {
    const trigger = (e.target as Element).closest<HTMLElement>('[data-explainer]');
    if (trigger) {
      e.preventDefault();
      open(trigger);
    }
  });
}
