// Emberline GP — the race itself: the grid, the laps, the positions, the clock, the wall
// scrapes and the skid marks. One World owns the track, the six cars and everything that
// happens on the asphalt; the screens only read it.

import { Car, CAR_LENGTH } from './car.js';
import { AiDriver } from './ai.js';
import { CARS, LAPS, LIVERIES, RACERS } from './config.js';
import { makeRng } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

export class World {
  constructor(trackDef, playerCarSpec, seed) {
    this.trackDef = trackDef;
    this.rng = makeRng(seed);
    this.track = null; // set by the caller via setTrack (keeps the import graph flat)
    this.playerSpec = playerCarSpec;
    this.cars = [];
    this.drivers = [];
    this.nearIndex = [];
    this.progress = [];
    this.lap = [];
    this.passedMid = [];
    this.positions = [];
    this.finished = [];
    this.finishTimes = [];
    this.lapTimes = [];
    this.currentLapStart = [];
    this.bestLap = [];
    this.skids = [];
    this.particles = [];
    this.raceTime = 0;
    this.countdown = 0;
    this.screen = SCREEN_TITLE;
    this.winner = null;
    this.playerInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
    this.autopilot = null;
    this.events = [];
  }

  setTrack(track) {
    this.track = track;
  }

  /** Line the six cars up on the grid, two by two, just behind the start line. */
  reset() {
    const track = this.track;
    this.cars = [];
    this.drivers = [];
    this.nearIndex = [];
    this.progress = [];
    this.lap = [];
    this.passedMid = [];
    this.positions = [];
    this.finished = [];
    this.finishTimes = [];
    this.lapTimes = [];
    this.currentLapStart = [];
    this.bestLap = [];
    this.skids = [];
    this.particles = [];
    this.events = [];
    this.raceTime = 0;
    this.countdown = 0;
    this.winner = null;
    const specs = [this.playerSpec];
    const rng = this.rng;
    // The rivals drive the other two cars, shuffled, so every race feels different.
    const rivalSpecs = [1, 2, 0, 1, 2];
    for (let i = 0; i < rivalSpecs.length; i += 1) {
      const j = Math.floor(rng() * rivalSpecs.length);
      [rivalSpecs[i], rivalSpecs[j]] = [rivalSpecs[j], rivalSpecs[i]];
    }
    for (let i = 0; i < RACERS; i += 1) {
      const spec = i === 0 ? this.playerSpec : CARS[rivalSpecs[i - 1]];
      const livery = LIVERIES[i];
      const car = new Car(spec, livery.color, livery.trim, livery.name, livery.number);
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const back = 30 + row * 78;
      const [gx, gy] = track.pointAhead(0, 0, side * track.width * 0.24);
      const heading = track.headingAt(0);
      const bx = Math.cos(heading) * -back;
      const by = Math.sin(heading) * -back;
      car.place(gx + bx, gy + by, heading);
      this.cars.push(car);
      this.drivers.push(i === 0 ? null : new AiDriver(0.72 + rng() * 0.23, 0.4 + rng() * 0.5));
      this.nearIndex.push(track.nearestIndex(car.x, car.y).index);
      this.progress.push(-back);
      this.lap.push(1);
      this.passedMid.push(false);
      this.positions.push(i + 1);
      this.finished.push(false);
      this.finishTimes.push(0);
      this.lapTimes.push([]);
      this.currentLapStart.push(0);
      this.bestLap.push(0);
    }
    this.screen = SCREEN_TITLE;
  }

  startRace() {
    this.reset();
    this.screen = SCREEN_COUNTDOWN;
    this.countdown = 3.0;
    this.events.push({ type: 'countdown' });
  }

  /** Total race distance covered by car `i`, in laps plus metres along the track. */
  raceDistance(i) {
    return (this.lap[i] - 1) * this.track.length + Math.max(0, this.progress[i]);
  }

  /** One fixed step of the race. Returns a bitmask of events (see EVENT_* below). */
  step(dt, playerInput) {
    if (this.screen === SCREEN_COUNTDOWN) {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.screen = SCREEN_RACE;
        this.raceTime = 0;
        this.events.push({ type: 'go' });
      }
      return 0;
    }
    if (this.screen !== SCREEN_RACE) return 0;
    this.raceTime += dt;
    const track = this.track;
    let events = 0;

    for (let i = 0; i < RACERS; i += 1) {
      const car = this.cars[i];
      const prevIndex = this.nearIndex[i];
      const near = track.nearestIndex(car.x, car.y, prevIndex);
      this.nearIndex[i] = near.index;
      const onRoad = near.dist <= track.width / 2;
      const surface = onRoad ? 'road' : 'grass';

      let input;
      if (i === 0) {
        input = this.autopilot ? this.autopilot(this, car, near.index, dt) : playerInput;
      } else {
        const gap = this.raceDistance(0) - this.raceDistance(i);
        input = this.drivers[i].drive(car, track, near.index, gap, dt, this.rng, this.cars);
      }
      const prevX = car.x;
      const prevY = car.y;
      car.step(dt, input, surface);

      // The wall: past the grass verge the car scrapes along the edge, sparks flying.
      const after = track.nearestIndex(car.x, car.y, this.nearIndex[i]);
      const edgeLimit = track.width / 2 + 46;
      if (after.dist > edgeLimit) {
        const p = track.samples[after.index];
        const dx = car.x - p[0];
        const dy = car.y - p[1];
        const d = Math.hypot(dx, dy) || 1;
        car.x = p[0] + (dx / d) * edgeLimit;
        car.y = p[1] + (dy / d) * edgeLimit;
        const outward = (car.vx * dx + car.vy * dy) / d;
        if (outward > 0) {
          car.vx -= (dx / d) * outward * 1.4;
          car.vy -= (dy / d) * outward * 1.4;
        }
        if (car.speed > 90 && !car.scraping) {
          car.scraping = true;
          this.events.push({ type: 'scrape' });
        }
        if (car.speed > 90) this.spawnSparks(car.x, car.y, 2);
      } else {
        car.scraping = false;
      }

      // Lap progress: project how far the car actually moved along the track's direction,
      // so cutting across the grass between two arms of the track earns nothing — only
      // distance travelled along the circuit counts toward the lap.
      const heading = track.headingAt(this.nearIndex[i]);
      const moved = (car.x - prevX) * Math.cos(heading) + (car.y - prevY) * Math.sin(heading);
      this.progress[i] += moved;
      if (this.progress[i] > track.length * 0.5) this.passedMid[i] = true;
      if (this.progress[i] >= track.length && this.passedMid[i]) {
        this.progress[i] -= track.length;
        this.passedMid[i] = false;
        const lapTime = this.raceTime - this.currentLapStart[i];
        this.currentLapStart[i] = this.raceTime;
        this.lapTimes[i].push(lapTime);
        if (this.bestLap[i] === 0 || lapTime < this.bestLap[i]) this.bestLap[i] = lapTime;
        this.lap[i] += 1;
        if (i === 0) {
          events |= EVENT_LAP;
          this.events.push({ type: 'lap', lap: this.lap[i] });
        }
        if (this.lap[i] > LAPS) {
          this.finished[i] = true;
          this.finishTimes[i] = this.raceTime;
          events |= EVENT_FINISH;
          this.events.push({ type: 'finish', car: i });
          if (this.winner === null) {
            this.winner = i;
            this.screen = SCREEN_FINISH;
          }
        }
      }

      // Skid marks while drifting; dust when the grass is chewed up.
      if (car.drifting) this.addSkid(prevX, prevY, car);
      if (car.offTrack && car.speed > 60 && Math.random() < 0.3) {
        this.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.5, max: 0.5, size: 5 + Math.random() * 6, kind: 'dust' });
      }
      if (car.drifting) {
        this.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0.7, max: 0.7, size: 4 + Math.random() * 5, kind: 'smoke' });
      }
    }

    // Car-to-car bumps.
    for (let i = 0; i < RACERS; i += 1) {
      for (let j = i + 1; j < RACERS; j += 1) {
        if (this.cars[i].collideWith(this.cars[j])) {
          this.events.push({ type: 'bump' });
        }
      }
    }

    // Positions from total race distance.
    const order = [...Array(RACERS).keys()].sort((a, b) => this.raceDistance(b) - this.raceDistance(a));
    order.forEach((carIndex, place) => {
      this.positions[carIndex] = place + 1;
    });

    // Skids and particles fade.
    for (const skid of this.skids) skid.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    return events;
  }

  addSkid(x, y, car) {
    const rearX = x - Math.cos(car.angle) * (CAR_LENGTH / 2);
    const rearY = y - Math.sin(car.angle) * (CAR_LENGTH / 2);
    const px = Math.cos(car.angle + Math.PI / 2);
    const py = Math.sin(car.angle + Math.PI / 2);
    this.skids.push({ x1: rearX - px * 8, y1: rearY - py * 8, x2: car.x - Math.cos(car.angle) * (CAR_LENGTH / 2) - px * 8, y2: car.y - Math.sin(car.angle) * (CAR_LENGTH / 2) - py * 8, life: 6, max: 6 });
    this.skids.push({ x1: rearX + px * 8, y1: rearY + py * 8, x2: car.x - Math.cos(car.angle) * (CAR_LENGTH / 2) + px * 8, y2: car.y - Math.sin(car.angle) * (CAR_LENGTH / 2) + py * 8, life: 6, max: 6 });
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  spawnSparks(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, life: 0.35, max: 0.35, size: 2 + Math.random() * 2, kind: 'spark' });
    }
  }

  /** The player back on the centreline, stopped, when they beach it or get turned around. */
  resetPlayer() {
    const car = this.cars[0];
    const near = this.nearIndex[0];
    const p = this.track.samples[near];
    car.place(p[0], p[1], this.track.headingAt(near));
    this.progress[0] = this.track.cumulative[near];
  }
}

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OVER = 4;
