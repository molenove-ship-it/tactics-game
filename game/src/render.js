// All painting: the battlefield (terrain with trees/river/hills/ruins,
// range overlays that never hide the board, distinct unit silhouettes with
// weapons, HP bars and status pips), the turn-order strip, the command
// panel (unit card, damage forecast, abilities, battle log), and the
// title / victory / defeat / pause overlays over the live board.
import { BOARD, CLASSES, CONTROLS, ORDER_STRIP, PANEL, TERRAIN, UPGRADES, VIEW } from './config.js';
import { attackTiles, key, living, moveRange, rangeOf, terrainChar } from './board.js';
import { abilityTiles, forecast } from './combat.js';
import { activeUnit, unitById } from './state.js';
import { tileHash } from './random.js';

const INK = '#f3ead2';
const GOLD = '#e8b64c';
const tilePx = (x, y) => ({ px: BOARD.x + x * BOARD.tile, py: BOARD.y + y * BOARD.tile });
export const centre = (x, y) => ({ cx: BOARD.x + (x + 0.5) * BOARD.tile, cy: BOARD.y + (y + 0.5) * BOARD.tile });

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = 'rgba(18,24,32,0.92)') {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size = 14, colour = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}
function bar(ctx, x, y, w, h, frac, colour) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fillStyle = colour; ctx.fill();
  }
}

// Buttons the input layer hit-tests; computed from state so render and
// input always agree. Ids: ability, wait, undo, heal-mode, next, retry,
// buy:<id>, start, resume, restart, mute.
export function layoutButtons(state, ui) {
  const btns = [];
  const px = PANEL.x + 14, pw = PANEL.w - 28;
  if (ui.screen === 'title') {
    btns.push({ id: 'start', x: 86, y: 404, w: 370, h: 44, label: '▶  BEGIN THE CAMPAIGN' });
  }
  if (state.phase === 'victory') {
    UPGRADES.forEach((up, i) => {
      btns.push({ id: 'buy:' + up.id, x: px + (i % 2) * (pw / 2 + 4), y: 300 + Math.floor(i / 2) * 62, w: pw / 2 - 4, h: 54, label: up.name });
    });
    btns.push({ id: 'next', x: px, y: 434, w: pw, h: 46, label: state.missionIndex >= 2 ? '▶  REMATCH THE FINALE (harder)' : '▶  MARCH TO THE NEXT MISSION' });
  } else if (state.phase === 'defeat') {
    btns.push({ id: 'retry', x: px, y: 330, w: pw, h: 46, label: '↻  RETRY THIS MISSION' });
  } else if (ui.screen === 'battle' && state.phase === 'player') {
    const unit = activeUnit(state);
    const bw = (pw - 16) / 3;
    btns.push({ id: 'ability', x: px, y: 392, w: bw, h: 48, label: '✦ Ability' });
    btns.push({ id: 'undo', x: px + bw + 8, y: 392, w: bw, h: 48, label: '↩ Undo move' });
    btns.push({ id: 'wait', x: px + (bw + 8) * 2, y: 392, w: bw, h: 48, label: '⏭ Wait / End' });
  }
  if (ui.screen === 'pause') {
    btns.push({ id: 'resume', x: 514, y: 330, w: 252, h: 44, label: '▶  RESUME' });
    btns.push({ id: 'restart', x: 514, y: 386, w: 252, h: 44, label: '↻  RESTART MISSION' });
  }
  return btns;
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < BOARD.rows; y += 1) {
    for (let x = 0; x < BOARD.cols; x += 1) {
      const { px, py } = tilePx(x, y);
      const t = BOARD.tile;
      const ch = terrainChar(state, x, y);
      const h1 = tileHash(x, y, state.missionIndex);
      // Meadow base with a soft checker and scattered grass strokes.
      const base = (x + y) % 2 === 0 ? '#5d7d3c' : '#54743a';
      ctx.fillStyle = ch === '~' ? '#2e6b8a' : ch === '=' || ch === 'B' ? '#9a8256' : base;
      ctx.fillRect(px, py, t, t);
      if (ch !== '~') {
        ctx.strokeStyle = 'rgba(30,50,20,0.35)'; ctx.lineWidth = 1;
        for (let i = 0; i < 3; i += 1) {
          const gx = px + 6 + tileHash(x, y, i + 3) * (t - 12);
          const gy = py + 8 + tileHash(x, y, i + 9) * (t - 14);
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 5); ctx.stroke();
        }
      }
      if (ch === 'F') { // pinewood: three layered pines
        for (const [ox, oy, s] of [[13, 30, 1], [30, 34, 0.8], [22, 22, 0.65]]) {
          ctx.fillStyle = '#4a3520'; ctx.fillRect(px + ox - 2, py + oy, 4, 7);
          ctx.fillStyle = '#224d2a';
          for (let i = 0; i < 3; i += 1) {
            const w = (16 - i * 4) * s, yy = py + oy - i * 8 * s;
            ctx.beginPath();
            ctx.moveTo(px + ox - w / 2, yy); ctx.lineTo(px + ox + w / 2, yy);
            ctx.lineTo(px + ox, yy - 13 * s); ctx.closePath(); ctx.fill();
          }
          ctx.fillStyle = 'rgba(120,190,110,0.5)';
          ctx.beginPath(); ctx.arc(px + ox - 3, py + oy - 16 * s, 2.5, 0, 7); ctx.fill();
        }
      } else if (ch === '~') { // river with drifting wave strokes
        ctx.strokeStyle = 'rgba(190,230,250,0.55)'; ctx.lineWidth = 2;
        for (let i = 0; i < 2; i += 1) {
          const wy = py + 13 + i * 18 + Math.sin(time / 700 + x + i * 2) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 5, wy);
          ctx.quadraticCurveTo(px + t / 2, wy - 5, px + t - 5, wy);
          ctx.stroke();
        }
      } else if (ch === 'H') { // high ground: contour mound + peak mark
        ctx.fillStyle = '#8a7a4a';
        ctx.beginPath(); ctx.ellipse(px + t / 2, py + t - 8, t / 2 - 3, 13, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#a08c58';
        ctx.beginPath(); ctx.ellipse(px + t / 2, py + t - 12, t / 3, 10, 0, Math.PI, 0); ctx.fill();
        text(ctx, '▲', px + t / 2, py + 13, 13, '#e8d9a8', 'center', '700');
      } else if (ch === '#') { // ruined wall blocks
        ctx.fillStyle = '#6e6a72';
        ctx.fillRect(px + 3, py + 12, t - 6, t - 15);
        ctx.fillStyle = '#837f8c';
        ctx.fillRect(px + 3, py + 8, 15, 10); ctx.fillRect(px + 24, py + 5, 17, 13);
        ctx.strokeStyle = 'rgba(30,28,36,0.6)'; ctx.lineWidth = 1;
        ctx.strokeRect(px + 3.5, py + 12.5, t - 7, t - 16);
        ctx.beginPath(); ctx.moveTo(px + 3, py + 26); ctx.lineTo(px + t - 3, py + 26); ctx.stroke();
      } else if (ch === 'B') { // bridge planks over the river
        ctx.fillStyle = '#2e6b8a'; ctx.fillRect(px, py, t, 7); ctx.fillRect(px, py + t - 7, t, 7);
        ctx.fillStyle = '#8a6b42';
        for (let i = 0; i < 4; i += 1) ctx.fillRect(px + 3 + i * 11, py + 6, 8, t - 12);
        ctx.strokeStyle = '#5e4626'; ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 6, t - 4, t - 12);
      } else if (ch === '=') { // old road stones
        ctx.fillStyle = 'rgba(230,215,180,0.5)';
        for (let i = 0; i < 4; i += 1) {
          ctx.beginPath();
          ctx.ellipse(px + 8 + tileHash(x, y, i + 20) * 30, py + 8 + tileHash(x, y, i + 30) * 30, 4, 2.6, h1, 0, 7);
          ctx.fill();
        }
      } else if (ch === 'S') { // sigil shrine: glowing rune stone
        ctx.fillStyle = '#7a7468';
        ctx.beginPath(); ctx.ellipse(px + t / 2, py + t - 9, 15, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#9a9284'; ctx.fillRect(px + t / 2 - 6, py + 10, 12, 24);
        const glow = 0.6 + Math.sin(time / 500 + x) * 0.3;
        ctx.fillStyle = `rgba(120,240,220,${glow})`;
        ctx.beginPath(); ctx.arc(px + t / 2, py + 19, 4.5, 0, 7); ctx.fill();
        text(ctx, '✦', px + t / 2, py + 19, 12, '#083830', 'center', '700');
      } else if (ch === 'T') { // watch fort
        ctx.fillStyle = '#77685a'; ctx.fillRect(px + 6, py + 14, t - 12, t - 17);
        ctx.fillStyle = '#8d7c6a';
        for (let i = 0; i < 3; i += 1) ctx.fillRect(px + 6 + i * 12, py + 7, 8, 9);
        ctx.fillStyle = '#3d2c1c'; ctx.fillRect(px + t / 2 - 5, py + 26, 10, 15);
        ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.moveTo(px + t / 2, py + 2); ctx.lineTo(px + t / 2 + 11, py + 6);
        ctx.lineTo(px + t / 2, py + 10); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(20,34,18,0.45)'; ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
    }
  }
  // Board frame.
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
  ctx.strokeRect(BOARD.x - 2, BOARD.y - 2, BOARD.cols * BOARD.tile + 4, BOARD.rows * BOARD.tile + 4);
}

function drawOverlays(ctx, state, ui, time) {
  const unit = activeUnit(state);
  const inspect = unitById(state, state.inspectId) || unit;
  const showFor = ui.screen === 'battle' || ui.screen === 'title' ? inspect : null;
  if (showFor && showFor.hp > 0) {
    const isActive = unit && showFor.id === unit.id;
    // Move range (blue) — only before the active unit has moved.
    if (isActive && state.mode === 'move' && state.phase === 'player') {
      for (const node of moveRange(state, showFor).values()) {
        if (node.x === showFor.x && node.y === showFor.y) continue;
        const { px, py } = tilePx(node.x, node.y);
        ctx.fillStyle = 'rgba(70,150,255,0.34)';
        ctx.fillRect(px + 1, py + 1, BOARD.tile - 2, BOARD.tile - 2);
        ctx.strokeStyle = 'rgba(160,210,255,0.8)'; ctx.lineWidth = 1;
        ctx.strokeRect(px + 1.5, py + 1.5, BOARD.tile - 3, BOARD.tile - 3);
      }
    }
    // Attack range (red diamonds) from where the unit stands.
    const inAbility = isActive && state.mode === 'ability';
    const tiles = inAbility ? abilityTiles(state, showFor) : attackTiles(state, showFor);
    for (const t of tiles) {
      const { cx, cy } = centre(t.x, t.y);
      ctx.fillStyle = inAbility ? 'rgba(190,90,255,0.30)' : 'rgba(255,70,55,0.26)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 15); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx, cy + 15); ctx.lineTo(cx - 15, cy);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = inAbility ? 'rgba(225,170,255,0.9)' : 'rgba(255,140,120,0.9)';
      ctx.lineWidth = 1.2; ctx.stroke();
    }
    // Path preview to the hovered move tile.
    if (isActive && state.mode === 'move' && ui.hoverTile) {
      const node = moveRange(state, showFor).get(key(ui.hoverTile.x, ui.hoverTile.y));
      if (node && node.path.length) {
        ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.5; ctx.setLineDash([2, 6]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        const s = centre(showFor.x, showFor.y); ctx.moveTo(s.cx, s.cy);
        for (const step of node.path) { const c = centre(step.x, step.y); ctx.lineTo(c.cx, c.cy); }
        ctx.stroke(); ctx.setLineDash([]);
        const end = centre(ui.hoverTile.x, ui.hoverTile.y);
        text(ctx, String(node.cost), end.cx + 14, end.cy - 14, 13, '#ffe9a8', 'center', '800');
      }
    }
    // Active unit pulsing ring + inspected brackets.
    if (unit && unit.hp > 0) {
      const { cx, cy } = centre(unit.x, unit.y);
      const pulse = 19 + Math.sin(time / 260) * 2.5;
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy + 2, pulse, 0, 7); ctx.stroke();
    }
  }
  // Cursor brackets.
  if (ui.screen === 'battle' && state.phase === 'player') {
    const { px, py } = tilePx(state.cursor.x, state.cursor.y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    const L = 11;
    for (const [cx, cy, dx, dy] of [[px + 2, py + 2, 1, 1], [px + BOARD.tile - 2, py + 2, -1, 1],
      [px + 2, py + BOARD.tile - 2, 1, -1], [px + BOARD.tile - 2, py + BOARD.tile - 2, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }
}

// One unit: shadow, side ring, cloak body, head/helm, a weapon silhouette
// per class (sword, bow, staff, mace, lance+horse, tower shield, horns for
// bosses), class glyph badge, HP bar with numbers, status pips.
function drawUnit(ctx, state, unit, time, ui) {
  const { cx, cy } = centre(unit.x, unit.y);
  const cls = CLASSES[unit.cls];
  const dead = unit.hp <= 0;
  const bob = dead ? 0 : Math.sin(time / 480 + unit.id * 1.7) * 1.2;
  const y = cy + bob;
  const scale = unit.boss ? 1.18 : 1;
  ctx.save();
  const off = ui && ui.unitOffset && ui.unitOffset.id === unit.id ? ui.unitOffset : { dx: 0, dy: 0 };
  ctx.translate(cx + off.dx, y + off.dy);
  ctx.scale(scale, scale);
  if (dead) ctx.globalAlpha = 0.45;
  // Shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 17, 15, 5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#39d0c4' : '#ff5347';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 16, 16, 6, 0, 0, 7); ctx.stroke();
  const isRider = unit.cls === 'rider' || unit.cls === 'wolfrider';
  if (isRider) { // horse / wolf body under the rider
    ctx.fillStyle = unit.cls === 'rider' ? '#7a5a3a' : '#5a5a66';
    ctx.beginPath(); ctx.ellipse(0, 9, 17, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(15, 3, 6, 4.5, -0.5, 0, 7); ctx.fill(); // head
    ctx.fillRect(-14, 13, 4, 8); ctx.fillRect(9, 13, 4, 8); // legs
    if (unit.cls === 'wolfrider') { // wolf ears + tail
      ctx.beginPath(); ctx.moveTo(12, -1); ctx.lineTo(14, -7); ctx.lineTo(17, -1); ctx.fill();
      ctx.strokeStyle = '#5a5a66'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, 7); ctx.quadraticCurveTo(-23, 2, -21, -4); ctx.stroke();
    }
  }
  // Cloak body.
  const bodyTop = isRider ? -8 : -4;
  ctx.fillStyle = cls.cloak;
  ctx.beginPath();
  ctx.moveTo(-10, 16); ctx.quadraticCurveTo(-11, bodyTop, 0, bodyTop - 2);
  ctx.quadraticCurveTo(11, bodyTop, 10, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cls.colour;
  ctx.beginPath();
  ctx.moveTo(-7, 16); ctx.quadraticCurveTo(-7, bodyTop + 3, 0, bodyTop + 1);
  ctx.quadraticCurveTo(7, bodyTop + 3, 7, 16); ctx.closePath(); ctx.fill();
  // Belt + chest sigil.
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-7, 9, 14, 3);
  text(ctx, '✦', 0, 4, 10, 'rgba(255,240,200,0.9)', 'center', '700');
  // Head, hair/hood/helm per class.
  const hy = bodyTop - 8;
  ctx.fillStyle = unit.side === 'player' ? '#eec39a' : '#d9a37e';
  ctx.beginPath(); ctx.arc(0, hy, 6.5, 0, 7); ctx.fill();
  if (unit.cls === 'mage' || unit.cls === 'hexer' || unit.cls === 'cleric' || unit.cls === 'acolyte') {
    ctx.fillStyle = cls.cloak; // pointed hood
    ctx.beginPath(); ctx.moveTo(-7, hy + 2); ctx.quadraticCurveTo(0, hy - 15, 8, hy - 9);
    ctx.quadraticCurveTo(4, hy - 4, 7, hy + 3); ctx.closePath(); ctx.fill();
  } else if (unit.boss) { // horned crown
    ctx.fillStyle = '#2b2b33';
    ctx.beginPath(); ctx.moveTo(-7, hy - 3); ctx.quadraticCurveTo(-14, hy - 12, -10, hy - 15);
    ctx.quadraticCurveTo(-6, hy - 9, -4, hy - 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(7, hy - 3); ctx.quadraticCurveTo(14, hy - 12, 10, hy - 15);
    ctx.quadraticCurveTo(6, hy - 9, 4, hy - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(-6, hy - 8, 12, 4);
  } else { // steel helm with crest
    ctx.fillStyle = '#aeb8c4';
    ctx.beginPath(); ctx.arc(0, hy - 1, 7, Math.PI, 0); ctx.fill();
    ctx.fillRect(-7, hy - 2, 14, 3);
    ctx.fillStyle = cls.colour; ctx.fillRect(-1.5, hy - 12, 3, 6);
  }
  // Eyes.
  ctx.fillStyle = '#201812';
  ctx.fillRect(-3.4, hy - 0.5, 1.8, 1.8); ctx.fillRect(1.8, hy - 0.5, 1.8, 1.8);
  // Weapon silhouette, held to the right.
  ctx.lineCap = 'round';
  if (unit.cls === 'blade' || unit.cls === 'raider' || unit.cls === 'captain' || unit.cls === 'warlord') {
    ctx.strokeStyle = '#dfe7ef'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(19, -11); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(12, 7); ctx.stroke();
  } else if (unit.cls === 'bow' || unit.cls === 'crossbow') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(11, -2, 12, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    const bx = 11 + Math.cos(1.25) * 12, by = Math.sin(1.25) * 12;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = '#dfe7ef'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(20, -2); ctx.stroke();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.strokeStyle = '#5e4020'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 14); ctx.lineTo(14, -14); ctx.stroke();
    const glow = 0.65 + Math.sin(time / 300 + unit.id) * 0.3;
    ctx.fillStyle = unit.cls === 'mage' ? `rgba(255,150,50,${glow})` : `rgba(200,110,255,${glow})`;
    ctx.beginPath(); ctx.arc(14.5, -16, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(14.5, -16, 2, 0, 7); ctx.fill();
  } else if (unit.cls === 'cleric' || unit.cls === 'acolyte') {
    ctx.strokeStyle = '#8a7a4e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 13); ctx.lineTo(13, -10); ctx.stroke();
    ctx.fillStyle = unit.cls === 'cleric' ? '#ffe9a8' : '#c39bd3';
    ctx.beginPath(); ctx.arc(13.5, -13, 4.5, 0, 7); ctx.fill();
    text(ctx, '+', 13.5, -13, 11, '#4a3a10', 'center', '800');
  } else if (isRider) { // lance couched forward
    ctx.strokeStyle = '#c8b088'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(24, -10); ctx.stroke();
    ctx.fillStyle = '#dfe7ef';
    ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(29, -11); ctx.lineTo(24, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cls.colour;
    ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(14, -8); ctx.lineTo(7, -1); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'warden' || unit.cls === 'brute') { // tower shield / maul
    if (unit.cls === 'warden') {
      ctx.fillStyle = '#7d8aa0'; rr(ctx, 6, -8, 13, 24, 4); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; rr(ctx, 6, -8, 13, 24, 4); ctx.stroke();
      text(ctx, '✦', 12.5, 4, 13, GOLD, 'center', '700');
    } else {
      ctx.strokeStyle = '#5e4020'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(17, -8); ctx.stroke();
      ctx.fillStyle = '#6e6a72'; rr(ctx, 12, -17, 12, 11, 2); ctx.fill();
    }
  }
  // Leader banner.
  if (unit.leader) {
    ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-11, 14); ctx.lineTo(-11, -18); ctx.stroke();
    ctx.fillStyle = '#2e8f86';
    ctx.beginPath(); ctx.moveTo(-11, -18); ctx.lineTo(1, -14.5); ctx.lineTo(-11, -11); ctx.closePath(); ctx.fill();
    text(ctx, '✦', -7.5, -14.5, 8, '#ffe9a8', 'center', '700');
  }
  ctx.restore();
  // Class glyph badge (top-left of tile) + status pips.
  const { px, py } = tilePx(unit.x, unit.y);
  ctx.fillStyle = unit.side === 'player' ? '#14524c' : '#6e1a12';
  rr(ctx, px + 2, py + 2, 15, 15, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1; rr(ctx, px + 2, py + 2, 15, 15, 4); ctx.stroke();
  text(ctx, cls.glyph, px + 9.5, py + 10, 11, '#ffffff', 'center', '800');
  let pipX = px + BOARD.tile - 8;
  const pip = (glyph, colour) => {
    ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(pipX, py + 9, 7, 0, 7); ctx.fill();
    text(ctx, glyph, pipX, py + 9.5, 9, '#ffffff', 'center', '800');
    pipX -= 16;
  };
  if (!dead && unit.status.burn > 0) pip('B', '#e07b2a');
  if (!dead && unit.status.shield > 0) pip('S', '#4a7fd4');
  if (!dead && unit.cd > 0) pip(String(unit.cd), '#6c3483');
  if (dead) text(ctx, '✕', cx, cy, 26, 'rgba(255,90,80,0.9)', 'center', '800');
  // HP bar + number under the unit.
  if (!dead) {
    const frac = unit.hp / unit.maxHp;
    bar(ctx, px + 3, py + BOARD.tile - 10, BOARD.tile - 6, 7, frac,
      frac > 0.5 ? '#58c96b' : frac > 0.25 ? '#e8b64c' : '#e74c3c');
    text(ctx, `${unit.hp}`, px + BOARD.tile / 2, py + BOARD.tile - 6, 10, '#ffffff', 'center', '800');
  }
  if (ui && ui.flash && ui.flash[unit.id] > 0) {
    ctx.fillStyle = `rgba(255,80,60,${Math.min(0.45, ui.flash[unit.id])})`;
    ctx.fillRect(px, py, BOARD.tile, BOARD.tile);
  }
}

function drawOrderStrip(ctx, state) {
  const { x, y, w, h } = ORDER_STRIP;
  panel(ctx, x, y, w, h, 'rgba(14,20,28,0.94)');
  text(ctx, `TURN ORDER`, x + 10, y + h / 2 - 8, 11.5, GOLD, 'left', '800');
  text(ctx, `Round ${state.round}`, x + 10, y + h / 2 + 10, 12, INK, 'left', '600');
  const ids = state.order;
  const startX = x + 92;
  const chipW = (w - 102) / Math.max(1, ids.length);
  ids.forEach((id, i) => {
    const unit = unitById(state, id);
    if (!unit) return;
    const cx0 = startX + i * chipW;
    const active = i === state.turnIdx && unit.hp > 0;
    const acted = i < state.turnIdx;
    rr(ctx, cx0 + 2, y + 5, chipW - 4, h - 10, 7);
    ctx.fillStyle = active ? 'rgba(232,182,76,0.32)' : unit.side === 'player' ? 'rgba(46,143,134,0.30)' : 'rgba(192,57,43,0.30)';
    ctx.fill();
    ctx.strokeStyle = active ? GOLD : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 2.4 : 1; ctx.stroke();
    if (unit.hp <= 0 || acted) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, cx0 + 2, y + 5, chipW - 4, h - 10, 7); ctx.fill(); }
    const cls = CLASSES[unit.cls];
    ctx.fillStyle = cls.colour;
    ctx.beginPath(); ctx.arc(cx0 + 13, y + h / 2, 9, 0, 7); ctx.fill();
    text(ctx, cls.glyph, cx0 + 13, y + h / 2 + 0.5, 11, '#fff', 'center', '800');
    const short = unit.name.split(' ').pop();
    text(ctx, short, cx0 + 25, y + 15, 11.5, active ? '#ffe9a8' : INK, 'left', active ? '800' : '600');
    if (unit.hp > 0) {
      bar(ctx, cx0 + 25, y + 25, chipW - 32, 6, unit.hp / unit.maxHp,
        unit.hp / unit.maxHp > 0.35 ? '#58c96b' : '#e74c3c');
      if (chipW > 105) {
        text(ctx, `SPD ${unit.spd}`, cx0 + chipW - 6, y + 15, 9.5, 'rgba(243,234,210,0.75)', 'right', '600');
      }
    } else {
      text(ctx, 'fallen', cx0 + 25, y + 29, 10, '#ff8a7a', 'left', '600');
    }
    if (acted && unit.hp > 0) text(ctx, '✓', cx0 + chipW - 9, y + 29, 12, '#9fe8b0', 'center', '800');
    if (active) text(ctx, '▼', cx0 + chipW / 2, y + 1, 11, GOLD, 'center', '800');
  });
}

function drawTopBar(ctx, state, ui) {
  ctx.fillStyle = 'rgba(10,16,22,0.96)';
  ctx.fillRect(0, 0, VIEW.w, 44);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 44, VIEW.w, 2);
  text(ctx, '✦ VALE OF NINE SIGILS', 16, 23, 21, '#ffe9a8', 'left', '800');
  text(ctx, state.mission.name, 330, 23, 15, INK, 'left', '700');
  const foes = living(state, 'enemy').length;
  const squad = living(state, 'player').length;
  text(ctx, `Objective: ${state.mission.objective} · Squad ${squad} vs Foes ${foes}`,
    330, 38, 11.5, 'rgba(243,234,210,0.8)', 'left', '600');
  text(ctx, `● ${state.coins} coins`, 1010, 23, 16, GOLD, 'right', '800');
  text(ctx, `Score ${state.score}`, 1150, 23, 15, INK, 'right', '700');
  text(ctx, ui.muted ? '♪✕ M' : '♪ M', 1264, 23, 14, INK, 'right', '600');
}

function drawUnitCard(ctx, state, unit, x, y, w) {
  const cls = CLASSES[unit.cls];
  panel(ctx, x, y, w, 118, unit.side === 'player' ? 'rgba(16,44,44,0.95)' : 'rgba(52,20,18,0.95)');
  ctx.fillStyle = cls.colour;
  ctx.beginPath(); ctx.arc(x + 30, y + 32, 21, 0, 7); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, cls.glyph, x + 30, y + 33, 24, '#fff', 'center', '800');
  text(ctx, unit.name + (unit.leader ? '  ★ leader' : unit.boss ? '  ☠ BOSS' : ''),
    x + 60, y + 20, 19, '#ffe9a8', 'left', '800');
  text(ctx, `${cls.label} · Lv ${unit.level} · ${unit.side === 'player' ? 'Your squad' : 'Enemy force'}`,
    x + 60, y + 41, 13, 'rgba(243,234,210,0.85)', 'left', '600');
  bar(ctx, x + 60, y + 52, w - 76, 13, unit.hp / unit.maxHp,
    unit.hp / unit.maxHp > 0.5 ? '#58c96b' : unit.hp / unit.maxHp > 0.25 ? '#e8b64c' : '#e74c3c');
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 60 + (w - 76) / 2, y + 59, 12, '#fff', 'center', '800');
  const [lo, hi] = rangeOf(state, unit);
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def], ['SPD', unit.spd],
    ['MOVE', unit.move], ['RANGE', lo === hi ? lo : `${lo}-${hi}`], ['KILLS', unit.kills],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 14 + i * ((w - 28) / 6);
    text(ctx, label, sx + 34, y + 82, 10.5, 'rgba(243,234,210,0.7)', 'center', '700');
    text(ctx, String(value), sx + 34, y + 99, 17, INK, 'center', '800');
  });
  const t = TERRAIN[terrainChar(state, unit.x, unit.y)];
  const status = [
    unit.status.burn > 0 ? `BURN ${unit.status.burn}` : '',
    unit.status.shield > 0 ? 'AEGIS SHIELD' : '',
    unit.cd > 0 ? `ability in ${unit.cd}` : 'ability ready ✦',
  ].filter(Boolean).join(' · ');
  text(ctx, `Standing on ${t.name}${t.def ? ` (+${t.def} DEF)` : ''}${t.avoid ? ` (-${t.avoid}% to be hit)` : ''} · ${status}`,
    x + w / 2, y + 112, 11.5, 'rgba(243,234,210,0.8)', 'center', '600');
}

function drawForecast(ctx, state, ui, x, y, w) {
  const unit = activeUnit(state);
  const target = ui.forecastTarget ? unitById(state, ui.forecastTarget) : null;
  panel(ctx, x, y, w, 92, 'rgba(44,26,14,0.96)');
  if (!unit || !target || target.hp <= 0 || target.side === unit.side) {
    text(ctx, '⚔ DAMAGE FORECAST', x + 14, y + 18, 14, GOLD, 'left', '800');
    const hint = state.phase === 'enemy'
      ? 'Enemy is acting — watch its move and attack resolve.'
      : state.mode === 'ability'
        ? `Aim ${CLASSES[unit.cls].ability.name}: click a purple tile.`
        : state.mode === 'action'
          ? 'Moved! Click a red enemy to attack, ✦ ability, or Wait.'
          : 'Blue = move range · red = attack range. Hover a foe to preview damage.';
    text(ctx, hint, x + 14, y + 44, 13.5, INK, 'left', '600');
    text(ctx, 'Forest +2 DEF/-20% hit · Hill +1 range/+2 DMG · Shrine heals · Rider charge +3',
      x + 14, y + 68, 12, 'rgba(243,234,210,0.75)', 'left', '600');
    return;
  }
  const fc = forecast(state, unit, target);
  text(ctx, `⚔ FORECAST — ${unit.name} → ${target.name}`, x + 14, y + 17, 14.5, GOLD, 'left', '800');
  text(ctx, `${fc.dmg} DMG`, x + 14, y + 45, 24, '#ff9d7a', 'left', '800');
  text(ctx, `${fc.hit}% hit · ${fc.crit}% crit${fc.kills ? ' · ☠ KILLS' : ''}`,
    x + 128, y + 45, 15, INK, 'left', '700');
  text(ctx, fc.counter
    ? `Counter: ${fc.counter.dmg} DMG at ${fc.counter.hit}%${fc.counter.kills ? ' — ☠ would kill you!' : ''}`
    : 'No counterattack (out of their range)',
  x + 14, y + 69, 13.5, fc.counter && fc.counter.kills ? '#ff8a7a' : 'rgba(243,234,210,0.9)', 'left', '600');
  if (fc.notes.length) {
    text(ctx, fc.notes.join(' · '), x + w - 14, y + 17, 11.5, 'rgba(243,234,210,0.8)', 'right', '600');
  }
  text(ctx, ui.forecastInRange ? 'Click the enemy to strike!' : 'Move into the red range to strike',
    x + w - 14, y + 69, 12, GOLD, 'right', '700');
}

function drawButtons(ctx, state, ui) {
  const unit = activeUnit(state);
  for (const b of layoutButtons(state, ui)) {
    const disabled =
      (b.id === 'ability' && (!unit || unit.cd > 0)) ||
      (b.id === 'undo' && !state.movedFrom) ||
      (b.id.startsWith('buy:') && (() => {
        const up = UPGRADES.find((u) => 'buy:' + u.id === b.id);
        return state.coins < up.cost || (state.carry.upgrades[up.id] || 0) >= up.max;
      })());
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = disabled ? 'rgba(60,64,72,0.9)' : ui.hoverButton === b.id ? '#8a6420' : '#5e4626';
    ctx.fill();
    ctx.strokeStyle = disabled ? 'rgba(255,255,255,0.2)' : GOLD; ctx.lineWidth = 1.6; ctx.stroke();
    if (b.id.startsWith('buy:')) {
      const up = UPGRADES.find((u) => 'buy:' + u.id === b.id);
      const owned = state.carry.upgrades[up.id] || 0;
      text(ctx, `${up.name}  ●${up.cost}${owned ? `  (Lv ${owned})` : ''}`, b.x + b.w / 2, b.y + 16, 14, disabled ? '#9aa0aa' : '#ffe9a8', 'center', '800');
      text(ctx, up.desc, b.x + b.w / 2, b.y + 36, 11.5, disabled ? '#8a909a' : INK, 'center', '600');
    } else if (b.id === 'ability' && unit) {
      const ab = CLASSES[unit.cls].ability;
      text(ctx, `✦ ${ab.name}`, b.x + b.w / 2, b.y + 16, 14.5, disabled ? '#9aa0aa' : '#ffe9a8', 'center', '800');
      text(ctx, unit.cd > 0 ? `ready in ${unit.cd} turns` : ab.desc, b.x + b.w / 2, b.y + 35, 11, disabled ? '#8a909a' : INK, 'center', '600');
    } else {
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.h > 44 ? 16 : 14.5,
        disabled ? '#9aa0aa' : '#ffe9a8', 'center', '800');
    }
  }
}

function drawLog(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(12,18,24,0.94)');
  text(ctx, '✎ BATTLE LOG', x + 14, y + 16, 13.5, GOLD, 'left', '800');
  const colours = {
    hit: '#ffd9b0', crit: '#ffb347', miss: '#9fd8e8', death: '#ff8a7a', heal: '#9fe8b0',
    coin: GOLD, ability: '#e0b0ff', move: 'rgba(243,234,210,0.75)', info: 'rgba(243,234,210,0.85)',
    counter: '#f0b8a0', burn: '#ff9d5c', objective: '#ffe9a8', round: GOLD, victory: '#9fe8b0',
  };
  const lines = state.log.slice(-6);
  lines.forEach((entry, i) => {
    text(ctx, entry.text, x + 14, y + 36 + i * 18, 12.5, colours[entry.kind] || INK, 'left', '600');
  });
}

function drawPanel(ctx, state, ui) {
  const x = PANEL.x, y = PANEL.y, w = PANEL.w;
  panel(ctx, x, y, w, PANEL.h, 'rgba(16,22,30,0.88)');
  const inspect = unitById(state, state.inspectId) || activeUnit(state);
  if (state.phase === 'victory') {
    text(ctx, '★ VICTORY ★', x + w / 2, y + 34, 34, GOLD, 'center', '800');
    text(ctx, state.bannerSub, x + w / 2, y + 64, 14.5, INK, 'center', '600');
    const squad = living(state, 'player');
    const stats = [
      ['Rounds', state.round], ['Foes defeated', state.kills],
      ['Damage dealt', state.damageDealt], ['Squad standing', `${squad.length}/6`],
      ['Coins', `● ${state.coins}`], ['Score', state.score],
    ];
    stats.forEach(([label, value], i) => {
      const sx = x + 24 + (i % 3) * ((w - 48) / 3);
      const sy = y + 96 + Math.floor(i / 3) * 44;
      text(ctx, label, sx + 70, sy, 11.5, 'rgba(243,234,210,0.7)', 'center', '700');
      text(ctx, String(value), sx + 70, sy + 20, 20, '#ffe9a8', 'center', '800');
    });
    text(ctx, 'Spend coins before the next mission:', x + 14, y + 182, 14, GOLD, 'left', '800');
    drawButtons(ctx, state, ui);
    drawLog(ctx, state, x + 14, y + 392, w - 28, 146);
    return;
  }
  if (state.phase === 'defeat') {
    text(ctx, '☠ DEFEAT', x + w / 2, y + 40, 34, '#ff8a7a', 'center', '800');
    text(ctx, state.bannerSub, x + w / 2, y + 72, 14, INK, 'center', '600');
    text(ctx, `Survived ${state.round} rounds · defeated ${state.kills} foes · score ${state.score}`,
      x + w / 2, y + 104, 14.5, INK, 'center', '700');
    text(ctx, 'Tip: hold pinewood and high ground, shield with Bruna,', x + w / 2, y + 140, 13.5, 'rgba(243,234,210,0.85)', 'center', '600');
    text(ctx, 'focus fire on one foe, and keep Ansel behind the line.', x + w / 2, y + 160, 13.5, 'rgba(243,234,210,0.85)', 'center', '600');
    drawButtons(ctx, state, ui);
    drawLog(ctx, state, x + 14, y + 392, w - 28, 146);
    return;
  }
  // Phase banner.
  const enemyTurn = state.phase === 'enemy';
  rr(ctx, x + 14, y + 12, w - 28, 44, 9);
  ctx.fillStyle = enemyTurn ? 'rgba(122,26,18,0.95)' : 'rgba(18,82,76,0.95)';
  ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, enemyTurn ? `⚔ ENEMY TURN — ${activeUnit(state)?.name || ''}` : `✦ ${state.banner}`,
    x + w / 2, y + 28, 19, '#ffe9a8', 'center', '800');
  text(ctx, state.bannerSub, x + w / 2, y + 47, 11.5, 'rgba(243,234,210,0.9)', 'center', '600');
  if (inspect) drawUnitCard(ctx, state, inspect, x + 14, y + 64, w - 28);
  drawForecast(ctx, state, ui, x + 14, y + 190, w - 28);
  drawButtons(ctx, state, ui);
  if (ui.screen === 'title' || state.phase === 'enemy') {
    // No command buttons right now: show who acts next and the army totals.
    panel(ctx, x + 14, y + 292, w - 28, 48, 'rgba(20,30,38,0.95)');
    const upcoming = [];
    for (let i = 1; i <= state.order.length && upcoming.length < 3; i += 1) {
      const u = unitById(state, state.order[(state.turnIdx + i) % state.order.length]);
      if (u && u.hp > 0) upcoming.push(u.name.split(' ').pop());
    }
    const squadHp = living(state, 'player').reduce((s, u) => s + u.hp, 0);
    const foeHp = living(state, 'enemy').reduce((s, u) => s + u.hp, 0);
    text(ctx, `Next to act: ${upcoming.join(' → ')}`, x + 28, y + 308, 13.5, '#ffe9a8', 'left', '700');
    text(ctx, `Squad HP ${squadHp} · Enemy HP ${foeHp} · Foes defeated ${state.kills}`,
      x + 28, y + 328, 12.5, INK, 'left', '600');
  }
  // Terrain legend, two rows of three.
  text(ctx, 'TERRAIN', x + 14, y + 356, 12, GOLD, 'left', '800');
  const legend = [['F', 'Pine +2DEF -20%hit'], ['H', 'Hill +1 range +2DMG'], ['S', 'Shrine heals 6'],
    ['T', 'Fort +3DEF heals 4'], ['~', 'River impassable'], ['#', 'Wall impassable']];
  legend.forEach(([glyph, label], i) => {
    const lx = x + 84 + (i % 3) * 140;
    const ly = y + 356 + Math.floor(i / 3) * 18;
    text(ctx, glyph, lx, ly, 12, '#ffe9a8', 'left', '800');
    text(ctx, label, lx + 14, ly, 10.5, 'rgba(243,234,210,0.85)', 'left', '600');
  });
  drawLog(ctx, state, x + 14, y + 392, w - 28, 146);
}

function drawFx(ctx, ui, time) {
  for (const fx of ui.fx) {
    const age = (time - fx.born) / 1000;
    const { cx, cy } = centre(fx.x, fx.y);
    if (fx.type === 'damage' || fx.type === 'heal' || fx.type === 'miss') {
      const rise = age * 34;
      const label = fx.type === 'miss' ? `MISS` : fx.type === 'heal' ? `+${fx.amount}` : `-${fx.amount}${fx.crit ? ' CRIT!' : ''}`;
      ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
      ctx.font = `800 ${fx.crit ? 27 : 21}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,5,0.9)';
      ctx.strokeText(label, cx, cy - 26 - rise);
      ctx.fillStyle = fx.type === 'heal' ? '#7dff9a' : fx.type === 'miss' ? '#bfe9ff' : fx.crit ? '#ffb347' : '#ff7a5c';
      ctx.fillText(label, cx, cy - 26 - rise);
      if (fx.type === 'miss' && fx.why) {
        ctx.font = '600 12px Georgia, serif';
        ctx.strokeText(fx.why, cx, cy - 8 - rise);
        ctx.fillStyle = '#e8f6ff'; ctx.fillText(fx.why, cx, cy - 8 - rise);
      }
      ctx.globalAlpha = 1;
    } else if (fx.type === 'blast') {
      const r = 8 + age * 30;
      ctx.globalAlpha = Math.max(0, 0.75 - age);
      ctx.fillStyle = '#ff8c3a';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (fx.type === 'shield') {
      ctx.globalAlpha = Math.max(0, 0.9 - age * 0.7);
      ctx.strokeStyle = '#7ab8ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 20 + age * 6, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.type === 'ability') {
      ctx.globalAlpha = Math.max(0, 1 - age / 1.3);
      ctx.font = '800 19px Georgia, serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,5,0.9)';
      ctx.strokeText('✦ ' + fx.name, cx, cy - 60 - age * 16);
      ctx.fillStyle = '#e0b0ff';
      ctx.fillText('✦ ' + fx.name, cx, cy - 60 - age * 16);
      ctx.globalAlpha = 1;
    } else if (fx.type === 'death') {
      ctx.globalAlpha = Math.max(0, 0.8 - age * 0.6);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + age;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * age * 36, cy + Math.sin(a) * age * 36, 3, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawTitle(ctx, state, ui) {
  // Translucent title card over the live battlefield: the grid, both
  // forces, the selected unit's ranges and the turn order stay visible.
  panel(ctx, 36, 116, 470, 352, 'rgba(12,20,26,0.88)');
  text(ctx, 'VALE OF', 271, 152, 30, INK, 'center', '700');
  text(ctx, 'NINE SIGILS', 271, 190, 46, '#ffe9a8', 'center', '800');
  text(ctx, 'A turn-based tactics campaign in three missions', 271, 222, 14.5, INK, 'center', '600');
  const lines = [
    '✦ 6 heroes — Blade, Longbow, Ember Mage, Cleric, Rider, Warden',
    '⚔ Units act in SPEED order (strip above); blue = move, red = attack',
    '▲ Pinewood & hills change damage — hover a foe for the forecast',
    '✦ Every class has an ability on cooldown; counters answer back',
    '● Win coins, buy squad upgrades, face the Sigil Warlord',
  ];
  lines.forEach((line, i) => text(ctx, line, 56, 252 + i * 24, 13.5, INK, 'left', '600'));
  text(ctx, 'Click blue to move · click red foe to attack · Q ability · Space wait',
    271, 382, 12.5, GOLD, 'center', '700');
  drawButtons(ctx, state, ui);
  if (ui.best) text(ctx, `Best score ${ui.best}`, 271, 458, 12.5, GOLD, 'center', '700');
}

function drawPause(ctx, state, ui) {
  ctx.fillStyle = 'rgba(8,12,16,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 464, 210, 352, 300, 'rgba(14,22,30,0.97)');
  text(ctx, '⏸ PAUSED', 640, 258, 32, '#ffe9a8', 'center', '800');
  CONTROLS.forEach((line, i) => text(ctx, line, 640, 296 + i * 22, 12.5, INK, 'center', '600'));
  drawButtons(ctx, state, ui);
}

export function drawGame(ctx, state, ui) {
  const time = ui.time;
  // Backdrop: deep vale dusk gradient behind board + panel.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#16242e'); grad.addColorStop(0.55, '#1d3026'); grad.addColorStop(1, '#101a14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawTopBar(ctx, state, ui);
  drawOrderStrip(ctx, state);
  drawTerrain(ctx, state, time);
  drawOverlays(ctx, state, ui, time);
  // Dead first (under the living), then by row for a hint of depth.
  const sorted = [...state.units].sort((a, b) => (a.hp > 0) - (b.hp > 0) || a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit, time, ui);
  drawFx(ctx, ui, time);
  drawPanel(ctx, state, ui);
  // Bottom control strip.
  panel(ctx, 16, 662, 736, 46, 'rgba(12,18,24,0.92)');
  text(ctx, CONTROLS[0], 28, 678, 12.5, INK, 'left', '600');
  text(ctx, CONTROLS[1], 28, 696, 12.5, 'rgba(243,234,210,0.8)', 'left', '600');
  panel(ctx, PANEL.x, 662, PANEL.w, 46, 'rgba(12,18,24,0.92)');
  text(ctx, CONTROLS[2], PANEL.x + 14, 678, 12.5, INK, 'left', '600');
  text(ctx, CONTROLS[3], PANEL.x + 14, 696, 12.5, 'rgba(243,234,210,0.8)', 'left', '600');
  if (ui.screen === 'title') drawTitle(ctx, state, ui);
  if (ui.screen === 'pause') drawPause(ctx, state, ui);
  if (ui.toast && time < ui.toast.until) {
    panel(ctx, 440, 110, 400, 40, 'rgba(20,30,20,0.95)');
    text(ctx, ui.toast.text, 640, 130, 15, '#ffe9a8', 'center', '700');
  }
}
