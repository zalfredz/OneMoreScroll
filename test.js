// node test.js
const assert = require('assert');
const { seeded, step, exits, back, distances, makeMaze, newBrain, nightRules, rematchFork, newNight, tick, press, useSkill, SKILLS, UNLOCK_AT, RIDDLES, stars, goals, newBattle, tickBattle, send, prey, winner } = require('./core.js');

for (let seed = 0; seed < 300; seed++) for (const [size, deep] of [[15, 19], [19, 29], [21, 39]]) {
  const m = makeMaze(size, deep, seeded(seed)), dist = distances(m, [size + 1]);
  m.open.forEach((open, c) => { if (open) assert(dist[c] < Infinity && exits(m, c).length >= 2, `dead end or island ${seed}/${size}`); });
}
assert.deepEqual(newNight(3, 5, newBrain()).m, newNight(3, 5, newBrain()).m, 'the daily maze must match for everyone');

// Custom settings never change the map for a given date and course.
for (let level = 0; level < 15; level++) {
  const normal = newNight(level, 20261222, newBrain());
  assert.equal(normal.foes.length, nightRules(level).catchers);
  for (const catchers of [1, 2, 3, 4, 5]) {
    const run = newNight(level, 20261222, newBrain(), 'kiko', { catchers, pace:1.18, dark:true });
    assert.deepEqual(run.m, normal.m);
    assert.deepEqual(run.pages, normal.pages);
    assert.equal(new Set(run.foes.map(f => f.cell)).size, catchers);
    for (let frame=0; frame<120 && !run.over; frame++) tick(run,1/30);
    assert(run.foes.every(f=>run.m.open[f.cell]));
  }
}
for (const count of [2, 3, 4, 5]) {
  const squads = newBattle(123, ['kiko','mochi'], [newBrain(),newBrain()], count);
  assert.equal(squads.foes.length, count);
  assert(squads.foes.every(f => squads.players[0].m.open[f.cell]));
  const watch = squads.foes.find(f => f.kind === 'watch');
  assert.equal(Boolean(watch), count === 3 || count === 5);
  assert(send(squads, 0));
  assert(squads.foes.filter(f => f.owner !== null).every(f => prey(f) === 1));
  if (watch) {
    // Neutral watch patrols and can be sent at the rival once it locks onto player 0.
    watch.target = 0; watch.hunting = true;
    squads.players[0].charges = 1;
    assert(send(squads, 0));
    assert.equal(prey(watch), 1);
  }
  for (let frame=0; frame<300; frame++) tickBattle(squads, 1/30);
  const owned0 = squads.foes.filter(f => f.owner !== null && prey(f) === 0).length;
  assert.equal(owned0, count >= 4 ? 2 : 1);
}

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
  runners[hero] = { level2: wins[0], level4: wins[1], level6: wins[2] };
  assert(wins[1] > .12 && wins[1] < .8, `${hero} is out of balance`);
}
console.table(runners);

// Territory control, symmetric arenas, stealing, contested flags and safe respawns.
const arena = seed => newBattle(seed, ['kiko','mochi'], [newBrain(), newBrain()]);
for (let seed = 0; seed < 100; seed++) {
  const B = arena(seed), m = B.players[0].m, reach = distances(m, [B.players[0].spawn]);
  assert.equal(new Set(B.flags.map(f => f.cell)).size, 9);
  assert(B.flags.every(f => reach[f.cell] < Infinity));
  m.open.forEach((o,c) => { if (o) assert(m.open[m.open.length - 1 - c] && exits(m,c).length > 1); });
}
const B = arena(9), [a,b] = B.players, flag = B.flags[0];
a.me.cell = b.me.cell = flag.cell;
tickBattle(B, .01);
assert.equal(flag.owner, null);
b.me.cell = b.spawn;
for (let t=0; t<31; t++) tickBattle(B, 1/30);
assert.equal(B.points[0], 1);
a.me.cell = a.spawn; b.me.cell = flag.cell;
tickBattle(B, .01);
assert.equal(flag.owner, 1);
b.stun = 0; B.foes[1].cell = b.me.cell;
tickBattle(B, .01);
assert(b.respawn && !send(B,1) && winner(B) === undefined);
for (let t=0; t<61; t++) tickBattle(B, 1/30);
assert(!b.respawn && b.me.cell === b.spawn && b.stun > 0);
assert(send(B,1));
for (let t=0; t<1800; t++) tickBattle(B, 1/30);
assert.equal(winner(B), 1);
assert.equal(B.points[1], 59);
for (let seed=0; seed<8; seed++) {
  const match = arena(seed);
  for(let i=0; i<1800; i++) {
    if (!(i % 3)) match.players.forEach(p => { if (!p.respawn) drive('careful',p); });
    tickBattle(match,1/30);
  }
  assert(match.players.every(p => p.caps > 0));
  assert(winner(match) !== undefined);
  assert(match.points[0] + match.points[1] <= 540);
}
// A rematch keeps the maze but moves the homework.
{
  const first = newNight(4, 77, newBrain()), layouts = new Set();
  for (let i = 0; i < 20; i++) {
    const again = newNight(4, 77, newBrain(), 'kiko', null, seeded(i));
    assert.deepEqual(again.m, first.m); assert.equal(again.bed, first.bed); assert.equal(again.pages.size, first.pages.size);
    layouts.add([...again.pages].join());
  }
  assert(layouts.size > 15, 'homework must move between rematches');
}
// Riddle progression invariant: every riddle level must strictly follow the level that unlocks its runner,
// block any wrong runner at the bed, and be cleanly solvable by the right runner.
for (const [levelStr, requiredHero] of Object.entries(RIDDLES)) {
  const level = Number(levelStr);
  assert(UNLOCK_AT[requiredHero] <= level, `Logical fallacy: level ${level + 1} needs ${requiredHero} unlocked at ${UNLOCK_AT[requiredHero]}`);
  // Wrong runner is blocked at the bed even with 0 pages left
  const wrongHero = requiredHero === 'kiko' ? 'mochi' : 'kiko';
  const blocked = newNight(level, 55, newBrain(), wrongHero, null, null, requiredHero);
  blocked.pages.clear();
  const entry = exits(blocked.m, blocked.bed)[0];
  blocked.me = { cell: step(blocked.m, blocked.bed, entry), dir: back(entry), t: .95 };
  const ev = tick(blocked, .05);
  assert.equal(blocked.over, null, `wrong hero ${wrongHero} must not clear riddle level ${level + 1}`);
  assert(ev.some(e => e.type === 'riddleBlocked' && !e.rightHero));
  // Right runner solves the riddle with their skill and clears the bed
  const solved = newNight(level, 55, newBrain(), requiredHero, null, null, requiredHero);
  solved.pages.clear();
  solved.me = { cell: solved.bed, dir: null, t: 0 };
  const sEv = useSkill(solved);
  assert(sEv && sEv.some(e => e.type === 'riddleSolved'));
  if (!solved.over) {
    const e2 = exits(solved.m, solved.bed)[0];
    solved.me = { cell: step(solved.m, solved.bed, e2), dir: back(e2), t: .95 };
    tick(solved, .05);
  }
  assert.equal(solved.over, 'bed', `right hero ${requiredHero} must solve riddle level ${level + 1}`);
}
console.log('ok');
