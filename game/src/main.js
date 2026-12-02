// Emberline GP — the entry point: wires the canvas, the input, the sound and the world
// together, runs the fixed-step loop, and stages the deterministic screenshot scenes
// behind ?shot=title|race|drift|finish (with ?track= and ?car= to pick the circuit and car).

import { CARS, COUNTDOWN_SECONDS, STEP, TRACKS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { Track } from './track.js';
import { World, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7');

const selection = {
  trackIndex: clampIndex(Number(params.get('track') || '0'), TRACKS.length),
  carIndex: clampIndex(Number(params.get('car') || '0'), CARS.length),
  TRACKS,
  CARS,
};

function clampIndex(value, length) {
  if (!Number.isInteger(value) || value < 0 || value >= length) return 0;
  return value;
}

const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new SoundBank();
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

const world = new World(TRACKS[selection.trackIndex], CARS[selection.carIndex], seed);
world.setTrack(new Track(TRACKS[selection.trackIndex]));
world.reset();
renderer.frameTrack(world.track);

function announce(text) {
  statusEl.textContent = text;
}

function applySelection() {
  world.playerSpec = CARS[selection.carIndex];
  world.setTrack(new Track(TRACKS[selection.trackIndex]));
  world.reset();
  renderer.frameTrack(world.track);
}

function startRace() {
  sound.ensure();
  world.startRace();
  announce(`Race started on ${world.track.def.name}. Three laps.`);
}

function titleClickRegions() {
  const cardW = 300;
  const cardH = 118;
  const gap = 24;
  const totalW = TRACKS.length * cardW + (TRACKS.length - 1) * gap;
  const x0 = (VIEW_WIDTH - totalW) / 2;
  const y0 = VIEW_HEIGHT - cardH - 24;
  const tracks = TRACKS.map((_, i) => ({ x: x0 + i * (cardW + gap), y: y0, w: cardW, h: cardH, index: i }));
  const carW = 210;
  const carH = 64;
  const carX = 36;
  const carY = VIEW_HEIGHT - cardH - 24 - carH - 16;
  const cars = CARS.map((_, i) => ({ x: carX, y: carY - i * (carH + 10), w: carW, h: carH, index: i }));
  return { tracks, cars };
}

function handleTitleClick(click) {
  if (!click) return;
  const { tracks, cars } = titleClickRegions();
  for (const region of tracks) {
    if (click.x >= region.x && click.x <= region.x + region.w && click.y >= region.y && click.y <= region.y + region.h) {
      selection.trackIndex = region.index;
      applySelection();
      return;
    }
  }
  for (const region of cars) {
    if (click.x >= region.x && click.x <= region.x + region.w && click.y >= region.y && click.y <= region.y + region.h) {
      selection.carIndex = region.index;
      applySelection();
      return;
    }
  }
  startRace();
}

function handleKeys() {
  if (input.wasPressed('m')) {
    const muted = sound.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (world.screen === SCREEN_TITLE) {
    if (input.wasPressed('enter') || input.wasPressed(' ')) startRace();
    if (input.wasPressed('1') || input.wasPressed('2') || input.wasPressed('3')) {
      selection.trackIndex = Number(input.pressed.has('1') ? 0 : input.pressed.has('2') ? 1 : 2);
      applySelection();
    }
    if (input.wasPressed('arrowleft') || input.wasPressed('arrowright')) {
      const dir = input.pressed.has('arrowleft') ? -1 : 1;
      selection.carIndex = (selection.carIndex + dir + CARS.length) % CARS.length;
      applySelection();
    }
    handleTitleClick(input.takeClick());
  } else if (world.screen === SCREEN_RACE) {
    if (input.wasPressed('p') || input.wasPressed('escape')) {
      world.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
    if (input.wasPressed('r')) {
      world.resetPlayer();
      announce('Back on the track.');
    }
  } else if (world.screen === SCREEN_PAUSED) {
    if (input.wasPressed('p') || input.wasPressed('escape') || input.wasPressed('enter')) {
      world.screen = SCREEN_RACE;
      announce('Resumed.');
    }
    if (input.wasPressed('r')) {
      world.resetPlayer();
      world.screen = SCREEN_RACE;
    }
  } else if (world.screen === SCREEN_FINISH) {
    if (input.wasPressed('enter')) startRace();
    if (input.wasPressed('t')) {
      world.reset();
      world.screen = SCREEN_TITLE;
      renderer.frameTrack(world.track);
    }
  }
  if (input.wasPressed('enter') && world.screen === SCREEN_COUNTDOWN) {
    // Skip the lights: start the race at once.
    world.countdown = 0;
  }
}

let lastCountdownSecond = COUNTDOWN_SECONDS + 1;
let accumulator = 0;
let lastTime = 0;

function frame(time) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (time - lastTime) / 1000 || 0);
  lastTime = time;
  handleKeys();
  accumulator += dt;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    const wasCountdown = world.screen === SCREEN_COUNTDOWN;
    const events = world.step(STEP, input.drive());
    if (wasCountdown) {
      const second = Math.ceil(world.countdown);
      if (second !== lastCountdownSecond && second > 0) {
        lastCountdownSecond = second;
        sound.countdownTick(false);
      }
      if (world.screen === SCREEN_RACE && lastCountdownSecond !== 0) {
        lastCountdownSecond = 0;
        sound.countdownTick(true);
      }
    }
    for (const event of world.events.splice(0)) {
      if (event.type === 'lap') announce(`Lap ${event.lap} of 3.`);
      if (event.type === 'finish') {
        announce(world.winner === 0 ? 'You finished first!' : `${world.cars[event.car].name} won the race.`);
        sound.beep(660, 0.3);
        sound.beep(880, 0.5, 0.25);
      }
      if (event.type === 'scrape') renderer.shake = 6;
      if (event.type === 'bump') renderer.shake = 4;
    }
    void events;
  }
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_COUNTDOWN || world.screen === SCREEN_PAUSED) {
    renderer.follow(world.cars[0]);
  }
  if (world.screen === SCREEN_TITLE) renderer.frameTrack(world.track);
  const player = world.cars[0];
  sound.update(player.speed, player.spec.topSpeed, player.drifting, world.screen === SCREEN_RACE);
  renderer.draw(world, selection);
  input.endFrame();
}

// A staged screenshot scene: play the real rules forward once, draw one frame, stop.
if (shotName) {
  if (shotName === 'drift' || shotName === 'finish') {
    // The drift and finish scenes run on the serpent circuit in the Comet.
    selection.trackIndex = 1;
    selection.carIndex = 1;
    applySelection();
  }
  const staged = stageShot(shotName, world);
  if (staged.screen === SCREEN_TITLE) renderer.frameTrack(world.track);
  else renderer.snapFollow(world.cars[0]);
  renderer.draw(world, selection);
} else {
  announce('Emberline GP. Choose a track and a car, then press Enter to race.');
  requestAnimationFrame(frame);
}
