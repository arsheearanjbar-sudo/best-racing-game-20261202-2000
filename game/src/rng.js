// Emberline GP — a tiny seeded random source, so a screenshot scene staged from a seed
// always plays out the same way. Mulberry32: small, fast, deterministic.

export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) from the given source. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
