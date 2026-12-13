// Keyboard + mouse mapping. Pure translation: pointer pixels become board
// tiles or button ids, keys become named actions — main.js decides what
// each action does to the battle. The canvas letterboxes its 1280x720
// stage, so pointer coords are un-letterboxed here.
import { BOARD, VIEW } from './config.js';
import { layoutButtons } from './render.js';

export function stagePoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
  const ox = (rect.width - VIEW.w * scale) / 2;
  const oy = (rect.height - VIEW.h * scale) / 2;
  return {
    x: (event.clientX - rect.left - ox) / scale,
    y: (event.clientY - rect.top - oy) / scale,
  };
}

export function tileAtPoint(point) {
  const x = Math.floor((point.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((point.y - BOARD.y) / BOARD.tile);
  if (x < 0 || y < 0 || x >= BOARD.cols || y >= BOARD.rows) return null;
  return { x, y };
}

export function buttonAtPoint(state, ui, point) {
  for (const b of layoutButtons(state, ui)) {
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
      return b.id;
    }
  }
  return null;
}

const KEY_ACTIONS = {
  ArrowLeft: 'cursor-left', ArrowRight: 'cursor-right',
  ArrowUp: 'cursor-up', ArrowDown: 'cursor-down',
  Enter: 'confirm', ' ': 'wait', Tab: 'inspect-next',
  q: 'ability', Q: 'ability', e: 'wait', E: 'wait',
  u: 'undo', U: 'undo', p: 'pause', P: 'pause', Escape: 'pause',
  m: 'mute', M: 'mute', r: 'restart', R: 'restart',
  h: 'help', H: 'help', n: 'next', N: 'next',
};

export function keyAction(event) {
  return KEY_ACTIONS[event.key] || null;
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('pointermove', (event) => {
    handlers.hover(stagePoint(canvas, event));
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.focus();
    handlers.click(stagePoint(canvas, event));
  });
  window.addEventListener('keydown', (event) => {
    const action = keyAction(event);
    if (!action) return;
    if (action.startsWith('cursor') || action === 'wait' || action === 'inspect-next') {
      event.preventDefault();
    }
    handlers.key(action);
  });
}
