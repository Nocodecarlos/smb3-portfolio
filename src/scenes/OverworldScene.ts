import { setContext, track } from '../analytics';
import Phaser from 'phaser';
import { Z, preloadFelt, setupFelt } from '../art/felt';
import { heroFront, preloadHeroes } from '../art/hero';
import { getSite, getWorld, getWorlds, resolveSrc } from '../content/store';
import type { MapNode } from '../content/types';
import { FeltStatusBar } from '../game/feltHud';
import { playMusic } from '../game/music';
import { sfx } from '../game/sfx';
import { BAR, HEIGHT, WIDTH, progress, saveProgress, ui } from '../game/state';
import { px } from '../game/text';
import { showDialog, showIntro, openCaseStudies } from '../ui/overlays';
import { devBus } from '../ui/devBus';
import { asset } from '../assets';

// The felt overworld (Figma: 02 · Screens / overworld · felt). The map art
// is one image; stops, roads and what each stop does come from
// content/site.json, with positions in the Figma map's pixels.

type Dir = 'left' | 'right' | 'up' | 'down';

/** The Figma map frame's width (overworld · felt · 16:9); the map fills the desktop screen's width (on a phone's narrower screen, the camera follows the hero across it). */
const MAP_W = 2668;
const MAP_SCREEN = 427;
const K = MAP_SCREEN / MAP_W;
const MAP_H = 1384 * K;
/** Texture pixels per Figma pixel in the exported map art (map-bg.jpg, map-lock.png). */
const MAP_TEX = 1.25;

const at = (n: MapNode) => ({ x: n.x * K, y: n.y * K });

/** sessionStorage flag: the welcome card has been shown in this browser session. */
const INTRO_KEY = 'smb3.intro';

/**
 * World tiles for the flip, cut from the map art (felt/map-cards.webp): one
 * column per world, each cell centred on its stop. Rows: the ground under the
 * tile, the numbered tile, and the white check card a cleared world shows.
 */
const CARDS = 'felt-map-cards';
const CARD_W = 260;
const CARD_H = 240;
const card = (world: number, row: 'ground' | 'tile' | 'check') => ['ground', 'tile', 'check'].indexOf(row) * 6 + world - 1;

/** The hero on the map covers most of a world tile (about 25x23 game px): its height, and how far below a stop's centre its feet stand. */
const MARKER_H = 24;
const MARKER_FEET = 10;

export class OverworldScene extends Phaser.Scene {
  private current!: MapNode;
  private marker!: Phaser.GameObjects.Container;
  private markerImg!: Phaser.GameObjects.Image;
  private moving = false;
  private hud!: FeltStatusBar;
  private lockArt?: Phaser.GameObjects.Image;

  constructor() {
    super('Overworld');
  }

  preload() {
    preloadFelt(this);
    preloadHeroes(this);
    if (!this.textures.exists('felt-map')) this.load.image('felt-map', asset('felt/map-bg.jpg'));
    if (!this.textures.exists('felt-map-lock')) this.load.image('felt-map-lock', asset('felt/map-lock.png'));
    if (!this.textures.exists(CARDS)) this.load.spritesheet(CARDS, asset('felt/map-cards.webp'), { frameWidth: CARD_W, frameHeight: CARD_H });
    // app icons for the status bar's teaser
    for (const w of getWorlds()) {
      if (w.icon && !this.textures.exists(`icon:${w.icon}`)) this.load.image(`icon:${w.icon}`, resolveSrc(w.icon));
    }
  }

  create() {
    const site = getSite();
    const nodes = site.map.nodes;
    this.current = nodes.find((n) => n.id === progress.mapNode) ?? nodes.find((n) => n.type === 'start') ?? nodes[0];
    this.moving = false;

    this.scale.resize(WIDTH * Z, HEIGHT * Z);
    const cam = this.cameras.main;
    cam.setSize(WIDTH * Z, HEIGHT * Z).setZoom(Z).setRoundPixels(false).setBackgroundColor(0xe8807a);
    document.body.classList.add('felt');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.resize(WIDTH, HEIGHT);
      document.body.classList.remove('felt');
    });
    setupFelt(this);
    for (const key of ['felt-map', 'felt-map-lock', CARDS]) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);

    this.add.image(0, 0, 'felt-map').setOrigin(0).setDisplaySize(MAP_SCREEN, MAP_H);

    // Live pieces on top of the art: the lock (until opened), cleared-world cards, signs
    const lock = nodes.find((n) => n.type === 'lock');
    if (lock && !this.isOpen(lock)) {
      const p = at(lock);
      this.lockArt = this.add.image(p.x, p.y, 'felt-map-lock').setScale(K / MAP_TEX);
    }
    for (const n of nodes) {
      const p = at(n);
      if (n.type === 'world' && n.world && n.number && progress.cleared.includes(n.world)) this.checkCard(n.world, n.number, p);
      if (n.type === 'fortress' && n.world && progress.cleared.includes(n.world)) this.fortressCheck(n.world, p);
      if ((n.type === 'house' || n.type === 'castle') && n.label) {
        const sign = px(this, p.x, p.y - (n.type === 'castle' ? 30 : 16), n.label, { size: 6, color: '#000' }).setOrigin(0.5);
        sign.setBackgroundColor('#ffffff').setPadding(2, 2, 2, 1).setDepth(5);
        if (n.type === 'castle') this.tweens.add({ targets: sign, y: sign.y - 2, yoyo: true, repeat: -1, duration: 500 });
      }
    }

    // The chosen hero walks the roads
    // The chosen hero faces us on the map (Figma: sprite/player-*-overworld-0) and hops along the roads
    const key = heroFront(progress.hero);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.markerImg = this.add.image(0, 0, key).setOrigin(0.5, 1);
    this.markerImg.setScale(MARKER_H / this.markerImg.height);
    const start = at(this.current);
    this.marker = this.add.container(start.x, start.y + MARKER_FEET, [this.markerImg]).setDepth(10);

    cam.setBounds(0, 0, MAP_SCREEN, MAP_H + BAR);
    cam.startFollow(this.marker, true, 0.2, 0.2);

    this.hud = new FeltStatusBar(this, 'WORLD 1', '');
    this.updateLabel();

    const k = this.input.keyboard!;
    const go = (d: Dir) => () => !ui.blocking && this.move(d);
    for (const [key, d] of [['LEFT', 'left'], ['A', 'left'], ['RIGHT', 'right'], ['D', 'right'], ['UP', 'up'], ['W', 'up'], ['DOWN', 'down'], ['S', 'down']] as [string, Dir][]) {
      k.on(`keydown-${key}`, go(d));
    }
    const enter = () => !ui.blocking && !this.moving && void this.enter();
    for (const key of ['ENTER', 'SPACE', 'L', 'Z']) k.on(`keydown-${key}`, enter);
    k.on('keydown-Q', () => !ui.blocking && openCaseStudies(this.current.world, 'map_key'));

    // click a stop to walk there along the roads and go in
    for (const n of nodes) {
      if (n.type === 'step' || n.type === 'lock') continue;
      const p = at(n);
      this.add.zone(p.x, p.y, 36, 36).setInteractive({ useHandCursor: true }).on('pointerdown', () => void this.walkTo(n));
    }

    const offDev = devBus.on('dev', () => this.updateLabel());
    this.events.once('shutdown', offDev);
    cam.fadeIn(250);
    playMusic(this, 'overworld');

    const mapHint = () => {
      if (!progress.cleared.length && this.current.type === 'start' && !this.registry.get('mapHintShown')) {
        this.registry.set('mapHintShown', true);
        const hint = px(this, start.x, start.y + 12, 'WASD + ENTER', { size: 6, color: '#000' }).setOrigin(0.5, 0).setDepth(20);
        hint.setBackgroundColor('#ffffff').setPadding(2, 2, 2, 1);
        this.time.delayedCall(4000, () => hint.destroy());
      }
    };
    // a new session opens with a welcome card; the controls hint waits until it's dismissed
    if (this.introDue()) {
      this.registry.set('introShown', true);
      try {
        sessionStorage.setItem(INTRO_KEY, '1');
      } catch {}
      // a beat after the map fades in, so the card lands on a visible map
      this.time.delayedCall(600, () =>
        void showIntro().then(() => {
          this.input.keyboard!.resetKeys();
          mapHint();
        }),
      );
    } else mapHint();
  }

  /** Once per browser session (a new tab or visit shows it again); `?intro` in the address shows it on every page load. */
  private introDue() {
    if (ui.dev || this.registry.get('introShown')) return false;
    if (new URLSearchParams(location.search).has('intro')) return true;
    try {
      return sessionStorage.getItem(INTRO_KEY) !== '1';
    } catch {
      return true;
    }
  }

  update(_time: number, delta: number) {
    const t = this.time.now;
    this.markerImg.y = this.moving ? -Math.abs(Math.sin(t / 85)) * 2.5 : Math.sin(t / 420) * 0.35;
  }

  /**
   * A cleared world shows a white check card in place of its number (it can
   * still be entered). The first time back on the map the tile flips over to
   * it, like SMB3's cleared panels.
   */
  private checkCard(slug: string, world: number, p: { x: number; y: number }) {
    const s = K / MAP_TEX;
    // the ground under the tile covers the map's own numbered tile while it turns
    this.add.image(p.x, p.y, CARDS, card(world, 'ground')).setScale(s);
    const check = this.add.image(p.x, p.y, CARDS, card(world, 'check')).setScale(s);
    if (progress.flipped.includes(slug)) return;
    progress.flipped.push(slug);
    saveProgress();
    // you come back standing on it, so it turns above the hero, then settles under
    const tile = this.add.image(p.x, p.y, CARDS, card(world, 'tile')).setScale(s).setDepth(11);
    check.setScale(0, s).setDepth(11).setY(p.y - 4);
    this.tweens.chain({
      tweens: [
        { targets: tile, y: p.y - 4, delay: 550, duration: 140, ease: 'Sine.easeOut' },
        { targets: tile, scaleX: 0, scaleY: s * 1.08, duration: 150, ease: 'Sine.easeIn', onComplete: () => sfx.coin() },
        { targets: check, scaleX: s, scaleY: { from: s * 1.08, to: s }, duration: 220, ease: 'Back.easeOut' },
        {
          targets: check,
          y: p.y,
          delay: 250,
          duration: 160,
          ease: 'Sine.easeIn',
          onComplete: () => {
            tile.destroy();
            check.setDepth(0);
          },
        },
      ],
    });
  }

  /**
   * A cleared fortress gets the same check card, a little bigger so it covers
   * the fortress in the map art. The first time back it turns in over the fortress.
   */
  private fortressCheck(slug: string, p: { x: number; y: number }) {
    const s = (K / MAP_TEX) * 1.15;
    const y = p.y - 3 * K;
    const check = this.add.image(p.x, y, CARDS, card(1, 'check')).setScale(s);
    if (progress.flipped.includes(slug)) return;
    progress.flipped.push(slug);
    saveProgress();
    check.setScale(0, s).setDepth(11).setY(y - 4);
    this.tweens.chain({
      tweens: [
        { targets: check, scaleX: s, scaleY: { from: s * 1.08, to: s }, delay: 550, duration: 260, ease: 'Back.easeOut', onStart: () => sfx.coin() },
        { targets: check, y, delay: 250, duration: 160, ease: 'Sine.easeIn', onComplete: () => void check.setDepth(0) },
      ],
    });
  }

  private isOpen(n: MapNode) {
    return n.type !== 'lock' || (n.requires ?? []).every((slug) => progress.cleared.includes(slug));
  }

  /** Stops joined to the current one, keyed by the direction you press to reach them. */
  private neighbors(): { node: MapNode; dir: Dir }[] {
    const site = getSite();
    const out: { node: MapNode; dir: Dir }[] = [];
    for (const [ia, ib] of site.map.edges) {
      if (ia !== this.current.id && ib !== this.current.id) continue;
      const other = site.map.nodes.find((n) => n.id === (ia === this.current.id ? ib : ia));
      if (!other) continue;
      const dx = other.x - this.current.x;
      const dy = other.y - this.current.y;
      const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      out.push({ node: other, dir });
    }
    return out;
  }

  private move(d: Dir) {
    if (this.moving) return;
    const next = this.neighbors().find((n) => n.dir === d);
    if (!next) return;
    if (!this.isOpen(next.node)) return this.refuse(next.node);
    this.moving = true;
    void this.stepTo(next.node, 14).then(() => (this.moving = false));
  }

  /** A locked road: the lock shakes and says what opens it. */
  private refuse(lock: MapNode) {
    sfx.bump();
    const nodes = getSite().map.nodes;
    const need = (lock.requires ?? []).map((slug) => {
      const n = nodes.find((m) => m.world === slug);
      return n?.type === 'fortress' ? 'the Fortress' : `World ${n?.number ?? '?'}`;
    });
    this.hud.setStop('WORLD 1', 'LOCKED', `Clear ${need.join(' + ') || 'more worlds'} to open this road.`);
    this.tweens.add({ targets: this.lockArt, angle: { from: -6, to: 6 }, yoyo: true, repeat: 2, duration: 60, onComplete: () => this.lockArt?.setAngle(0) });
  }

  /** Walk one road, at this many ms per map px. */
  private stepTo(node: MapNode, pace: number) {
    sfx.select();
    const from = at(this.current);
    const to = at(node);
    return new Promise<void>((done) => {
      this.tweens.add({
        targets: this.marker,
        x: to.x,
        y: to.y + MARKER_FEET,
        duration: Math.max(120, Phaser.Math.Distance.Between(from.x, from.y, to.x, to.y) * pace),
        onComplete: () => {
          this.current = node;
          progress.mapNode = node.id;
          saveProgress();
          this.updateLabel();
          done();
        },
      });
    });
  }

  /** The stops on the way to `target` over open roads, or null if a lock is in the way. */
  private route(target: MapNode): MapNode[] | null {
    const { nodes, edges } = getSite().map;
    const cameFrom = new Map<string, MapNode | null>([[this.current.id, null]]);
    const queue = [this.current];
    while (queue.length) {
      const here = queue.shift()!;
      if (here.id === target.id) {
        const path: MapNode[] = [];
        for (let n: MapNode | null = here; n && n.id !== this.current.id; n = cameFrom.get(n.id) ?? null) path.unshift(n);
        return path;
      }
      for (const [a, b] of edges) {
        if (a !== here.id && b !== here.id) continue;
        const next = nodes.find((n) => n.id === (a === here.id ? b : a));
        if (next && this.isOpen(next) && !cameFrom.has(next.id)) {
          cameFrom.set(next.id, here);
          queue.push(next);
        }
      }
    }
    return null;
  }

  private async walkTo(target: MapNode) {
    if (ui.blocking || this.moving) return;
    const path = this.route(target);
    if (!path) {
      const lock = getSite().map.nodes.find((n) => n.type === 'lock');
      if (lock) this.refuse(lock);
      return;
    }
    this.moving = true;
    for (const node of path) await this.stepTo(node, 7);
    this.moving = false;
    await this.enter();
  }

  private updateLabel() {
    const n = this.current;
    const name = (n.label ?? n.title ?? '').toUpperCase();
    if (n.type === 'world' || n.world) {
      // a world teases its story: app icon, name and headline
      const w = n.world ? getWorld(n.world) : undefined;
      const world = n.type === 'fortress' ? 'FORTRESS' : `WORLD ${n.number ?? '?'}`;
      if (w) this.hud.setStop(world, w.title.toUpperCase(), w.headline || w.tagline, w.icon && `icon:${w.icon}`);
      else this.hud.setStop(world, 'COMING SOON', n.body);
      return;
    }
    let label = 'START  »  PICK A WORLD';
    if (n.type === 'house') label = `${name || 'HOUSE'}  »  ENTER`;
    else if (n.type === 'castle') label = `${name || 'CASTLE'}  »  ENTER`;
    else if (n.type === 'spade' || n.type === 'fortress') label = `${name || n.type.toUpperCase()}  »  ENTER`;
    else if (n.type !== 'start') label = '';
    this.hud.setStop('WORLD 1', label.slice(0, 30));
  }

  private async enter() {
    const n = this.current;
    if (n.world && getWorld(n.world)) {
      sfx.select();
      this.moving = true;
      track('world_entered', { world: n.world, replay: progress.cleared.includes(n.world) });
      setContext({ current_world: n.world });
      this.cameras.main.fadeOut(250);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(getWorld(n.world!)?.level ? 'Course' : 'World', { slug: n.world }));
      return;
    }
    if (n.type === 'step' || n.type === 'lock') return;
    if (n.boxes?.length) {
      // a house with boxes is a room you walk into
      sfx.select();
      track('stop_opened', { stop: n.id, kind: 'house' });
      this.moving = true;
      this.cameras.main.fadeOut(250);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('House', { node: n.id }));
      return;
    }
    if (n.bonus) {
      // the spade panel is the picture-matching game
      sfx.select();
      track('stop_opened', { stop: n.id, kind: 'bonus' });
      this.moving = true;
      this.cameras.main.fadeOut(250);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Spade', { node: n.id }));
      return;
    }
    if (n.type === 'castle') {
      sfx.select();
      track('stop_opened', { stop: n.id, kind: 'castle' });
      this.moving = true;
      this.cameras.main.fadeOut(250);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Castle'));
      return;
    }
    if (n.type !== 'start') track('stop_opened', { stop: n.id, kind: n.about ? 'about' : 'coming_soon' });
    if (n.about) await showIntro();
    else if (n.title || n.body) await showDialog(n.title ?? '', n.body ?? '');
    else if (n.type === 'start') {
      await showDialog('Welcome!', 'Walk the roads with WASD and press ENTER on a numbered panel to play that project. Mushroom houses, the bonus panel and the fortress open up as they are built.\n\nIn a hurry? Press Q for Quick View, a plain case-study page.');
    }
    this.input.keyboard!.resetKeys();
  }
}
