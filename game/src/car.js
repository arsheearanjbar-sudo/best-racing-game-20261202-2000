// Emberline GP — one racing car: arcade physics with a real drift. The car has a heading
// and a velocity vector; grip pulls the velocity toward the heading, and the handbrake (or
// a hard steer at speed) loosens that grip so the tail steps out and leaves skid marks.

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export class Car {
  constructor(spec, color, trim, name, number) {
    this.spec = spec;
    this.color = color;
    this.trim = trim;
    this.name = name;
    this.number = number ?? 1;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.drifting = false;
    this.offTrack = false;
    this.scraping = false;
    this.steer = 0;
    this.slip = 0;
  }

  place(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.drifting = false;
    this.slip = 0;
  }

  /**
   * One physics step. `input` is { throttle 0..1, brake 0..1, steer -1..1, handbrake }.
   * `surface` is 'road' or 'grass'. Returns the distance travelled this step.
   */
  step(dt, input, surface) {
    const spec = this.spec;
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const forwardSpeed = this.vx * forwardX + this.vy * forwardY;
    const lateralSpeed = -this.vx * forwardY + this.vy * forwardX;

    // Steering bites harder at low speed, less at the top end; a drifting car turns wider.
    const steerAuthority = 1 / (1 + Math.abs(forwardSpeed) * 0.0035);
    const turnRate = spec.turn * steerAuthority * input.steer;
    this.angle = wrapAngle(this.angle + turnRate * dt * (forwardSpeed >= 0 ? 1 : -1) * (1 - Math.min(0.45, Math.abs(this.slip) * 0.35)));
    this.steer = input.steer;

    // Engine and brakes along the (new) heading.
    const nx = Math.cos(this.angle);
    const ny = Math.sin(this.angle);
    let accel = input.throttle * spec.accel;
    if (surface === 'grass') accel *= 0.45;
    const fwd = this.vx * nx + this.vy * ny;
    if (fwd > spec.topSpeed) accel = 0;
    this.vx += nx * accel * dt;
    this.vy += ny * accel * dt;
    if (input.brake > 0) {
      const brakeForce = 620 * input.brake;
      const s = Math.hypot(this.vx, this.vy);
      if (s > 0) {
        const cut = Math.min(s, brakeForce * dt);
        this.vx -= (this.vx / s) * cut;
        this.vy -= (this.vy / s) * cut;
      }
    }

    // Grip: the tyres drag the velocity back toward the heading. The handbrake, or steering
    // hard while fast, breaks grip and the car slides — that slide is the drift.
    const wantDrift = input.handbrake || (Math.abs(input.steer) > 0.85 && Math.abs(fwd) > 190);
    const grip = (wantDrift ? spec.grip * 0.35 : spec.grip) * (surface === 'grass' ? 0.7 : 1);
    const latNow = -this.vx * ny + this.vy * nx;
    const latKept = latNow * Math.exp(-grip * dt);
    const fwdNow = this.vx * nx + this.vy * ny;
    this.vx = nx * fwdNow - ny * latKept;
    this.vy = ny * fwdNow + nx * latKept;
    this.slip = latKept;
    this.drifting = wantDrift && Math.abs(latKept) > 40;

    // Rolling drag, heavier off the road.
    const drag = surface === 'grass' ? 0.9 : 0.22;
    const decay = Math.exp(-drag * dt);
    this.vx *= decay;
    this.vy *= decay;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = Math.hypot(this.vx, this.vy);
    this.offTrack = surface === 'grass';
    return this.speed * dt;
  }

  /** Shove the car out of another car (circle test on the two centres). Only the velocity
   * along the line between the cars is exchanged, like a bumper tap: a pile of cars keeps
   * its speed along the road instead of averaging every car down to a standstill. */
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const dist = Math.hypot(dx, dy);
    const min = 30;
    if (dist === 0 || dist >= min) return false;
    const push = (min - dist) / 2;
    const ux = dx / dist;
    const uy = dy / dist;
    this.x -= ux * push;
    this.y -= uy * push;
    other.x += ux * push;
    other.y += uy * push;
    const rel = (other.vx - this.vx) * ux + (other.vy - this.vy) * uy;
    if (rel >= 0) return true;
    const impulse = -rel * 0.6;
    this.vx -= ux * impulse;
    this.vy -= uy * impulse;
    other.vx += ux * impulse;
    other.vy += uy * impulse;
    return true;
  }
}
