import Phaser from 'phaser';

// Thankfull's crayon mountains as a far range (World 1-6): the app's own four
// ridges and wax colours, scribbled in rows that follow each crest with the
// paper showing through. Each ridge is one strip that repeats, so it stays a
// small texture however long the course is, and can rise and fall by itself.

/** Game px before a ridge repeats, and canvas px per game px (it's far away: soft is fine). */
const PERIOD = 640;
const RES = 3;
/** The sky far things fade toward (as in felt.ts), and how much. */
const HAZE = [179, 209, 222];
const HAZE_AMOUNT = 0.34;

/** From back to front: crest height above the ground, swell, seed, and the wax, the paper under it, and the lit edge (Thankfull's splash). */
const RIDGES: { up: number; swell: number; seed: number; wax: number; under: number; light: number }[] = [
  { up: 112, swell: 15, seed: 11, wax: 0x3ccbda, under: 0x78e1e9, light: 0x9bebef },
  { up: 84, swell: 17, seed: 23, wax: 0x14a3b8, under: 0x42c0cf, light: 0x5fd3dc },
  { up: 55, swell: 15, seed: 37, wax: 0x12838f, under: 0x2ea1ab, light: 0x3db9c2 },
  { up: 28, swell: 12, seed: 53, wax: 0x115f68, under: 0x207c86, light: 0x2c97a0 },
];

const mixed = (c: number, alpha = 1) => {
  const rgb = [c >> 16, (c >> 8) & 255, c & 255].map((v, i) => Math.round(v + (HAZE[i] - v) * HAZE_AMOUNT));
  return `rgba(${rgb.join(',')},${alpha})`;
};

/** A repeatable random source, -1 to 1. */
function random(seed: number) {
  let s = seed * 7919 + 17;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

/** One strip per ridge, back to front, each repeated across `span` game px. */
export function drawCrayonRange(scene: Phaser.Scene, span: number, ground: number, bottom: number, depth: number) {
  return RIDGES.map((r, i) => {
    const key = `crayon-ridge-${i}`;
    const top = ground - r.up - r.swell * 1.7 - 8;
    // room to rise and fall without showing its lower edge
    const h = Math.ceil(bottom - top) + 12;
    if (!scene.textures.exists(key)) paint(scene, key, r, r.swell * 1.7 + 8, h);
    const strips: Phaser.GameObjects.Image[] = [];
    for (let x = 0; x < span; x += PERIOD) strips.push(scene.add.image(x, top, key).setOrigin(0).setScale(1 / RES).setDepth(depth + i * 0.1));
    return strips;
  });
}

function paint(scene: Phaser.Scene, key: string, r: (typeof RIDGES)[number], base: number, h: number) {
  const tex = scene.textures.createCanvas(key, PERIOD * RES, h * RES)!;
  const ctx = tex.getContext();
  ctx.scale(RES, RES);
  ctx.lineCap = 'round';
  const turn = (Math.PI * 2) / PERIOD;
  // every wave fits the period a whole number of times, so the ends meet
  const wave = (x: number, n: number, k: number) => Math.sin(x * turn * n + r.seed * k);
  const crest = (x: number) => base - r.swell * (0.8 * wave(x, 5, 1) + 0.45 * wave(x, 9, 2) + 0.35 * wave(x, 3, 3)) + 1.1 * wave(x, 31, 4) + 0.6 * wave(x, 67, 5);
  const area = (drop: number) => {
    ctx.beginPath();
    ctx.moveTo(-4, h + 4);
    for (let x = -4; x <= PERIOD + 4; x += 2) ctx.lineTo(x, crest(x) + drop);
    ctx.lineTo(PERIOD + 4, h + 4);
    ctx.closePath();
  };
  area(1.5);
  ctx.fillStyle = mixed(r.under);
  ctx.fill();
  // two passes of crayon rows, each following the crest a little less the lower it is
  const rand = random(r.seed);
  const GAP = 5.2;
  const mean = base;
  for (const [pass, thick] of [[0, 4.1], [1, 2]] as const) {
    for (let row = 0; row * GAP < h - base + r.swell * 2; row++) {
      const y0 = mean + (row + 0.6 + pass * 0.5) * GAP;
      const bend = Math.pow(0.95, row);
      const [a, b, c] = [rand() * 9, rand() * 9, rand() * 9];
      for (let x = 0; x < PERIOD; x += 4) {
        const y = (at: number) => y0 + (crest(at) - mean) * bend + 1.5 * wave(at, 8, a) + 0.4 * wave(at, 40, b);
        const press = thick + 0.9 * wave(x, 10, b) + 0.5 * wave(x, 47, c) - Math.max(0, wave(x, 7, c) - 0.72) * 14;
        if (press < 0.3) continue;
        ctx.strokeStyle = mixed(r.wax, pass ? 0.6 : 0.85);
        ctx.lineWidth = press;
        ctx.beginPath();
        ctx.moveTo(x, y(x));
        ctx.lineTo(x + 4, y(x + 4));
        ctx.stroke();
      }
    }
  }
  // the paper's tooth: specks the wax skipped, light and dark
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < (PERIOD * h) / 9; i++) {
    ctx.fillStyle = i % 3 ? mixed(r.light, 0.34) : mixed(r.wax, 0.4);
    const s = 0.4 + Math.abs(rand()) * 0.7;
    ctx.fillRect(((rand() + 1) / 2) * PERIOD, ((rand() + 1) / 2) * h, s * 1.5, s);
  }
  ctx.globalCompositeOperation = 'source-over';
  // the lit crest, pressed unevenly
  for (let x = 0; x < PERIOD; x += 3) {
    ctx.strokeStyle = mixed(r.light, 0.95);
    ctx.lineWidth = Math.max(0.5, 1.5 + 0.8 * wave(x, 13, 6) + 0.4 * wave(x, 53, 7));
    ctx.beginPath();
    ctx.moveTo(x, crest(x));
    ctx.lineTo(x + 3, crest(x + 3));
    ctx.stroke();
  }
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
