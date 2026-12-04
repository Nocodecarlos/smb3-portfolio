import { setContext, track } from '../analytics';
import Phaser from 'phaser';
import { ART, FELT, SOIL, SOIL_H, SOIL_SEAM, SOIL_W, Z, preloadFelt, setupFelt } from '../art/felt';
import { ChibiRig, preloadHeroes } from '../art/hero';
import { stopMusic } from '../game/music';
import { sfx } from '../game/sfx';
import { HEIGHT, type Hero, PHONE, WIDTH, progress, saveProgress, ui } from '../game/state';
import { raiseCurtain } from '../ui/curtain';
import { openCaseStudies } from '../ui/overlays';
import { getSite, resolveSrc } from '../content/store';
import { asset } from '../assets';

// Felt title screen (Figma: 02 · Screens / screen/title). The static art is
// one exported background; the hero menu, arrow, puppets and bug are live.
// Laid out in the art's own pixels (4x the game grid, TW x 960) and zoomed to the render size; the images are exported at 2x
// that (Figma: Intro Screen, 4248:2), so they're drawn at half size.

// Two looks to pick from, named by what they wear rather than who they are.
const HEROES: Hero[] = ['hat', 'helmet'];
const NAMES: Record<Hero, string> = { hat: 'HAT HERO', helmet: 'HELMET HERO' };
/** Width of the title in art pixels; positions below were set on the 4:3 (1280 wide) art, which sits centred, OX in. */
const TW = WIDTH * 4;
const OX = (TW - 1280) / 2;
const HERO_X = [470 + OX, 810 + OX];
const LABEL_Y = 514;

export class TitleScene extends Phaser.Scene {
  private choice = 0;
  private rigs: ChibiRig[] = [];

  constructor() {
    super('Title');
  }

  preload() {
    preloadFelt(this);
    preloadHeroes(this);
    for (const [key, file] of [['title-bg', 'title-bg.jpg'], ['title-arrow', 'title-arrow.png']]) {
      if (!this.textures.exists(key)) this.load.image(key, asset(`felt/${file}`));
    }
  }

  create() {
    this.scale.resize(WIDTH * Z, HEIGHT * Z);
    this.cameras.main.setSize(WIDTH * Z, HEIGHT * Z).setZoom(Z / 4).centerOn(TW / 2, 480).setBackgroundColor(0x8fcde6);
    document.body.classList.add('felt');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.resize(WIDTH, HEIGHT);
      document.body.classList.remove('felt');
    });
    setupFelt(this);
    for (const key of ['title-bg', 'title-arrow']) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);

    this.choice = Math.max(0, HEROES.indexOf(progress.hero));
    this.add.image(TW / 2, 0, 'title-bg').setOrigin(0.5, 0).setScale(0.5);
    this.feltFloor();

    // A bug pacing between the two heroes, as in the mock
    const bug = this.add.image(640 + OX, 690, FELT, 'bug-0').setScale(4 / ART);
    this.tweens.add({ targets: bug, x: 680 + OX, yoyo: true, repeat: -1, duration: 2600, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: bug, angle: { from: -6, to: 6 }, yoyo: true, repeat: -1, duration: 260, ease: 'Sine.easeInOut' });

    // Both heroes stand still on the ground under their names; the chosen one is at full colour
    this.rigs = HEROES.map((h, i) => {
      const rig = new ChibiRig(this, h, 136);
      rig.root.setPosition(HERO_X[i], 714);
      // clicking a hero picks it; clicking the picked one starts
      this.add
        .zone(HERO_X[i], 630, 150, 190)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => (this.choice === i ? start() : setChoice(i)));
      return rig;
    });
    const labels = HEROES.map((h, i) =>
      this.add
        .text(HERO_X[i], LABEL_Y, `${i + 1} ${NAMES[h]}`, { fontFamily: '"Press Start 2P", monospace', fontSize: '22px', color: '#333333' })
        .setOrigin(0.5, 0)
        .setResolution(Z / 4),
    );
    const arrow = this.add.image(0, LABEL_Y + 11, 'title-arrow').setOrigin(1, 0.5).setScale(0.5);
    this.tweens.add({ targets: arrow, scale: 0.59, yoyo: true, repeat: -1, duration: 380, ease: 'Sine.easeInOut' });

    const setChoice = (c: number) => {
      if (ui.blocking) return;
      this.choice = (c + HEROES.length) % HEROES.length;
      arrow.setX(labels[this.choice].x - labels[this.choice].width / 2 - 8);
      labels.forEach((l, i) => l.setColor(i === this.choice ? '#111111' : '#555555'));
      this.rigs.forEach((r, i) => r.root.setAlpha(i === this.choice ? 1 : 0.55));
      sfx.select();
    };

    const k = this.input.keyboard!;
    for (const key of ['LEFT', 'A', 'UP', 'W']) k.on(`keydown-${key}`, () => setChoice(this.choice - 1));
    for (const key of ['RIGHT', 'D', 'DOWN', 'S']) k.on(`keydown-${key}`, () => setChoice(this.choice + 1));
    k.on('keydown-ONE', () => setChoice(0));
    k.on('keydown-TWO', () => setChoice(1));
    const start = () => {
      if (ui.blocking) return;
      sfx.clear();
      progress.hero = HEROES[this.choice];
      saveProgress();
      track('game_started', { hero: progress.hero });
      setContext({ hero: progress.hero });
      this.cameras.main.fadeOut(300);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Overworld'));
    };
    k.on('keydown-ENTER', start);
    k.on('keydown-SPACE', start);
    k.on('keydown-L', start);
    k.on('keydown-Q', () => !ui.blocking && openCaseStudies(undefined, 'title_key'));
    if (PHONE) this.addResume();
    setChoice(this.choice);
    stopMusic(); // the title is silent
    this.cameras.main.fadeIn(300);
    raiseCurtain();
  }

  /**
   * The floor, laid over the one in the exported art: the levels' own felt ground along the top, where the heroes
   * stand, and the art's cookie blocks under it, set edge to edge. (The art's floor was a pixel-striped band over
   * blocks spaced apart on flat brown, neither of which matched the felt world.)
   */
  private feltFloor() {
    const TILE = 64;
    const top = 712;
    const bg = this.textures.get('title-bg');
    // one cookie block, cut from the art (its pixels are 2 to an art px)
    if (!bg.has('block')) bg.add('block', 0, 948, 1609, 112, 113);
    // centred, so both sides of the screen cut the tiles the same way
    const x0 = TW / 2 - Math.ceil(TW / 2 / TILE) * TILE;
    const w = TW - 2 * x0;
    this.add.rectangle(x0, top, w, TILE, SOIL_SEAM).setOrigin(0);
    this.add.tileSprite(x0, top, w, TILE, FELT, SOIL).setOrigin(0).setTileScale(TILE / SOIL_W, TILE / SOIL_H);
    this.add.rectangle(x0, top + TILE, w, 960 - top - TILE, 0x703e07).setOrigin(0);
    this.add.tileSprite(x0, top + TILE, w, 960 - top - TILE, 'title-bg', 'block').setOrigin(0).setTileScale(TILE / 112, TILE / 113);
    // the year, as it sat on the art's floor
    const year = this.add.graphics();
    year.fillStyle(0xffffff).fillRoundedRect(TW / 2 - 58, top + TILE + 20, 116, 50, 12);
    this.add
      .text(TW / 2, top + TILE + 46, getSite().year, { fontFamily: '"Press Start 2P", monospace', fontSize: '26px', color: '#333333' })
      .setOrigin(0.5)
      .setResolution(Z / 4);
  }

  /** A phone has no legend under the screen, so Resume sits over the title art: the legend's own button. */
  private addResume() {
    const resume = getSite().contact.resume;
    if (!resume) return;
    const node = document.getElementById('resume-btn')!.cloneNode(true) as HTMLAnchorElement;
    node.removeAttribute('id');
    node.hidden = false;
    node.href = resolveSrc(resume);
    node.className = 'title-resume resume-btn';
    document.getElementById('screen')!.appendChild(node);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => node.remove());
  }
}
