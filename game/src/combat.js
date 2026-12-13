// Combat maths and resolution: the damage forecast the player reads before
// committing (hit %, damage, crit, counterattack, terrain notes), then the
// seeded rolls themselves — misses say why, counters answer back, abilities
// blast/heal/shield, and every result lands in the battle log as an event.
import { CLASSES } from './config.js';
import { dist, inRange, terrainAt, unitAt, living } from './board.js';

export function hitChance(state, att, def) {
  let hit = 92;
  const t = terrainAt(state, def.x, def.y);
  hit -= t.avoid;
  if (terrainAt(state, att.x, att.y).high && !t.high) hit += 8;
  if (dist(att, def) === 1 && CLASSES[att.cls].rng[0] >= 2) hit -= 25;
  return Math.max(35, Math.min(100, hit));
}

export function baseDamage(state, att, def, opts = {}) {
  let dmg = att.atk - def.def - terrainAt(state, def.x, def.y).def;
  if (opts.pierce) dmg = att.atk - Math.floor((def.def + terrainAt(state, def.x, def.y).def) / 2);
  if (terrainAt(state, att.x, att.y).high && !terrainAt(state, def.x, def.y).high) dmg += 2;
  if (att.cls === 'rider' || att.cls === 'wolfrider') {
    if ((att.movedThisTurn || 0) >= 3) dmg += 3; // a charging lance hits harder
  }
  if (def.status.shield > 0) dmg -= 6;
  return Math.max(1, dmg + (opts.bonus || 0));
}

// The forecast panel's numbers, computed before any roll is made.
export function forecast(state, att, def, opts = {}) {
  const dmg = baseDamage(state, att, def, opts);
  const hit = hitChance(state, att, def);
  const crit = 10;
  let counter = null;
  if (!opts.noCounter && def.hp > dmg && inRange(state, def, att)) {
    counter = {
      dmg: baseDamage(state, def, att),
      hit: hitChance(state, def, att),
      kills: baseDamage(state, def, att) >= att.hp,
    };
  }
  const notes = [];
  const dt = terrainAt(state, def.x, def.y);
  if (dt.def) notes.push(`${dt.name} +${dt.def} DEF`);
  if (dt.avoid) notes.push(`${dt.name} -${dt.avoid}% hit`);
  if (terrainAt(state, att.x, att.y).high) notes.push('High ground +2 DMG');
  if (def.status.shield > 0) notes.push('Aegis shield -6');
  if ((att.movedThisTurn || 0) >= 3 && (att.cls === 'rider' || att.cls === 'wolfrider')) notes.push('Charge +3 DMG');
  return { dmg, hit, crit, kills: dmg >= def.hp, counter, notes };
}

function log(state, text, kind = 'info') {
  state.log.push({ text, kind, round: state.round });
  if (state.log.length > 60) state.log.shift();
}
export { log as battleLog };

function hurt(state, unit, amount, events, why) {
  unit.hp = Math.max(0, unit.hp - amount);
  events.push({ type: 'damage', unitId: unit.id, x: unit.x, y: unit.y, amount, why });
  if (unit.hp <= 0) {
    events.push({ type: 'death', unitId: unit.id, x: unit.x, y: unit.y });
    log(state, `${unit.name} (${CLASSES[unit.cls].label}) has fallen!`, 'death');
  }
}

// One attack with its counterattack. Returns animation/log events; the
// caller decides when the unit's turn ends.
export function resolveAttack(state, att, def, opts = {}) {
  const events = [];
  const fc = forecast(state, att, def, opts);
  const label = opts.label || 'attacks';
  if (!state.rng.chance(fc.hit)) {
    const why = terrainAt(state, def.x, def.y).avoid >= 20 ? 'pinewood cover' : 'dodged';
    events.push({ type: 'miss', unitId: def.id, x: def.x, y: def.y, why });
    log(state, `${att.name} ${label} ${def.name} — MISS (${why}, ${fc.hit}% hit)`, 'miss');
  } else {
    const crit = state.rng.chance(fc.crit);
    const dmg = crit ? Math.round(fc.dmg * 1.5) : fc.dmg;
    hurt(state, def, dmg, events, crit ? 'crit' : 'hit');
    if (crit) events[events.length - 1].crit = true;
    log(state, `${att.name} ${label} ${def.name} for ${dmg}${crit ? ' CRIT' : ''} (${def.hp}/${def.maxHp} HP)`, crit ? 'crit' : 'hit');
    if (def.hp <= 0) creditKill(state, att, def);
  }
  // Counterattack: the defender answers if it survived and can reach.
  if (def.hp > 0 && att.hp > 0 && !opts.noCounter && inRange(state, def, att)) {
    const cHit = hitChance(state, def, att);
    if (!state.rng.chance(cHit)) {
      events.push({ type: 'miss', unitId: att.id, x: att.x, y: att.y, why: 'counter dodged' });
      log(state, `${def.name} counters ${att.name} — MISS`, 'miss');
    } else {
      const dmg = baseDamage(state, def, att);
      hurt(state, att, dmg, events, 'counter');
      log(state, `${def.name} counters ${att.name} for ${dmg} (${att.hp}/${att.maxHp} HP)`, 'counter');
      if (att.hp <= 0) creditKill(state, def, att);
    }
  }
  return events;
}

function creditKill(state, killer, victim) {
  killer.kills += 1;
  if (killer.side === 'player') {
    state.kills += 1;
    const coins = victim.boss ? 60 : 12;
    state.coins += coins;
    state.score += victim.boss ? 500 : 120;
    log(state, `+${coins} coins for defeating ${victim.name}`, 'coin');
  }
}

export function healUnit(state, healer, target, amount, events) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  events.push({ type: 'heal', unitId: target.id, x: target.x, y: target.y, amount: healed });
  log(state, `${healer.name} mends ${target.name} +${healed} HP (${target.hp}/${target.maxHp})`, 'heal');
  return healed;
}

// Abilities. Targeting rules per class; each returns events and sets the
// cooldown. `tile` is where the player/AI aimed (may be the unit itself).
export function abilityTiles(state, unit) {
  const cls = unit.cls;
  const tiles = [];
  const push = (x, y) => { if (x >= 0 && y >= 0 && x < 16 && y < 12) tiles.push({ x, y }); };
  if (cls === 'mage' || cls === 'hexer' || cls === 'captain' || cls === 'warlord') {
    for (let y = 0; y < 12; y += 1) for (let x = 0; x < 16; x += 1) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 1 && d <= 2) push(x, y);
    }
  } else if (cls === 'bow' || cls === 'crossbow') {
    for (let y = 0; y < 12; y += 1) for (let x = 0; x < 16; x += 1) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= 2 && d <= 4) push(x, y);
    }
  } else if (cls === 'rider') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) push(unit.x + dx, unit.y + dy);
  } else {
    push(unit.x, unit.y); // self-centred: whirlwind, sanctuary, aegis, crush…
  }
  return tiles;
}

export function resolveAbility(state, unit, tile) {
  const events = [];
  const cls = CLASSES[unit.cls];
  unit.cd = cls.ability.cd;
  log(state, `${unit.name} uses ${cls.ability.name}!`, 'ability');
  events.push({ type: 'ability', unitId: unit.id, x: tile.x, y: tile.y, name: cls.ability.name });
  const foes = () => living(state).filter((u) => u.side !== unit.side);
  const allies = () => living(state, unit.side);

  if (unit.cls === 'mage' || unit.cls === 'hexer' || unit.cls === 'captain' || unit.cls === 'warlord') {
    // Cinder/Hex/Sigil Nova: blast the aimed tile plus its neighbours.
    const blast = [tile, { x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y },
      { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }];
    for (const b of blast) events.push({ type: 'blast', x: b.x, y: b.y });
    for (const foe of foes()) {
      if (blast.some((b) => b.x === foe.x && b.y === foe.y)) {
        const dmg = Math.max(1, unit.atk + 2 - foe.def - terrainAt(state, foe.x, foe.y).def);
        hurt(state, foe, dmg, events, 'nova');
        foe.status.burn = 2;
        log(state, `Nova burns ${foe.name} for ${dmg} and sets BURN`, 'ability');
        if (foe.hp <= 0) creditKill(state, unit, foe);
      }
    }
  } else if (unit.cls === 'bow' || unit.cls === 'crossbow') {
    const foe = unitAt(state, tile.x, tile.y);
    if (foe && foe.side !== unit.side) {
      events.push(...resolveAttack(state, unit, foe, { pierce: true, bonus: 2, noCounter: true, label: 'pierces' }));
    }
  } else if (unit.cls === 'blade') {
    for (const foe of foes().filter((u) => dist(unit, u) === 1)) {
      events.push(...resolveAttack(state, unit, foe, { bonus: 1, noCounter: true, label: 'whirlwinds' }));
    }
  } else if (unit.cls === 'rider') {
    const dx = Math.sign(tile.x - unit.x), dy = Math.sign(tile.y - unit.y);
    for (const step of [1, 2]) {
      const foe = unitAt(state, unit.x + dx * step, unit.y + dy * step);
      if (foe && foe.side !== unit.side) {
        events.push(...resolveAttack(state, unit, foe, { bonus: 2, noCounter: true, label: 'sweeps' }));
      }
    }
  } else if (unit.cls === 'cleric' || unit.cls === 'acolyte') {
    for (const ally of allies().filter((u) => dist(unit, u) <= 1)) healUnit(state, unit, ally, 12, events);
  } else if (unit.cls === 'warden') {
    for (const ally of allies().filter((u) => dist(unit, u) <= 1)) {
      ally.status.shield = 2;
      events.push({ type: 'shield', unitId: ally.id, x: ally.x, y: ally.y });
      log(state, `${ally.name} gains Aegis shield (-6 damage)`, 'ability');
    }
  } else {
    // Raider hack / brute crush / wolf maul: one heavy adjacent blow.
    const foe = foes().filter((u) => dist(unit, u) === 1)
      .sort((a, b) => a.hp - b.hp)[0];
    if (foe) events.push(...resolveAttack(state, unit, foe, { bonus: 4, label: 'crushes' }));
  }
  return events;
}
