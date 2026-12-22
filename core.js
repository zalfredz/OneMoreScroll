// The whole game without graphics: maze, the AI that predicts you, and the chase.
// No DOM in here, so test.js can play thousands of nights in Node.
const NAMES = ['up', 'right', 'down', 'left'];
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const back = d => (d + 2) % 4;

function seeded(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- maze ---------- */
const step = (m, cell, d) => cell + DX[d] + DY[d] * m.size;
const exits = (m, cell) => [0, 1, 2, 3].filter(d => m.open[step(m, cell, d)]); // the border is always wall
function distances(m, goals) {
  const dist = Array(m.open.length).fill(Infinity), queue = [...goals];
  for (const g of goals) dist[g] = 0;
  // Pathfinding is also called for hypothetical echo turns. Keep its inner loop allocation-free.
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    for (let d = 0; d < 4; d++) {
      const n = step(m, c, d);
      if (m.open[n] && dist[n] === Infinity) { dist[n] = dist[c] + 1; queue.push(n); }
    }
  }
  return dist;
}
function makeMaze(size, deep, rand) { // size = squares across, deep = squares down
  const m = { size, deep, open: Array(size * deep).fill(false) };
  const pick = list => list[Math.floor(rand() * list.length)];
  const inside = (c, d) => { const x = c % size + DX[d] * 2, y = Math.floor(c / size) + DY[d] * 2; return x > 0 && y > 0 && x < size - 1 && y < deep - 1; };
  const two = (c, d) => step(m, step(m, c, d), d);
  const stack = [size + 1];
  m.open[size + 1] = true;
  while (stack.length) {
    const c = stack.at(-1), ways = [0, 1, 2, 3].filter(d => inside(c, d) && !m.open[two(c, d)]);
    if (!ways.length) { stack.pop(); continue; }
    const d = pick(ways);
    m.open[step(m, c, d)] = m.open[two(c, d)] = true;
    stack.push(two(c, d));
  }
  // Open every dead end, plus a few extra walls: there is always another way round.
  for (let y = 1; y < deep; y += 2) for (let x = 1; x < size; x += 2) {
    const c = y * size + x, shut = [0, 1, 2, 3].filter(d => inside(c, d) && !m.open[step(m, c, d)]);
    if (shut.length && (exits(m, c).length < 2 || rand() < .3)) m.open[step(m, c, pick(shut))] = true;
  }
  return m;
}

/* ---------- THE FEED: predicts your next turn ----------
   Six experts each watch one habit and give every direction a probability. Their opinions are
   mixed by weight, and after every turn the experts that saw it coming gain weight. */
const EXPERTS = {
  momentum: s => s.hist.length > 0 && 'm' + s.hist.at(-1),
  combo: s => s.hist.length > 1 && 'c' + s.hist.slice(-2).join(''),
  routine: s => s.hist.length > 2 && 'r' + s.hist.slice(-3).join(''),
  corner: s => 'l' + s.from + s.legal.join(''),
  panic: s => s.chased && 'p' + s.from + s.legal.join(''),
};
const newBrain = () => ({ rows: {}, weight: { momentum: 1, combo: 1, routine: 1, corner: 1, panic: 1, goal: 1 }, greed: [2, 3], turns: 0, hits: 0 });
function opinion(brain, s, name) {
  if (name === 'goal') {
    const away = s.legal.length - s.toward.length;
    if (!away || !s.toward.length) return null;
    const g = brain.greed[0] / brain.greed[1];
    return s.legal.map(d => s.toward.includes(d) ? g / s.toward.length : (1 - g) / away);
  }
  const row = brain.rows[EXPERTS[name](s)];
  if (!row) return null;
  const total = s.legal.reduce((sum, d) => sum + row[d], 0) + s.legal.length / 2;
  return s.legal.map(d => (row[d] + .5) / total);
}
function predict(brain, s) {
  const mix = s.legal.map(() => 0), voices = [];
  let sum = 0;
  for (const name in brain.weight) {
    const p = opinion(brain, s, name);
    if (!p) continue;
    const w = brain.weight[name];
    sum += w; voices.push({ name, w, p });
    p.forEach((v, i) => mix[i] += w * v);
  }
  const top = mix.indexOf(Math.max(...mix));
  const loudest = voices.sort((a, b) => b.w * b.p[top] - a.w * a.p[top])[0];
  return { dir: s.legal[top], odds: Object.fromEntries(s.legal.map((d, i) => [d, sum ? mix[i] / sum : 1 / s.legal.length])), sure: sum ? mix[top] / sum : 1 / s.legal.length, why: loudest?.name, share: loudest?.p[top] };
}
function learn(brain, s, dir) {
  const i = s.legal.indexOf(dir);
  for (const name in brain.weight) {
    const p = opinion(brain, s, name);
    if (p) brain.weight[name] *= Math.sqrt(p[i] * s.legal.length);
  }
  const sum = Object.values(brain.weight).reduce((a, b) => a + b);
  for (const name in brain.weight) brain.weight[name] = Math.max(.1, brain.weight[name] * 6 / sum);
  if (s.toward.length && s.toward.length < s.legal.length)
    brain.greed = [brain.greed[0] * .93 + s.toward.includes(dir), brain.greed[1] * .93 + 1];
  for (const name in EXPERTS) {
    const key = EXPERTS[name](s);
    if (!key) continue;
    const row = brain.rows[key] ??= [0, 0, 0, 0];
    row.forEach((v, d) => row[d] = v * .95 + (d === dir)); // old habits fade
  }
}

/* ---------- a night ---------- */
const RUN = 5; // your speed, squares per second
const BATTLE = -1, RARE = .35; // a turn the Feed gave 35% or less is a rare one
function nightRules(n) { // 0 = Monday ... 4 = Friday, then overtime
  if (n === BATTLE) return { size: 21, deep: 35, pages: 4, phone: 3.4, tablet: 0, ahead: 4, cool: 2, dark: false };
  const at = list => list[Math.min(n, list.length - 1)], extra = Math.max(0, n - 4);
  return {
    size: at([15, 17, 19, 19, 21]), deep: at([19, 25, 29, 33, 37]), pages: at([2, 3, 3, 3, 3, 4]), // every night goes deeper
    phone: Math.min(4.7, at([3.1, 3.5, 2.9, 3.1, 3.35]) + extra * .1), tablet: n >= 2 ? Math.min(3.6, 1.4 + n * .22) : 0,
    ahead: at([4, 4, 3, 3, 3]),   // squares of warning before a predicted junction
    cool: at([3, 2, 2, 2, 1.4]),  // seconds between traps
    dark: n === 3 || (n > 5 && n % 3 === 0),
  };
}
function newNight(n, seed, brain, hero = 'kiko') {
  const rules = nightRules(n), rand = seeded(seed), m = makeMaze(rules.size, rules.deep, rand), { size, deep } = m;
  const cells = m.open.flatMap((o, c) => o ? [c] : []), odd = () => 1 + 2 * Math.floor(rand() * (size >> 1));
  // You start at the surface, the bed is at the bottom, and there is homework at every depth between.
  const start = size + odd(), away = distances(m, [start]), bed = (deep - 2) * size + odd(), pages = new Set();
  for (let gap = 6, tries = 0; pages.size < rules.pages; tries++) {
    if (tries === 200) { gap--; tries = 0; }
    const c = cells[Math.floor(rand() * cells.length)], near = distances(m, [start, bed, ...pages]);
    if (near[c] >= gap && Math.floor(c / size / deep * rules.pages) === pages.size) pages.add(c);
  }
  // Par: a clean greedy route, with room left for running away
  let route = 0, at = start;
  for (const left = new Set(pages); left.size;) { const d = distances(m, [at]); at = [...left].sort((a, b) => d[a] - d[b])[0]; route += d[at]; left.delete(at); }
  route += distances(m, [at])[bed];
  const near = [...cells].sort((a, b) => away[a] - away[b]), lurk = squares => near.find(c => away[c] >= squares);
  const G = {
    n, rules, m, brain, hero, pages, bed, me: { cell: start, dir: null, t: 0 }, want: null, wantAge: 0, hist: [], traps: [], forecast: null,
    foes: [{ kind: 'phone', cell: lurk(14), dir: null, t: 0 }], time: 0, sinceTrap: rules.cool - .5, echo: null, echoes: 0, sinceFlip: 1, slow: 0, stun: 1.5, charges: hero === 'boo' || hero === 'nana' || n < 2 ? 1 : n < 4 ? 2 : 3, fast: 0, boost: 0, hidden: 0, filter: 0,
    turns: 0, called: 0, hits: 0, trail: [], choices: [], memory: null, brokeLoop: false, rarest: 1, par: Math.ceil(route / RUN * 2.5), over: null,
  };
  if (rules.tablet) G.foes.push({ kind: 'tablet', cell: lurk(deep), dir: null, t: 0 });
  for (const f of G.foes) f.home = f.cell;
  return G;
}
const place = (m, a) => [a.cell % m.size + (a.dir === null ? 0 : DX[a.dir] * a.t), Math.floor(a.cell / m.size) + (a.dir === null ? 0 : DY[a.dir] * a.t)];
const goals = G => G.pages.size ? [...G.pages] : [G.bed];

function situation(G, cell, from, hist = G.hist) {
  const legal = exits(G.m, cell).filter(d => d !== back(from)), dist = distances(G.m, goals(G));
  const gap = distances(G.m, [cell]);
  return { hist, from, legal, toward: legal.filter(d => dist[step(G.m, cell, d)] < dist[cell]), chased: G.foes.some(f => gap[f.cell] < 7) };
}
// Follow the corridor to the next junction, at most `limit` squares away.
function nextJunction(m, cell, dir, limit) {
  for (let i = 0; i < limit; i++) {
    cell = step(m, cell, dir);
    const ways = exits(m, cell).filter(d => d !== back(dir));
    if (ways.length > 1) return { cell, from: dir };
    dir = ways[0];
  }
  return null;
}
// On a retry the Feed commits to one exit it actually saw during the previous run.
function rematchFork(G) {
  const eligible = c => step(G.m, c.cell, c.dir) !== G.bed;
  return G.choices.findLast(c => c.hit && eligible(c)) ?? G.choices.findLast(eligible) ?? null;
}
// The guess is made, and shown as a trap, BEFORE you reach the junction.
function lookAhead(G, events) {
  const { m, me, forecast } = G;
  if (me.dir === null) return;
  const j = nextJunction(m, me.cell, me.dir, G.rules.ahead);
  if (!j || (forecast?.cell === j.cell && forecast.from === j.from)) return;
  const s = situation(G, j.cell, j.from);
  const memory = G.memory?.cell === j.cell && s.legal.includes(G.memory.dir);
  const guess = predict(G.brain, s);
  if (memory) {
    // The remembered move overrides the normal vote. Keep the learned odds for speed bonuses.
    guess.dir = G.memory.dir;
    guess.why = 'memory';
  }
  const cell = step(m, j.cell, guess.dir);
  G.forecast = { ...j, s, guess, memory, trap: null };
  if (G.filter > 0 || cell === G.bed || cell === me.cell) return;
  if (memory) G.traps = G.traps.filter(t => !s.legal.some(d => t.cell === step(m, j.cell, d)));
  else if (G.sinceTrap < G.rules.cool || G.traps.some(t => t.cell === cell)) return;
  G.sinceTrap = 0;
  G.forecast.trap = { cell, junction: j.cell, left: 5, guess, s };
  G.traps.push(G.forecast.trap);
  events.push({ type: 'trap', guess, memory });
}
// A decoy follows the Feed's own prediction, including the next forks.
// It can lure phones, but never picks up homework or protects the real runner on contact.
function splitEcho(G, forecast, events) {
  const { m } = G, route = [forecast.cell];
  let dir = forecast.guess.dir, hist = [...G.hist, dir].slice(-3);
  for (let i = 0; i < 7; i++) {
    const cell = step(m, route.at(-1), dir);
    route.push(cell);
    const ways = exits(m, cell).filter(d => d !== back(dir));
    if (ways.length === 1) dir = ways[0];
    else {
      dir = predict(G.brain, situation(G, cell, dir, hist)).dir;
      hist = [...hist, dir].slice(-3);
    }
  }
  G.echo = { route, age: 0, cell: route[0], dir: forecast.guess.dir, t: 0 };
  G.echoes++;
  G.traps = G.traps.filter(t => t !== forecast.trap);
  if (forecast.memory) { G.charges++; G.brokeLoop = true; }
  events.push({ type: 'echo', bonus: forecast.memory });
}
function advanceEcho(G, dt) {
  const e = G.echo;
  if (!e) return;
  const pos = (e.age += dt) * RUN, i = Math.floor(pos);
  if (i >= e.route.length - 1) { G.echo = null; return; }
  e.cell = e.route[i]; e.t = pos - i;
  e.dir = exits(G.m, e.cell).find(d => step(G.m, e.cell, d) === e.route[i + 1]);
}
function turned(G, cell, from, dir, events) {
  if (from === null || dir === back(from)) return;
  const f = G.forecast?.cell === cell && G.forecast.from === from ? G.forecast : null;
  const s = f?.s ?? situation(G, cell, from);
  if (s.legal.length < 2) return;
  if (f) {
    const hit = f.guess.dir === dir;
    if (G.n !== BATTLE) G.choices.push({ cell, from, dir, hit, legal: s.legal });
    if (f.memory) G.memory = null;
    G.turns++; G.brain.turns++; G.trail.push(hit);
    if (hit) { G.called++; G.brain.hits++; }
    else {
      const odds = f.guess.odds[dir], rare = odds <= RARE;
      if (rare) { G.boost = .9; G.rarest = Math.min(G.rarest, odds); if (G.n === BATTLE) G.charges = Math.min(3, G.charges + .5); }
      if (f.memory || (f.trap && G.traps.includes(f.trap))) splitEcho(G, f, events);
      if (rare) events.push({ type: 'dodge', odds, rare });
    }
    G.forecast = null;
  }
  learn(G.brain, s, dir);
  G.hist = [...G.hist, dir].slice(-3);
}
function chooseWay(G, from, events) {
  const { m, me } = G, ways = exits(m, me.cell);
  const onward = from === null ? [] : ways.filter(d => d !== back(from));
  const wanted = G.want !== null && G.wantAge < .7 && ways.includes(G.want);
  me.dir = wanted ? G.want : ways.includes(from) ? from : onward.length === 1 ? onward[0] : null;
  if (wanted) G.want = null;
  if (me.dir === null) return;
  turned(G, me.cell, from, me.dir, events);
  G.facing = me.dir;
}
function arrive(G, events) {
  const { me } = G;
  if (G.pages.delete(me.cell)) events.push({ type: G.pages.size ? 'page' : 'open' });
  const trap = G.traps.find(t => t.cell === me.cell);
  if (trap) G.traps = G.traps.filter(t => t !== trap);
  if (trap && G.fast <= 0) { G.slow = 1.4; G.hits++; events.push({ type: 'caughtTurn', trap }); }
  if (me.cell === G.bed) { if (!G.pages.size) { G.over = 'bed'; events.push({ type: 'bed' }); } else events.push({ type: 'locked' }); }
}
function movePlayer(G, dt, events) {
  const { m, me } = G;
  let go = RUN * (G.fast > 0 ? 1.7 : G.slow > 0 ? .3 : G.boost > 0 ? 1.35 : 1) * dt;
  if (me.dir !== null && me.t > 0 && G.want === back(me.dir) && G.sinceFlip > .3) { // turn round mid-corridor, but not every frame
    me.cell = step(m, me.cell, me.dir); me.dir = back(me.dir); me.t = 1 - me.t; G.want = null; G.sinceFlip = 0; G.facing = me.dir; G.forecast = null;
    lookAhead(G, events);
  }
  if (me.dir === null) { chooseWay(G, G.facing ?? null, events); lookAhead(G, events); }
  while (go > 0 && me.dir !== null && !G.over) {
    const need = 1 - me.t;
    if (go < need) { me.t += go; return; }
    go -= need;
    const from = me.dir;
    me.cell = step(m, me.cell, from); me.t = 0;
    arrive(G, events);
    if (!G.over) { chooseWay(G, from, events); lookAhead(G, events); }
  }
}
// The tablet does not follow you. It runs your next turns through the brain and goes there first.
function predictedSpot(G) {
  let { cell, dir } = G.me, hist = G.hist;
  if (dir === null) return cell;
  for (let i = 0; i < 8; i++) {
    cell = step(G.m, cell, dir);
    const ways = exits(G.m, cell).filter(d => d !== back(dir));
    if (ways.length > 1) { dir = predict(G.brain, situation(G, cell, dir, hist)).dir; hist = [...hist, dir].slice(-3); }
    else dir = ways[0];
  }
  return cell;
}
function moveFoe(G, foe, dt) {
  const { m, me } = G;
  // Far behind, off your screen, a screen hurries: a deep maze must not let you simply outrun it.
  let go = dt * (foe.behind > 11 ? 4.9 : foe.kind === 'phone' ? Math.min(4.8, G.rules.phone + G.time * .012) : G.rules.tablet);
  while (go > 0) {
    if (foe.dir === null) {
      let target = me.dir !== null && me.t > .5 ? step(m, me.cell, me.dir) : me.cell;
      if (G.hidden <= 0 && G.echo && foe.kind === 'phone') target = G.echo.route[Math.min(7, Math.floor(G.echo.age * RUN) + 2)];
      else if (G.hidden > 0) target = G.lastSeen;
      let dist = distances(m, [target]);
      foe.behind = dist[foe.cell];
      if (G.hidden <= 0 && foe.kind === 'tablet' && dist[foe.cell] > 4) dist = distances(m, [predictedSpot(G)]);
      if (dist[foe.cell] === 0) return;
      foe.dir = exits(m, foe.cell).sort((a, b) => dist[step(m, foe.cell, a)] - dist[step(m, foe.cell, b)])[0];
    }
    const need = 1 - foe.t;
    if (go < need) { foe.t += go; return; }
    go -= need; foe.cell = step(m, foe.cell, foe.dir); foe.t = 0; foe.dir = null;
  }
}
function tickRunner(G, dt, events) {
  G.time += dt; G.sinceTrap += dt; G.sinceFlip += dt; G.wantAge += dt; G.slow -= dt; G.stun -= dt; G.fast -= dt; G.boost -= dt; G.hidden -= dt; G.filter -= dt;
  G.traps = G.traps.filter(t => (t.left -= dt) > 0);
  advanceEcho(G, dt);
  movePlayer(G, dt, events);
}
function chase(G, foe, dt, events) {
  foe.nap = (foe.nap || 0) - dt;
  if (G.stun <= 0 && foe.nap <= 0) moveFoe(G, foe, dt);
  const [x, y] = place(G.m, G.me), [fx, fy] = place(G.m, foe);
  foe.gap = Math.hypot(fx - x, fy - y);
  if (foe.gap >= .55 || G.stun > 0 || G.hidden > 0 || foe.nap > 0) return;
  G.over = 'caught'; G.by = foe.kind;
  G.left = distances(G.m, goals(G))[G.me.cell];
  events.push({ type: 'caught' });
}
function tick(G, dt) {
  const events = [];
  if (G.over) return events;
  tickRunner(G, dt, events);
  for (const foe of G.foes) if (!G.over) chase(G, foe, dt, events);
  return events;
}

/* ---------- battle ----------
   Two nights on one seed: same maze, same start, same homework, same bed. Each runner has a phone
   that hunts only them, until they Send it: then it hunts their rival for a while. */
const SEND = 7;
function newBattle(seed, heroes, brains) {
  const players = heroes.map((hero, i) => newNight(BATTLE, seed, brains[i], hero));
  const foes = players.map((p, owner) => ({ ...p.foes[0], owner, sent: 0 }));
  for (const p of players) { p.foes = foes; p.m = players[0].m; p.charges = 1; }
  return { players, foes };
}
const prey = foe => foe.sent > 0 ? 1 - foe.owner : foe.owner;
function tickBattle(B, dt) { // returns the events of each player
  const events = [[], []];
  // Both runners move before anyone is judged, so a photo finish does not favour player one.
  B.players.forEach((p, i) => tickRunner(p, dt, events[i]));
  if (B.players.some(p => p.over)) return events;
  for (const foe of B.foes) { foe.sent -= dt; chase(B.players[prey(foe)], foe, dt, events[prey(foe)]); }
  return events;
}
function send(B, i) {
  const p = B.players[i], hunting = B.foes.filter(f => prey(f) === i);
  if (p.charges < 1 || !hunting.length || B.players.some(q => q.over)) return false;
  p.charges--;
  for (const f of hunting) { f.sent = f.owner === i ? SEND : 0; f.nap = .6; } // a beat of warning before it turns
  return true;
}
// 0 or 1 for the winner, null for a draw, undefined while the round is on.
function winner({ players: [a, b] }) {
  if (!a.over && !b.over) return undefined;
  const score = p => p.over === 'bed' ? 1 : p.over === 'caught' ? -1 : 0;
  return score(a) === score(b) ? null : score(a) > score(b) ? 0 : 1;
}
function press(G, dir) { G.want = dir; G.wantAge = 0; }
// One skill per runner. Each returns the events it caused.
function clearAlerts(G) {
  G.traps = [];
  if (G.forecast?.memory) G.forecast.trap = null;
  else G.forecast = null;
}
const SKILLS = {
  kiko(G) { G.stun = 3; clearAlerts(G); return []; },     // Do Not Disturb: every screen sleeps
  mochi(G) { G.fast = 2.5; G.slow = 0; return []; },                       // Zoomies: faster, and traps do nothing
  boo(G) { G.hidden = 3; G.lastSeen = G.me.cell; return []; },             // Boo: they search where you were
  bolt(G) { G.filter = 9; clearAlerts(G); G.slow = 0; return []; }, // Spam filter: no traps
  nana(G) {                                                                // Slipper: the closest screen flies home
    const foe = [...G.foes].sort((a, b) => a.gap - b.gap)[0], from = place(G.m, foe);
    Object.assign(foe, { cell: foe.home, dir: null, t: 0, nap: 2 });
    return [{ type: 'slipper', from }];
  },
  hoot(G) {                                                                // Blink: five squares ahead, over anything
    const { m, me } = G, events = [];
    let dir = me.dir ?? G.facing ?? exits(m, me.cell)[0], cell = me.cell;
    for (let i = 0; i < 5; i++) {
      const ways = exits(m, cell).filter(d => d !== back(dir));
      if (!ways.includes(dir)) { if (ways.length > 1 && i) break; dir = ways[0]; }
      cell = step(m, cell, dir);
      if (G.pages.delete(cell)) events.push({ type: G.pages.size ? 'page' : 'open' });
      if (cell === G.bed && !G.pages.size) break;
    }
    Object.assign(me, { cell, dir: null, t: 0 }); G.facing = dir; G.forecast = null;
    arrive(G, events);
    return events;
  },
};
function useSkill(G) {
  if (!G.charges || G.over) return null;
  G.charges--;
  return SKILLS[G.hero](G);
}
const stars = G => G.over === 'bed' ? 1 + (G.hits === 0) + (G.time <= G.par) : 0;

if (typeof module !== 'undefined') module.exports = { NAMES, seeded, step, exits, back, distances, makeMaze, newBrain, predict, learn, rematchFork, newNight, tick, press, useSkill, SKILLS, stars, goals, place, newBattle, tickBattle, send, prey, winner };
