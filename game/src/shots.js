// Emberline GP — the screenshot scenes behind ?shot=title|race|drift|finish. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered by an
// autopilot that drives the player's car the way the AI drives, so the frame is what a
// short race really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { AiDriver } from './ai.js';
import { SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE } from './world.js';

/** Step the world forward `seconds`, steering the player's car with `pilot`. */
function runSeconds(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    world.step(STEP, pilot);
    if (world.screen === SCREEN_FINISH) break;
  }
}

/** An autopilot that drives the player's car like a good AI rival. */
function makePilot(skill) {
  const driver = new AiDriver(skill, 0.8);
  return (world, car, nearIndex, dt) => {
    const input = driver.drive(car, world.track, nearIndex, 0, dt, world.rng, world.cars);
    return input;
  };
}

/** A show-off pilot: brakes late and throws the handbrake into sharp corners. */
function makeDriftPilot() {
  const driver = new AiDriver(0.9, 0.8);
  return (world, car, nearIndex, dt) => {
    const input = driver.drive(car, world.track, nearIndex, 0, dt, world.rng, world.cars);
    const corner = world.track.curvatureAhead(nearIndex, 50);
    if (Math.abs(corner) > 0.22 && car.speed > 170) {
      input.handbrake = true;
      input.steer = Math.sign(corner) * 1;
    }
    return input;
  };
}

/**
 * Set `world` to the named scene and return the screen to draw. The world keeps its track;
 * the caller picks the track and car before staging (drift uses the serpent circuit).
 */
export function stageShot(name, world) {
  if (name === 'race' || name === 'drift') {
    world.startRace();
    world.autopilot = name === 'drift' ? makeDriftPilot() : makePilot(0.95);
    // Countdown, then race: enough laps in for the field to spread and the skids to show.
    runSeconds(world, name === 'drift' ? 22 : 34, world.playerInput);
    world.autopilot = null;
    return { screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    world.startRace();
    world.autopilot = makePilot(0.97);
    runSeconds(world, 400, world.playerInput);
    world.autopilot = null;
    if (world.screen !== SCREEN_FINISH) {
      // A slow race that never finished in the cap still makes a fine action frame.
      return { screen: SCREEN_RACE };
    }
    return { screen: SCREEN_FINISH };
  }
  world.reset();
  return { screen: SCREEN_TITLE };
}
