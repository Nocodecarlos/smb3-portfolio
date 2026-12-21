// Other work: the cards (layout rework, Stage 2). They are dropped on a table when the section scrolls into view:
// one collecting cascade, random order, each landing at a slight random angle and overlapping its neighbours.
// A card flips on click, tap or Enter to show its back; with a mouse it can also be dragged around.
// With prefers-reduced-motion set nothing falls: the cards appear already settled, and still flip.
// Without scripts the cards sit in a plain wrapping row.
const deck = document.querySelector<HTMLElement>('.qv-deck');
if (deck) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = [...deck.querySelectorAll<HTMLElement>('.qv-mcard')];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const msOf = (name: string) => parseFloat(getComputedStyle(document.body).getPropertyValue(name)) || 700;
  let z = 1;
  let fell = false;

  const spot = new Map<HTMLElement, { x: number; y: number; r: number }>();
  const place = (c: HTMLElement) => {
    const p = spot.get(c)!;
    c.style.left = `${p.x}px`;
    c.style.top = `${p.y}px`;
    c.style.transform = `rotate(${p.r}deg)`;
  };

  /** the table: a loose grid, each card pushed off its cell and turned a little, so they overlap like a spill */
  const scatter = (keep = false) => {
    const W = deck.clientWidth;
    const S = parseFloat(getComputedStyle(cards[0]).width);
    const cols = Math.max(2, Math.min(4, cards.length, Math.floor(W / (S * 0.95))));
    const step = Math.min(S * 1.02, (W - S) / Math.max(1, cols - 1));
    const rows = Math.ceil(cards.length / cols);
    const left = (W - (step * (cols - 1) + S)) / 2;
    const order = keep ? cards : [...cards].sort(() => Math.random() - 0.5);
    order.forEach((c, i) => {
      const old = spot.get(c);
      const col = cards.indexOf(c) % cols, row = Math.floor(cards.indexOf(c) / cols);
      spot.set(c, {
        x: Math.max(0, Math.min(W - S, left + col * step + (old && keep ? old.x - (left + col * step) : rnd(-S * 0.1, S * 0.1)))),
        y: row * step * 0.92 + rnd(0, S * 0.12),
        r: old && keep ? old.r : rnd(-11, 11),
      });
      c.style.zIndex = String(i + 1);
    });
    deck.style.height = `${(rows - 1) * step * 0.92 + S * 1.16}px`;
    cards.forEach(place);
  };

  deck.classList.add('is-table');
  scatter();
  let width = deck.clientWidth;
  new ResizeObserver(() => {
    if (deck.clientWidth === width) return;
    width = deck.clientWidth;
    scatter(true);
  }).observe(deck);

  const fall = () => {
    if (fell) return;
    fell = true;
    const drop = Math.min(innerHeight * 0.7, 560);
    const dur = msOf('--qv-dur-4');
    const ease = getComputedStyle(document.body).getPropertyValue('--qv-ease').trim();
    deck.classList.remove('is-pending');
    [...cards].sort(() => Math.random() - 0.5).forEach((c, i) => {
      const r = spot.get(c)!.r;
      c.animate(
        [
          { transform: `translateY(${-drop - rnd(0, 120)}px) rotate(${r + rnd(-40, 40)}deg)`, opacity: 0 },
          { opacity: 1, offset: 0.25 },
          { transform: `rotate(${r}deg)`, opacity: 1 },
        ],
        { duration: dur, delay: i * rnd(110, 190), easing: ease, fill: 'backwards' },
      );
    });
  };

  if (!calm.matches && 'IntersectionObserver' in window) {
    deck.classList.add('is-pending');
    const io = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        io.disconnect();
        fall();
      },
      { threshold: 0.3 },
    );
    io.observe(deck);
  }

  // flipping: one face is live at a time
  const sync = (c: HTMLElement) => {
    const on = c.classList.contains('is-flipped');
    c.querySelector('.qv-mfront')!.toggleAttribute('inert', on);
    c.querySelector('.qv-mback')!.toggleAttribute('inert', !on);
  };
  const flip = (c: HTMLElement) => {
    c.classList.toggle('is-flipped');
    sync(c);
    c.style.zIndex = String(++z + cards.length);
  };
  cards.forEach(sync);

  let dragged = false;
  deck.addEventListener('click', (e) => {
    if (dragged) { dragged = false; return; }
    const t = e.target as Element;
    const c = t.closest<HTMLElement>('.qv-mcard');
    if (!c || t.closest('a')) return;
    flip(c);
    if (c.classList.contains('is-flipped')) c.querySelector<HTMLElement>('.qv-mflip')?.focus({ preventScroll: true });
    else c.querySelector<HTMLElement>('.qv-mfront')?.focus({ preventScroll: true });
  });

  // dragging: mouse and pen only. A finger on a card scrolls the page, and a tap flips it.
  deck.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const c = (e.target as Element).closest<HTMLElement>('.qv-mcard');
    if (!c || (e.target as Element).closest('a, .qv-mflip')) return;
    const p = spot.get(c)!;
    const sx = e.clientX, sy = e.clientY, ox = p.x, oy = p.y;
    let moved = false;
    const move = (m: PointerEvent) => {
      const dx = m.clientX - sx, dy = m.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { moved = true; c.classList.add('is-drag'); c.style.zIndex = String(++z + cards.length); }
      p.x = Math.max(-20, Math.min(deck.clientWidth - c.offsetWidth + 20, ox + dx));
      p.y = Math.max(-20, Math.min(deck.clientHeight - c.offsetHeight + 20, oy + dy));
      c.style.left = `${p.x}px`;
      c.style.top = `${p.y}px`;
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      c.classList.remove('is-drag');
      if (moved) { dragged = true; setTimeout(() => (dragged = false), 0); }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
}
