// Vale of Nine Sigils — every table the game is built from: the stage, the
// terrain and what it does to movement/defence/range, the twelve unit
// classes with their abilities, the three campaign missions, and the shop.
// Pure data, no DOM: Node tests import this file directly.

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 16, y: 100, cols: 16, rows: 12, tile: 46 };
export const PANEL = { x: 764, y: 100, w: 500, h: 552 };
export const ORDER_STRIP = { x: 16, y: 50, w: 1248, h: 44 };

// Terrain: cost = movement points to enter (99 = impassable), def = defence
// bonus for a unit standing there, avoid = hit-chance penalty for attackers
// shooting at it, high = high ground (+1 range for bow/mage, +2 damage down).
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0 },
  '=': { name: 'Old road', cost: 1, def: 0, avoid: 0 },
  F: { name: 'Pinewood', cost: 2, def: 2, avoid: 20 },
  H: { name: 'High ground', cost: 2, def: 1, avoid: 10, high: true },
  '~': { name: 'River', cost: 99, def: 0, avoid: 0 },
  B: { name: 'Bridge', cost: 1, def: 0, avoid: 0 },
  '#': { name: 'Ruined wall', cost: 99, def: 0, avoid: 0 },
  S: { name: 'Sigil shrine', cost: 1, def: 2, avoid: 10, heal: 6 },
  T: { name: 'Watch fort', cost: 1, def: 3, avoid: 15, heal: 4 },
};

// Classes. rng is [min, max] attack distance (Manhattan). ability is the
// named special each class carries, with its cooldown in own turns.
export const CLASSES = {
  blade:   { label: 'Blade Captain', glyph: 'B', hp: 37, atk: 12, def: 5, spd: 7, move: 4, rng: [1, 1], colour: '#2e8f86', cloak: '#14524c', ability: { name: 'Whirlwind', cd: 3, desc: 'Hit every adjacent enemy' } },
  bow:     { label: 'Longbow', glyph: 'A', hp: 26, atk: 10, def: 3, spd: 8, move: 4, rng: [2, 3], colour: '#7fae3f', cloak: '#3d5a1e', ability: { name: 'Piercing Shot', cd: 2, desc: 'Range 2-4, ignores half defence' } },
  mage:    { label: 'Ember Mage', glyph: 'M', hp: 24, atk: 12, def: 2, spd: 6, move: 3, rng: [2, 2], colour: '#e07b2a', cloak: '#7a3a10', ability: { name: 'Cinder Nova', cd: 3, desc: 'Blast a tile and its neighbours, sets burn' } },
  cleric:  { label: 'Mend Cleric', glyph: 'C', hp: 28, atk: 7, def: 4, spd: 6, move: 4, rng: [1, 2], colour: '#e8dcc0', cloak: '#8a7a4e', healer: true, ability: { name: 'Sanctuary', cd: 3, desc: 'Heal self and adjacent allies 12' } },
  rider:   { label: 'Vale Rider', glyph: 'R', hp: 35, atk: 11, def: 4, spd: 9, move: 6, rng: [1, 1], colour: '#4a7fd4', cloak: '#24466e', ability: { name: 'Spear Sweep', cd: 2, desc: 'Strike a line of two tiles ahead' } },
  warden:  { label: 'Warden', glyph: 'W', hp: 45, atk: 9, def: 8, spd: 4, move: 3, rng: [1, 1], colour: '#9a8fb0', cloak: '#4c4460', ability: { name: 'Aegis', cd: 3, desc: 'Shield self + adjacent allies (-6 dmg)' } },
  raider:  { label: 'Raider', glyph: 'r', hp: 27, atk: 9, def: 3, spd: 7, move: 4, rng: [1, 1], colour: '#c0392b', cloak: '#5e1a12', ability: { name: 'Hack', cd: 3, desc: 'Heavy blow' } },
  crossbow:{ label: 'Crossbow', glyph: 'x', hp: 24, atk: 10, def: 2, spd: 6, move: 4, rng: [2, 3], colour: '#a93226', cloak: '#571d16', ability: { name: 'Bolt Volley', cd: 3, desc: 'Piercing bolt' } },
  hexer:   { label: 'Hexer', glyph: 'h', hp: 23, atk: 11, def: 2, spd: 6, move: 3, rng: [2, 2], colour: '#8e44ad', cloak: '#46215c', ability: { name: 'Hex Nova', cd: 3, desc: 'Blast + burn' } },
  brute:   { label: 'Brute', glyph: 'u', hp: 44, atk: 12, def: 6, spd: 3, move: 3, rng: [1, 1], colour: '#7d3c2e', cloak: '#3f1d15', ability: { name: 'Crush', cd: 3, desc: 'Crushing blow' } },
  wolfrider:{ label: 'Wolf Rider', glyph: 'w', hp: 30, atk: 10, def: 3, spd: 9, move: 6, rng: [1, 1], colour: '#b03a2e', cloak: '#521c16', ability: { name: 'Maul', cd: 2, desc: 'Savage bite' } },
  acolyte: { label: 'Acolyte', glyph: 'a', hp: 25, atk: 7, def: 3, spd: 6, move: 4, rng: [1, 2], colour: '#6c3483', cloak: '#371a44', healer: true, ability: { name: 'Dark Mend', cd: 3, desc: 'Heal allies' } },
  captain: { label: 'Hex Captain', glyph: 'K', hp: 46, atk: 13, def: 6, spd: 7, move: 4, rng: [1, 2], colour: '#922b21', cloak: '#2b0f0c', boss: true, ability: { name: 'Sigil Nova', cd: 3, desc: 'Blast + burn' } },
  warlord: { label: 'Sigil Warlord', glyph: 'V', hp: 58, atk: 14, def: 7, spd: 8, move: 5, rng: [1, 2], colour: '#641e16', cloak: '#1d0806', boss: true, ability: { name: 'Sigil Nova', cd: 3, desc: 'Blast + burn' } },
};

export const SQUAD = [
  { name: 'Mira', cls: 'blade', leader: true },
  { name: 'Tobin', cls: 'bow' },
  { name: 'Sera', cls: 'mage' },
  { name: 'Ansel', cls: 'cleric' },
  { name: 'Rho', cls: 'rider' },
  { name: 'Bruna', cls: 'warden' },
];

// Three campaign maps, 16x12. Player squad starts west, the enemy force
// east; rivers, bridges, pinewood, high ground and ruins shape every plan.
export const MISSIONS = [
  {
    name: 'Mission 1 — The Broken Bridge',
    objective: 'Rout the raider band',
    win: 'rout',
    reward: 120,
    map: [
      '....FF....~~..FF',
      '..F....H..~~.F..',
      '....==....~~....',
      '.F..==..F.BB..F.',
      '....==....~~.H..',
      '..H.==.FF.~~....',
      '....==....BB..#.',
      '.F..==..F.~~....',
      '....==....~~..F.',
      '..F.==.H..~~....',
      '....==....~~.TT.',
      '.FF....FF.~~....',
    ],
    squadAt: [[1, 3], [1, 5], [0, 6], [1, 7], [2, 9], [1, 9]],
    enemies: [
      ['raider', 'Garr', 12, 3], ['raider', 'Pell', 13, 6], ['crossbow', 'Vex', 14, 4],
      ['hexer', 'Morla', 14, 8], ['wolfrider', 'Skit', 12, 9], ['raider', 'Doss', 13, 2],
      ['brute', 'Hulk', 12, 6],
    ],
  },
  {
    name: 'Mission 2 — Pines of the Hex Captain',
    objective: 'Defeat the Hex Captain',
    win: 'boss',
    reward: 180,
    map: [
      '.FF...FF....FF..',
      'F..H....##...F..',
      '...FF..#..FF..H.',
      '..F....S...F....',
      '....FF....FF..#.',
      '.H....==......F.',
      '....F.==.FF.....',
      '..FF..==....H.F.',
      '.....==..##.....',
      '.F...==....FF...',
      '...H.==..F...TT.',
      '.FF......FF.....',
    ],
    squadAt: [[1, 4], [1, 6], [0, 7], [1, 8], [2, 10], [1, 10]],
    enemies: [
      ['captain', 'Captain Vexra', 13, 5], ['hexer', 'Morla', 12, 3], ['acolyte', 'Senn', 14, 7],
      ['crossbow', 'Vex', 13, 2], ['raider', 'Garr', 11, 6], ['wolfrider', 'Skit', 11, 9],
      ['brute', 'Hulk', 12, 8], ['raider', 'Pell', 10, 4],
    ],
  },
  {
    name: 'Mission 3 — The Ninth Sigil',
    objective: 'Defeat the Sigil Warlord',
    win: 'boss',
    reward: 300,
    map: [
      '..FF..~~....FF..',
      '.H....~~.##...H.',
      '....F.~~....F...',
      '.F....BB..FF....',
      '...##.~~....#...',
      '....H.~~.S......',
      '..F...~~....FF..',
      '.....=BB........',
      '.FF..=~~..H..F..',
      '....H=~~....TT..',
      '..F..=~~..F.....',
      '.....=~~...FF...',
    ],
    squadAt: [[1, 4], [1, 6], [0, 7], [1, 8], [2, 10], [1, 10]],
    enemies: [
      ['warlord', 'Warlord Cinder', 13, 5], ['captain', 'Captain Vexra', 12, 8],
      ['hexer', 'Morla', 14, 3], ['acolyte', 'Senn', 14, 7], ['crossbow', 'Vex', 13, 2],
      ['wolfrider', 'Skit', 11, 9], ['brute', 'Hulk', 11, 6], ['raider', 'Garr', 10, 4],
    ],
  },
];

export const UPGRADES = [
  { id: 'sharpen', name: 'Sharpen Blades', cost: 80, desc: '+1 ATK for the whole squad', max: 3 },
  { id: 'plating', name: 'Vale Plating', cost: 80, desc: '+5 max HP for the whole squad', max: 3 },
  { id: 'boots', name: 'Swift Boots', cost: 70, desc: '+1 SPD, act earlier in turn order', max: 2 },
  { id: 'tonic', name: 'Sigil Tonic', cost: 50, desc: 'Heal the squad to full now', max: 9 },
];

export const CONTROLS = [
  'Click a blue tile to move · click a red enemy to attack',
  'Hover an enemy for the damage forecast · Q ability · Space wait',
  'Arrows move cursor · Enter confirm · Tab inspect next unit',
  'E end turn · P pause · M mute · R restart · H help',
];
