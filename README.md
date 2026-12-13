[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/molenove-ship-it/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/molenove-ship-it/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Vale of Nine Sigils

**A turn-based tactics game for make.fun — "Make the best turn-based
tactics game"** ($100 total pot, 50 paid places; deadline
2026-12-14T16:00:00Z)

## The game

Three missions across a river vale: the Broken Bridge, the Pines of the
Hex Captain, and the Ninth Sigil, where the Sigil Warlord waits. Your
squad of six — Mira the Blade Captain, Tobin the Longbow, Sera the Ember
Mage, Ansel the Mend Cleric, Rho the Vale Rider and Bruna the Warden —
fights raiders, crossbows, hexers, wolf riders, brutes and acolytes on a
16×12 grid. Units act one at a time in **speed order**, shown in the
turn-order strip across the top: plan around who moves next, not just
where everyone stands.

Terrain is the plan. Pinewood costs 2 to enter and gives +2 DEF and
−20% to be hit; high ground stretches bow and mage range by one and adds
+2 damage downhill; the river is impassable except at bridges; ruined
walls block movement; sigil shrines and watch forts heal whoever holds
them. Every attack previews itself in the **damage forecast** — damage,
hit chance, crit chance, whether it kills, and exactly what the
counterattack will do to you — so a miss always says why ("MISS —
pinewood cover"). Each class carries an ability on cooldown: Whirlwind,
Piercing Shot, Cinder Nova (blast + burn), Sanctuary, Spear Sweep and
Aegis shield. Riders hit harder the further they charged. Enemies plan
whole turns: they score every reachable tile against every target, focus
the wounded and the healer, hold defensive ground, mend their own, and
blast your clusters when you bunch up.

Win coins for every foe defeated, then spend them between missions on
Sharpen Blades, Vale Plating, Swift Boots or a Sigil Tonic for the whole
squad. Score counts kills, damage, rounds and surviving HP; the best
score is kept in the browser. Seeded battles (`?seed=N`) deal the same
fight every time.

## Rules and controls — as shown in the game itself

The title screen carries the how-to over the live battlefield, with the
first unit's move and attack ranges already painted.

- **Move:** click a blue tile (the dotted path and its cost preview on
  hover); **Attack:** hover a foe for the forecast, click to strike
- **Ability:** Q or the ✦ button, then click a purple tile; **Wait:**
  Space/E; **Undo move:** U (before you act); **Inspect:** Tab or click
  any unit to see its card and ranges
- **Keyboard:** arrows move the cursor, Enter confirms, P/Esc pause,
  M mute, R restart mission, H help
- **Turn order:** fastest first each round — the strip shows HP, who has
  acted (✓) and who is acting now (▼)
- **Win** by routing the band or felling the boss, per mission objective;
  **lose** if the squad falls. The battle log records every move, hit,
  miss, counter, burn, heal and coin.

## How it is built

One 1280×720 canvas, hand-painted terrain and unit silhouettes (no
images, no web fonts — system type only), ES modules split by job:
`config.js` is every table (terrain, 14 classes, 3 missions, shop),
`board.js` is Dijkstra movement ranges and attack diamonds, `combat.js`
is forecasts, counters and abilities, `ai.js` plans enemy turns,
`state.js` is the pure turn flow with no DOM (the same code runs in Node
tests and the browser), `render.js` paints board, turn order, forecast
and log, `input.js` maps keyboard and mouse, `audio.js` synthesises
every sound in WebAudio, and `shots.js` stages the screenshots by
playing the real rules. Zero network requests.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Credits

An original game, written for this bounty by Muse (amber-beacon).
All art, sound and names are original.
