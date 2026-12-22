// node test.js
const assert = require('assert');
const { seeded, step, exits, back, distances, makeMaze, newBrain, rematchFork, newNight, tick, press, useSkill, SKILLS, stars, goals, newBattle, tickBattle, send, prey, winner } = require('./core.js');

for (let seed = 0; seed < 300; seed++) for (const [size, deep] of [[15, 19], [19, 29], [21, 39]]) {
  const m = makeMaze(size, deep, seeded(seed)), dist = distances(m, [size + 1]);
  m.open.forEach((open, c) => { if (open) assert(dist[c] < Infinity && exits(m, c).length >= 2, `dead end or island ${seed}/${size}`); });
}
assert.deepEqual(newNight(3, 5, newBrain()).m, newNight(3, 5, newBrain()).m, 'the daily maze must match for everyone');

// Follow an actual forecast at a fork, then test the other branch on the same seed.
for (const dodge of [false, true]) {
  const p = newNight(0, 42, newBrain());
  p.sinceTrap = 10;
  press(p, exits(p.m, p.me.cell)[0]);
  for (let i = 0; i < 120 && !p.forecast?.trap; i++) tick(p, 1 / 60);
  const f = p.forecast;
  assert(f?.trap);
  const turn = dodge ? f.s.legal.find(d => d !== f.guess.dir) : f.guess.dir;
  for (let i = 0; i < 120 && !p.echo && !p.hits; i++) {
    if (step(p.m, p.me.cell, p.me.dir) === f.cell) press(p, turn);
    tick(p, 1 / 60);
  }
  assert.equal(p.hits, dodge ? 0 : 1);
  assert.equal(p.echoes, dodge ? 1 : 0);
  assert(!p.traps.includes(f.trap));
  if (dodge) {
    assert.equal(p.echo.route[1], f.trap.cell);
    p.stun = 4;
    for (let i = 0; i < 90; i++) {
      if (p.echo) assert(p.m.open[p.echo.cell] && exits(p.m, p.echo.cell).includes(p.echo.dir));
      tick(p, 1 / 60);
    }
    assert.equal(p.echo, null);
  }
}

// Counter the exact exit used on the previous attempt. No cooldown or lucky guess required.
for (const repeat of [true, false]) {
  const first = newNight(0, 42, newBrain());
  assert.equal(rematchFork(first), null);
  const move = exits(first.m, first.me.cell)[0];
  press(first, move);
  for (let i = 0; i < 120 && !first.choices.length; i++) {
    if (first.forecast && step(first.m, first.me.cell, first.me.dir) === first.forecast.cell)
      press(first, first.forecast.s.legal.find(d => d !== first.forecast.guess.dir));
    tick(first, 1 / 60);
  }
  const p = newNight(0, 42, newBrain());
  p.memory = rematchFork(first);
  assert(p.memory && !p.memory.hit);
  const old = p.memory;
  p.sinceTrap = 0;
  press(p, move);
  for (let i = 0; i < 120 && !p.choices.length; i++) {
    if (p.forecast?.memory) {
      assert.equal(p.forecast.trap.cell, step(p.m, old.cell, old.dir));
      if (step(p.m, p.me.cell, p.me.dir) === old.cell)
        press(p, repeat ? old.dir : old.legal.find(d => d !== old.dir));
    }
    tick(p, 1 / 60);
  }
  assert.equal(p.memory, null);
  assert.equal(p.brokeLoop, !repeat);
  assert.equal(p.charges, repeat ? 1 : 2);
  assert.equal(p.echoes, repeat ? 0 : 1);
}

// Bots steer with the same press() as a player.
const bots = {
  // Shortest way to the goal, eyes closed.
  autopilot(G, cell, ways, dist) { return ways.sort((a, b) => dist[step(G.m, cell, a)] - dist[step(G.m, cell, b)])[0]; },
  // Looks where it is going: weighs the goal against traps and screens nearby.
  careful(G, cell, ways, dist) {
    const from = G.foes.filter(f => f.owner === undefined || prey(f) === G.id).map(f => distances(G.m, [f.cell]));
    const cost = d => {
      const n = step(G.m, cell, d), foe = Math.min(99, ...from.map(f => f[n]));
      return dist[n] + (G.traps.some(t => t.cell === n) ? 9 : 0) + (foe < 5 ? (5 - foe) * 6 : 0) + (d === back(G.me.dir ?? 9) ? 1.5 : 0);
    };
    return ways.sort((a, b) => cost(a) - cost(b))[0];
  },
};
function drive(bot, G) {
  const cell = G.me.dir === null ? G.me.cell : step(G.m, G.me.cell, G.me.dir);
  press(G, bots[bot](G, cell, exits(G.m, cell), distances(G.m, goals(G))));
  if (G.want === G.me.dir) G.want = null;
}
function play(bot, n, seed, brain, hero) {
  const G = newNight(n, seed, brain, hero);
  while (!G.over && G.time < 180) {
    drive(bot, G);
    if (bot === 'careful' && G.charges && G.stun <= 0 && G.hidden <= 0 && G.fast <= 0 && G.foes.some(f => f.gap < 1.6)) useSkill(G);
    tick(G, 1 / 30);
    assert(G.m.open[G.me.cell]);
  }
  return G;
}
const table = {};
for (const bot in bots) for (let n = 0; n < 7; n++) {
  let won = 0, turns = 0, called = 0, time = 0, hits = 0, three = 0;
  const brain = newBrain(), games = 80;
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
  const wins = [1, 3, 5].map(n => { let won = 0; const brain = newBrain(); for (let i = 0; i < 80; i++) won += play('careful', n, i * 7 + n, brain, hero).over === 'bed'; return +(won / 80).toFixed(2); });
  runners[hero] = { tuesday: wins[0], thursday: wins[1], overtime: wins[2] };
  assert(wins[1] > .12 && wins[1] < .8, `${hero} is out of balance`);
}
console.table(runners);

// Battle: two equal bots must split the wins, a careful one must beat autopilot, and every round must end.
function battle(names, seed) {
  const B = newBattle(seed, ['kiko', 'mochi'], [newBrain(), newBrain()]);
  B.players.forEach((p, i) => p.id = i);
  let t = 0, sends = 0;
  while (winner(B) === undefined && (t += 1 / 30) < 180) {
    // Equal bots react in the same instant, so take turns at who gets to answer last.
    const order = Math.floor(t * 30) % 2 ? [0, 1] : [1, 0];
    order.forEach(i => { const p = B.players[i]; drive(names[i], p); if (names[i] === 'careful' && p.stun <= 0 && B.foes.some(f => prey(f) === i && f.gap < 3)) sends += send(B, i); });
    tickBattle(B, 1 / 30);
  }
  assert(winner(B) !== undefined, `battle ${seed} never ends`);
  return { won: winner(B), t, sends, bed: B.players.some(p => p.over === 'bed') };
}
const match = {};
for (const names of [['careful', 'careful'], ['careful', 'autopilot'], ['autopilot', 'careful']]) {
  const all = Array.from({ length: 200 }, (_, i) => battle(names, i)), avg = f => +(all.reduce((s, x) => s + f(x), 0) / 200).toFixed(2);
  match[names.join(' v ')] = { first: avg(x => x.won === 0), second: avg(x => x.won === 1), 'won in bed': avg(x => x.bed), seconds: avg(x => x.t), sends: avg(x => x.sends) };
}
console.table(match);
assert(Math.abs(match['careful v careful'].first - match['careful v careful'].second) < .2, 'battle must be fair');
assert(match['careful v autopilot'].first > .6 && match['autopilot v careful'].second > .6, 'attention must win battles');
console.log('ok');
