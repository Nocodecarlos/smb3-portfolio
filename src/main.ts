import { initAnalytics, track } from './analytics';
import Phaser from 'phaser';
import { setRenderZoom } from './art/felt';
import { getSite, onContentChange, resolveSrc } from './content/store';
import { VOLUME_MAX, stepVolume, volumeLevel } from './game/music';
import { isMuted, toggleMute } from './game/sfx';
import { HEIGHT, PHONE, WIDTH, ui, setEasy } from './game/state';
import { BootScene } from './scenes/BootScene';
import { CastleScene } from './scenes/CastleScene';
import { CourseScene } from './scenes/CourseScene';
import { HouseScene } from './scenes/HouseScene';
import { SpadeScene } from './scenes/SpadeScene';
import { OverworldScene } from './scenes/OverworldScene';
import { TitleScene } from './scenes/TitleScene';
import { WorldScene } from './scenes/WorldScene';
import { initDevMode } from './ui/devmode';
import { setupPhone } from './ui/phone';
import { setupOrbit } from './ui/orbit';
import { isTyping } from './ui/typing';
import { openQuickViewFromLink, showQuickView } from './ui/overlays';

async function start() {
  // phones play in a Game Boy Color: lay it out before the game measures its screen
  if (PHONE) document.body.classList.add('phone');
  void initAnalytics();

  // Pixel fonts must be ready before the first scene draws text.
  await Promise.race([
    Promise.all([document.fonts.load('8px "Press Start 2P"'), document.fonts.load('30px "Luckiest Guy"'), document.fonts.load('600 8px "Fredoka"')]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);

  // Felt scenes draw at the display's real resolution: enough screen pixels per
  // game pixel for the largest the TV screen gets on this display (see #stage in
  // style.css), between the art's 4x and 8x.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tallest = Math.min(window.screen.height - 92, ((window.screen.width - 48) * HEIGHT) / WIDTH);
  // ?zoom=5 forces it, to see how another display renders
  const forced = Number(new URLSearchParams(location.search).get('zoom'));
  // (the Game Boy's screen is small: the art's 4x is plenty)
  setRenderZoom(Phaser.Math.Clamp(forced || (PHONE ? 4 : Math.ceil((tallest * dpr) / HEIGHT)), 4, 8));

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: WIDTH,
    height: HEIGHT,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#000000',
    // ?timer runs the loop on setTimeout, for headless/background testing.
    fps: { forceSetTimeOut: new URLSearchParams(location.search).has('timer'), target: 60 },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 1000 }, debug: false } },
    scene: [BootScene, TitleScene, OverworldScene, WorldScene, CourseScene, HouseScene, SpadeScene, CastleScene],
  });

  game.sound.mute = isMuted();
  if (import.meta.env.DEV) import('./devtools').then((m) => m.installDevtools(game));

  // Overlays size their pixel font off the real screen width; on a phone they fill the phone instead.
  const screen = document.getElementById('screen')!;
  const unit = () => (PHONE ? Math.min(window.innerWidth / 210, window.innerHeight / 380) : screen.clientWidth / WIDTH);
  const sync = () => document.documentElement.style.setProperty('--px', `${unit()}px`);
  new ResizeObserver(sync).observe(PHONE ? document.body : screen);
  sync();
  if (PHONE) setupPhone(game);

  // Typing in dev-panel fields shouldn't move the player.
  document.addEventListener('focusin', (e) => {
    const t = e.target as HTMLElement;
    if (isTyping(t)) game.input.keyboard!.enabled = false;
  });
  document.addEventListener('focusout', () => (game.input.keyboard!.enabled = true));

  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (isTyping(t) || ui.blocking) return;
    // Alt is a run key: keep Alt+arrow (back/forward) and Alt+letter browser shortcuts from firing mid-run
    if (e.altKey) e.preventDefault();
    if (e.key === 'm' || e.key === 'M') {
      game.sound.mute = toggleMute();
      showVolume();
    }
    if (e.key === '-' || e.key === '_') volume(-1);
    if (e.key === '=' || e.key === '+') volume(1);
  });

  // The TV's volume: buttons on its bottom strip and the - and + keys, shown for a moment on the screen like a TV does
  const osd = document.getElementById('vol-osd')!;
  let osdTimer = 0;
  /** The set's on-screen display, bottom left in old-TV green: a word, and for volume a row of bars then dots. */
  const showOsd = (label: string, level?: number) => {
    const bars = level === undefined ? '' : `<span class="osd-bars">${Array.from({ length: VOLUME_MAX }, (_, i) => `<i class="${i < level ? 'bar' : 'dot'}"></i>`).join('')}</span>`;
    osd.innerHTML = `<span class="osd-label">${label}</span>${bars}`;
    osd.classList.add('on');
    window.clearTimeout(osdTimer);
    osdTimer = window.setTimeout(() => osd.classList.remove('on'), 1800);
  };
  const showVolume = () => (isMuted() ? showOsd('Mute', 0) : showOsd('Volume', volumeLevel()));
  const volume = (by: number) => {
    // turning it up also takes it off mute
    if (isMuted() && by > 0) game.sound.mute = toggleMute();
    const n = stepVolume(by);
    track('volume_changed', { level: n });
    showVolume();
  };
  // Easy mode (the hero walks on their own) has no switch on the TV; the E key still turns it on and off
  const setEasyMode = (on: boolean) => {
    setEasy(on);
    track('easy_mode', { on });
    showOsd(`Easy mode ${on ? 'on' : 'off'}`);
  };
  window.addEventListener('keydown', (e) => {
    if (isTyping(e.target as HTMLElement) || ui.blocking || e.repeat) return;
    if (e.key === 'e' || e.key === 'E') setEasyMode(!ui.easy);
  });
  document.getElementById('vol-down')!.addEventListener('click', () => volume(-1));
  document.getElementById('vol-up')!.addEventListener('click', () => volume(1));

  const skip = document.getElementById('qv-btn')!;
  // in a level, the case studies open straight at that level's own (as the phone's START does)
  // a real link to the plain /work pages for anything that reads the page without running it; here it opens in place
  skip.addEventListener('click', (e) => {
    e.preventDefault();
    const course = game.scene.isActive('Course') ? (game.scene.getScene('Course') as unknown as { slug: string }) : undefined;
    showQuickView(course?.slug, 'skip_button');
  });
  setupOrbit(skip);
  const resume = getSite().contact.resume;
  if (resume) {
    const link = document.getElementById('resume-btn') as HTMLAnchorElement;
    link.href = resolveSrc(resume);
    link.hidden = false;
  }

  // Live rebuild: edits in dev mode restart whichever scene shows that content.
  let pending = 0;
  onContentChange((scope) => {
    window.clearTimeout(pending);
    pending = window.setTimeout(() => {
      const world = game.scene.getScene('World') as WorldScene;
      if (game.scene.isActive('Course')) {
        const course = game.scene.getScene('Course') as CourseScene;
        if (scope === 'site' || scope === course.slug) course.scene.restart(course.restartData);
      } else if (game.scene.isActive('World')) {
        if (scope === 'site' || scope === world.slug) world.scene.restart({ slug: world.slug, x: world.playerX });
      } else if (game.scene.isActive('Overworld')) game.scene.getScene('Overworld').scene.restart();
      else if (game.scene.isActive('Title') && scope === 'site') game.scene.getScene('Title').scene.restart();
    }, 250);
  });

  initDevMode(game);
  openQuickViewFromLink();
}

void start();
