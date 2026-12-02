// Emberline GP — the AI rivals. Each one chases a point up the track, brakes for the
// corner it can see coming, and has a skill and a rubber band: a rival that falls too far
// behind gets a little more pace, one that runs away gets a little less, so the field
// stays close for a whole race instead of spreading out.

import { wrapAngle } from './car.js';

export class AiDriver {
  constructor(skill, aggression) {
    this.skill = skill; // 0..1, higher is faster and braver
    this.aggression = aggression; // 0..1, how close it dares to run to others
    this.targetLane = 0;
    this.laneTimer = 0;
  }

  /**
   * Decide the throttle, brake, steer and handbrake for `car` on `track`, given its nearest
   * centreline sample `nearIndex` and the distance `gapToPlayer` (negative: ahead of the player).
   * `others` are the other cars, so the driver can go around one sitting on its line instead
   * of shoving it through the corner.
   */
  drive(car, track, nearIndex, gapToPlayer, dt, rng, others = []) {
    // A racing line that wanders: each driver picks a lane and re-picks it now and then,
    // then leans to the inside of the corner ahead, the way a real driver takes an apex.
    // The lane stays well inside the asphalt: a driver aiming at the edge drifts off it.
    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      this.laneTimer = 2 + rng() * 3;
      this.targetLane = (rng() - 0.5) * track.width * 0.44;
    }
    const speed = car.speed;
    // Off the road, look at a near point on the centreline and steer hard back onto it:
    // aiming far ahead while beached on the verge only grinds the car along the wall.
    const nearDist = track.nearestIndex(car.x, car.y, nearIndex).dist;
    const offRoad = nearDist > track.width / 2;
    const lookAhead = offRoad ? 6 : Math.max(14, Math.floor(speed * 0.09));
    const cornerDir = Math.sign(track.curvatureAhead(nearIndex, lookAhead + 20)) || 0;
    let lane = Math.max(
      -track.width * 0.22,
      Math.min(track.width * 0.22, this.targetLane - cornerDir * track.width * 0.1),
    );
    if (offRoad) lane = 0;
    const [tx, ty] = track.pointAhead(nearIndex, lookAhead, lane);
    // Don't sit behind a slower car: if one is on the line ahead, step to the clear side.
    let ahead = null;
    for (const other of others) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 150) continue;
      const forward = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (forward < 10 || forward > 150) continue;
      if (ahead === null || dist < ahead.dist) ahead = { car: other, dist };
    }
    let targetX = tx;
    let targetY = ty;
    if (ahead !== null) {
      const p = track.samples[nearIndex];
      const h = track.headingAt(nearIndex);
      const px = Math.cos(h + Math.PI / 2);
      const py = Math.sin(h + Math.PI / 2);
      const lateral = (ahead.car.x - p[0]) * px + (ahead.car.y - p[1]) * py;
      const side = lateral >= 0 ? -1 : 1;
      targetX = tx + px * side * track.width * 0.3;
      targetY = ty + py * side * track.width * 0.3;
    }
    const wantAngle = Math.atan2(targetY - car.y, targetX - car.x);
    const angleDiff = wrapAngle(wantAngle - car.angle);
    const steer = Math.max(-1, Math.min(1, angleDiff * 2.6));

    // Brake for the corner ahead: probe the local curvature at three points up the road
    // and take the slowest one, so a straight stays fast and a hairpin is respected.
    // The probes sit close — a car only needs a few car-lengths to shed speed — so the
    // field carries its speed down the straights instead of crawling toward every bend.
    let cornerSpeed = 400;
    for (const probe of [lookAhead, lookAhead + 12, lookAhead + 24]) {
      const local = Math.abs(track.curvatureAhead(nearIndex + probe, 12));
      cornerSpeed = Math.min(cornerSpeed, 400 - Math.min(260, local * 700));
    }
    const skillSpeed = cornerSpeed * (0.82 + this.skill * 0.18);
    // Rubber band: behind the player, a little faster; ahead, a little slower.
    const band = Math.max(-40, Math.min(40, gapToPlayer * 0.1));
    const targetSpeed = skillSpeed + band;

    let throttle = 1;
    let brake = 0;
    if (speed > targetSpeed) {
      throttle = 0.25;
      brake = speed > targetSpeed + 60 ? 0.8 : 0.2;
    }
    // The handbrake only when badly wrong: a slow, wide car rotating back onto the line.
    const handbrake = Math.abs(angleDiff) > 1.1 && speed > 120;
    return { throttle, brake, steer, handbrake };
  }
}
