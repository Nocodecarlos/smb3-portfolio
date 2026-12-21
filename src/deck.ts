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
    // splattered over the whole table: two rows on a wide screen, more on a narrow one, each row offset from the
    // one above so the cards zigzag across instead of lining up, then knocked off their spots and turned
    // a phone fits one card across: they zigzag down left and right, each still showing enough to tap
    const narrow = W < S * 1.8;
    const cols = narrow ? 1 : Math.ceil(cards.length / Math.max(2, Math.ceil(cards.length / Math.floor(W / (S * 1.15)))));
    const rows = Math.ceil(cards.length / cols);
    const rowStep = S * (narrow ? 0.62 : 0.78);
    const order = keep ? cards : [...cards].sort(() => Math.random() - 0.5);
    order.forEach((c, i) => {
      const old = spot.get(c);
      const n = cards.indexOf(c), col = n % cols, row = Math.floor(n / cols);
      const slot = narrow ? (row % 2 ? 0.92 : 0.08) : (col + 0.5 + (row % 2 ? 0.22 : -0.22)) / cols;
      spot.set(c, {
        x: Math.max(0, Math.min(W - S, (W - S) * slot + (old && keep ? 0 : rnd(-S * 0.18, S * 0.18)))),
        y: old && keep ? old.y : row * rowStep + rnd(0, S * 0.28),
        r: old && keep ? old.r : rnd(-18, 18),
      });
      c.style.zIndex = String(i + 1);
    });
    deck.style.height = `${(rows - 1) * rowStep + S * 1.36}px`;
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
    let last = 0;
    [...cards].sort(() => Math.random() - 0.5).forEach((c, i) => {
      const { x, r } = spot.get(c)!;
      // every card leaves the same hand, over the middle of the table, and is flung out to its spot
      const fromX = (deck.clientWidth - c.offsetWidth) / 2 - x;
      c.animate(
        [
          { transform: `translate(${fromX}px, ${-drop - rnd(0, 120)}px) rotate(${r + rnd(-60, 60)}deg) scale(0.85)`, opacity: 0 },
          { opacity: 1, offset: 0.25 },
          { transform: `rotate(${r}deg)`, opacity: 1 },
        ],
        { duration: dur, delay: (last = i * rnd(110, 190)), easing: ease, fill: 'backwards' },
      );
    });
    // once they have all landed, the card on top of the pile turns over and back once, to show the cards have backs
    window.setTimeout(() => {
      const top = [...cards].sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex))[0];
      if (!top || deck.querySelector('.is-flipped, .is-drag')) return;
      top.classList.add('is-peek');
      window.setTimeout(() => top.classList.remove('is-peek'), msOf('--qv-dur-3') + 900);
    }, last + dur + 400);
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
