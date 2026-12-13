// Seeded RNG (mulberry32): the same seed deals the same battle, the same
// hit rolls and the same enemy choices, in the browser and in Node tests.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const rng = {
    get state() { return s; },
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(rng.next() * n); },
    range(lo, hi) { return lo + rng.int(hi - lo + 1); },
    chance(pct) { return rng.next() * 100 < pct; },
    pick(list) { return list[rng.int(list.length)]; },
  };
  return rng;
}

// A tiny deterministic hash for painting terrain variation per tile, so the
// board looks hand-scattered yet renders identically on every frame.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
