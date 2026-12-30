import Phaser from 'phaser';
import { feltPlatform } from '../art/felt';

// A felt platform that rides a rail (World 1-6). It waits at the start of its
// rail until the hero steps on, carries them to the end and stops there. Left
// alone, it goes back. Arcade physics doesn't carry a body down or round a
// corner cleanly, so like the sloped ground (terrain.ts) it settles the hero
// on itself after every physics step.

export interface LiftSpec {
  w: number;
  h: number;
  color: string;
  /** Px a second along the rail. */
  speed: number;
  /** The rail: where the platform's top-left corner goes, in tiles. */
  path: [number, number][];
}

type Body = Phaser.Physics.Arcade.Body;
const T = 16;
/** Seconds it keeps going under a hero who has jumped, and seconds alone before it heads back. */
const CARRY_ON = 0.9;
const GO_HOME = 2;
/** The dark pen line Thankfull draws everything with. */
const INK = 0x0e3f44;

export class Lift {
  /** The hero was standing on it at the last step. */
  riding = false;
  x: number;
  y: number;
  readonly w: number;
  private d = 0;
  private alone = Infinity;
  private pts: [number, number][];
  /** Distance along the rail at each point. */
  private at: number[] = [0];
  private face: Phaser.GameObjects.NineSlice;

  constructor(scene: Phaser.Scene, private spec: LiftSpec) {
    this.pts = spec.path.map(([x, y]) => [x * T, y * T]);
    for (let i = 1; i < this.pts.length; i++) this.at.push(this.at[i - 1] + Math.hypot(this.pts[i][0] - this.pts[i - 1][0], this.pts[i][1] - this.pts[i - 1][1]));
    [this.x, this.y] = this.pts[0];
    this.w = spec.w * T;
    this.drawRail(scene);
    this.face = feltPlatform(scene, this.x, this.y, this.w, spec.h * T, spec.color);
  }

  get length() {
    return this.at[this.at.length - 1];
  }

  /** On the way with the hero on it (or just above it, mid-jump). */
  carrying(x: number) {
    return this.d < this.length && this.alone < CARRY_ON && x > this.x && x < this.x + this.w;
  }

  /** Back to the start at once (the hero fell). */
  reset() {
    this.d = 0;
    this.alone = Infinity;
    this.riding = false;
    this.move();
  }

  step(dt: number, b: Body) {
    const ox = this.x;
    const oy = this.y;
    if (this.riding) this.alone = 0;
    else this.alone += dt;
    if (this.alone < CARRY_ON) this.d = Math.min(this.length, this.d + this.spec.speed * dt);
    else if (this.alone > GO_HOME) this.d = Math.max(0, this.d - this.spec.speed * 2 * dt);
    this.move();
    const over = b.right > ox + 1 && b.left < ox + this.w - 1;
    const feet = b.prev.y + b.height;
    const landed = feet <= oy + 3 && b.bottom >= Math.min(oy, this.y);
    this.riding = b.enable && over && b.velocity.y >= 0 && (landed || (this.riding && Math.abs(b.bottom - oy) < 10));
    if (!this.riding) return;
    b.position.x += this.x - ox;
    b.position.y = this.y - b.height;
    b.velocity.y = 0;
    b.blocked.none = false;
    b.blocked.down = true;
    b.updateCenter();
  }

  private move() {
    let i = 1;
    while (i < this.pts.length - 1 && this.at[i] < this.d) i++;
    const k = (this.d - this.at[i - 1]) / (this.at[i] - this.at[i - 1]);
    const [x0, y0] = this.pts[i - 1];
    const [x1, y1] = this.pts[i];
    this.x = x0 + (x1 - x0) * k;
    this.y = y0 + (y1 - y0) * k;
    if (!this.face) return;
    this.face.setPosition(this.x, this.y);
    const shadow = this.face.getData('shadow') as Phaser.GameObjects.Graphics;
    shadow.setPosition(this.x - this.pts[0][0], this.y - this.pts[0][1]);
  }

  /** The rail: one slightly shaky pen line, with a sewn button at each end. */
  private drawRail(scene: Phaser.Scene) {
    const g = scene.add.graphics().setDepth(-4.8);
    const cx = this.w / 2;
    const cy = (this.spec.h * T) / 2;
    g.lineStyle(1.6, INK, 0.85).beginPath();
    let n = 0;
    this.pts.forEach(([x, y], i) => {
      if (!i) return void g.moveTo(x + cx, y + cy);
      const [px, py] = this.pts[i - 1];
      const len = this.at[i] - this.at[i - 1];
      const steps = Math.max(1, Math.round(len / 9));
      for (let s = 1; s <= steps; s++, n++) {
        const off = s === steps ? 0 : Math.sin(n * 2.3) * 0.55 + Math.sin(n * 0.9) * 0.35;
        g.lineTo(px + ((x - px) * s) / steps + cx - ((y - py) / len) * off, py + ((y - py) * s) / steps + cy + ((x - px) / len) * off);
      }
    });
    g.strokePath();
    for (const [x, y] of [this.pts[0], this.pts[this.pts.length - 1]]) {
      const bx = x + cx;
      const by = y + cy;
      g.fillStyle(INK, 1).fillCircle(bx, by, 6.5).fillStyle(0x42c0cf, 1).fillCircle(bx, by, 5.3).fillStyle(0x14a3b8, 1).fillCircle(bx, by, 3.6);
      for (const [dx, dy] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.fillStyle(INK, 1).fillCircle(bx + dx, by + dy, 0.65);
    }
  }
}
