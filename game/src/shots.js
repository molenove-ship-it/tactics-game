// Screenshot staging: an autopilot that plays the real rules (greedy
// move/attack/heal/ability for the squad, planEnemyTurn for foes) until
// each scene is genuinely on the board — title over a live battle with
// ranges shown, a mid-battle forecast, an enemy nova with damage numbers,
// and a victory earned turn by turn with the upgrade shop open.
import { CLASSES } from './config.js';
import { attackTiles, dist, healTargetsNow, living, moveRange, targetsNow, terrainAt } from './board.js';
import { abilityTiles, baseDamage, forecast } from './combat.js';
import {
  activeUnit, advanceTurn, createBattle, doAbility, doAttack, doHeal,
  doMove, newCarry, runEnemyTurn, unitById,
} from './state.js';

// One sensible squad turn: heal if needed, blast a cluster, otherwise move
// to the tile with the best expected trade and strike the weakest foe.
export function greedyPlayerTurn(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'player') return [];
  const events = [];
  const foes = living(state, 'enemy');
  if (!foes.length) return events;
  // Ability first when it clearly pays.
  if (unit.cd <= 0) {
    if (unit.cls === 'mage') {
      for (const tile of abilityTiles(state, unit)) {
        const caught = foes.filter((f) => Math.abs(f.x - tile.x) + Math.abs(f.y - tile.y) <= 1);
        if (caught.length >= 2) {
          events.push(...doAbility(state, unit, tile));
          if (state.phase === 'player') events.push(...advanceTurn(state));
          return events;
        }
      }
    }
    if (unit.cls === 'cleric' && living(state, 'player').some((a) => a.hp < a.maxHp - 8 && dist(unit, a) <= 1)) {
      events.push(...doAbility(state, unit, { x: unit.x, y: unit.y }));
      if (state.phase === 'player') events.push(...advanceTurn(state));
      return events;
    }
    if (unit.cls === 'warden' && foes.some((f) => dist(unit, f) <= 3)) {
      events.push(...doAbility(state, unit, { x: unit.x, y: unit.y }));
      if (state.phase === 'player') events.push(...advanceTurn(state));
      return events;
    }
    if (unit.cls === 'blade' && foes.filter((f) => dist(unit, f) === 1).length >= 2) {
      events.push(...doAbility(state, unit, { x: unit.x, y: unit.y }));
      if (state.phase === 'player') events.push(...advanceTurn(state));
      return events;
    }
  }
  // Pick the move tile with the best attack trade, else close distance.
  let best = null;
  for (const node of moveRange(state, unit).values()) {
    const reach = new Set(attackTiles(state, unit, node).map((t) => t.x + ',' + t.y));
    const t = terrainAt(state, node.x, node.y);
    let score = t.def * 8 + t.avoid * 0.3;
    let target = null;
    for (const foe of foes) {
      if (!reach.has(foe.x + ',' + foe.y)) continue;
      const ghost = { ...unit, x: node.x, y: node.y, movedThisTurn: node.path.length };
      const dmg = baseDamage(state, ghost, foe);
      let s = dmg * 10 + (dmg >= foe.hp ? 300 : 0) + (1 - foe.hp / foe.maxHp) * 60;
      if (foe.boss) s += 40;
      const fc = forecast(state, ghost, foe);
      if (fc.counter) s -= fc.counter.dmg * 6;
      if (!target || s > target.s) target = { foe, s };
    }
    if (target) score += 500 + target.s;
    else score -= Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y))) * 16;
    if (CLASSES[unit.cls].healer) {
      const wounded = living(state, 'player').filter((a) => a.hp < a.maxHp - 6
        && Math.abs(a.x - node.x) + Math.abs(a.y - node.y) <= 2);
      if (wounded.length) score += 420;
    }
    if (!best || score > best.score) best = { node, score, target: target?.foe || null };
  }
  if (best && (best.node.x !== unit.x || best.node.y !== unit.y)) {
    const moved = doMove(state, unit, best.node.x, best.node.y);
    if (moved) events.push(...moved);
  }
  const heal = healTargetsNow(state, unit).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const targets = targetsNow(state, unit).sort((a, b) => a.hp - b.hp);
  if (heal && heal.hp < heal.maxHp - 7 && unit.cls === 'cleric') {
    events.push(...doHeal(state, unit, heal));
  } else if (targets.length) {
    events.push(...doAttack(state, unit, targets[0]));
  }
  if (state.phase === 'player' || state.phase === 'enemy') events.push(...advanceTurn(state));
  return events;
}

function simulate(state, maxTurns, stopWhen) {
  for (let i = 0; i < maxTurns; i += 1) {
    if (state.phase === 'victory' || state.phase === 'defeat') break;
    if (stopWhen && stopWhen(state)) return true;
    const unit = activeUnit(state);
    if (!unit) break;
    if (unit.side === 'enemy') runEnemyTurn(state);
    else greedyPlayerTurn(state);
  }
  return !!(stopWhen && stopWhen(state));
}

export function stageTitle(seed) {
  const state = createBattle(seed, 0, newCarry());
  const active = activeUnit(state);
  state.inspectId = active.id;
  return { state, screen: 'title', hoverTile: { x: 6, y: 9 }, forecastTarget: null, fx: [] };
}

export function stageBattle(seed) {
  // Mission 2, a few rounds in, frozen at the start of a squad turn where
  // a foe is already in attack range: move tiles, attack diamonds and the
  // damage forecast all on screen at once.
  for (let s = seed; s < seed + 30; s += 1) {
    const state = createBattle(s, 1, { ...newCarry(), coins: 160, score: 640, upgrades: { sharpen: 1 } });
    const found = simulate(state, 90, (st) => {
      const unit = activeUnit(st);
      return st.phase === 'player' && unit && st.round >= 2 && unit.cls !== 'cleric'
        && targetsNow(st, unit).length > 0
        && living(st, 'enemy').length >= 4 && living(st, 'player').length >= 4
        && st.units.some((u) => u.hp > 0 && u.hp < u.maxHp);
    });
    if (found) {
      const unit = activeUnit(state);
      const target = targetsNow(state, unit).sort((a, b) => a.hp - b.hp)[0];
      state.inspectId = unit.id;
      state.cursor = { x: target.x, y: target.y };
      const toward = [...moveRange(state, unit).values()]
        .filter((n) => n.path.length >= 2)
        .sort((a, b) => dist(a, target) - dist(b, target))[0];
      return {
        state, screen: 'battle', forecastTarget: target.id,
        hoverTile: toward ? { x: toward.x, y: toward.y } : null, fx: [],
      };
    }
  }
  const state = createBattle(seed, 1, newCarry());
  return { state, screen: 'battle', forecastTarget: null, hoverTile: null, fx: [] };
}

export function stageEnemyNova(seed) {
  // Mission 3, frozen mid enemy-turn as a caster's nova lands on the squad:
  // blast tiles, damage numbers, burn pips and the enemy banner together.
  for (let s = seed; s < seed + 40; s += 1) {
    const state = createBattle(s, 2, { ...newCarry(), coins: 220, score: 1450, upgrades: { sharpen: 1, plating: 1 } });
    let staged = null;
    simulate(state, 120, (st) => {
      const unit = activeUnit(st);
      if (!unit || unit.side !== 'enemy' || unit.cd > 0) return false;
      if (!['hexer', 'captain', 'warlord'].includes(unit.cls)) return false;
      const players = living(st, 'player');
      for (const tile of abilityTiles(st, unit)) {
        const caught = players.filter((p) => Math.abs(p.x - tile.x) + Math.abs(p.y - tile.y) <= 1);
        if (caught.length >= 2) {
          const events = doAbility(st, unit, tile);
          st.inspectId = unit.id;
          st.cursor = { x: tile.x, y: tile.y };
          staged = { state: st, screen: 'battle', forecastTarget: null, hoverTile: null, fx: events };
          return true;
        }
      }
      return false;
    });
    if (staged) return staged;
  }
  const state = createBattle(seed, 2, newCarry());
  return { state, screen: 'battle', forecastTarget: null, hoverTile: null, fx: [] };
}

export function stageVictory(seed) {
  // Mission 1 played to a genuine victory by the autopilot (seed searched
  // deterministically), ending on the summary + upgrade shop.
  for (let s = seed; s < seed + 60; s += 1) {
    const carry = { ...newCarry(), coins: 40, upgrades: { sharpen: 1, plating: 1 } };
    const state = createBattle(s, 0, carry);
    simulate(state, 400, null);
    if (state.phase === 'victory') {
      const leader = living(state, 'player')[0];
      state.inspectId = leader ? leader.id : null;
      return { state, screen: 'battle', forecastTarget: null, hoverTile: null, fx: [] };
    }
  }
  const state = createBattle(seed, 0, newCarry());
  return { state, screen: 'battle', forecastTarget: null, hoverTile: null, fx: [] };
}

export function stageShot(name, seed) {
  if (name === 'title') return stageTitle(seed);
  if (name === 'battle') return stageBattle(seed);
  if (name === 'nova') return stageEnemyNova(seed);
  if (name === 'victory') return stageVictory(seed);
  return null;
}
export { unitById };
