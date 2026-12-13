// Battle state and turn flow — pure logic, no DOM, so Node tests drive the
// exact code the browser plays. Units act one at a time in speed order
// (the turn-order panel); the player moves then attacks/uses an ability/
// waits, enemies run planEnemyTurn through the same rules. Campaign state
// (coins, score, upgrades) carries across the three missions.
import { CLASSES, MISSIONS, SQUAD, UPGRADES } from './config.js';
import { makeRng } from './random.js';
import { dist, living, moveRange, terrainAt, unitAt } from './board.js';
import { battleLog, healUnit, resolveAbility, resolveAttack } from './combat.js';
import { planEnemyTurn } from './ai.js';

let nextId = 1;
function makeUnit(spec, side, x, y, carry) {
  const cls = CLASSES[spec.cls];
  const up = side === 'player' ? carry.upgrades : {};
  const maxHp = cls.hp + (up.plating || 0) * 5 + (spec.bonusHp || 0);
  return {
    id: nextId++, name: spec.name, cls: spec.cls, side, x, y,
    hp: maxHp, maxHp,
    atk: cls.atk + (up.sharpen || 0), def: cls.def,
    spd: cls.spd + (up.boots || 0), move: cls.move,
    leader: !!spec.leader, boss: !!cls.boss, level: spec.level || 1,
    cd: 0, kills: 0, movedThisTurn: 0, hasMoved: false,
    status: { burn: 0, shield: 0, slow: 0 },
  };
}

export function newCarry() {
  return { coins: 40, score: 0, upgrades: {}, missionsWon: 0 };
}

export function createBattle(seed, missionIndex = 0, carry = newCarry()) {
  const mission = MISSIONS[Math.min(missionIndex, MISSIONS.length - 1)];
  const state = {
    seed, missionIndex, mission, map: mission.map,
    rng: makeRng(seed * 7919 + missionIndex * 104729 + 13),
    units: [], round: 1, order: [], turnIdx: 0,
    phase: 'player', // player | enemy | victory | defeat
    mode: 'move', // move | action | ability | inspect
    inspectId: null, hover: null, cursor: { x: 1, y: 5 },
    log: [], fx: [], banner: '', bannerSub: '',
    coins: carry.coins, score: carry.score, carry,
    kills: 0, turnsTaken: 0, damageDealt: 0,
    movedFrom: null, lastEvents: [],
  };
  SQUAD.forEach((spec, i) => {
    const [x, y] = mission.squadAt[i];
    state.units.push(makeUnit({ ...spec, level: missionIndex + 1 }, 'player', x, y, carry));
  });
  for (const [cls, name, x, y] of mission.enemies) {
    state.units.push(makeUnit({ cls, name, bonusHp: missionIndex * 3 }, 'enemy', x, y, carry));
  }
  computeOrder(state);
  battleLog(state, `${mission.name}: ${mission.objective}.`, 'objective');
  battleLog(state, 'Units act in speed order — watch the turn-order panel.', 'info');
  beginTurn(state, true);
  return state;
}

export function computeOrder(state) {
  state.order = living(state)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.turnIdx = 0;
}
export function activeUnit(state) {
  const id = state.order[state.turnIdx];
  return state.units.find((u) => u.id === id) || null;
}
export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

// Start-of-turn upkeep: cooldowns tick, burn bites, shrines/forts heal.
export function beginTurn(state, first = false) {
  const unit = activeUnit(state);
  if (!unit || state.phase === 'victory' || state.phase === 'defeat') return [];
  const events = [];
  unit.hasMoved = false;
  unit.movedThisTurn = 0;
  state.movedFrom = null;
  state.mode = 'move';
  state.inspectId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  if (!first) {
    if (unit.cd > 0) unit.cd -= 1;
    if (unit.status.shield > 0) unit.status.shield -= 1;
    if (unit.status.slow > 0) unit.status.slow -= 1;
    if (unit.status.burn > 0) {
      unit.status.burn -= 1;
      unit.hp = Math.max(0, unit.hp - 4);
      events.push({ type: 'damage', unitId: unit.id, x: unit.x, y: unit.y, amount: 4, why: 'burn' });
      battleLog(state, `${unit.name} burns for 4 (${unit.hp}/${unit.maxHp} HP)`, 'burn');
      if (unit.hp <= 0) {
        battleLog(state, `${unit.name} burned away!`, 'death');
        checkEnd(state);
        if (state.phase === 'player' || state.phase === 'enemy') return advanceTurn(state);
        return events;
      }
    }
    const t = terrainAt(state, unit.x, unit.y);
    if (t.heal && unit.hp < unit.maxHp) {
      const healed = Math.min(t.heal, unit.maxHp - unit.hp);
      unit.hp += healed;
      events.push({ type: 'heal', unitId: unit.id, x: unit.x, y: unit.y, amount: healed });
      battleLog(state, `${unit.name} rests at the ${t.name} +${healed} HP`, 'heal');
    }
  }
  state.phase = unit.side === 'player' ? 'player' : 'enemy';
  state.banner = unit.side === 'player' ? `${unit.name}'s turn` : `Enemy turn — ${unit.name}`;
  state.bannerSub = `${CLASSES[unit.cls].label} · Round ${state.round} · ${state.mission.objective}`;
  return events;
}

export function checkEnd(state) {
  if (state.phase === 'victory' || state.phase === 'defeat') return state.phase;
  const players = living(state, 'player');
  const enemies = living(state, 'enemy');
  const bossAlive = enemies.some((u) => u.boss);
  const won = state.mission.win === 'boss' ? !bossAlive : enemies.length === 0;
  if (won && players.length) {
    state.phase = 'victory';
    const hpLeft = players.reduce((s, u) => s + u.hp, 0);
    const bonus = Math.max(0, 400 - state.round * 25) + hpLeft * 2;
    state.score += bonus + state.mission.reward * 2;
    state.coins += state.mission.reward;
    state.carry.missionsWon += 1;
    state.banner = 'VICTORY';
    state.bannerSub = `${state.mission.name} cleared in ${state.round} rounds`;
    battleLog(state, `Victory! +${state.mission.reward} coins, +${bonus} score bonus.`, 'victory');
  } else if (!players.length) {
    state.phase = 'defeat';
    state.banner = 'DEFEAT';
    state.bannerSub = 'The squad has fallen — press R to retry the mission';
    battleLog(state, 'Defeat. The vale goes dark.', 'death');
  }
  return state.phase;
}

// Move the active unit along a legal path. Returns events or null if the
// tile is not reachable.
export function doMove(state, unit, x, y) {
  const node = moveRange(state, unit).get(x + ',' + y);
  if (!node) return null;
  const from = { x: unit.x, y: unit.y };
  state.movedFrom = from;
  unit.x = x; unit.y = y;
  unit.hasMoved = true;
  unit.movedThisTurn = node.path.length;
  state.mode = 'action';
  state.cursor = { x, y };
  battleLog(state, `${unit.name} moves to ${terrainAt(state, x, y).name} (${node.cost} move)`, 'move');
  return [{ type: 'move', unitId: unit.id, from, path: node.path }];
}

export function undoMove(state, unit) {
  if (!state.movedFrom || state.mode !== 'action') return false;
  unit.x = state.movedFrom.x; unit.y = state.movedFrom.y;
  unit.hasMoved = false; unit.movedThisTurn = 0;
  state.movedFrom = null;
  state.mode = 'move';
  battleLog(state, `${unit.name} steps back.`, 'move');
  return true;
}

export function doAttack(state, att, def) {
  const before = def.hp;
  const events = resolveAttack(state, att, def);
  if (att.side === 'player') state.damageDealt += before - def.hp;
  checkEnd(state);
  return events;
}

export function doHeal(state, healer, target) {
  const events = [];
  healUnit(state, healer, target, 11, events);
  return events;
}

export function doAbility(state, unit, tile) {
  const events = resolveAbility(state, unit, tile);
  checkEnd(state);
  return events;
}

// End the active unit's turn and move down the turn order; a fresh round
// recomputes the order from whoever still stands.
export function advanceTurn(state) {
  if (checkEnd(state) === 'victory' || state.phase === 'defeat') return [];
  state.turnsTaken += 1;
  for (let guard = 0; guard < 64; guard += 1) {
    state.turnIdx += 1;
    if (state.turnIdx >= state.order.length) {
      state.round += 1;
      computeOrder(state);
      battleLog(state, `— Round ${state.round} —`, 'round');
    }
    const unit = activeUnit(state);
    if (unit && unit.hp > 0) return beginTurn(state);
  }
  return [];
}

export function doWait(state, unit) {
  battleLog(state, `${unit.name} waits on ${terrainAt(state, unit.x, unit.y).name}.`, 'info');
  return advanceTurn(state);
}

// Run one full enemy turn through the player's own rules.
export function runEnemyTurn(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'enemy' || state.phase !== 'enemy') return [];
  const plan = planEnemyTurn(state, unit);
  const events = [];
  if (plan && plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    const moved = doMove(state, unit, plan.moveTo.x, plan.moveTo.y);
    if (moved) events.push(...moved);
  }
  const action = plan ? plan.action : { kind: 'wait' };
  if (action.kind === 'attack') {
    const target = unitById(state, action.targetId);
    if (target && target.hp > 0) events.push(...doAttack(state, unit, target));
  } else if (action.kind === 'heal') {
    const target = unitById(state, action.targetId);
    if (target && target.hp > 0) events.push(...doHeal(state, unit, target));
  } else if (action.kind === 'ability' && unit.cd <= 0) {
    events.push(...doAbility(state, unit, action.tile));
  } else {
    battleLog(state, `${unit.name} holds position.`, 'info');
  }
  if (state.phase !== 'victory' && state.phase !== 'defeat') {
    events.push(...advanceTurn(state));
  }
  return events;
}

// Between missions: spend coins, then march to the next map with the same
// squad (healed, upgraded) — or loop the finale as a harder rematch.
export function buyUpgrade(state, id) {
  const up = UPGRADES.find((u) => u.id === id);
  if (!up) return false;
  const owned = state.carry.upgrades[id] || 0;
  if (owned >= up.max || state.coins < up.cost) return false;
  state.coins -= up.cost;
  state.carry.coins = state.coins;
  if (id === 'tonic') {
    for (const u of living(state, 'player')) u.hp = u.maxHp;
  } else {
    state.carry.upgrades[id] = owned + 1;
    for (const u of living(state, 'player')) {
      if (id === 'sharpen') u.atk += 1;
      if (id === 'plating') { u.maxHp += 5; u.hp += 5; }
      if (id === 'boots') u.spd += 1;
    }
  }
  battleLog(state, `Bought ${up.name} for ${up.cost} coins.`, 'coin');
  return true;
}

export function nextMission(state) {
  state.carry.coins = state.coins;
  state.carry.score = state.score;
  const idx = Math.min(state.missionIndex + 1, MISSIONS.length - 1);
  return createBattle(state.seed + 1, idx, state.carry);
}

export function summary(state) {
  return {
    mission: state.mission.name, round: state.round, phase: state.phase,
    coins: state.coins, score: state.score, kills: state.kills,
    players: living(state, 'player').length, enemies: living(state, 'enemy').length,
    active: activeUnit(state)?.name || null,
    order: state.order.map((id) => unitById(state, id)?.name),
  };
}
export { dist, unitAt };
