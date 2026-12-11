// A cursor lens for the ask card and its overlay: around the arrow, a large, invisible, softly
// irregular shape uncovers a faint, grainy grid underneath, clear in the middle and fading out toward
// its edge. Its outline drifts slowly, like a drop of water settling. Moving it leaves a short wake of
// uncovered grid, and its tint drifts slowly through a pastel rainbow as it travels.
//
// Each frame paints the wake and the lens as soft color, keeps them only where the grid lines and
// grains are, and draws that onto the card.

const PALETTE = ['#ff4fa3', '#9b5cff', '#3d7bff', '#2fd47a', '#ffd23f', '#ff8a2a', '#ff3b3b']; // pink, purple, blue, green, yellow, orange, red
// On the dark page soft pastels show up well; on the light page they vanish into the cream, so there
// the colors stay closer to full strength and the grid is drawn stronger.
const PASTEL = { dark: 0.42, light: 0 }; // how far each color is mixed toward white
const DEEPEN = { dark: 0, light: 0.22 }; // and how far toward black, so yellow still shows on cream
const TTL = 410; // ms the wake lingers behind the lens
const RADIUS = 110; // px, the lens
const GRID_ALPHA = { dark: 0.55, light: 1 };
const WAKE_STEP = 14; // px between the wake's soft discs
const COLOR_PER_PX = 1 / 650; // one palette step every 650px of travel: a slow drift
const GRID = 14; // px between grid lines
const TILE = 8; // grid cells per side of the texture tile, so the sand doesn't visibly repeat
const FADE = 220; // ms for the lens to open when the pointer arrives, or close when it leaves

interface Point {
  x: number;
  y: number;
  t: number;
  c: number;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const stops = (white: number, black: number) => PALETTE.map(rgb).map((c) => c.map((v) => (v + (255 - v) * white) * (1 - black)));
const STOPS_DARK = stops(PASTEL.dark, DEEPEN.dark);
const STOPS_LIGHT = stops(PASTEL.light, DEEPEN.light);
const darkScheme = matchMedia('(prefers-color-scheme: dark)');
let STOPS = darkScheme.matches ? STOPS_DARK : STOPS_LIGHT;
darkScheme.addEventListener('change', () => (STOPS = darkScheme.matches ? STOPS_DARK : STOPS_LIGHT));
function colorAt(c: number, alpha = 1): string {
  const n = STOPS.length;
  const i = Math.floor(c) % n;
  const f = c - Math.floor(c);
  const a = STOPS[i];
  const b = STOPS[(i + 1) % n];
  return `rgba(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')},${alpha})`;
}

/** A soft disc of color: full in the middle, fading to nothing at its edge. */
function softDisc(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: number, alpha: number) {
  const fill = g.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, colorAt(c, alpha));
  fill.addColorStop(0.15, colorAt(c, alpha * 0.92));
  fill.addColorStop(0.45, colorAt(c, alpha * 0.5));
  fill.addColorStop(0.75, colorAt(c, alpha * 0.15));
  fill.addColorStop(1, colorAt(c, 0));
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/**
 * The lens itself: one soft disc gently squashed and turning, with two smaller soft discs drifting
 * around inside its edge. Together they make an outline that is round-ish but never quite a circle.
 */
function softBlob(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: number, alpha: number, t: number) {
  const squash = 0.07 * Math.sin(t * 0.0006);
  g.save();
  g.translate(x, y);
  g.rotate(t * 0.00018);
  g.scale(1 + squash, 1 - squash);
  softDisc(g, 0, 0, r, c, alpha);
  g.restore();
  const a1 = t * 0.00041 + 1.1;
  const a2 = -t * 0.00029 + 3.9;
  softDisc(g, x + Math.cos(a1) * r * 0.34, y + Math.sin(a1) * r * 0.34, r * 0.6, c, alpha * 0.4);
  softDisc(g, x + Math.cos(a2) * r * 0.3, y + Math.sin(a2) * r * 0.3, r * 0.52, c, alpha * 0.32);
}

/**
 * `skip`: what the lens steps aside for (it closes while the pointer is over one of these), if anything.
 * `peek`: a picture to uncover instead of the grid: the same colored lens and wake, with the picture showing through
 * them (cover-fitted to the host, and tinted a little by the lens' color). A locked case study's card uses it.
 */
export function cursorTrail(host: HTMLElement, skip: string | null = '.qv-ask-go', peek?: string) {
  // a mouse or pen only, and never for people who asked for less motion
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  host.classList.add('qv-trail'); // a plain arrow over the card (src/quickview.css)
  const ctx = canvas.getContext('2d')!;
  const grid = document.createElement('canvas');
  const gg = grid.getContext('2d')!;
  // the picture, when there is one, painted through the lens on its own canvas
  const shown = document.createElement('canvas');
  const sg = shown.getContext('2d')!;
  let img: HTMLImageElement | null = null;
  if (peek) {
    img = new Image();
    img.src = peek;
  }

  let dpr = 1;
  let w = 0;
  let h = 0;
  let patternDark: CanvasPattern | null = null;
  let patternLight: CanvasPattern | null = null;
  const size = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = host.clientWidth;
    h = host.clientHeight;
    for (const c of [canvas, grid, shown]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    // the texture the lens uncovers: hairline grid lines under a fine, even noise
    // one device pixel wide; on the dark page half see-through (very faint), on the light page at full strength
    const cell = Math.round(GRID * dpr);
    const texture = (lines: number, grain: number) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = cell * TILE;
      const g = tile.getContext('2d')!;
      g.fillStyle = `rgba(255,255,255,${lines})`;
      for (let i = 1; i <= TILE; i++) {
        g.fillRect(i * cell - 1, 0, 1, tile.height);
        g.fillRect(0, i * cell - 1, tile.width, 1);
      }
      const grains = Math.round((tile.width * tile.height) / 3.5);
      for (let i = 0; i < grains; i++) {
        g.fillStyle = `rgba(255,255,255,${((0.04 + Math.random() * 0.22) * grain).toFixed(2)})`;
        g.fillRect(Math.floor(Math.random() * tile.width), Math.floor(Math.random() * tile.height), 1, 1);
      }
      return gg.createPattern(tile, 'repeat');
    };
    patternDark = texture(0.55, 1);
    patternLight = texture(1, 1.8);
  };
  size();
  new ResizeObserver(size).observe(host);

  const points: Point[] = []; // the wake
  let hue = Math.random() * PALETTE.length;
  let frame = 0;
  let last = 0;
  // the lens: where the pointer is, and how open it is (0 to 1)
  let inside = false;
  let away = true;
  let lx = 0;
  let ly = 0;
  let open = 0;

  function draw() {
    const now = performance.now();
    const dt = last ? Math.min(now - last, 100) : 16;
    last = now;
    while (points.length && now - points[0].t > TTL) points.shift();
    open += ((inside ? 1 : 0) - open) * (1 - Math.exp(-dt / FADE));
    const r = RADIUS * (0.6 + 0.4 * open);

    // the grid: the wake, then the lens, as soft color...
    gg.setTransform(dpr, 0, 0, dpr, 0, 0);
    gg.clearRect(0, 0, w, h);
    for (const p of points) {
      const life = 1 - (now - p.t) / TTL;
      if (life > 0) softDisc(gg, p.x, p.y, r * (0.55 + 0.45 * life), p.c, 0.35 * life * life);
    }
    if (open > 0.01) softBlob(gg, lx, ly, r, hue, open, now);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (img) {
      // ...with the picture showing where the lens is, and its color washed over it
      if (img.complete && img.naturalWidth) {
        sg.setTransform(1, 0, 0, 1, 0, 0);
        sg.globalCompositeOperation = 'source-over';
        sg.clearRect(0, 0, shown.width, shown.height);
        sg.drawImage(grid, 0, 0);
        sg.globalCompositeOperation = 'source-in';
        const k = Math.max(shown.width / img.naturalWidth, shown.height / img.naturalHeight);
        const iw = img.naturalWidth * k;
        const ih = img.naturalHeight * k;
        sg.drawImage(img, (shown.width - iw) / 2, (shown.height - ih) / 2, iw, ih);
        sg.globalCompositeOperation = 'source-atop';
        sg.globalAlpha = 0.28;
        sg.drawImage(grid, 0, 0);
        sg.globalAlpha = 1;
        sg.globalCompositeOperation = 'source-over';
        ctx.drawImage(shown, 0, 0);
      }
    } else {
      // ...kept only where the grid lines and grains are
      gg.setTransform(1, 0, 0, 1, 0, 0);
      gg.globalCompositeOperation = 'destination-in';
      gg.fillStyle = (darkScheme.matches ? patternDark : patternLight)!;
      gg.fillRect(0, 0, grid.width, grid.height);
      gg.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = darkScheme.matches ? GRID_ALPHA.dark : GRID_ALPHA.light;
      ctx.drawImage(grid, 0, 0);
      ctx.globalAlpha = 1;
    }

    // keep going while there's a wake, a lens on the card, or one still closing
    if (points.length || inside || open > 0.01) {
      frame = requestAnimationFrame(draw);
    } else {
      frame = 0;
      last = 0;
      open = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  const run = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  host.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    // over a button (or the like) the lens closes, so the control stands on its own
    if (skip && (e.target as Element).closest(skip)) {
      inside = false;
      away = true;
      run();
      return;
    }
    inside = true;
    // the size watcher can miss a host that was built off the page (the overlay), so check here too
    if (host.clientWidth !== w || host.clientHeight !== h) size();
    const r = host.getBoundingClientRect();
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events.length ? events : [e]) {
      const x = ((ev.clientX - r.left) / r.width) * w;
      const y = ((ev.clientY - r.top) / r.height) * h;
      if (!away) {
        hue += Math.hypot(x - lx, y - ly) * COLOR_PER_PX;
        // the wake: a soft disc left behind every few pixels
        const prev = points[points.length - 1];
        if (!prev || Math.hypot(x - prev.x, y - prev.y) >= WAKE_STEP) points.push({ x, y, t: performance.now(), c: hue });
      }
      away = false;
      lx = x;
      ly = y;
    }
    run();
  });
  // leaving the card closes the lens
  host.addEventListener('pointerleave', () => {
    inside = false;
    away = true;
    run();
  });
}
