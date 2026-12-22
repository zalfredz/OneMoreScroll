// node test.js
const assert = require('assert');
const { seeded, step, exits, back, distances, makeMaze, newBrain, newNight, tick, press, useSkill, SKILLS, stars, goals } = require('./core.js');

for (let seed = 0; seed < 300; seed++) for (const size of [11, 13, 15, 17]) {
  const m = makeMaze(size, seeded(seed)), dist = distances(m, [size + 1]);
  m.open.forEach((open, c) => { if (open) assert(dist[c] < Infinity && exits(m, c).length >= 2, `dead end or island ${seed}/${size}`); });
}
assert.deepEqual(newNight(3, 5, newBrain()).m, newNight(3, 5, newBrain()).m, 'the daily maze must match for everyone');

// Bots steer with the same press() as a player.
const bots = {
  // Shortest way to the goal, eyes closed.
  autopilot(G, cell, ways, dist) { return ways.sort((a, b) => dist[step(G.m, cell, a)] - dist[step(G.m, cell, b)])[0]; },
  // Looks where it is going: weighs the goal against traps and screens nearby.
  careful(G, cell, ways, dist) {
    const from = G.foes.map(f => distances(G.m, [f.cell]));
    const cost = d => {
      const n = step(G.m, cell, d), foe = Math.min(...from.map(f => f[n]));
      return dist[n] + (G.traps.some(t => t.cell === n) ? 9 : 0) + (foe < 5 ? (5 - foe) * 6 : 0) + (d === back(G.me.dir ?? 9) ? 1.5 : 0);
    };
    return ways.sort((a, b) => cost(a) - cost(b))[0];
  },
};
function play(bot, n, seed, brain, hero) {
  const G = newNight(n, seed, brain, hero);
  while (!G.over && G.time < 180) {
    const cell = G.me.dir === null ? G.me.cell : step(G.m, G.me.cell, G.me.dir);
    press(G, bots[bot](G, cell, exits(G.m, cell), distances(G.m, goals(G))));
    if (G.want === G.me.dir) G.want = null;
    if (bot === 'careful' && G.charges && G.stun <= 0 && G.hidden <= 0 && G.fast <= 0 && G.foes.some(f => f.gap < 1.6)) useSkill(G);
    tick(G, 1 / 30);
    assert(G.m.open[G.me.cell]);
  }
  return G;
}
const table = {};
for (const bot in bots) for (let n = 0; n < 7; n++) {
  let won = 0, turns = 0, called = 0, time = 0, hits = 0, three = 0;
  const brain = newBrain(), games = 150;
  for (let i = 0; i < games; i++) {
    const G = play(bot, n, i * 7 + n, brain);
    if (G.over === 'bed') { won++; time += G.time / G.par; }
    turns += G.turns; called += G.called; hits += G.hits; three += stars(G) === 3;
  }
  table[`${bot} ${n + 1}`] = { won: won / games, called: +(called / turns).toFixed(2), traps: +(hits / games).toFixed(1), three: three / games, 'time/par': +(time / won).toFixed(2) };
}
console.table(table);
assert(table['autopilot 1'].called > .7, 'the Feed must read autopilot');
for (let n = 1; n <= 5; n++) assert(table[`careful ${n}`].won > table[`autopilot ${n}`].won + .15, `paying attention must pay off on night ${n}`);
assert(table['careful 1'].won > .85 && table['careful 5'].won > .25, 'nights must be beatable');
// Every runner must be worth unlocking, and none may trivialise the game.
const runners = {};
for (const hero in SKILLS) {
  const wins = [1, 3, 5].map(n => { let won = 0; const brain = newBrain(); for (let i = 0; i < 150; i++) won += play('careful', n, i * 7 + n, brain, hero).over === 'bed'; return +(won / 150).toFixed(2); });
  runners[hero] = { tuesday: wins[0], thursday: wins[1], overtime: wins[2] };
  assert(wins[1] > .12 && wins[1] < .8, `${hero} is out of balance`);
}
console.table(runners);
console.log('ok');
