// Other work: the cards (layout rework, Stage 2). They are dropped on a table when the section scrolls into view:
// one collecting cascade, random order, each landing at a slight random angle and overlapping its neighbours.
// A card flips on click, tap or Enter to show its back; with a mouse it can also be dragged around.
// On touch screens and narrower windows they sit in a sideways scrolling row instead (see setMode).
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

  // the newest work (work-index.json "onTop") lands last, on top, over the middle of the pile; the rest make the grid under it
  const tops = cards.filter((c) => c.hasAttribute('data-top'));
  const under = cards.filter((c) => !c.hasAttribute('data-top'));
  const topLast = (list: HTMLElement[]) => [...list].sort((a, b) => Number(a.hasAttribute('data-top')) - Number(b.hasAttribute('data-top')));

  /** the table: a loose grid, each card pushed off its cell and turned a little, so they overlap like a spill */
  const scatter = (keep = false) => {
    const W = deck.clientWidth;
    const S = parseFloat(getComputedStyle(cards[0]).width);
    // splattered over the whole table: two rows on a wide screen, more on a narrow one, each row offset from the
    // one above so the cards zigzag across instead of lining up, then knocked off their spots and turned
    const narrow = W < S * 1.8;
    const cols = narrow ? 1 : Math.ceil(under.length / Math.max(2, Math.ceil(under.length / Math.floor(W / (S * 1.15)))));
    const rows = Math.ceil(under.length / cols);
    const rowStep = S * (narrow ? 0.62 : 0.78);
    const order = topLast(keep ? cards : [...cards].sort(() => Math.random() - 0.5));
    order.forEach((c, i) => {
      const old = spot.get(c);
      const t = tops.indexOf(c);
      const n = under.indexOf(c), col = n % cols, row = Math.floor(n / cols);
      const slot = t >= 0 ? (t + 1) / (tops.length + 1) : narrow ? (row % 2 ? 0.92 : 0.08) : (col + 0.5 + (row % 2 ? 0.22 : -0.22)) / cols;
      spot.set(c, {
        x: Math.max(0, Math.min(W - S, (W - S) * slot + (old && keep ? 0 : rnd(-S * 0.18, S * 0.18)))),
        y: old && keep ? old.y : (t >= 0 ? (rows - 1) / 2 : row) * rowStep + rnd(0, S * 0.28),
        r: old && keep ? old.r : rnd(-18, 18),
      });
      c.style.zIndex = String(i + 1);
    });
    deck.style.height = `${(rows - 1) * rowStep + S * 1.36}px`;
    cards.forEach(place);
  };

  // a card on top turns over and back once, to show the cards have backs (skipped if someone already turned or moved one)
  const peek = (c: HTMLElement | undefined) => {
    if (!c || deck.querySelector('.is-flipped, .is-drag')) return;
    c.classList.add('is-peek');
    window.setTimeout(() => c.classList.remove('is-peek'), msOf('--qv-dur-3') + 900);
  };

  // two ways to lay the cards out. With a mouse on a wide screen they are a table you can rearrange. On touch screens
  // and narrower windows, where they can't be dragged and a pile would run into the footer, they sit in a row
  // that scrolls sideways, still turned over with a tap.
  const rowWanted = matchMedia('(max-width: 1023px), (hover: none)');
  let mode = '' as 'table' | 'row' | '';
  const setMode = () => {
    const m = rowWanted.matches ? 'row' : 'table';
    if (m === mode) return;
    mode = m;
    deck.classList.toggle('is-table', m === 'table');
    deck.classList.toggle('is-row', m === 'row');
    if (m === 'table') return scatter();
    deck.style.height = '';
    for (const c of cards) c.style.left = c.style.top = c.style.transform = c.style.zIndex = '';
  };
  setMode();
  rowWanted.addEventListener('change', setMode);
  let width = deck.clientWidth;
  new ResizeObserver(() => {
    if (deck.clientWidth === width) return;
    width = deck.clientWidth;
    if (mode === 'table') scatter(true);
  }).observe(deck);

  const fall = () => {
    if (fell) return;
    fell = true;
    deck.classList.remove('is-pending');
    // in the row nothing falls: the first card shows its back once
    if (mode === 'row') return void window.setTimeout(() => peek(cards[0]), 500);
    const drop = Math.min(innerHeight * 0.7, 560);
    const dur = msOf('--qv-dur-4');
    const ease = getComputedStyle(document.body).getPropertyValue('--qv-ease').trim();
    let last = 0;
    topLast([...cards].sort(() => Math.random() - 0.5)).forEach((c, i) => {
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
    // once they have all landed, the card on top of the pile
    window.setTimeout(() => peek([...cards].sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex))[0]), last + dur + 400);
  };

  if (!calm.matches && 'IntersectionObserver' in window) {
    if (mode === 'table') deck.classList.add('is-pending');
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
    if (mode === 'row') c.style.zIndex = '';
    if (c.classList.contains('is-flipped')) c.querySelector<HTMLElement>('.qv-mflip')?.focus({ preventScroll: true });
    else c.querySelector<HTMLElement>('.qv-mfront')?.focus({ preventScroll: true });
  });

  // dragging: mouse and pen only. A finger on a card scrolls the page, and a tap flips it.
  deck.addEventListener('pointerdown', (e) => {
    if (mode !== 'table' || e.pointerType === 'touch' || e.button !== 0) return;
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
