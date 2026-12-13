// Board geometry: terrain lookup, Dijkstra movement ranges over terrain
// costs (allies can be passed through, enemies block, nobody may stop on an
// occupied tile), attack-range diamonds, and the path a unit will walk.
import { BOARD, TERRAIN, CLASSES } from './config.js';

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD.cols && y < BOARD.rows;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  if (!inBoard(x, y)) return TERRAIN['#'];
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}
export function terrainChar(state, x, y) {
  return inBoard(x, y) ? state.map[y][x] : '#';
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function living(state, side) {
  return state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}

// Effective attack range: high ground stretches bow/mage/crossbow/hexer
// range by one — the reason hills matter in every plan.
export function rangeOf(state, unit) {
  const cls = CLASSES[unit.cls];
  let [lo, hi] = cls.rng;
  if (terrainAt(state, unit.x, unit.y).high && lo >= 2) hi += 1;
  return [lo, hi];
}
export function inRange(state, unit, target) {
  const [lo, hi] = rangeOf(state, unit);
  const d = dist(unit, target);
  return d >= lo && d <= hi;
}

// Every tile `unit` can reach this turn: Map key -> {x,y,cost,path} where
// path is the list of tiles walked (excluding the start, including the end).
export function moveRange(state, unit) {
  const budget = unit.move - (unit.status.slow > 0 ? 2 : 0);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (t.cost >= 99) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue; // enemies block the way
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Cannot stop on an occupied tile (passing through an ally is fine).
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles `unit` could attack from where it stands (the red diamond), and
// the wider threat zone it could attack after moving (shown for enemies).
export function attackTiles(state, unit, from = unit) {
  const cls = CLASSES[unit.cls];
  let [lo, hi] = cls.rng;
  if (terrainAt(state, from.x, from.y).high && lo >= 2) hi += 1;
  const tiles = [];
  for (let y = 0; y < BOARD.rows; y += 1) {
    for (let x = 0; x < BOARD.cols; x += 1) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= lo && d <= hi) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function threatTiles(state, unit) {
  const seen = new Set();
  const tiles = [];
  for (const node of moveRange(state, unit).values()) {
    for (const t of attackTiles(state, unit, node)) {
      const k = key(t.x, t.y);
      if (!seen.has(k)) { seen.add(k); tiles.push(t); }
    }
  }
  return tiles;
}

// Enemies `unit` can hit right now, and allies a healer can mend.
export function targetsNow(state, unit) {
  return living(state).filter((u) => u.side !== unit.side && inRange(state, unit, u));
}
export function healTargetsNow(state, unit) {
  if (!CLASSES[unit.cls].healer) return [];
  return living(state, unit.side).filter((u) => u.hp < u.maxHp && dist(unit, u) <= 2);
}
