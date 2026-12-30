import { setContext, track } from '../analytics';
import Phaser from 'phaser';
import { drawCrayonRange } from '../art/crayon';
import { Lift, type LiftSpec } from '../game/lift';
import { ART, BLOCK_FIT, CANDY_POST, FELT, PIPE_INSET, PIPE_SIDE, POST, SOIL, SOIL_H, SOIL_SEAM, SOIL_W, SKY, Z, feltImage, feltOnGround, feltPipe, feltPlatform, feltPost, feltSprite, haze, preloadFelt, setupFelt } from '../art/felt';
import { HeroRig, preloadHeroes } from '../art/hero';
import { CAPY, preloadCapy, setupCapy } from '../art/capy';
import { drawFarRange, drawKnit, preloadKnit } from '../art/knit';
import { asset } from '../assets';
import { getWorld, getWorlds } from '../content/store';
import type { World } from '../content/types';
import { Castle, type CastleDoor, type CastleLayout, preloadCastle } from '../game/castle';
import { CourseStory, STORY_TEXTURE } from '../game/courseStory';
import { FeltStatusBar } from '../game/feltHud';
import { Player, createControls, held, type Controls } from '../game/Player';
import { playMusic } from '../game/music';
import { sfx } from '../game/sfx';
import { BAR, HEIGHT, KEYS, WIDTH, markCleared, progress, saveProgress, ui } from '../game/state';
import { Terrain } from '../game/terrain';
import { px } from '../game/text';
import { devBus } from '../ui/devBus';
import { setDevMode } from '../ui/devmode';
import { showEndCard } from '../ui/overlays';

// A hand-built course loaded from content/levels/*.json (World 1-1 is
// imported from the Figma reference). The world's beats are placed in it by
// CourseStory (captions, blocks, signs, chapter cards). Courses use the
// felt art (src/art/felt.ts) and render at Z times the base resolution.
// Holding S for two seconds on the tall white platform flips to the other side: the same
// course in black and white, where story blocks and billboards are editable
// in the dev panel (src/ui/devmode.ts). In a world with a secret house (World 1-3) it
// drops you behind the scenery instead, and the house is a few steps behind the black end zone.

export interface CourseLevel {
  id: string;
  width: number;
  height: number;
  groundRow: number;
  sky: string;
  spawn: [number, number];
  goal: number;
  /** Tile row of the goal card's centre, when it's set high (default: a hop off the ground). */
  goalRow?: number;
  /** A Capy slingshot on the ground, centred on this tile x: hold S on it to pull back, let go to fly straight up. */
  slingshot?: number;
  /** An auto-scroller (World 1-4): the screen moves right on its own at this many px a second, and you keep up. */
  autoscroll?: number;
  /**
   * Launch the Capy's bounce clouds on the way up to the goal: [white | blue | dark, tile x of the left edge, tile
   * row of the top]. Landing on one bounces you up to the next. The slingshot reaches the lowest.
   */
  bounceClouds?: [Bounce, number, number][];
  ground: [number, number][];
  /** Far layers that scroll slower than the course: how fast each moves against it (0 stays put, 1 is the course). `hills` adds a distant knit range. */
  parallax?: { sky: number; clouds: number; hills?: number };
  /** `crayon` draws the far range as Thankfull's crayon mountains, rising and falling like the app's. */
  range?: 'crayon';
  /** Knit ground with slopes (in place of `ground`): each piece's top edge as [tile x, tiles above the ground row]. */
  terrain?: [number, number][][];
  /** Full-colour bushes in front of the hero's walk behind the course, so it's clear they went behind: [px x, w, h of the bush art]. */
  stubs?: [number, number, number][];
  /** `posts` are the tiles along it (from its left edge) where a post holds it up; `ropes` hang it from above the same way. */
  platforms: { x: number; y: number; w: number; h: number; color: string; posts?: number[]; ropes?: number[] }[];
  /** Felt platforms that ride a rail once you step on (World 1-6). */
  lifts?: LiftSpec[];
  /** A course up on platforms, with pits for ground (World 1-6): signs and plants stand on the platforms, and a fall puts you back on the last one. */
  aloft?: boolean;
  blocks: [string, number, number][];
  notes: [number, number][];
  pickups: [string, number, number][];
  coins: [number, number][];
  /**
   * Upright pipes are `h` tiles tall; sideways ones (`side` is where the mouth faces) are `w` tiles long and 2 tall.
   * `warp` drops into the room; `exit` ("room" or "sky") is where you come back out of that area (the warp pipe
   * when a room has none). A hanging exit pipe drops you out of its mouth.
   */
  pipes: { x: number; y: number; h?: number; w?: number; side?: 'left' | 'right'; capless?: boolean; plant?: boolean; hanging?: boolean; warp?: string; exit?: string; lift?: [number, number] }[];
  /**
   * The Christmas world (World 1-5): snow in place of the knit, candy-cane posts, falling snow, felt pines and
   * snowmen (`decor`: [tree | snowman, tile x, height in px]), sliding on steep slopes, and a midnight sky.
   * A hanging pipe with `lift` takes you up: jump into its mouth and you come out of the pipe whose top-left
   * tile is `lift` [x, y].
   */
  season?: 'christmas';
  /**
   * The polish test (World 1-1 first): a handmade diorama with depth. The hero and enemies move like soft toys
   * (stretch, squash, paper-flip turns), with dust at their feet; shrubs sway, clouds drift, coins bob,
   * motes float in the air, and soft out-of-focus bushes pass in front of the course.
   */
  polish?: boolean;
  decor?: [string, number, number][];
  enemies: [string, number, number][];
  scenery: {
    clouds: [number, number, number][];
    bushes: [number, number, number, number][];
    shrubs: [number, number][];
    glints: [number, number, number][];
  };
  /**
   * The secret room: the entry pipe hangs from the ceiling at column `pipe` (row `pipeY`). With `exit`, the way
   * out is a sideways pipe in the left wall at that tile; without, it's off the right edge.
   */
  room?: { id: string; pipe: number; pipeY?: number; exit?: [number, number]; tiles: string[]; coins: [number, number][] };
  /**
   * A night sky above it all (World 1-3, in Launch the Capy's art), `width` x `height` tiles. A super note block
   * launches you up into it at column `entry`, through the cloud floor on row `floor`; the pipe at column `pipe`
   * takes you back down. `moon` is [x, y, size in px].
   */
  /** The fortress: stone walls from a tile map, lava, fire spirits and doors, in place of ground and platforms. */
  castle?: CastleLayout;
  skySection?: { width: number; height: number; floor: number; entry: number; pipe: number; coins: [number, number][]; moon: [number, number, number] };
}

const levels = import.meta.glob<CourseLevel>('../../content/levels/*.json', { eager: true, import: 'default' });
export function getLevel(id: string): CourseLevel | undefined {
  return Object.values(levels).find((l) => l.id === id);
}

const T = 16;
/** How long S has to be held on the white platform to flip sides, in ms. */
const DOOR_HOLD = 2000;
/** Behind the scenery the hero is drawn behind platforms, billboards, bushes and the black end zone (depth -9). */
const BEHIND = -9.5;
/** Tiles walked out of sight behind the black end zone before the secret house opens. */
const HOUSE_STEPS = 3;
type Bounce = 'white' | 'blue' | 'dark';
/** Each Capy cloud's width in px (the art is twice as wide as tall) and the speed it bounces you up at, no jump needed. */
const BOUNCE: Record<Bounce, { key: string; w: number; speed: number }> = {
  white: { key: CAPY.cloud, w: 64, speed: 460 },
  blue: { key: CAPY.cloudBlue, w: 48, speed: 520 },
  dark: { key: CAPY.cloudDark, w: 36, speed: 450 },
};
/** `coin` is a brick hiding a coin: a shell can't break it, it bounces back. `wood` is a plain solid block (stairs). */
type Kind = 'q' | 'item' | 'brick' | 'coin' | 'wood' | 'note' | 'super' | 'pswitch' | 'story';
interface Block {
  sprite: Phaser.GameObjects.Sprite;
  kind: Kind;
  used?: boolean;
  /** A super note that hasn't been found: invisible, and only solid from below. */
  hidden?: boolean;
  /** Tile position, for beats placed behind blocks. */
  tx: number;
  ty: number;
}
/** A stomped turtle's shell: resting where it was stomped, or kicked and sliding. */
type Shell = 'still' | 'slide';
/** How fast a kicked shell slides, in px/s (the walkers stroll at 24). */
const SHELL_SPEED = 150;
interface Plant {
  sprite: Phaser.GameObjects.Sprite;
  top: number;
  cx: number;
}

export class CourseScene extends Phaser.Scene {
  private world!: World;
  private level!: CourseLevel;
  private worldIndex = 0;
  private player!: Player;
  private controls!: Controls;
  private hud!: FeltStatusBar;
  private story!: CourseStory;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private semis!: Phaser.Physics.Arcade.StaticGroup;
  /** Capy bounce clouds: jump-through tops that spring you up. */
  private bouncers!: Phaser.Physics.Arcade.StaticGroup;
  private coins!: Phaser.Physics.Arcade.StaticGroup;
  private enemies!: Phaser.Physics.Arcade.Group;
  private blocks = new Map<Phaser.GameObjects.GameObject, Block>();
  private plants: Plant[] = [];
  private feathers: Phaser.GameObjects.Sprite[] = [];
  private warp?: { x0: number; x1: number; top: number };
  /** Where the room or the sky lets you out (the room's defaults to its warp pipe). */
  private exits: Partial<Record<'room' | 'sky', { x0: number; x1: number; top: number; bottom: number; hanging: boolean }>> = {};
  /** The sky section's pipe down. */
  private skyPipe?: { x0: number; x1: number; top: number };
  /** Left edge of the sky section, in world px (past the course and any room). */
  private SX = 0;
  private inSky = false;
  /** Shot up by a super note: the sky takes over once you leave the top of the screen. */
  private skyBound = false;
  /** The slingshot: where it stands, how far it's pulled back (0..1) and its prompt. */
  private sling?: { x: number; pull: number; band: Phaser.GameObjects.Graphics; hint: Phaser.GameObjects.Text; art: Phaser.GameObjects.Image };
  /** The polish test's effects: dust, coin sparks, and the shrubs that rustle. */
  private fx?: { dust: Phaser.GameObjects.Particles.ParticleEmitter; spark: Phaser.GameObjects.Particles.ParticleEmitter; shrubs: Phaser.GameObjects.Image[] };
  /** Easy mode: the billboards (and slingshot, and pipe up) the hero has already stopped at. */
  private easySeen = new Set<object>();
  /** A hanging pipe that takes you up (World 1-5): its mouth, and the pipe top you come out of. */
  private lift?: { x0: number; x1: number; bottom: number; out: { x: number; top: number }; hint: Phaser.GameObjects.Text };
  private rails: Lift[] = [];
  private terrain?: Terrain;
  private castle?: Castle;
  /** The tall white platform: S on top flips to the secret editor world. */
  private door?: { x0: number; x1: number; top: number };
  /** How long S has been held on the door. */
  private doorHold = 0;
  /** Set after a flip until S is let go, so holding it doesn't flip straight back. */
  private doorLatch = false;
  /** Layers on their own slower scroll: they'd slide into rooms and the sky section, so they hide there. */
  private farLayers: Phaser.GameObjects.Image[] = [];
  /** Dropped through the white platform: walking on the ground behind everything, where nothing else touches you. */
  private behind = false;
  /** The ground's solid rectangles, the only solids there are behind the scenery. */
  private floor = new Set<Phaser.GameObjects.GameObject>();
  /** Stories read before a trip to the secret house, to count again when you're back (set only then). */
  private readBefore?: string[];
  private devLayer?: Phaser.GameObjects.Container;
  /** Where to put the player back after a live rebuild from the editor. */
  private resumeAt?: { x: number; y: number; powered: boolean };
  private goal!: Phaser.GameObjects.Image;
  private heads: Block[] = [];
  private feet: Block[] = [];
  private lastBump = 0;
  private busy = false;
  private finished = false;
  private inRoom = false;
  /** Where a fall puts you back. On a platform (`perch`) you're set down on it, not knocked back off. */
  private safe: { x: number; y: number; perch?: boolean } = { x: 0, y: 0 };
  /** Where an auto-scrolling screen's left edge is, in world px. */
  private autoX = 0;
  /** Scene time when the course was built (the auto-scroll waits a moment after it). */
  private startedAt = 0;
  private W = 0;
  private H = 0;
  private RX = 0;

  constructor() {
    super('Course');
  }

  init(data: { slug: string; at?: { x: number; y: number; powered: boolean }; read?: string[] }) {
    this.world = getWorld(data.slug)!;
    this.resumeAt = data.at;
    this.readBefore = data.read;
    this.door = this.devLayer = undefined;
    this.doorHold = 0;
    this.doorLatch = this.behind = false;
    this.floor = new Set();
    this.level = getLevel(this.world.level!)!;
    this.worldIndex = Math.max(0, getWorlds().findIndex((w) => w.slug === data.slug));
    this.blocks = new Map();
    this.plants = [];
    this.feathers = [];
    this.heads = [];
    this.feet = [];
    this.busy = this.finished = this.inRoom = this.inSky = this.skyBound = false;
    this.exits = {};
    this.warp = this.skyPipe = this.sling = this.terrain = this.castle = this.lift = this.fx = undefined;
    this.rails = [];
    this.easySeen = new Set();
  }

  preload() {
    preloadFelt(this);
    if (this.level.terrain || this.level.parallax) preloadKnit(this);
    if (this.level.skySection || this.level.slingshot !== undefined) preloadCapy(this);
    if (this.level.castle) preloadCastle(this);
    if (this.level.season === 'christmas') for (const k of ['tree', 'snowman']) if (!this.textures.exists(`winter-${k}`)) this.load.image(`winter-${k}`, asset(`felt/winter/${k}.png`));
    preloadHeroes(this);
    CourseStory.preload(this, this.world);
  }

  create() {
    const L = this.level;
    this.controls = createControls(this);
    this.W = L.width * T;
    this.H = L.height * T;
    this.RX = this.W + 8 * T;
    // the sky section sits past the course and any room, 8 tiles clear
    this.SX = (L.room ? this.RX + L.room.tiles[0].length * T : this.W) + 8 * T;
    const G = L.groundRow * T;

    // Felt needs more pixels than the pixel-art scenes: render this scene
    // at Z times the base size and zoom the camera to match.
    this.scale.resize(WIDTH * Z, HEIGHT * Z);
    this.cameras.main.setSize(WIDTH * Z, HEIGHT * Z).setZoom(Z);
    document.body.classList.add('felt');
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.followRigs);
    const offDev = devBus.on('dev', () => this.drawDevLayer());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.resize(WIDTH, HEIGHT);
      document.body.classList.remove('felt');
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.followRigs);
      offDev();
    });
    setupFelt(this);
    setupCapy(this);
    this.cameras.main.setBackgroundColor(L.sky);
    // far layers stay still for anyone who's asked their device for less motion
    const px = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : L.parallax;
    /** The camera's height with the hero on the ground: far layers line up with the level's layout from there. */
    const groundScroll = this.H + BAR - HEIGHT;
    const FAR_Y = 0.35; // climbing shifts far layers far less than walking does, or tall hills feel floaty
    const SKY_Y = 0.1;
    // the zoomed camera's scroll is measured from these, so a layer at speed f starts (1 - f) of the way along
    const zoomX = (WIDTH * Z - WIDTH) / 2;
    const zoomY = (HEIGHT * Z - HEIGHT) / 2;
    this.farLayers = [];
    /** Put a far object where the level has it when the camera is centred on it, moving at speed f. */
    const far = <O extends Phaser.GameObjects.Image>(o: O, f: number, fy = FAR_Y) => {
      this.farLayers.push(o);
      return o.setScrollFactor(f, fy).setPosition(WIDTH / 2 + f * (o.x - WIDTH / 2) + (1 - f) * zoomX, o.y + (1 - fy) * (zoomY - groundScroll));
    };
    const snowy = L.season === 'christmas';
    const skyImage = this.add.image(0, 0, SKY).setOrigin(0).setDepth(-20);
    // a paler winter sky
    if (snowy) skyImage.setTint(0xe4f1fa);
    if (px) {
      // only as big as the viewport plus how far this slow layer travels
      this.farLayers.push(skyImage.setDisplaySize(WIDTH + (this.W - WIDTH) * px.sky, HEIGHT + groundScroll * SKY_Y).setScrollFactor(px.sky, SKY_Y).setPosition((1 - px.sky) * zoomX, (1 - SKY_Y) * zoomY));
    } else skyImage.setDisplaySize(this.W, this.H);

    this.solids = this.physics.add.staticGroup();
    this.semis = this.physics.add.staticGroup();
    this.bouncers = this.physics.add.staticGroup();
    this.coins = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();

    const solidRect = (x: number, y: number, w: number, h: number) => {
      const r = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
      this.solids.add(r);
      return r;
    };

    // Sloped knit ground (World 1-2): its pieces' top edges in game px
    const terrain = L.terrain?.map((top) => top.map(([x, h]) => [x * T, G - h * T] as [number, number]));
    if (terrain) this.terrain = new Terrain(terrain);
    /** Where things stand at x: the sky section's cloud floor, the slope there, or the flat ground row. */
    const sky = L.skySection;
    const groundAt = (x: number) => this.castle?.groundAt(x, this.H - 24) ?? (sky && x >= this.SX ? sky.floor * T : (this.terrain?.surface(x) ?? G));
    /** Where signs and plants stand: on an aloft course that's the top platform there. */
    const standAt = (x: number) => (L.aloft ? Math.min(groundAt(x), ...L.platforms.filter((p) => x >= p.x * T && x <= (p.x + p.w) * T).map((p) => p.y * T)) : groundAt(x));

    if (L.castle) {
      this.castle = new Castle(this, L.castle, this.RX, solidRect);
      this.castle.roomTiles = L.room?.tiles ?? [];
      this.castle.drawFar(this.W, this.H, (o, f) => {
        // with less motion asked for, far layers simply move with the course
        const fx = px ? f : 1;
        const fy = px ? FAR_Y : 1;
        this.farLayers.push(o as unknown as Phaser.GameObjects.Image);
        o.setScrollFactor(fx, fy).setPosition(o.x + (1 - fx) * zoomX, o.y + (1 - fy) * (zoomY - groundScroll));
      });
    }

    // ---- Scenery ----
    for (const [i, [x, y, s]] of L.scenery.glints.entries()) {
      // the slow sky packs them together: keep a few so it doesn't sparkle more than before
      if (px && i % 4) continue;
      const g = feltImage(this, x, y, 'glint').setDepth(-10).setScale(s / 5 / ART).setAlpha(0.8);
      if (px) far(g, px.sky, SKY_Y).setDepth(-14);
      this.tweens.add({ targets: g, alpha: 0.2, yoyo: true, repeat: -1, duration: 900 + ((x * 7) % 900), delay: (y * 13) % 1200 });
    }
    // clouds and the big bushes are the far layer: hazed toward the sky so the course reads first
    const swaying: Phaser.GameObjects.Image[] = [];
    const drifting: Phaser.GameObjects.Image[] = [];
    for (const [x, y, w] of L.scenery.clouds) {
      const cloud = haze(feltImage(this, x, y, w > 50 ? 'cloud-l' : w > 40 ? 'cloud-m' : 'cloud-s').setOrigin(0).setDepth(-8), 0.2, 0.95);
      if (px) far(cloud, px.clouds).setDepth(-13); // behind the black goal wall, which doesn't move
      drifting.push(cloud);
    }
    if (px?.hills && L.range === 'crayon') {
      const span = WIDTH + (this.W - WIDTH) * px.hills;
      drawCrayonRange(this, span, G, this.H + BAR, -12.5).forEach((strips, i) => {
        for (const img of strips) {
          img.setScrollFactor(px.hills!, FAR_Y).setPosition(img.x + (1 - px.hills!) * zoomX, img.y + (1 - FAR_Y) * (zoomY - groundScroll));
          this.farLayers.push(img);
        }
        // each range heaves at its own pace, like the app's splash
        this.tweens.add({ targets: strips, y: `-=${7 - i}`, yoyo: true, repeat: -1, duration: 4200 - i * 500, delay: i * 700, ease: 'Sine.easeInOut' });
      });
    } else if (px?.hills) {
      // a soft rolling range with mushroom villages and a castle, as long as this slow layer travels
      const span = WIDTH + (this.W - WIDTH) * px.hills;
      // the first castle comes into view near the end, about a third across the screen by the goal: you're getting there
      const castleX = span - WIDTH * 0.7;
      for (const img of drawFarRange(this, `${L.id}-far`, span, G, this.H + BAR, -12, castleX, snowy ? 'snow' : 'knit')) {
        img.setScrollFactor(px.hills, FAR_Y).setPosition(img.x + (1 - px.hills) * zoomX, img.y + (1 - FAR_Y) * (zoomY - groundScroll));
        this.farLayers.push(img);
      }
    }
    // Plants stand on the ground line (their felt art has empty rows underneath)
    // on knit ground the big bushes sink in a little, so their round bottoms sit behind its stitched edge
    const sink = terrain ? 3 : 0;
    for (const [x, , w, h] of L.scenery.bushes) haze(feltOnGround(this, x, standAt(x + w / 2) + sink, `bush2-${w}x${h}`).setDepth(-6), 0.22, 0.85);
    for (const [x, w, h] of L.stubs ?? []) feltOnGround(this, x, groundAt(x + w / 2) + sink, `bush2-${w}x${h}`).setDepth(-6);
    for (const [x] of L.scenery.shrubs) swaying.push(feltOnGround(this, x * T, standAt(x * T + 8), 'shrub').setDepth(-6));
    // felt pines and snowmen standing in the snow, a touch hazed like the bushes
    for (const [k, x, h] of L.decor ?? []) {
      const key = `winter-${k}`;
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      const img = this.add.image(x * T, groundAt(x * T) + 3, key).setOrigin(0.5, 1).setDepth(-6);
      haze(img.setScale(h / img.height), 0.12, 0.95);
    }

    // ---- Platforms: drawn back to front, tops are jump-through ----
    for (const p of L.platforms) {
      const x = p.x * T;
      const y = p.y * T;
      const w = p.w * T;
      const h = p.h * T;
      for (const at of p.posts ?? []) feltPost(this, x + at * T - 5, y + h - 4, 10, this.H + BAR - y - h + 4).setDepth(-4.6);
      for (const at of p.ropes ?? []) this.rope(x + at * T, y + 3);
      feltPlatform(this, x, y, w, h, p.color);
      if (p.color.toLowerCase() === '#f4faf4' && !this.door) this.door = { x0: x, x1: x + w, top: y };
      const top = this.add.rectangle(x + w / 2, y + 3, w, 6).setVisible(false);
      this.semis.add(top);
      const b = top.body as Phaser.Physics.Arcade.StaticBody;
      b.checkCollision.down = b.checkCollision.left = b.checkCollision.right = false;
    }

    for (const spec of L.lifts ?? []) this.rails.push(new Lift(this, spec));

    // ---- Ground ----
    for (const [x, w] of L.ground) {
      // felt soil tiles are separate rounded squares; the dark backing shows as the seams between them
      this.add.rectangle(x * T, G, w * T, this.H - G, SOIL_SEAM).setOrigin(0).setDepth(3);
      // the Figma course fills both ground rows with the diagonal soil felt
      // tile to tile with no gap: only the tiles' rounded corners let the backing through
      this.add.tileSprite(x * T, G, w * T, this.H - G, FELT, SOIL).setOrigin(0).setDepth(3).setTileScale(T / SOIL_W, T / SOIL_H);
      this.floor.add(solidRect(x * T, G, w * T, this.H - G));
    }
    // the knit pieces are drawn in front of the pipes, so pipe feet tuck into the ground,
    // and run on under the status bar so no sky shows around its cards
    if (terrain) drawKnit(this, L.id, terrain, this.H + BAR, 3, snowy ? 'snow' : 'knit');
    solidRect(this.W, 0, 8, this.H); // end wall

    // ---- Pipes ----
    const cap = 14;
    for (const p of L.pipes) {
      const x = p.x * T;
      const top = p.y * T;
      if (p.side) {
        // Lying down: the knitted body runs along the pipe, the cap turned to face its mouth. It's
        // lowered so the body itself rests on what's below; the wider cap tucks behind the ground.
        const len = p.w! * T;
        const left = p.side === 'left';
        const mid = top + 16 + PIPE_INSET;
        this.sidePipe(x + len / 2, mid, len, left);
        solidRect(x, top + 2 * PIPE_INSET, len, 32 - 2 * PIPE_INSET);
        continue;
      }
      const h = p.h! * T;
      // one piece, rim and all; a hanging pipe is the same turned over, its rim at the bottom
      feltPipe(this, h, !p.capless).setPosition(x, top).setDepth(p.capless ? 1.9 : 2).setFlipY(!!p.hanging);
      solidRect(x, top, 32, h);
      if (p.plant) {
        const s = feltSprite(this, x + 16, top, 'snapper-0').setOrigin(0.5, 0).setDepth(1);
        s.play('felt-snap');
        this.plants.push({ sprite: s, top, cx: x + 16 });
      }
      if (p.warp) this.warp = { x0: x, x1: x + 32, top };
      if (p.exit === 'room' || p.exit === 'sky') this.exits[p.exit] = { x0: x, x1: x + 32, top, bottom: top + h, hanging: !!p.hanging };
      if (p.lift) {
        const hint = this.label(x + 16, top + h + 10, 'JUMP IN').setOrigin(0.5).setDepth(20).setVisible(false);
        hint.setBackgroundColor('#ffffff').setPadding(2, 2, 2, 1);
        this.tweens.add({ targets: hint, y: hint.y - 2, yoyo: true, repeat: -1, duration: 450 });
        this.lift = { x0: x, x1: x + 32, bottom: top + h, out: { x: p.lift[0] * T + 16, top: p.lift[1] * T }, hint };
      }
    }
    for (const pl of this.plants) this.cyclePlant(pl);

    // ---- Status bar and story (story blocks replace level blocks on their tiles) ----
    this.hud = new FeltStatusBar(this, L.castle ? 'FORTRESS' : `WORLD ${this.levelNumber}`, this.world.title.toUpperCase().slice(0, 26));
    this.story = new CourseStory(this, this.world, this.hud);
    const storyCells = new Set(this.story.storyCells.map(([x, y]) => `${x},${y}`));

    // ---- Blocks ----
    const block = (kind: Kind, tx: number, ty: number, key: string, ox = 0, oy = 0) => {
      const s = (kind === 'story' ? this.add.sprite(0, 0, STORY_TEXTURE).setScale(T / 128) : feltSprite(this, 0, 0, key)).setPosition(ox + tx * T + 8, oy + ty * T + 8).setDepth(3);
      if (kind === 'story') this.textures.get(STORY_TEXTURE).setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.solids.add(s);
      // drawn a little bigger than its tile, so neighbours touch with no gap (the body stays one tile)
      if (kind !== 'story') s.setScale(BLOCK_FIT / ART);
      this.blocks.set(s, { sprite: s, kind, tx, ty });
      return s;
    };
    for (const [x, y] of this.story.storyCells) block('story', x, y, STORY_TEXTURE);
    // only the first story block says READ; after that players know what the book blocks are
    const [first] = [...this.story.storyCells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (first) this.story.tagStoryBlock(...first);
    // story blocks stand alone: no bricks right next to them, so the book reads as the thing to hit
    const nearStory = (x: number, y: number) => this.story.storyCells.some(([sx, sy]) => Math.abs(sx - x) <= 1 && Math.abs(sy - y) <= 1);
    for (const [k, x, y] of L.blocks) {
      if (storyCells.has(`${x},${y}`) || (k === 'brick' && nearStory(x, y))) continue;
      if (k === 'q') block('q', x, y, 'q2-0');
      else if (k === 'item') block('item', x, y, 'wood');
      else if (k === 'brick') block('brick', x, y, 'brick2');
      else if (k === 'coin') block('coin', x, y, 'brick2');
      else if (k === 'wood') block('wood', x, y, 'wood');
      else if (k === 'pswitch') block('pswitch', x, y, 'pswitch');
      else if (k === 'super') {
        // a super note starts hidden: invisible, and only there for a head coming up from below
        const s = block('super', x, y, 'note').setVisible(false);
        const body = s.body as Phaser.Physics.Arcade.StaticBody;
        body.checkCollision.up = body.checkCollision.left = body.checkCollision.right = false;
        this.blocks.get(s)!.hidden = true;
      }
    }
    for (const [x, y] of L.notes) block('note', x, y, 'note');

    // ---- Coins & pickups ----
    for (const [x, y] of L.coins) this.coins.add(feltImage(this, x * T + 8, y * T + 8, 'coin').setDepth(4));
    for (const [, x, y] of L.pickups) this.spawnFeather(x * T + 8, y * T + 8, false);

    // ---- Enemies ----
    for (const [k, x, y] of L.enemies) {
      const flyer = k === 'flyer';
      const walker = k === 'walker' || flyer;
      const e = this.enemies.create(x * T + 8, (y + 1) * T - (walker ? 10 : 8), FELT, walker ? 'hiker-0' : 'bug-0') as Phaser.Physics.Arcade.Sprite;
      e.setScale(1 / ART).setDepth(6);
      // walkers are turtle puppets whose feet step; the plush bug waddles
      if (walker) {
        const rig = new HeroRig(this, 'turtle', 20);
        rig.root.setDepth(6);
        e.setVisible(false).setData('rig', rig);
      } else this.tweens.add({ targets: e, angle: { from: -6, to: 6 }, yoyo: true, repeat: -1, duration: 240, ease: 'Sine.easeInOut' });
      (e.body as Phaser.Physics.Arcade.Body).setSize(12 * ART, (walker ? 18 : 12) * ART).setOffset(2 * ART, (walker ? 2 : 4) * ART);
      e.setVelocityX(-24);
      e.setData('walker', walker);
      if (flyer) {
        // a turtle on feather wings, hovering up and down where it is until it's stomped
        // white, not the pink of the feather you pick up, so they don't read as one
        const wings = [-1, 1].map((side) => feltImage(this, e.x, e.y, 'feather').setDepth(side < 0 ? 5.9 : 6.1));
        for (const w of wings) w.preFX?.addColorMatrix().grayscale(1).brightness(1.55, true);
        e.setData('wings', wings).setData('y0', e.y).setVelocityX(0);
        (e.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
        e.once(Phaser.GameObjects.Events.DESTROY, () => wings.forEach((w) => w.destroy()));
      }
      if (L.polish) {
        // soft toys: the turtle sways and flips like paper, the bug squashes with each waddle
        const rig = e.getData('rig') as HeroRig | undefined;
        if (rig) rig.lively = true;
        else this.tweens.add({ targets: e, scaleY: { from: 0.9 / ART, to: 1.08 / ART }, yoyo: true, repeat: -1, duration: 240, ease: 'Sine.easeInOut' });
      }
    }

    // ---- Goal: black end zone with the spinning card box ----
    const gx = L.goal * T;
    if (!L.castle) this.add.rectangle(gx - 6 * T, 0, this.W - (gx - 6 * T), this.H, 0x000000).setOrigin(0).setDepth(-9);
    // low enough to reach with a hop from the ground, unless the level sets it high (World 1-3: up the slingshot)
    const goalY = L.goalRow !== undefined ? L.goalRow * T : G - 2.5 * T;
    this.goal = feltImage(this, gx, goalY, `icon-${this.world.card}`).setDepth(5);
    this.add.graphics().setDepth(4).lineStyle(2, 0xffffff).strokeRect(gx - 14, goalY - 14, 28, 28);
    if (L.slingshot !== undefined) this.buildSlingshot(L.slingshot * T, G);
    for (const [kind, x, y] of L.bounceClouds ?? []) this.buildBounceCloud(kind, x * T, y * T);

    if (L.room) this.buildRoom();
    this.buildSky();

    // ---- Player ----
    const [sx, sy] = L.spawn;
    const at = this.resumeAt;
    this.player = new Player(this, at ? at.x : sx * T + 8, at ? at.y : sy * T, this.controls, progress.hero);
    this.player.powered = !!at?.powered;
    this.safe = { x: this.player.x, y: this.player.y };
    this.physics.world.setBounds(0, -64, Math.max(this.RX, this.SX) + 80 * T, this.H + 128);
    this.physics.world.setBoundsCollision(true, true, false, false);
    this.player.setCollideWorldBounds(true);

    // behind the scenery only the ground holds you up, and nothing else touches you
    const inFront = () => !this.behind;
    this.physics.add.collider(this.player, this.solids, (_p, o) => this.touchSolid(o as Phaser.GameObjects.GameObject), (_p, o) => !this.behind || this.floor.has(o as Phaser.GameObjects.GameObject));
    this.physics.add.collider(this.player, this.semis, undefined, inFront);
    this.physics.add.collider(this.player, this.bouncers, (_p, top) => this.bounceOff(top as Phaser.GameObjects.Rectangle), inFront);
    this.physics.add.collider(this.enemies, this.solids, undefined, (e, o) => this.shellHits(e as Phaser.Physics.Arcade.Sprite, o as Phaser.GameObjects.GameObject));
    this.physics.add.collider(this.enemies, this.semis);
    this.physics.add.overlap(this.enemies, this.enemies, (a, b) => this.shellMeets(a as Phaser.Physics.Arcade.Sprite, b as Phaser.Physics.Arcade.Sprite));
    this.physics.add.overlap(this.player, this.enemies, (_p, e) => this.touchEnemy(e as Phaser.Physics.Arcade.Sprite), inFront);
    this.physics.add.overlap(this.player, this.coins, (_p, c) => this.collect(c as Phaser.GameObjects.Image));
    if (this.terrain) {
      const ground = this.terrain;
      const settle = () => {
        ground.collide(this.player.body);
        for (const e of this.enemies.getChildren()) ground.collide((e as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body);
      };
      // the physics world is torn down with the scene, listeners and all
      this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, settle);
    }

    if (this.rails.length) this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, (dt: number) => this.rails.forEach((r) => r.step(dt, this.player.body)));

    this.startedAt = this.time.now;
    if (L.autoscroll) this.autoX = at ? Phaser.Math.Clamp(at.x - 100, 0, this.W - WIDTH) : 0;
    this.useMainCamera();
    // the fortress's entry is a low tunnel, with no room for the world billboard
    if (!L.castle) this.introSign(standAt);
    // over an auto-scroller's gaps the billboard posts run down out of sight
    const overGround = (x: number) => L.ground.some(([gx, w]) => x >= gx * T && x < (gx + w) * T);
    this.story.buildSigns(L.autoscroll ? () => G : standAt, L.autoscroll ? (x) => (overGround(x) ? G : this.H + 8) : standAt, snowy ? CANDY_POST : POST);
    if (snowy) this.snowfall();
    if (L.polish) this.polish(swaying, drifting, px ? far : undefined);
    if (this.readBefore) this.story.restoreRead(this.readBefore);
    this.input.keyboard!.on('keydown-ESC', () => {
      if (ui.blocking) return;
      track('world_left', { world: this.world.slug, progress_pct: Math.round((this.player.x / this.W) * 100), stories_read: this.story.readIds.length });
      setContext({ current_world: undefined });
      this.exitToMap();
    });
    this.drawDevLayer();
    // a rebuild from the editor picks up where the player was, without the intro
    if (at) this.story.resume(at.x);
    // back from the secret house it fades in like a fresh start; an editor rebuild cuts straight back
    if (!at || this.readBefore) this.cameras.main.fadeIn(250);
    // each course has its own track; any course without one plays World 1-1's
    playMusic(this, L.id === 'world-1-2' || L.id === 'world-1-3' || L.id === 'world-1-5' || L.id === 'fortress' ? L.id : 'world-1-1');
  }

  /** The world billboard at the start of the course (Figma: screen/gameplay · world 1 start). */
  private introSign(groundAt: (x: number) => number) {
    const w = this.world;
    const x = 40;
    // near the top of the first screen, clear of the story block below; on a hilltop start, standing on the hill
    const y = Math.min(this.H + BAR - HEIGHT + 4, Math.min(groundAt(x + 23), groundAt(x + 153)) - 92 - 44);
    const sign = this.add.graphics().setDepth(-2);
    const post = this.level.season === 'christmas' ? CANDY_POST : POST;
    feltPost(this, x + 20, y + 92, 6, groundAt(x + 23) - y - 92, post).setDepth(-2.1);
    feltPost(this, x + 150, y + 92, 6, groundAt(x + 153) - y - 92, post).setDepth(-2.1);
    sign.fillStyle(0x000000).fillRect(x, y, 176, 96);
    sign.fillStyle(0xfcfcfc).fillRect(x + 2, y + 2, 172, 92);
    sign.fillStyle(0x000000).fillRect(x + 4, y + 4, 168, 88);
    sign.fillStyle(0xfce4a0).fillRect(x + 5, y + 5, 166, 86);
    // same type as the felt status bar: Luckiest Guy for the heading, Fredoka for the rest
    const left = x + 12;
    const width = 150;
    const text = (ty: number, s: string, font: 'heading' | 'body', size: number, color: string, lines = 1) =>
      this.add
        .text(left, ty, s, {
          fontFamily: font === 'heading' ? '"Luckiest Guy", sans-serif' : '"Fredoka", sans-serif',
          fontStyle: font === 'heading' ? '' : '600',
          fontSize: `${size}px`,
          color,
          lineSpacing: font === 'heading' ? -1 : 0,
          wordWrap: { width },
          maxLines: lines,
        })
        .setResolution(Z)
        .setDepth(-1);
    const world = text(y + 11, `WORLD ${this.levelNumber}`, 'heading', 10, '#d82800');
    const title = text(world.y + world.height, w.title.toUpperCase(), 'heading', 13, '#000000', 2);
    // platform and role sit on the bottom edge; the tagline gets whatever room is left between
    const role = text(y + 88, w.role, 'body', 7, '#2038a0').setOrigin(0, 1);
    const platform = text(role.y - role.height, w.platform, 'body', 7, '#2038a0').setOrigin(0, 1);
    const tagline = text(title.y + title.height + 1, w.tagline, 'body', 7.5, '#5c2800', 4);
    while (tagline.getBottomLeft().y! > platform.getTopLeft().y! - 3 && tagline.style.maxLines > 1) tagline.setMaxLines(tagline.style.maxLines - 1);
  }

  // ---------- Secret world ----------

  /** Holding S on the white platform long enough flips the world. No hint: it's for those who know. */
  private holdDoor(p: Player): boolean {
    const d = this.door;
    const down = held(this.controls.down);
    if (!down) this.doorLatch = false;
    const onDoor = !!d && !this.inRoom && p.body.blocked.down && p.x > d.x0 + 2 && p.x < d.x1 - 2 && Math.abs(p.body.bottom - d.top) < 3;
    this.doorHold = onDoor && down && !this.doorLatch ? this.doorHold + this.game.loop.delta : 0;
    if (this.doorHold < DOOR_HOLD) return false;
    this.doorHold = 0;
    this.doorLatch = true;
    return true;
  }

  /** The TV flips and the course turns black and white (or back). */
  private async flipSides() {
    this.busy = true;
    this.physics.pause();
    if (!ui.dev) track('secret_found', { secret: 'editor_door', world: this.world.slug });
    setDevMode(!ui.dev);
    await new Promise((r) => this.time.delayedCall(900, r));
    this.physics.resume();
    this.input.keyboard!.resetKeys();
    this.busy = false;
  }

  /** Down through the white platform: the hero lands on the ground behind everything, still in view. */
  private dropBehind() {
    this.behind = true;
    sfx.secret();
    this.player.setLayer(BEHIND);
  }

  /** Back in front: after a fall into a pit. */
  private comeOut() {
    this.behind = false;
    this.player.setLayer(10);
  }

  /** A few steps behind the black end zone: into the secret house. Coming out puts you back by the slingshot. */
  private async enterSecretHouse() {
    this.busy = true;
    sfx.pipe();
    track('secret_found', { secret: 'secret_house', world: this.world.slug });
    const L = this.level;
    const x = ((L.slingshot ?? L.goal) - 2.5) * T;
    const back = { x, y: (L.groundRow - 1) * T, powered: this.player.powered };
    this.cameras.main.fadeOut(250);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    this.scene.start('House', { secret: this.world.slug, back: { slug: this.world.slug, at: back, read: this.story.readIds } });
  }

  /** On the other side every story block and billboard is outlined; click one (or bump it) to edit it. */
  private drawDevLayer() {
    this.devLayer?.destroy();
    this.devLayer = undefined;
    if (!ui.dev) return;
    const c = this.add.container(0, 0).setDepth(90);
    const tag = (x: number, y: number, s: string) => {
      const t = px(this, x, y, s, { size: 6, color: '#000' }).setOrigin(0.5, 1);
      return t.setBackgroundColor('#ffffff').setPadding(2, 2, 2, 1);
    };
    for (const e of this.story.editables) {
      const g = this.add.graphics().lineStyle(1, 0xffffff, 0.9).strokeRect(e.x - 1, e.y - 1, e.w + 2, e.h + 2);
      const hit = this.add.zone(e.x, e.y, e.w, e.h).setOrigin(0).setInteractive({ cursor: 'pointer' });
      hit.on('pointerdown', () => this.select(e.id));
      c.add([g, tag(e.x + e.w / 2, e.y - 2, e.label), hit]);
    }
    if (this.door && !this.world.secretHouse) c.add(tag((this.door.x0 + this.door.x1) / 2, this.door.top - 4, `HOLD ${KEYS.s}: FLIP BACK`));
    this.devLayer = c;
  }

  /** Open a beat in the editor panel. */
  private select(beatId: string) {
    devBus.emit('select', { slug: this.world.slug, beatId });
  }

  // ---------- Areas ----------

  private buildRoom() {
    const R = this.level.room!;
    if (this.castle) {
      this.castle.drawRoom(R.tiles);
      for (const [x, y] of R.coins) this.coins.add(feltImage(this, this.RX + x * T + 8, y * T + 8, 'coin').setDepth(4));
      return;
    }
    const w = R.tiles[0].length * T;
    const h = R.tiles.length * T;
    this.add.rectangle(this.RX - this.roomMargin, 0, Math.max(w, WIDTH), Math.max(h, HEIGHT), 0x000000).setOrigin(0).setDepth(-9);
    R.tiles.forEach((row, ty) => {
      for (let tx = 0; tx < row.length; tx++) {
        if (row[tx] !== '#') continue;
        const s = feltImage(this, this.RX + tx * T + 8, ty * T + 8, 'diamond').setDepth(3);
        this.solids.add(s);
        s.setScale(BLOCK_FIT / ART);
      }
    });
    const cap = 14;
    if (R.pipeY === undefined) {
      // The entry pipe hangs from the ceiling; the way out is up the stairs and off the right edge.
      this.solids.add(feltImage(this, this.RX + R.pipe * T + 16, 16, 'pipe-dark').setDepth(3));
    } else {
      // A felt pipe, two tiles long, hanging under the ceiling with its mouth down
      const x = this.RX + R.pipe * T;
      const top = R.pipeY * T;
      feltPipe(this, 2 * T).setPosition(x, top).setDepth(2).setFlipY(true);
      this.solids.add(this.add.rectangle(x + 16, top + T, 32, 2 * T).setVisible(false));
    }
    if (R.exit) {
      // the way out: a sideways pipe in the left wall, mouth facing into the room
      const [ex, ey] = R.exit;
      const x = this.RX + ex * T;
      const y = ey * T;
      // lowered like the sideways pipes outside, so the body rests on the floor
      const mid = y + 16 + PIPE_INSET;
      this.sidePipe(x + T, mid, 2 * T, false);
      this.solids.add(this.add.rectangle(x + T, y + 16, 2 * T, 32).setVisible(false));
    }
    for (const [x, y] of R.coins) this.coins.add(feltImage(this, this.RX + x * T + 8, y * T + 8, 'coin').setDepth(4));
  }

  /**
   * The sky section (World 1-3): Launch the Capy's night sky and yarn moon, a floor of its yarn clouds
   * you can jump up through, coins, and a pipe back down. Its billboards and story blocks are beats.
   */
  private buildSky() {
    const S = this.level.skySection;
    if (!S) return;
    const x0 = this.SX;
    const w = S.width * T;
    const h = S.height * T;
    const floor = S.floor * T;
    const [mx, my, size] = S.moon;
    if (this.level.season === 'christmas') {
      // Pause's midnight: navy deepening upward, gold stars twinkling, the yarn moon, and a floor of felt snow clouds
      const g = this.add.graphics().setDepth(-20);
      g.fillGradientStyle(0x0f1a36, 0x0f1a36, 0x24365e, 0x24365e, 1).fillRect(x0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const sx = x0 + ((i * 97) % w);
        const sy = ((i * 53) % (floor - 30)) + 4;
        const star = feltImage(this, sx, sy, 'glint').setDepth(-19).setScale((3 + (i % 4)) / 5 / ART).setTint(0xf2cf73);
        this.tweens.add({ targets: star, alpha: 0.25, yoyo: true, repeat: -1, duration: 800 + ((i * 131) % 900), delay: (i * 77) % 1100 });
      }
      this.add.image(x0 + mx * T, my * T, CAPY.moon).setOrigin(0).setDisplaySize(size, size).setDepth(-19);
      for (let x = -20; x < w; x += 44) haze(feltImage(this, x0 + x, floor - 14, 'cloud-l').setOrigin(0).setDisplaySize(64, 30).setDepth(3), 0.05, 1);
      this.add.rectangle(x0, floor + 10, w, h - floor - 10, 0xf2f6fa).setOrigin(0).setDepth(2.9);
    } else {
      // the stars art is four texture px to a game px, as tall as the section, and tiles sideways
      this.add.tileSprite(x0, 0, w, h, CAPY.stars).setOrigin(0).setDepth(-20).setTileScale(h / this.textures.get(CAPY.stars).getSourceImage().height);
      this.add.image(x0 + mx * T, my * T, CAPY.moon).setOrigin(0).setDisplaySize(size, size).setDepth(-19);
      // yarn clouds overlap along the floor; the floor itself is a jump-through top, like the platforms
      for (let x = -15; x < w; x += 65) this.add.image(x0 + x, floor - 17.5, CAPY.cloud).setOrigin(0).setDisplaySize(96, 48).setDepth(3);
    }
    const top = this.add.rectangle(x0 + w / 2, floor + 3, w, 6).setVisible(false);
    this.semis.add(top);
    const tb = top.body as Phaser.Physics.Arcade.StaticBody;
    tb.checkCollision.down = tb.checkCollision.left = tb.checkCollision.right = false;
    for (const [x, y] of S.coins) this.coins.add(feltImage(this, x0 + x * T + 8, y * T + 8, 'coin').setDepth(4));
    // the pipe down stands on the floor and runs down out of sight
    const cap = 14;
    const px0 = x0 + S.pipe * T;
    const ptop = floor - 2 * T;
    feltPipe(this, h - ptop).setPosition(px0, ptop).setDepth(2.5);
    this.solids.add(this.add.rectangle(px0 + 16, ptop + T, 32, 2 * T).setVisible(false));
    this.skyPipe = { x0: px0, x1: px0 + 32, top: ptop };
  }

  /** A teal yarn rope from out of sight down to a hanging platform, with a ring where it's tied on. */
  private rope(x: number, y: number) {
    const g = this.add.graphics().setDepth(-4.6);
    g.fillStyle(0x24170e, 0.35).fillRect(x + 0.6, -HEIGHT, 3, y + HEIGHT);
    g.fillStyle(0x12838f, 1).fillRect(x - 1.5, -HEIGHT, 3, y + HEIGHT);
    // the twist
    g.lineStyle(0.9, 0x5fd3dc, 0.9);
    for (let ry = 0; ry < y - 6; ry += 4) g.lineBetween(x - 1.3, ry + 2.6, x + 1.3, ry);
    g.setDepth(-4.6);
    this.add.graphics().setDepth(-3.9).lineStyle(3, 0x24170e, 1).strokeCircle(x, y, 3.4).lineStyle(1.7, 0xe9f7f8, 1).strokeCircle(x, y, 3.4);
  }

  /** The Capy slingshot by the goal: stand on it and hold S to pull back, let go to fly. */
  private buildSlingshot(x: number, ground: number) {
    const art = this.add.image(x, ground + 2, CAPY.slingshot).setOrigin(0.5, 1).setDisplaySize(40, 40).setDepth(-2);
    const band = this.add.graphics().setDepth(11);
    const hint = px(this, x, ground - 44, `HOLD ${KEYS.s}: PULL BACK`, { size: 6, color: '#000' }).setOrigin(0.5).setDepth(20).setVisible(false);
    hint.setBackgroundColor('#ffffff').setPadding(2, 2, 2, 1);
    this.tweens.add({ targets: hint, y: hint.y - 2, yoyo: true, repeat: -1, duration: 450 });
    this.sling = { x, pull: 0, band, hint, art };
  }

  /** A Capy cloud on the way up to the goal; `top` is where its yarn crown is. */
  private buildBounceCloud(kind: Bounce, x: number, top: number) {
    const c = BOUNCE[kind];
    // the crown of the yarn sits about a tenth of the art's height below its top edge
    const art = this.add.image(x, top - c.w * 0.05, c.key).setOrigin(0).setDisplaySize(c.w, c.w / 2).setDepth(3);
    // jump-through, across the fuller middle of the cloud
    const body = this.add.rectangle(x + c.w / 2, top + 3, c.w * 0.7, 6).setVisible(false).setData('cloud', kind).setData('art', art);
    this.bouncers.add(body);
    const b = body.body as Phaser.Physics.Arcade.StaticBody;
    b.checkCollision.down = b.checkCollision.left = b.checkCollision.right = false;
  }

  /** Land on a Capy cloud and it throws you up to the next one by itself. */
  private bounceOff(top: Phaser.GameObjects.Rectangle) {
    if (!this.player.body.touching.down) return;
    const c = BOUNCE[top.getData('cloud') as Bounce];
    this.player.spring(c.speed, c.speed);
    sfx.select();
    const art = top.getData('art') as Phaser.GameObjects.Image;
    this.tweens.killTweensOf(art);
    const y = art.y;
    this.tweens.add({ targets: art, y: y + 4, duration: 70, yoyo: true, onComplete: () => art.setY(y) });
  }

  /** Per frame: pull back while S is held on the slingshot, fly when it's let go. */
  private updateSlingshot(p: Player) {
    const s = this.sling;
    if (!s || this.inRoom || this.inSky || this.behind) return;
    const G = this.level.groundRow * T;
    const on = p.body.blocked.down && Math.abs(p.x - s.x) < 12 && Math.abs(p.body.bottom - G) < 3;
    s.hint.setVisible(on && s.pull === 0 && !ui.dev);
    s.band.clear();
    if (on && held(this.controls.down)) {
      s.pull = Math.min(1, s.pull + this.game.loop.delta / 900);
      // the band stretches from the fork tips down to the hero, and the slingshot leans back a touch
      const forkY = G - 30;
      s.band.lineStyle(1.5, 0x5a3518).lineBetween(s.x - 13, forkY, p.x, p.body.bottom - 4 + s.pull * 3).lineBetween(s.x + 13, forkY, p.x, p.body.bottom - 4 + s.pull * 3);
      s.art.setAngle(Math.sin(this.time.now / 40) * s.pull * 2);
      return;
    }
    if (s.pull > 0) {
      // full pull carries you just past the goal card, or with clouds on the way, two tiles over the lowest one
      const clouds = this.level.bounceClouds;
      const rise = clouds?.length ? G - Math.max(...clouds.map(([, , y]) => y)) * T + 2 * T : G - this.goal.y + 28;
      const speed = Math.sqrt(2 * this.physics.world.gravity.y * rise) * (0.55 + 0.45 * s.pull);
      s.pull = 0;
      s.art.setAngle(0);
      if (on) {
        p.setVelocityX(0);
        p.launch(speed);
        sfx.jump();
        this.tweens.add({ targets: s.art, scaleY: { from: s.art.scaleY * 0.9, to: s.art.scaleY }, duration: 200, ease: 'Back.easeOut' });
      }
    }
  }

  private useSkyCamera() {
    const S = this.level.skySection!;
    const cam = this.cameras.main;
    cam.setBackgroundColor(this.level.season === 'christmas' ? 0x0f1a36 : 0x111622);
    for (const o of this.farLayers) o.setVisible(false);
    cam.setBounds(this.SX, 0, Math.max(S.width * T, WIDTH), S.height * T + BAR);
  }

  /** Off the top of the screen from a super note: come up through the sky section's cloud floor. */
  private async enterSky() {
    const S = this.level.skySection!;
    this.busy = true;
    this.skyBound = false;
    track('secret_found', { secret: 'sky_section', world: this.world.slug });
    sfx.secret();
    const p = this.player;
    this.cameras.main.fadeOut(200, 255, 255, 255);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    this.inSky = true;
    this.useSkyCamera();
    p.setPosition(this.SX + S.entry * T + 8, S.floor * T + 40);
    p.body.reset(p.x, p.y);
    p.launch(420);
    this.cameras.main.fadeIn(250, 255, 255, 255);
    this.busy = false;
  }

  /** A pipe lying on its side, `len` long, centred on (cx, cy), its mouth (and rim) facing left or right. */
  private sidePipe(cx: number, cy: number, len: number, left: boolean) {
    return feltPipe(this, len)
      .setOrigin(0.5)
      .setScale(PIPE_SIDE / ART, 1 / ART)
      .setAngle(left ? -90 : 90)
      .setPosition(cx, cy)
      .setDepth(2);
  }

  /** A small black-on-white pixel label (the prompts over pipes and the slingshot). */
  private label(x: number, y: number, s: string) {
    return px(this, x, y, s, { size: 6, color: '#000' });
  }

  /** Up the hanging pipe (World 1-5): pulled up into it, then out of the top of the pipe it leads to. */
  private async upThePipe() {
    const L = this.lift!;
    this.busy = true;
    sfx.pipe();
    track('pipe_up', { world: this.world.slug });
    const p = this.player;
    p.body.enable = false;
    p.sliding = false;
    p.setX((L.x0 + L.x1) / 2);
    L.hint.setVisible(false);
    await this.tweenTo(p, { y: p.y - 26 }, 450);
    this.cameras.main.fadeOut(150);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    p.setPosition(L.out.x, L.out.top + 10);
    this.cameras.main.fadeIn(150);
    await this.tweenTo(p, { y: L.out.top - 10 }, 450);
    p.body.reset(p.x, p.y);
    p.body.enable = true;
    this.busy = false;
  }

  /** Snow drifting down over everything, in front and (smaller, slower) behind the course. Skipped for reduced motion. */
  private snowfall() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.softDot();
    // a camera that's zoomed in sees the middle of a scrollFactor-0 layer: start the flakes there
    const zx = (WIDTH * Z - WIDTH) / 2;
    const zy = (HEIGHT * Z - HEIGHT) / 2;
    const flakes = (depth: number, scale: [number, number], speed: [number, number], every: number) =>
      this.add
        .particles(0, 0, 'snowflake', {
          x: { min: zx - 30, max: zx + WIDTH + 30 },
          y: zy - 8,
          lifespan: 16000,
          speedY: { min: speed[0], max: speed[1] },
          speedX: { min: -7, max: 7 },
          scale: { min: scale[0], max: scale[1] },
          alpha: { min: 0.55, max: 0.95 },
          frequency: every,
          deathZone: { type: 'onLeave', source: new Phaser.Geom.Rectangle(zx - 60, zy - 20, WIDTH + 120, HEIGHT + 40) },
        })
        .setScrollFactor(0)
        .setDepth(depth);
    const front = flakes(30, [0.18, 0.34], [16, 28], 170);
    const back = flakes(-7, [0.1, 0.18], [8, 15], 120);
    // start mid-fall, not with an empty sky
    front.fastForward(12000);
    back.fastForward(12000);
  }

  /** Down the sky's pipe: drop out of the hanging pipe back on the course. */
  private async exitSky() {
    this.busy = true;
    sfx.pipe();
    const p = this.player;
    p.body.enable = false;
    p.setX((this.skyPipe!.x0 + this.skyPipe!.x1) / 2);
    await this.tweenTo(p, { y: p.y + 24 }, 500);
    this.cameras.main.fadeOut(150);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    this.inSky = false;
    const out = this.exits.sky!;
    p.setPosition((out.x0 + out.x1) / 2, out.bottom - 12);
    this.useMainCamera();
    this.cameras.main.fadeIn(150);
    await this.tweenTo(p, { y: out.bottom + 10 }, 400);
    p.body.reset(p.x, p.y);
    p.body.enable = true;
    this.busy = false;
  }

  private useMainCamera() {
    const cam = this.cameras.main;
    for (const o of this.farLayers) o.setVisible(true);
    cam.setBackgroundColor(this.level.sky);
    cam.setBounds(0, 0, this.W, this.H + BAR);
    // an auto-scroller moves the camera itself (in update)
    if (this.level.autoscroll) return cam.stopFollow().centerOn(this.autoX + WIDTH / 2, (this.H + BAR) / 2);
    cam.startFollow(this.player, true, 0.15, 0.12);
    cam.setDeadzone(24, 80);
    // felt scrolls smoothly; snapping to whole game pixels would jump 4 screen pixels at a time
    cam.setRoundPixels(false);
  }

  /**
   * Per frame on an auto-scroller: the screen moves right at least at the level's pace (after a moment at the
   * start, and paused with the game while a card is open), keeps up when you run ahead, and pushes from the
   * left. True if the left edge has pinned the hero against a wall.
   */
  private autoScroll(p: Player) {
    const speed = this.level.autoscroll;
    if (!speed) return false;
    const pace = this.time.now - this.startedAt > 1500 ? (speed * this.game.loop.delta) / 1000 : 0;
    this.autoX = Phaser.Math.Clamp(Math.max(this.autoX + pace, p.x - WIDTH * 0.6), 0, this.W - WIDTH);
    // the camera is zoomed, so place it by its centre: autoX is the left edge of what you see
    this.cameras.main.centerOn(this.autoX + WIDTH / 2, (this.H + BAR) / 2);
    const left = this.autoX + 6;
    if (p.body.left >= left) return false;
    p.setX(p.x + left - p.body.left);
    if (p.body.velocity.x < 0) p.setVelocityX(0);
    return p.body.blocked.right;
  }

  private useRoomCamera() {
    const R = this.level.room!;
    const cam = this.cameras.main;
    for (const o of this.farLayers) o.setVisible(false);
    cam.setBackgroundColor(0x000000);
    cam.setBounds(this.RX - this.roomMargin, 0, Math.max(R.tiles[0].length * T, WIDTH), Math.max(R.tiles.length * T + BAR, HEIGHT));
  }

  /** A room narrower than the screen sits in the middle of it, with this much black either side. */
  private get roomMargin() {
    return Math.max(0, (WIDTH - this.level.room!.tiles[0].length * T) / 2);
  }

  private async enterRoom() {
    track('secret_found', { secret: 'room', world: this.world.slug });
    this.busy = true;
    sfx.pipe();
    const p = this.player;
    p.body.enable = false;
    p.setX((this.warp!.x0 + this.warp!.x1) / 2);
    await this.tweenTo(p, { y: p.y + 24 }, 500);
    this.cameras.main.fadeOut(150);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    this.inRoom = true;
    this.useRoomCamera();
    const R = this.level.room!;
    p.setPosition(this.RX + R.pipe * T + 16, R.pipeY === undefined ? 40 : (R.pipeY + 2) * T + 10);
    p.body.reset(p.x, p.y);
    p.body.enable = true;
    this.cameras.main.fadeIn(150);
    this.busy = false;
    const numbers = this.story.room();
    if (numbers) this.time.delayedCall(500, () => void this.read(numbers));
  }

  /** Through a fortress door: fade out here, fade in at the door it leads to. */
  private async throughDoor(d: CastleDoor) {
    this.busy = true;
    sfx.pipe();
    const p = this.player;
    if (d.to.room) track('secret_found', { secret: 'fortress_room', world: this.world.slug });
    p.setVelocity(0, 0);
    this.cameras.main.fadeOut(180);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    const out = this.castle!.exitOf(d);
    this.inRoom = out.room;
    if (out.room) this.useRoomCamera();
    else this.useMainCamera();
    p.setPosition(out.x, out.y);
    p.body.reset(out.x, out.y);
    this.input.keyboard!.resetKeys();
    this.cameras.main.fadeIn(180);
    this.busy = false;
  }

  private async exitRoom() {
    this.busy = true;
    sfx.pipe();
    const p = this.player;
    p.body.enable = false;
    this.cameras.main.fadeOut(150);
    await new Promise((r) => this.cameras.main.once('camerafadeoutcomplete', r));
    this.inRoom = false;
    const out = this.exits.room ?? this.warp!;
    p.setPosition((out.x0 + out.x1) / 2, out.top + 8);
    this.useMainCamera();
    this.cameras.main.fadeIn(150);
    await this.tweenTo(p, { y: out.top - 10 }, 400);
    p.body.reset(p.x, p.y);
    p.body.enable = true;
    this.busy = false;
  }

  /** The platform (on an aloft course, the ground too) the hero stands on: the spot nearest them that's clear of its edges. */
  private perch(p: Player): { x: number } | undefined {
    const L = this.level;
    const y = p.body.bottom;
    const spans = L.platforms.map((q) => [q.x * T, (q.x + q.w) * T, q.y * T]);
    if (L.aloft) {
      for (const [x, w] of L.ground) spans.push([x * T, (x + w) * T, L.groundRow * T]);
      for (const top of L.terrain ?? []) spans.push([top[0][0] * T, top[top.length - 1][0] * T, y]);
    }
    const on = spans.find(([x0, x1, top]) => p.x > x0 - 6 && p.x < x1 + 6 && Math.abs(y - top) < 3);
    if (!on) return undefined;
    const [x0, x1] = on;
    const inset = Math.min(28, (x1 - x0) / 2);
    return { x: Phaser.Math.Clamp(p.x, x0 + inset, x1 - inset) };
  }

  /** Open a dialog or picture with the game paused, then hand the keys back. */
  private async read(open: () => Promise<void>) {
    if (this.busy || ui.blocking) return;
    this.busy = true;
    this.physics.pause();
    await open();
    this.physics.resume();
    this.input.keyboard!.resetKeys();
    this.busy = false;
  }

  /**
   * Reading a billboard: the hero stops and turns to face it, looks for a moment, and then the card unfolds.
   * Closing it turns the hero back to the game.
   */
  private async readSign(open: () => Promise<void>) {
    if (this.busy || ui.blocking) return;
    this.busy = true;
    const p = this.player;
    p.setVelocity(0, 0);
    p.setAccelerationX(0);
    this.physics.pause();
    // in Easy mode the hero walks on once this one's been read
    const sign = this.story.signFor(p.x);
    if (sign) this.easySeen.add(sign);
    await p.faceBoard(true);
    await new Promise((r) => this.time.delayedCall(260, r));
    await open();
    await p.faceBoard(false);
    this.physics.resume();
    this.input.keyboard!.resetKeys();
    this.busy = false;
  }

  /**
   * Easy mode: which way the hero walks by themselves this frame. On, they head right at a steady run and the
   * player only jumps. They stop once at each billboard, at the slingshot and under a pipe that goes up, so
   * nothing is walked past; reading it, jumping, or pressing right moves on.
   */
  private autoWalk(p: Player) {
    if (!ui.easy || this.finished || this.behind) return 0;
    // riding a lift, they stand still until it gets there
    if (this.rails.some((r) => r.carrying(p.x) && p.x > r.x + r.w * 0.35)) return 0;
    const stop = this.easyStop(p);
    if (stop) {
      if (!held(this.controls.right) && !held(this.controls.jump)) return 0;
      this.easySeen.add(stop);
    }
    return 1;
  }

  /** The thing the hero has stopped for in Easy mode, if they're at one they haven't stopped at before. */
  private easyStop(p: Player): object | undefined {
    const fresh = (o?: object) => (o && !this.easySeen.has(o) ? o : undefined);
    const sign = fresh(this.story.signFor(p.x));
    // at the middle of the board (it's 72 px wide)
    if (sign && p.x >= (sign as { x: number }).x + 30) return sign;
    if (fresh(this.sling) && Math.abs(p.x - this.sling!.x) < 6) return this.sling;
    if (fresh(this.lift) && !this.inSky && !this.inRoom && Math.abs(p.x - (this.lift!.x0 + this.lift!.x1) / 2) < 5) return this.lift;
    return undefined;
  }

  /** Where pressing down does something already (read, enter a pipe, pull the slingshot, the doors), so the hero doesn't duck there. */
  private downMeansSomething(p: Player) {
    const on = (q?: { x0: number; x1: number; top: number }) => !!q && p.x > q.x0 + 2 && p.x < q.x1 - 2 && Math.abs(p.body.bottom - q.top) < 4;
    if (this.story.signAt(p.x)) return true;
    if ((!this.inRoom && !this.inSky && on(this.warp)) || (this.inSky && on(this.skyPipe))) return true;
    if (this.sling && Math.abs(p.x - this.sling.x) < 14) return true;
    if (on(this.door)) return true;
    return !!this.castle?.doorAt(p.x, p.body.bottom, this.inRoom);
  }

  private tweenTo(target: object, props: Record<string, number>, duration: number) {
    return new Promise<void>((resolve) => this.tweens.add({ targets: target, ...props, duration, onComplete: () => resolve() }));
  }

  // ---------- Loop ----------

  update() {
    if (this.busy) return;
    const p = this.player;
    // the slope under the hero, for sliding on snow
    const t = this.terrain;
    if (t && !this.inSky && !this.inRoom) {
      const a = t.surface(p.x - 4);
      const b = t.surface(p.x + 4);
      p.slope = a !== undefined && b !== undefined ? (b - a) / 8 : 0;
    } else p.slope = 0;
    p.noCrouch = this.downMeansSomething(p);
    p.autoDir = this.autoWalk(p);
    p.update();
    this.hud.setMeter(Math.round(p.pMeter * 6));

    if (this.heads.length && this.time.now - this.lastBump > 200) {
      this.lastBump = this.time.now;
      const b = this.heads.reduce((a, c) => (Math.abs(c.sprite.x - p.x) < Math.abs(a.sprite.x - p.x) ? c : a));
      this.bumpFromBelow(b);
    }
    this.heads = [];
    for (const b of this.feet) this.landOn(b);
    this.feet = [];

    // Pipes: down into the secret room, or down out of the sky
    const onPipe = (q?: { x0: number; x1: number; top: number }) => !!q && p.downPressed && p.x > q.x0 + 4 && p.x < q.x1 - 4 && Math.abs(p.body.bottom - q.top) < 3;
    if (!this.inRoom && !this.inSky && onPipe(this.warp)) {
      void this.enterRoom();
      return;
    }
    if (this.inSky && onPipe(this.skyPipe)) {
      void this.exitSky();
      return;
    }
    // up a hanging pipe: jump into its mouth
    const lift = this.lift;
    if (lift && !this.inSky && !this.inRoom) {
      const under = p.x > lift.x0 + 2 && p.x < lift.x1 - 2;
      lift.hint.setVisible(under && p.body.bottom > lift.bottom + 20 && !ui.dev);
      if (under && (p.body.blocked.up || p.body.touching.up) && Math.abs(p.body.top - lift.bottom) < 5) {
        void this.upThePipe();
        return;
      }
    }
    // shot up by the super note: the sky takes over once you're off the top of the screen
    if (this.skyBound && p.y < -24) {
      void this.enterSky();
      return;
    }
    this.updateSlingshot(p);

    // The white platform is the door to the other side, or, in a world with a secret house, the way behind the scenery
    if (this.holdDoor(p)) {
      if (this.world.secretHouse) this.dropBehind();
      else void this.flipSides();
      return;
    }
    if (this.behind && p.x > (this.level.goal - 6 + HOUSE_STEPS) * T) {
      void this.enterSecretHouse();
      return;
    }

    // The fortress's doors: S at one to go through
    const door = this.castle?.doorAt(p.x, p.body.bottom, this.inRoom);
    if (door && p.downPressed) {
      void this.throughDoor(door);
      return;
    }

    // Felt billboards (the secret room can have them too): press S in front of one to read it, or see its picture
    if (p.downPressed) {
      const look = this.story.signAt(p.x);
      if (look) {
        if (ui.dev) this.select(this.story.signFor(p.x)!.beat.id);
        void this.readSign(look);
        return;
      }
    }

    const R = this.level.room;
    const leaving =
      R &&
      (R.exit
        ? // walk into the sideways pipe's mouth
          p.body.blocked.left && held(this.controls.left) && p.x < this.RX + (R.exit[0] + 2) * T + 10 && p.body.bottom > R.exit[1] * T + 16
        : p.x > this.RX + R.tiles[0].length * T - 4);
    if (this.inRoom && leaving) {
      void this.exitRoom();
      return;
    }

    // Pits (and, on an auto-scroller, being pinned to a wall by the screen's edge)
    if (p.body.blocked.down && !this.inRoom && !this.inSky) {
      const perch = this.perch(p);
      // up on platforms, only solid footing counts: never a lift on its rail or a note block
      if (perch || !this.level.aloft) this.safe = { x: perch?.x ?? p.x, y: p.y, perch: !!perch };
    }
    const pinned = this.autoScroll(p);
    if (p.y > this.H + 24 || pinned) {
      sfx.hurt();
      p.setPosition(this.safe.x - (this.safe.perch ? 0 : 12), this.safe.y - 24);
      p.setVelocity(0, 0);
      p.hurt(p.x + 1);
      if (this.safe.perch) p.setVelocity(0, 0);
      for (const r of this.rails) r.reset();
      // the screen backs up so you land in view
      if (this.level.autoscroll) this.autoX = Phaser.Math.Clamp(Math.min(this.autoX, this.safe.x - 80), 0, this.W - WIDTH);
      if (this.behind) this.comeOut();
    }

    // the sky sits past the course: chapters there stay where they were, like in a room
    this.story.update(p.x, this.inRoom || this.inSky);
    this.rustle();
    this.updateEnemies();
    this.updateFeathers();
    const fire = this.castle?.update(this.time.now, p.getBounds());
    // in Easy mode nothing hurts: enemies walk past the hero, and stomping them still works
    if (fire !== undefined && !ui.easy) p.hurt(fire);
    for (const pl of this.plants) {
      if (!ui.easy && !this.behind && pl.sprite.y < pl.top - 4 && Phaser.Geom.Intersects.RectangleToRectangle(p.getBounds(), new Phaser.Geom.Rectangle(pl.cx - 6, pl.sprite.y + 2, 12, pl.top - pl.sprite.y))) {
        p.hurt(pl.cx);
      }
    }

    if (!this.finished) {
      // in Easy mode walking under a goal card that's a hop up is enough
      const under = ui.easy && Math.abs(p.x - this.goal.x) < 8 && p.y - this.goal.y < 56 && p.y > this.goal.y;
      if (!this.behind && (under || Phaser.Math.Distance.Between(p.x, p.y, this.goal.x, this.goal.y) < 18)) void this.finish();
      else this.goal.setTexture(FELT, `icon-${['star', 'heart', 'pencil', 'seed'][Math.floor(this.time.now / 140) % 4]}`);
    }
  }

  private updateEnemies() {
    for (const e of this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      if (!e.active || e.getData('dead')) continue;
      const b = e.body as Phaser.Physics.Arcade.Body;
      const shell = e.getData('shell') as Shell | undefined;
      if (shell) {
        // a kicked shell bounces off walls and pipes and falls off ledges; a resting one stays put
        if (e.y > this.H + 32) e.destroy();
        else if (shell === 'still') e.setVelocityX(0);
        else {
          const dir = b.blocked.left ? 1 : b.blocked.right ? -1 : (e.getData('dir') as number);
          e.setData('dir', dir).setVelocityX(dir * SHELL_SPEED);
        }
        continue;
      }
      if (e.getData('wings')) {
        const y = (e.getData('y0') as number) + Math.sin(this.time.now / 620 + e.x) * 20;
        e.setVelocity(0, Phaser.Math.Clamp((y - e.y) * 6, -60, 60));
        const left = this.player.x < e.x;
        const flying = e.getData('rig') as HeroRig;
        flying.setFacing(left);
        flying.animate(this.game.loop.delta / 1000, 0.3, true);
        continue;
      }
      let dir = Math.sign(b.velocity.x) || -1;
      if (b.blocked.left) dir = 1;
      else if (b.blocked.right) dir = -1;
      else if (b.blocked.down) {
        // turn around at ledges so walkers patrol their platform
        const ahead = this.physics.overlapRect(e.x + dir * 9, b.bottom + 2, 2, 2, false, true);
        // on knit ground the slope ahead counts too, as long as it doesn't drop away
        const slope = this.terrain?.surface(e.x + dir * 9);
        if (!ahead.length && !(slope !== undefined && slope < b.bottom + 12)) dir = -dir;
      }
      e.setVelocityX(dir * 24);
      e.setFlipX(dir < 0); // felt art faces right
      const rig = e.getData('rig') as HeroRig | undefined;
      if (rig) {
        rig.setFacing(dir < 0);
        rig.animate(this.game.loop.delta / 1000, 0.45, !b.blocked.down);
      }
    }
  }

  /** Puppets follow their physics bodies every frame, also while update() is paused. */
  private followRigs = () => {
    for (const e of this.enemies.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      const rig = e.getData('rig') as HeroRig | undefined;
      if (rig && e.body) rig.root.setPosition(e.x, (e.body as Phaser.Physics.Arcade.Body).bottom);
      // the wings beat behind its shell, one either side
      (e.getData('wings') as Phaser.GameObjects.Image[] | undefined)?.forEach((w, i) => {
        const back = this.player.x < e.x ? 1 : -1;
        const beat = Math.sin(this.time.now / 90) * 18;
        // the art leans up and to the right from its quill, so it's flipped for a turtle facing right
        w.setOrigin(back < 0 ? 0.85 : 0.15, 0.85).setPosition(e.x + back * (3 + i * 2), e.y + 2).setFlipX(back < 0).setAngle(back * (i * 26 - 34 + beat));
      });
    }
  };

  /** Shrubs rustle as the hero brushes past: a quick squash from the roots, then back. */
  private rustle() {
    const fx = this.fx;
    const p = this.player;
    if (!fx || this.behind || Math.abs(p.body.velocity.x) < 30) return;
    for (const o of fx.shrubs) {
      if (o.getData('rustling') || Math.abs(o.x + 8 - p.x) > 7 || o.y - p.body.bottom > 10 || p.body.bottom - o.y > 4) continue;
      const k = o.scaleY;
      o.setData('rustling', true);
      this.tweens.add({ targets: o, scaleY: { from: k * 0.78, to: k }, duration: 420, ease: 'Back.easeOut', onComplete: () => void o.setData('rustling', false).setScale(o.scaleX, k) });
    }
  }

  /** A felt frame shrunk to a twelfth of its size, made once: shown big, it reads as out of focus. */
  private softCopy(frame: string) {
    const key = `soft-${frame}`;
    if (this.textures.exists(key)) return key;
    const f = this.textures.getFrame(FELT, frame);
    const w = Math.max(2, Math.round(f.cutWidth / 12));
    const h = Math.max(2, Math.round(f.cutHeight / 12));
    const tex = this.textures.createCanvas(key, w, h)!;
    const ctx = tex.getContext();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, w, h);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }

  /** A soft round dot (snow, dust, motes), made once. */
  private softDot() {
    if (this.textures.exists('snowflake')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 0.35).fillCircle(8, 8, 8);
    g.fillStyle(0xffffff, 1).fillCircle(8, 8, 5);
    g.generateTexture('snowflake', 16, 16);
    g.destroy();
  }

  /**
   * The polish test: everything that makes the course feel like a diorama with depth. `far` places a layer that
   * scrolls at its own speed (undefined when the device asks for less motion: then nothing drifts or sways).
   */
  private polish(swaying: Phaser.GameObjects.Image[], drifting: Phaser.GameObjects.Image[], far?: <O extends Phaser.GameObjects.Image>(o: O, f: number, fy?: number) => O) {
    const L = this.level;
    const G = L.groundRow * T;
    this.softDot();
    // dust at the hero's feet (landing, taking off, skidding) and a sparkle off each coin
    const puff = (tint: number, speed: number, size: number, life: number) =>
      this.add.particles(0, 0, 'snowflake', {
        lifespan: life,
        speedX: { min: -speed, max: speed },
        speedY: { min: -speed * 0.8, max: -4 },
        scale: { start: size, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint,
        emitting: false,
      });
    const dust = puff(0xf6efdc, 26, 0.3, 380).setDepth(9);
    const spark = puff(0xffd75e, 42, 0.2, 320).setDepth(9);
    this.fx = { dust, spark, shrubs: swaying };
    const p = this.player.setLively(true);
    p.onFx = (kind, power) => {
      if (this.behind) return;
      const y = p.body.bottom - 1;
      if (kind === 'land') for (const side of [-4, 4]) dust.emitParticleAt(p.x + side, y, 2 + Math.round(2 * power));
      else if (kind === 'jump') dust.emitParticleAt(p.x, y, 3);
      else dust.emitParticleAt(p.x + Math.sign(p.body.velocity.x) * 5, y, 1 + Math.round(power));
    };
    if (!far) return;

    // the world is never quite still: shrubs sway from their roots, clouds drift, coins bob
    swaying.forEach((o, i) => this.tweens.add({ targets: o, angle: { from: -2.5, to: 2.5 }, yoyo: true, repeat: -1, duration: 1300 + ((i * 173) % 500), delay: (i * 260) % 1300, ease: 'Sine.easeInOut' }));
    drifting.forEach((o, i) => this.tweens.add({ targets: o, x: o.x + 7, yoyo: true, repeat: -1, duration: 5200 + ((i * 911) % 2600), ease: 'Sine.easeInOut' }));
    (this.coins.getChildren() as Phaser.GameObjects.Image[]).forEach((c) =>
      this.tweens.add({ targets: c, y: c.y - 1.5, yoyo: true, repeat: -1, duration: 620, delay: (c.x * 9) % 620, ease: 'Sine.easeInOut' }),
    );

    // motes floating in the light, in front of the far hills
    const zx = (WIDTH * Z - WIDTH) / 2;
    const zy = (HEIGHT * Z - HEIGHT) / 2;
    this.add
      .particles(0, 0, 'snowflake', {
        x: { min: zx - 20, max: zx + WIDTH + 20 },
        y: { min: zy + 10, max: zy + HEIGHT - BAR - 30 },
        lifespan: 9000,
        speedX: { min: 3, max: 9 },
        speedY: { min: -4, max: 3 },
        scale: { min: 0.06, max: 0.13 },
        // fade in and out over each mote's life
        alpha: { onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.55 },
        tint: 0xfff4c8,
        frequency: 520,
      })
      .setScrollFactor(0)
      .setDepth(-5)
      .fastForward(8000);

    // the front of the diorama: big soft bushes, out of focus, sliding past quicker than the course
    const FRONT = 1.4;
    const frames = ['bush2-34x48', 'bush2-40x48', 'bush2-22x34', 'bush2-38x48'];
    let n = 0;
    for (const [gx, gw] of L.ground) {
      for (let tx = gx + 6 + ((n * 5) % 4); tx < gx + gw - 5; tx += 15 + ((n * 7) % 9), n++) {
        if (tx < 12 || tx > L.goal - 10) continue;
        // out of focus without a live blur (which redrew every bush through a shader each frame and slowed the
        // game): the art is shrunk to a few pixels once, and drawing that big again is what softens it
        const o = this.add.image(tx * T, this.H + BAR + 6, this.softCopy(frames[n % frames.length])).setOrigin(0.5, 1);
        // tall enough to peek over the ground line, never over the hero's head
        o.setScale((this.H + BAR + 6 - (G - 7 - (n % 3) * 3)) / o.height).setTint(0xb9d2b4).setAlpha(0.94);
        far(o, FRONT, 1).setDepth(40);
      }
    }
  }

  // ---------- Collisions ----------

  private touchSolid(o: Phaser.GameObjects.GameObject) {
    const b = this.blocks.get(o);
    if (!b) return;
    const pb = this.player.body;
    if (pb.touching.up || pb.blocked.up) this.heads.push(b);
    else if ((pb.touching.down || pb.blocked.down) && b.sprite.y > this.player.y) this.feet.push(b);
  }

  private bumpFromBelow(b: Block) {
    const s = b.sprite;
    sfx.bump();
    this.tweens.add({ targets: s, y: s.y - 5, duration: 70, yoyo: true });
    // soft toys squash when you hit them
    if (this.fx && b.kind !== 'super' && b.kind !== 'story') {
      const k = BLOCK_FIT / ART;
      this.tweens.add({ targets: s, scaleX: k * 1.14, scaleY: k * 0.86, duration: 70, yoyo: true, onComplete: () => void s.setScale(k) });
      this.fx.dust.emitParticleAt(s.x, s.y + 8, 3);
    }
    // Story blocks open their reading card on every bump (so they can be re-read); read ones dim a little.
    if (b.kind === 'story') {
      const open = this.story.storyAt(b.tx, b.ty);
      if (open) {
        sfx.select();
        // on the other side the card is a preview of what you're editing
        if (ui.dev) this.select(this.story.idAt(b.tx, b.ty)!);
        this.time.delayedCall(150, () => void this.read(open).then(() => s.setTint(0xd2d2d2)));
      }
      return;
    }
    if (b.kind === 'super') {
      // found it: the hidden note shows itself and becomes solid all round; land on it to go up
      if (b.hidden) {
        b.hidden = false;
        const body = s.body as Phaser.Physics.Arcade.StaticBody;
        body.checkCollision.up = body.checkCollision.left = body.checkCollision.right = true;
        s.setVisible(true).setTint(0xfff6d8);
        sfx.secret();
        this.tweens.add({ targets: s, scale: { from: s.scale * 1.3, to: s.scale }, duration: 300, ease: 'Back.easeOut' });
      }
      return;
    }
    if (b.used) return;
    if (b.kind === 'q' || b.kind === 'coin') {
      b.used = true;
      s.setTexture(FELT, 'empty');
      this.popCoin(s.x, s.y - 12);
    } else if (b.kind === 'item') {
      b.used = true;
      s.setTexture(FELT, 'empty');
      if (this.player.powered) this.popCoin(s.x, s.y - 12);
      else this.spawnFeather(s.x, s.y - 8, true);
    } else if (b.kind === 'pswitch') {
      // the P block only works from below: the bricks turn to coins
      b.used = true;
      s.setTexture(FELT, 'empty');
      this.pressSwitch();
    }
  }

  private landOn(b: Block) {
    const s = b.sprite;
    if (b.kind === 'note') {
      this.player.spring(300, 470);
      sfx.select();
      this.tweens.add({ targets: s, y: s.y + 4, duration: 60, yoyo: true });
    } else if (b.kind === 'super' && !b.hidden && this.level.skySection) {
      // straight up and off the top of the screen, into the sky section
      this.player.launch(900);
      this.skyBound = true;
      sfx.select();
      this.tweens.add({ targets: s, y: s.y + 6, duration: 80, yoyo: true });
    }
  }

  /** Bricks turn into coins for a few seconds. */
  private pressSwitch() {
    track('secret_found', { secret: 'p_switch', world: this.world.slug });
    sfx.secret();
    this.cameras.main.shake(200, 0.004);
    const swapped: [Block, Phaser.GameObjects.Image][] = [];
    for (const b of this.blocks.values()) {
      if (b.kind !== 'brick' || !b.sprite.active) continue;
      b.sprite.setVisible(false);
      (b.sprite.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      const c = feltImage(this, b.sprite.x, b.sprite.y, 'coin').setDepth(4);
      this.coins.add(c);
      swapped.push([b, c]);
    }
    const twist = this.story.switchPressed();
    if (twist) this.time.delayedCall(900, () => void this.read(twist));
    this.time.delayedCall(8000, () => {
      for (const [b, c] of swapped) {
        if (!c.active) continue;
        c.destroy();
        b.sprite.setVisible(true);
        (b.sprite.body as Phaser.Physics.Arcade.StaticBody).enable = true;
      }
    });
  }

  private touchEnemy(e: Phaser.Physics.Arcade.Sprite) {
    if (e.getData('dead') || this.busy) return;
    const pb = this.player.body;
    const eb = e.body as Phaser.Physics.Arcade.Body;
    const shell = e.getData('shell') as Shell | undefined;
    // one stomp per landing: the shell shrinks under you, so the next physics step can still overlap it
    if (this.time.now - (e.getData('stompedAt') ?? -1e9) < 200) return;
    // sliding down the snow knocks anything over
    if (this.player.sliding && Math.abs(pb.velocity.x) > 40) {
      this.knockOver(e, Math.sign(pb.velocity.x) || 1);
      return;
    }
    if (pb.velocity.y > 0 && pb.bottom - eb.top < 10) {
      e.setData('stompedAt', this.time.now);
      sfx.stomp();
      this.fx?.dust.emitParticleAt(e.x, eb.bottom - 2, 6);
      this.player.bounce();
      if (this.clipWings(e)) return; // the first stomp takes the wings, and it walks from then on
      if (!e.getData('walker')) {
        e.setData('dead', true);
        e.anims.stop();
        this.tweens.killTweensOf(e);
        e.setAngle(0).setTexture(FELT, 'bug-flat');
        eb.enable = false;
        this.time.delayedCall(500, () => e.destroy());
      } else if (!shell) this.hideInShell(e);
      // stomp the left side and it slides right, the right side and it slides left
      else if (shell === 'still') this.kickShell(e, this.player.x < e.x ? 1 : -1);
      else this.stopShell(e);
      return;
    }
    // a resting shell is harmless, and a kicked one gives you a moment to get clear
    if (shell === 'still' || (shell === 'slide' && this.time.now - e.getData('kickedAt') < 250)) return;
    // Easy mode: touching an enemy from the side does nothing, it just walks by (behind the hero)
    if (!ui.easy) this.player.hurt(e.x);
  }

  /** Takes a winged turtle's wings, if it has them: it drops, and walks like the rest. */
  private clipWings(e: Phaser.Physics.Arcade.Sprite) {
    const wings = e.getData('wings') as Phaser.GameObjects.Image[] | undefined;
    if (!wings) return false;
    wings.forEach((w) => this.tweens.add({ targets: w, y: w.y - 14, angle: w.angle * 3, alpha: 0, duration: 450, onComplete: () => w.destroy() }));
    e.setData('wings', undefined);
    (e.body as Phaser.Physics.Arcade.Body).setAllowGravity(true);
    e.setVelocity(-24, 0);
    return true;
  }

  /** Hit by a slide: tumbles off, spinning, and is gone. */
  private knockOver(e: Phaser.Physics.Arcade.Sprite, dir: number) {
    sfx.stomp();
    this.clipWings(e);
    e.setData('dead', true);
    const rig = e.getData('rig') as HeroRig | undefined;
    if (rig) {
      rig.root.destroy();
      e.setData('rig', undefined);
      e.setVisible(true).setTexture(FELT, 'hiker-flat');
    }
    e.anims.stop();
    this.tweens.killTweensOf(e);
    (e.body as Phaser.Physics.Arcade.Body).enable = false;
    this.tweens.add({ targets: e, x: e.x + dir * 40, y: e.y - 30, angle: dir * 360, alpha: 0, duration: 500, ease: 'Quad.easeOut', onComplete: () => e.destroy() });
  }

  /** First stomp: the turtle pulls into its shell and stays put. */
  private hideInShell(e: Phaser.Physics.Arcade.Sprite) {
    const eb = e.body as Phaser.Physics.Arcade.Body;
    const bottom = eb.bottom;
    (e.getData('rig') as HeroRig | undefined)?.root.destroy();
    e.setData('rig', undefined).setData('shell', 'still');
    e.setVisible(true).setFlipX(false).setTexture(FELT, 'hiker-flat');
    // the felt shell's dome fills about 13x8.5 px of its 16px frame, sitting 3.5px above the bottom edge
    eb.setSize(13 * ART, 8.5 * ART).setOffset(1.5 * ART, 4 * ART);
    e.setY(bottom - 4.5);
    eb.reset(e.x, e.y);
    eb.setVelocity(0, 0);
  }

  private kickShell(e: Phaser.Physics.Arcade.Sprite, dir: 1 | -1) {
    e.setData('shell', 'slide').setData('dir', dir).setData('kickedAt', this.time.now);
    e.setVelocityX(dir * SHELL_SPEED);
  }

  private stopShell(e: Phaser.Physics.Arcade.Sprite) {
    e.setData('shell', 'still');
    e.setVelocityX(0);
  }

  /**
   * A sliding shell against a block (the process callback of the enemy-solid
   * collider). Bricks it meets side-on break and it keeps going; ?, item and
   * coin-brick blocks give up what they hold and it bounces back. Returns whether to collide.
   */
  private shellHits(e: Phaser.Physics.Arcade.Sprite, o: Phaser.GameObjects.GameObject) {
    const b = this.blocks.get(o);
    if (!b || e.getData('shell') !== 'slide') return true;
    const eb = e.body as Phaser.Physics.Arcade.Body;
    const ob = b.sprite.body as Phaser.Physics.Arcade.StaticBody;
    // riding along the top of a row of blocks isn't a hit
    if (eb.bottom <= ob.top + 3 || eb.top >= ob.bottom - 3) return true;
    if (b.kind === 'brick') {
      this.breakBrick(b);
      return false;
    }
    if (b.kind === 'q' || b.kind === 'item' || b.kind === 'coin') this.bumpFromBelow(b);
    return true;
  }

  /** A brick smashed by a shell: four felt pieces fly off and it's gone for good. */
  private breakBrick(b: Block) {
    const s = b.sprite;
    this.blocks.delete(s);
    (s.body as Phaser.Physics.Arcade.StaticBody).enable = false;
    s.setVisible(false);
    // the physics step is mid-collision here: let it finish before removing the sprite
    this.time.delayedCall(0, () => s.destroy());
    sfx.bump();
    this.fx?.dust.emitParticleAt(s.x, s.y, 8);
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const piece = feltImage(this, s.x + dx * 4, s.y + dy * 4, 'brick2').setScale(0.4 / ART).setDepth(8);
      this.tweens.add({ targets: piece, x: piece.x + dx * 18, y: piece.y + 40, angle: dx * 200, duration: 600, ease: 'Quad.easeIn', onComplete: () => piece.destroy() });
      this.tweens.add({ targets: piece, y: piece.y - 18 + dy * 6, duration: 220, ease: 'Quad.easeOut' });
    }
  }

  /** A sliding shell knocks other enemies off the course. */
  private shellMeets(a: Phaser.Physics.Arcade.Sprite, b: Phaser.Physics.Arcade.Sprite) {
    if (a.getData('dead') || b.getData('dead')) return;
    const victim = a.getData('shell') === 'slide' ? b : b.getData('shell') === 'slide' ? a : undefined;
    if (!victim) return;
    this.clipWings(victim);
    victim.setData('dead', true);
    sfx.stomp();
    this.tweens.killTweensOf(victim);
    const rig = victim.getData('rig') as HeroRig | undefined;
    // a turtle tumbles off as its shell, like the rest
    rig?.root.destroy();
    if (rig) victim.setTexture(FELT, 'hiker-flat');
    (victim.body as Phaser.Physics.Arcade.Body).enable = false;
    victim.setVisible(true).setFlipY(true);
    this.tweens.add({ targets: victim, y: victim.y - 20, duration: 220, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: victim, y: this.H + 40, delay: 220, duration: 700, ease: 'Quad.easeIn', onComplete: () => victim.destroy() });
  }

  private collect(c: Phaser.GameObjects.Image) {
    this.fx?.spark.emitParticleAt(c.x, c.y, 6);
    this.tweens.killTweensOf(c);
    c.destroy();
    sfx.coin();
    this.addCoins(1);
  }

  private popCoin(x: number, y: number) {
    sfx.coin();
    this.addCoins(1);
    const c = feltImage(this, x, y, 'coin').setDepth(8);
    this.tweens.add({
      targets: c,
      y: y - 32,
      duration: 260,
      yoyo: true,
      onComplete: () => {
        this.fx?.spark.emitParticleAt(c.x, c.y, 6);
        c.destroy();
      },
    });
  }

  private addCoins(n: number) {
    progress.coins += n;
    saveProgress();
    this.hud.setCoins(progress.coins);
  }

  // ---------- Feather power-up ----------

  private spawnFeather(x: number, y: number, rising: boolean) {
    const f = feltSprite(this, x, y, 'feather').setDepth(7);
    f.setData('x0', x).setData('t0', this.time.now).setData('drift', rising);
    if (rising) this.tweens.add({ targets: f, y: y - 24, duration: 300 });
    else this.tweens.add({ targets: f, y: y - 3, yoyo: true, repeat: -1, duration: 500, ease: 'Sine.easeInOut' });
    this.feathers.push(f);
  }

  private updateFeathers() {
    const p = this.player;
    for (const f of this.feathers) {
      if (!f.active) continue;
      if (f.getData('drift')) {
        const t = (this.time.now - f.getData('t0')) / 1000;
        if (t > 0.35) {
          f.x = f.getData('x0') + Math.sin(t * 3) * 18;
          f.y += 0.5;
          f.setFlipX(Math.cos(t * 3) < 0);
        }
        if (f.y > this.H) f.destroy();
      }
      if (f.active && Phaser.Math.Distance.Between(p.x, p.y, f.x, f.y) < 14) {
        f.destroy();
        p.powered = true;
        track('feather_collected', { world: this.world.slug });
        sfx.clear();
        const power = this.story.feather();
        const t = this.add
          .text(p.x, p.y - 22, `${power ?? 'CAPE!'}\nRUN UNTIL P FLASHES, THEN HOLD JUMP TO FLY`, { fontFamily: '"Luckiest Guy", sans-serif', fontSize: '8px', color: '#ffffff', stroke: '#5a3518', strokeThickness: 2, align: 'center' })
          .setOrigin(0.5)
          .setResolution(Z)
          .setDepth(20);
        this.tweens.add({ targets: t, y: t.y - 16, alpha: 0, delay: 1200, duration: 800, onComplete: () => t.destroy() });
      }
    }
  }

  // ---------- Plants ----------

  private cyclePlant(pl: Plant) {
    const s = pl.sprite;
    const wait = (ms: number) => this.time.delayedCall(ms, () => this.cyclePlant(pl));
    // Stay in the pipe while the player is right next to it.
    if (this.player?.active && Math.abs(this.player.x - pl.cx) < 28) return wait(700);
    this.tweens.add({
      targets: s,
      y: pl.top - 20,
      duration: 500,
      delay: 1400,
      hold: 1300,
      yoyo: true,
      onComplete: () => this.cyclePlant(pl),
    });
  }

  // ---------- End ----------

  private async finish() {
    this.finished = true;
    this.story.bloom();
    this.goal.setTexture(FELT, `icon-${this.world.card}`);
    this.tweens.add({ targets: this.goal, y: this.goal.y - 40, duration: 600, ease: 'Quad.easeOut' });
    track('world_cleared', { world: this.world.slug, stories_read: this.story.readIds.length, first_time: !progress.cleared.includes(this.world.slug), cleared_total: new Set([...progress.cleared, this.world.slug]).size, coins: progress.coins });
    setContext({ current_world: undefined });
    markCleared(this.world.slug);
    this.busy = true;
    this.physics.pause();
    await showEndCard(this.world, this.textures.getBase64(`icon-${this.world.card}`));
    this.exitToMap();
  }

  private exitToMap() {
    this.busy = true;
    this.cameras.main.fadeOut(200);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Overworld'));
  }

  get slug() {
    return this.world.slug;
  }

  /** "1-2" for content/levels/world-1-2.json; levels named otherwise count worlds from 1. */
  private get levelNumber() {
    const m = /(\d+)-(\d+)$/.exec(this.level.id);
    return m ? `${m[1]}-${m[2]}` : `${this.worldIndex + 1}-1`;
  }

  /** Restart data that keeps the player where they are (live rebuilds while editing). */
  get restartData() {
    const p = this.player;
    return { slug: this.world.slug, at: this.inRoom || this.inSky || !p?.active ? undefined : { x: p.x, y: p.y, powered: p.powered } };
  }

  /** The tile the player stands on, for adding beats "here" from the editor. */
  get playerTile(): [number, number] {
    return [Math.floor(this.player.x / T), Math.floor((this.player.body.bottom - 1) / T)];
  }
}
