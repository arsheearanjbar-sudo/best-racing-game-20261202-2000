// Emberline GP — the circuit: a closed Catmull-Rom centreline sampled into points, with
// helpers to find where a car is on the track, how far along it has travelled, and whether
// it has run off the asphalt. The centreline is the racing line the AI follows too.

/** Sample a closed Catmull-Rom spline through `points`, `perSegment` samples per segment. */
export function sampleCentreline(points, perSegment) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) {
      const t = j / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.width = def.width;
    this.samples = sampleCentreline(def.points, 14);
    this.count = this.samples.length;
    // Cumulative distance along the centreline, for lap progress and speed traps.
    this.cumulative = new Array(this.count + 1).fill(0);
    for (let i = 0; i < this.count; i += 1) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.count];
      this.cumulative[i + 1] = this.cumulative[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.cumulative[this.count];
    // Bounding box, for the full-track overview on the title screen.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of this.samples) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    this.bounds = { minX, minY, maxX, maxY };
  }

  /** Index of the centreline sample nearest (x, y); `hint` starts the search nearby. */
  nearestIndex(x, y, hint) {
    const count = this.count;
    let best = hint ?? 0;
    let bestDist = Infinity;
    // A tight window around the hint: a car moves a fraction of a sample per step, so
    // the nearest sample is always close to the last one. A wide window would latch onto
    // the other arm where the track folds back on itself (the S-curves), and the car
    // would cut across the grass chasing a point on the wrong arm.
    const half = hint === undefined ? count : 10;
    const start = hint === undefined ? 0 : hint - half;
    const total = hint === undefined ? count : half * 2 + 1;
    for (let k = 0; k < total; k += 1) {
      const i = ((start + k) % count + count) % count;
      const p = this.samples[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    // Far from the track (spun out, beached), the hint may be stale: re-acquire globally.
    if (hint !== undefined && bestDist > this.width * this.width) {
      return this.nearestIndex(x, y, undefined);
    }
    return { index: best, dist: Math.sqrt(bestDist) };
  }

  /** Heading of the centreline at sample `index` (radians). */
  headingAt(index) {
    const i = ((index % this.count) + this.count) % this.count;
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** How sharply the track turns ahead of sample `index`, over `ahead` samples. */
  curvatureAhead(index, ahead) {
    const h0 = this.headingAt(index);
    const h1 = this.headingAt((index + ahead) % this.count);
    let d = h1 - h0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  /** Distance along the track from sample `from` to sample `to`, going forward. */
  distanceAlong(from, to) {
    const a = ((from % this.count) + this.count) % this.count;
    const b = ((to % this.count) + this.count) % this.count;
    if (b >= a) return this.cumulative[b] - this.cumulative[a];
    return this.length - this.cumulative[a] + this.cumulative[b];
  }

  /** A point on the centreline `ahead` samples past `index`, offset sideways by `lateral`. */
  pointAhead(index, ahead, lateral) {
    const i = ((index + ahead) % this.count + this.count) % this.count;
    const p = this.samples[i];
    const h = this.headingAt(i);
    return [p[0] + Math.cos(h + Math.PI / 2) * lateral, p[1] + Math.sin(h + Math.PI / 2) * lateral];
  }
}
