// Wiring: canvas stage, the render loop, player commands (move / attack /
// heal / ability / wait / undo / inspect), the enemy-phase timer that runs
// each foe through the same rules with animation and sound, campaign flow
// between missions, and the ?shot= staging used for screenshots.
import { BOARD, CLASSES, VIEW } from './config.js';
import { healTargetsNow, living, moveRange, targetsNow, unitAt } from './board.js';
import { abilityTiles } from './combat.js';
import {
  activeUnit, advanceTurn, buyUpgrade, createBattle, doAbility, doAttack,
  doHeal, doMove, doWait, newCarry, nextMission, runEnemyTurn, summary,
  undoMove, unitById,
} from './state.js';
import { drawGame } from './render.js';
import { attachInput, buttonAtPoint, tileAtPoint } from './input.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shotName = params.get('shot');
const audio = makeAudio();

let state;
let carrySnapshot;
const ui = {
  screen: 'title', time: 0, fx: [], flash: {}, hoverTile: null,
  hoverButton: null, forecastTarget: null, forecastInRange: false,
  muted: false, toast: null, unitOffset: null,
  best: Number(localStorage.getItem('nine-sigils-best') || 0) || 0,
};
let nextEnemyAt = 0;
let moveAnim = null;

function snapshotCarry(carry) {
  return { coins: carry.coins, score: carry.score, upgrades: { ...carry.upgrades }, missionsWon: carry.missionsWon };
}
function startBattle(missionIndex, carry) {
  carrySnapshot = snapshotCarry(carry);
  state = createBattle(seed, missionIndex, carry);
  ui.fx = []; ui.forecastTarget = null; ui.hoverTile = null;
  announce(state.banner + '. ' + state.bannerSub);
}
function announce(msg) { statusEl.textContent = msg; }
function toast(msg) { ui.toast = { text: msg, until: ui.time + 2200 }; }

function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'move') {
      const unit = unitById(state, ev.unitId);
      if (unit && ev.path.length) {
        moveAnim = { id: unit.id, path: [{ x: ev.from.x, y: ev.from.y }, ...ev.path], start: ui.time };
      }
      audio.move();
    } else if (['damage', 'heal', 'miss', 'blast', 'shield', 'ability', 'death'].includes(ev.type)) {
      ui.fx.push({ ...ev, born: ui.time });
      if (ev.unitId && ev.type === 'damage') ui.flash[ev.unitId] = 0.5;
    }
  }
  const kinds = new Set(events.map((e) => e.type));
  if (kinds.has('blast')) audio.nova();
  else if (kinds.has('heal')) audio.heal();
  else if (kinds.has('shield')) audio.shield();
  else if (kinds.has('death')) audio.death();
  else if (kinds.has('miss')) audio.miss();
  else if (kinds.has('damage')) {
    const att = activeUnit(state);
    if (att && (CLASSES[att.cls].rng[0] >= 2)) audio.bow(); else audio.sword();
  }
  const last = state.log[state.log.length - 1];
  if (last) announce(last.text);
  if (state.phase === 'victory') {
    audio.victory(); audio.coin();
    if (state.score > ui.best) {
      ui.best = state.score;
      localStorage.setItem('nine-sigils-best', String(ui.best));
    }
  }
  if (state.phase === 'defeat') audio.defeat();
}

function afterPlayerAction(events) {
  playEvents(events);
  if (state.phase === 'player' || state.phase === 'enemy') {
    const ev = advanceTurn(state);
    playEvents(ev);
  }
  ui.forecastTarget = null;
  const unit = activeUnit(state);
  if (unit && state.phase === 'enemy') { audio.enemyTurn(); nextEnemyAt = ui.time + 700; }
  else if (unit && state.phase === 'player') audio.turn();
}

function refreshForecast(tile) {
  ui.forecastTarget = null;
  ui.forecastInRange = false;
  if (!tile || state.phase !== 'player' || ui.screen !== 'battle') return;
  const unit = activeUnit(state);
  const target = unitAt(state, tile.x, tile.y);
  if (unit && target && target.side === 'enemy') {
    ui.forecastTarget = target.id;
    ui.forecastInRange = targetsNow(state, unit).some((t) => t.id === target.id);
    state.inspectId = state.mode === 'move' || state.mode === 'action' ? state.inspectId : target.id;
  }
}

function clickTile(tile) {
  if (ui.screen !== 'battle' || state.phase !== 'player') return;
  const unit = activeUnit(state);
  if (!unit) return;
  state.cursor = { ...tile };
  const clicked = unitAt(state, tile.x, tile.y);
  // Ability targeting.
  if (state.mode === 'ability') {
    if (abilityTiles(state, unit).some((t) => t.x === tile.x && t.y === tile.y)) {
      afterPlayerAction(doAbility(state, unit, tile));
    } else {
      state.mode = unit.hasMoved ? 'action' : 'move';
      toast('Ability cancelled');
    }
    return;
  }
  // Attack a foe in range; otherwise inspect it (forecast still previews).
  if (clicked && clicked.side === 'enemy') {
    if (targetsNow(state, unit).some((t) => t.id === clicked.id)) {
      afterPlayerAction(doAttack(state, unit, clicked));
    } else {
      state.inspectId = clicked.id;
      refreshForecast(tile);
      toast(`${clicked.name}: move into red range to strike`);
      audio.select();
    }
    return;
  }
  // Heal a wounded ally with the cleric, else inspect the ally.
  if (clicked && clicked.side === 'player' && clicked.id !== unit.id) {
    if (healTargetsNow(state, unit).some((t) => t.id === clicked.id)) {
      afterPlayerAction(doHeal(state, unit, clicked));
    } else {
      state.inspectId = clicked.id;
      audio.select();
    }
    return;
  }
  if (clicked && clicked.id === unit.id) {
    state.inspectId = unit.id;
    if (state.mode === 'move') state.mode = 'action';
    audio.select();
    return;
  }
  // Move to a blue tile.
  if (state.mode === 'move' && moveRange(state, unit).has(tile.x + ',' + tile.y)) {
    const events = doMove(state, unit, tile.x, tile.y);
    if (events) { playEvents(events); state.inspectId = unit.id; }
    return;
  }
  state.inspectId = unit.id;
}

function pressButton(id) {
  audio.unlock();
  if (id === 'start') { ui.screen = 'battle'; audio.turn(); toast(state.banner); return; }
  if (id === 'resume') { ui.screen = 'battle'; return; }
  if (id === 'restart' || id === 'retry') {
    startBattle(state.missionIndex, snapshotCarry(carrySnapshot));
    ui.screen = 'battle';
    return;
  }
  if (id === 'next' && state.phase === 'victory') {
    const next = nextMission(state);
    carrySnapshot = snapshotCarry(next.carry);
    state = next;
    ui.fx = []; ui.screen = 'battle';
    toast(state.mission.name);
    audio.turn();
    return;
  }
  if (id.startsWith('buy:')) {
    if (buyUpgrade(state, id.slice(4))) { audio.coin(); toast('Upgrade bought'); }
    else toast('Not enough coins (or maxed)');
    return;
  }
  if (ui.screen !== 'battle' || state.phase !== 'player') return;
  const unit = activeUnit(state);
  if (!unit) return;
  if (id === 'ability') {
    if (unit.cd > 0) { toast(`${CLASSES[unit.cls].ability.name} ready in ${unit.cd} turns`); return; }
    state.mode = state.mode === 'ability' ? (unit.hasMoved ? 'action' : 'move') : 'ability';
    state.inspectId = unit.id;
    audio.select();
  } else if (id === 'undo') {
    if (undoMove(state, unit)) audio.select();
    else toast('Nothing to undo');
  } else if (id === 'wait') {
    playEvents(doWait(state, unit));
    ui.forecastTarget = null;
    if (state.phase === 'enemy') { audio.enemyTurn(); nextEnemyAt = ui.time + 700; }
  }
}

function pressKey(action) {
  audio.unlock();
  if (action === 'mute') { ui.muted = audio.toggleMute(); return; }
  if (ui.screen === 'title') {
    if (action === 'confirm' || action === 'wait') pressButton('start');
    return;
  }
  if (action === 'pause') {
    ui.screen = ui.screen === 'pause' ? 'battle' : 'pause';
    return;
  }
  if (action === 'help') { ui.screen = 'title'; return; }
  if (ui.screen === 'pause') {
    if (action === 'restart') pressButton('restart');
    return;
  }
  if (action === 'restart') { pressButton('restart'); return; }
  if (state.phase === 'victory' && (action === 'next' || action === 'confirm')) { pressButton('next'); return; }
  if (state.phase === 'defeat' && action === 'confirm') { pressButton('retry'); return; }
  if (state.phase !== 'player') return;
  const cursor = state.cursor;
  if (action === 'cursor-left') cursor.x = Math.max(0, cursor.x - 1);
  else if (action === 'cursor-right') cursor.x = Math.min(BOARD.cols - 1, cursor.x + 1);
  else if (action === 'cursor-up') cursor.y = Math.max(0, cursor.y - 1);
  else if (action === 'cursor-down') cursor.y = Math.min(BOARD.rows - 1, cursor.y + 1);
  else if (action === 'confirm') { clickTile({ ...cursor }); return; }
  else if (action === 'ability') { pressButton('ability'); return; }
  else if (action === 'undo') { pressButton('undo'); return; }
  else if (action === 'wait') { pressButton('wait'); return; }
  else if (action === 'inspect-next') {
    const alive = living(state);
    const idx = alive.findIndex((u) => u.id === state.inspectId);
    const next = alive[(idx + 1) % alive.length];
    state.inspectId = next.id;
    state.cursor = { x: next.x, y: next.y };
    audio.select();
    return;
  } else return;
  ui.hoverTile = { ...cursor };
  refreshForecast(cursor);
}

attachInput(canvas, {
  hover(point) {
    ui.hoverButton = buttonAtPoint(state, ui, point);
    const tile = tileAtPoint(point);
    ui.hoverTile = tile;
    if (tile) refreshForecast(tile);
  },
  click(point) {
    audio.unlock();
    const btn = buttonAtPoint(state, ui, point);
    if (btn) { pressButton(btn); return; }
    const tile = tileAtPoint(point);
    if (tile) clickTile(tile);
    else if (ui.screen === 'title') pressButton('start');
  },
  key: pressKey,
});

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

if (shotName) {
  const staged = stageShot(shotName, seed);
  state = staged.state;
  carrySnapshot = snapshotCarry(state.carry);
  ui.screen = staged.screen;
  ui.hoverTile = staged.hoverTile;
  ui.forecastTarget = staged.forecastTarget;
  ui.forecastInRange = !!staged.forecastTarget;
  ui.time = 10000;
  ui.fx = staged.fx.map((ev) => ({ ...ev, born: 9750 }));
  window.__shotReady = true;
} else {
  startBattle(0, newCarry());
  ui.screen = 'title';
}
window.__game = () => ({
  ...summary(state), screen: ui.screen, mode: state.mode,
  inspect: unitById(state, state.inspectId)?.name || null,
});

function frame(now) {
  if (!shotName) ui.time = now;
  // Enemy phase: one foe at a time, with a beat to read each result.
  if (!shotName && ui.screen === 'battle' && state.phase === 'enemy' && now >= nextEnemyAt) {
    const events = runEnemyTurn(state);
    playEvents(events);
    nextEnemyAt = now + 800;
    if (state.phase === 'player') audio.turn();
  }
  // Movement animation along the walked path.
  if (moveAnim) {
    const stepMs = 95;
    const elapsed = ui.time - moveAnim.start;
    const total = (moveAnim.path.length - 1) * stepMs;
    const unit = unitById(state, moveAnim.id);
    if (!unit || elapsed >= total) { moveAnim = null; ui.unitOffset = null; }
    else {
      const pos = elapsed / stepMs;
      const i = Math.floor(pos);
      const frac = pos - i;
      const a = moveAnim.path[i];
      const b = moveAnim.path[Math.min(i + 1, moveAnim.path.length - 1)];
      ui.unitOffset = {
        id: unit.id,
        dx: (a.x + (b.x - a.x) * frac - unit.x) * BOARD.tile,
        dy: (a.y + (b.y - a.y) * frac - unit.y) * BOARD.tile,
      };
    }
  }
  if (!shotName) ui.fx = ui.fx.filter((fx) => ui.time - fx.born < 1600);
  for (const id of Object.keys(ui.flash)) {
    ui.flash[id] = Math.max(0, ui.flash[id] - 0.03);
    if (ui.flash[id] <= 0) delete ui.flash[id];
  }
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1410';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.w * scale) / 2, (canvas.height - VIEW.h * scale) / 2);
  drawGame(ctx, state, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
