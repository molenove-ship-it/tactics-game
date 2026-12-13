// Enemy AI: every foe plans its whole turn by scoring each reachable tile
// against each target it could hit from there — expected damage, kills,
// counterattack risk, terrain defence, focus on wounded/leader targets,
// healers mending, casters blasting clusters, and closing the distance
// when nobody is in reach. Deterministic under the battle's seeded RNG.
import { CLASSES } from './config.js';
import { attackTiles, dist, living, moveRange, terrainAt } from './board.js';
import { baseDamage, hitChance } from './combat.js';

function tileSafety(state, unit, node) {
  const t = terrainAt(state, node.x, node.y);
  let score = t.def * 6 + t.avoid * 0.35 + (t.heal || 0) * 2;
  // Standing where many player units can hit back is dangerous.
  for (const foe of living(state, 'player')) {
    const d = Math.abs(foe.x - node.x) + Math.abs(foe.y - node.y);
    const [, hi] = CLASSES[foe.cls].rng;
    if (d <= hi + CLASSES[foe.cls].move) score -= 4;
  }
  return score;
}

function expectedHit(state, att, from, def) {
  const ghost = { ...att, x: from.x, y: from.y };
  const dmg = baseDamage(state, ghost, def);
  const hit = hitChance(state, ghost, def) / 100;
  let score = dmg * hit * 10;
  if (dmg >= def.hp) score += 260;                    // secure the kill
  else if (def.hp - dmg <= 6) score += 45;            // set up a finish
  if (def.leader) score += 35;
  if (CLASSES[def.cls].healer) score += 30;           // kill the medic
  if (def.cls === 'mage' || def.cls === 'bow') score += 18;
  score += (1 - def.hp / def.maxHp) * 40;             // focus the wounded
  // Counterattack risk from the target.
  const [lo, hi] = CLASSES[def.cls].rng;
  const d = dist(from, def);
  if (d >= lo && d <= hi && dmg < def.hp) {
    const counter = baseDamage(state, def, ghost);
    score -= counter * (hitChance(state, def, ghost) / 100) * 7;
    if (counter >= att.hp) score -= 200;
  }
  return score;
}

// Plan one enemy turn. Returns {moveTo, path, action} where action is
// {kind:'attack'|'ability'|'heal'|'wait', targetId?, tile?}. The caller
// (state.js) executes it through the same rules the player uses.
export function planEnemyTurn(state, unit) {
  const range = moveRange(state, unit);
  const foes = living(state, 'player');
  const allies = living(state, 'enemy');
  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  for (const node of range.values()) {
    const safety = tileSafety(state, unit, node);
    const reach = new Set(attackTiles(state, unit, node).map((t) => t.x + ',' + t.y));
    // Plain attacks from this tile.
    for (const foe of foes) {
      if (!reach.has(foe.x + ',' + foe.y)) continue;
      consider({
        score: expectedHit(state, unit, node, foe) + safety,
        moveTo: node, action: { kind: 'attack', targetId: foe.id },
      });
    }
    // Healers mend the most wounded ally they can reach.
    if (CLASSES[unit.cls].healer) {
      for (const ally of allies) {
        if (ally.hp >= ally.maxHp) continue;
        if (Math.abs(ally.x - node.x) + Math.abs(ally.y - node.y) <= 2) {
          consider({
            score: 120 + (ally.maxHp - ally.hp) * 6 + safety,
            moveTo: node, action: { kind: 'heal', targetId: ally.id },
          });
        }
      }
    }
    // Casters blast a cluster when the nova is ready.
    if (unit.cd <= 0 && (unit.cls === 'hexer' || unit.cls === 'captain' || unit.cls === 'warlord')) {
      for (const foe of foes) {
        const d = Math.abs(foe.x - node.x) + Math.abs(foe.y - node.y);
        if (d < 1 || d > 2) continue;
        const caught = foes.filter((f) => Math.abs(f.x - foe.x) + Math.abs(f.y - foe.y) <= 1);
        if (caught.length >= 2 || foe.hp <= 12) {
          consider({
            score: caught.length * 150 + safety,
            moveTo: node, action: { kind: 'ability', tile: { x: foe.x, y: foe.y } },
          });
        }
      }
    }
    // Otherwise advance toward the nearest foe, preferring safe ground.
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
    consider({
      score: -nearest * 14 + safety + (node.cost > 0 ? 2 : 0),
      moveTo: node, action: { kind: 'wait' },
    });
  }
  return best;
}
