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
// Story runner unlocks (levels cleared required) and riddle levels requiring a specific runner.
// Every riddle level strictly follows the level that unlocks its required runner.
const UNLOCK_AT = { kiko: 0, mochi: 2, bolt: 4, nana: 7, hoot: 9, boo: 12 };
const RIDDLES = { 4: 'bolt', 7: 'nana', 9: 'mochi', 10: 'hoot', 13: 'boo' };
function nightRules(n) {
  if (n === BATTLE) return { size: 21, deep: 29, pages: 0, phone: 3.45, tablet: 0, ahead: 4, cool: 2, dark: false };
  if (n >= 5) {
    // The second and third regions add roaming watches and vary sight, speed and route length.
    const [size,deep,pages,catchers,phone,tablet,cool,dark] = [
      [19,31,3,3,3.05,1.9,1.8,false],
      [21,33,3,3,3.15,2.1,1.7,false],
      [19,35,3,3,3.15,2.0,1.7,true],
      [21,35,4,3,3.25,2.2,1.6,false],
      [21,37,4,4,3.25,2.3,1.6,false],
      [23,37,4,4,3.3,2.35,1.5,false],
      [21,37,4,4,3.25,2.35,1.5,true],
      [23,39,4,4,3.4,2.45,1.45,false],
      [23,41,4,5,3.35,2.45,1.45,false],
      [23,41,4,5,3.4,2.5,1.4,true]
    ][Math.min(9,n-5)];
    const extra = Math.max(0,n-14);
    return {size,deep,pages,catchers,phone:Math.min(4.5,phone+.08*extra),tablet:Math.min(3.5,tablet+.08*extra),
      ahead:3,cool,dark:extra ? extra%3 === 0 : dark};
  }
  const at = list => list[n];
  return {
    size: at([15, 17, 19, 19, 21]), deep: at([19, 25, 29, 33, 37]), pages: at([2, 3, 3, 3, 3, 4]), // every night goes deeper
    catchers: n < 2 ? 1 : 2, phone: at([3.1, 3.5, 2.9, 3.1, 3.35]), tablet: n >= 2 ? Math.min(3.6, 1.4 + n * .22) : 0,
    ahead: at([4, 4, 3, 3, 3]),   // squares of warning before a predicted junction
    cool: at([2.45, 1.85, 1.65, 1.55, 1.25]),  // seconds between traps
    dark: n === 3,
  };
}
function newNight(n, seed, brain, hero = 'kiko', custom = null, shuffle = null, riddleHero = null) { // shuffle: same maze, homework somewhere new
  const rules = nightRules(n);
  if (custom) {
    rules.catchers = custom.catchers;
    rules.dark = custom.dark;
    rules.pace = custom.pace;
  }
  const rand = seeded(seed), m = makeMaze(rules.size, rules.deep, rand), { size, deep } = m;
  const cells = m.open.flatMap((o, c) => o ? [c] : []), odd = () => 1 + 2 * Math.floor(rand() * (size >> 1));
  // You start at the surface, the bed is at the bottom, and there is homework at every depth between.
  const start = size + odd(), away = distances(m, [start]), bed = (deep - 2) * size + odd(), pages = new Set(), pick = shuffle ?? rand;
  for (let gap = 6, tries = 0; pages.size < rules.pages; tries++) {
    if (tries === 200) { gap--; tries = 0; }
    const c = cells[Math.floor(pick() * cells.length)], near = distances(m, [start, bed, ...pages]);
    if (near[c] >= gap && Math.floor(c / size / deep * rules.pages) === pages.size) pages.add(c);
  }
  // Par: a clean greedy route, with room left for running away
  let route = 0, at = start;
  for (const left = new Set(pages); left.size;) { const d = distances(m, [at]); at = [...left].sort((a, b) => d[a] - d[b])[0]; route += d[at]; left.delete(at); }
  route += distances(m, [at])[bed];
  const near = [...cells].sort((a, b) => away[a] - away[b]), lurk = squares => near.find(c => away[c] >= squares);
  const startCharges = riddleHero === 'boo' && hero === 'boo' ? 2 : (hero === 'boo' || hero === 'nana' || n < 2 ? 1 : n < 4 ? 2 : 3);
  const G = {
    n, rules, m, brain, hero, pages, bed, me: { cell: start, dir: null, t: 0 }, want: null, wantAge: 0, hist: [], traps: [], forecast: null,
    foes: [{ kind: 'phone', cell: lurk(14), dir: null, t: 0 }], time: 0, nextWave: 7, sinceTrap: rules.cool - .5, echo: null, echoes: 0, sinceFlip: 1, slow: 0, stun: 1.5, charges: startCharges, fast: 0, boost: 0, hidden: 0, filter: 0,
    riddle: riddleHero ? { hero: riddleHero, solved: false } : null,
    turns: 0, called: 0, hits: 0, trail: [], choices: [], memory: null, brokeLoop: false, rarest: 1, par: Math.ceil(route / RUN * 2.5), over: null,
  };
  if (rules.catchers > 1) {
    rules.tablet ||= 1.95;
    G.foes.push({ kind: 'tablet', cell: lurk(deep) ?? near.at(-1), dir: null, t: 0 });
  }
  // Watches patrol separate stretches of the maze and chase locally, avoiding a stack of phones.
  for (let i = 2; i < rules.catchers; i++) {
    const y = Math.floor(deep * (i-1) / (rules.catchers-1));
    const free = near.filter(c => away[c] >= 8 && c !== bed && !pages.has(c) && !G.foes.some(f => f.cell === c));
    const row = free.filter(c => Math.abs(Math.floor(c/size) - y) <= 2);
    const cell = (row.length ? row : free).at(-1), dist = distances(m,[cell]);
    const far = free.find(c => dist[c] >= 5 && dist[c] <= 8) ?? start;
    G.foes.push({ kind:'watch', cell, far, dir:null, t:0, outbound:true });
  }
  for (const f of G.foes) f.home = f.cell;
  return G;
}
const place = (m, a) => [a.cell % m.size + (a.dir === null ? 0 : DX[a.dir] * a.t), Math.floor(a.cell / m.size) + (a.dir === null ? 0 : DY[a.dir] * a.t)];
const goals = G => G.flags ? G.flags.filter(f => f.owner !== G.id).map(f => f.cell) : G.pages.size ? [...G.pages] : [G.bed];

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
  const riddleRecharge = G.riddle && !G.riddle.solved && G.hero === G.riddle.hero && G.charges === 0;
  if (forecast.memory || riddleRecharge) { G.charges++; if (forecast.memory) G.brokeLoop = true; }
  events.push({ type: 'echo', bonus: forecast.memory || riddleRecharge });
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
    if (G.n !== BATTLE) G.choices.push({ cell, from, dir, hit, legal: s.legal, why: f.guess.why, sure: f.guess.sure, toward: s.toward.includes(dir), prev: s.hist.at(-1) });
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
  if (trap && !trap.warning && G.fast <= 0) { G.slow = 1.4; G.hits++; events.push({ type: 'caughtTurn', trap }); }
  if (!G.flags && me.cell === G.bed) {
    if (G.pages.size) events.push({ type: 'locked' });
    else if (G.riddle && !G.riddle.solved) {
      if ((G.riddle.hero === 'mochi' && G.fast > 0) || (G.riddle.hero === 'boo' && G.hidden > 0)) {
        G.riddle.solved = true;
        events.push({ type: 'riddleSolved', hero: G.riddle.hero });
        G.over = 'bed'; events.push({ type: 'bed' });
      } else {
        events.push({ type: 'riddleBlocked', hero: G.riddle.hero, rightHero: G.hero === G.riddle.hero });
      }
    } else { G.over = 'bed'; events.push({ type: 'bed' }); }
  }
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
  if (foe.kind === 'watch') go = dt * (foe.hunting ? 3.3 : 1.85);
  go *= G.rules.pace ?? 1;
  while (go > 0) {
    if (foe.dir === null) {
      let target = me.dir !== null && me.t > .5 ? step(m, me.cell, me.dir) : me.cell;
      if (G.hidden <= 0 && G.echo && foe.kind === 'phone') target = G.echo.route[Math.min(7, Math.floor(G.echo.age * RUN) + 2)];
      else if (G.hidden > 0) target = G.lastSeen;
      let dist = distances(m, [target]);
      foe.behind = dist[foe.cell];
      if (G.hidden <= 0 && foe.kind === 'tablet' && dist[foe.cell] > 4) dist = distances(m, [predictedSpot(G)]);
      if (foe.kind === 'watch') {
        foe.hunting = G.hidden <= 0 && dist[foe.cell] <= 6;
        if (!foe.hunting) {
          if (foe.cell === (foe.outbound ? foe.far : foe.home)) foe.outbound = !foe.outbound;
          dist = distances(m, [foe.outbound ? foe.far : foe.home]);
        }
      }
      if (dist[foe.cell] === 0) return;
      foe.dir = exits(m, foe.cell).sort((a, b) => dist[step(m, foe.cell, a)] - dist[step(m, foe.cell, b)])[0];
    }
    const need = 1 - foe.t;
    if (go < need) { foe.t += go; return; }
    go -= need; foe.cell = step(m, foe.cell, foe.dir); foe.t = 0; foe.dir = null;
  }
}
// Group alerts cover likely approaches to a goal. Their warning phase is safe to cross.
function groupAlert(G, events) {
  if (G.n < 1 || G.time < G.nextWave || G.filter > 0 || G.stun > 0) return;
  G.nextWave = G.time + (G.n < 3 ? 9 : 6);
  const { m } = G, from = distances(m, [G.me.cell]), toward = distances(m, goals(G));
  const ahead = distances(m, [predictedSpot(G)]);
  const candidates = m.open.flatMap((o, c) => o && from[c] >= 5 && from[c] <= 10 &&
    !G.pages.has(c) && c !== G.bed && exits(m,c).length === 2 &&
    !G.traps.some(t => t.cell === c || t.junction === c) ? [c] : []);
  const risk = c => ahead[c] + .55 * toward[c];
  candidates.sort((a,b) => risk(a) - risk(b));
  const wave = [];
  for (const cell of candidates) {
    if (wave.some(c => Math.abs(c % m.size - cell % m.size) + Math.abs(Math.floor(c/m.size) - Math.floor(cell/m.size)) < 4)) continue;
    G.traps.push({ cell, left: 4.5, warning: 1, group: true });
    wave.push(cell);
    if (wave.length === (G.n < 3 ? 2 : G.n === 3 ? 3 : 4)) break;
  }
  if (wave.length) events.push({ type: 'wave', count: wave.length });
}
function tickRunner(G, dt, events) {
  G.time += dt; G.sinceTrap += dt; G.sinceFlip += dt; G.wantAge += dt; G.slow -= dt; G.stun -= dt; G.fast -= dt; G.boost -= dt; G.hidden -= dt; G.filter -= dt;
  groupAlert(G, events);
  G.traps = G.traps.filter(t => {
    if (t.warning) t.warning = Math.max(0, t.warning - dt);
    return (t.left -= dt) > 0;
  });
  advanceEcho(G, dt);
  movePlayer(G, dt, events);
}
function chase(G, foe, dt, events) {
  foe.nap = (foe.nap || 0) - dt;
  if (G.stun <= 0 && foe.nap <= 0) moveFoe(G, foe, dt);
  const [x, y] = place(G.m, G.me), [fx, fy] = place(G.m, foe);
  foe.gap = Math.hypot(fx - x, fy - y);
  if (foe.gap >= .55 || G.stun > 0 || G.hidden > 0 || foe.nap > 0) return;
  if (G.flags) {
    G.deaths++; G.respawn = 2; G.want = null; G.echo = null;
    G.traps = []; G.forecast = null;
    events.push({ type: 'down' });
    return;
  }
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

/* ---------- Flag battle ----------
   Each half of the arena is a rotated copy of the other, with a shared central lane.
   The host resolves both moves before awarding flags or points. */
const SEND = 7, ROUND_SECONDS = 60;
function newBattle(seed, heroes, brains, guards = 2) {
  guards = Math.max(2, Math.min(5, Math.floor(guards) || 2));
  const players = heroes.map((hero, i) => newNight(BATTLE, seed, brains[i], hero));
  const { size, deep } = players[0].m, mid = (deep - 1) / 2, rand = seeded(seed);
  const half = makeMaze(size, mid + 1, rand).open.slice(0, mid * size);
  const lane = Array.from({length: size}, (_, x) => x > 0 && x < size - 1);
  const m = { size, deep, open: [...half, ...lane, ...half.slice().reverse()] };
  const mirror = cell => m.open.length - 1 - cell;
  const top = [3, 9, 17].map(x => (rand() < .5 ? 5 : 7) * size + x);
  const flags = [...top, ...[3, 10, 17].map(x => mid * size + x), ...top.map(mirror)]
    .map(cell => ({ cell, owner: null }));
  const foes = players.map((p, owner) => {
    const home = owner ? mirror(11 * size + 9) : 11 * size + 9;
    return { kind: 'phone', cell: home, home, owner, sent: 0, dir: null, t: 0 };
  });
  if (guards >= 4) {
    for (const owner of [0,1]) {
      const home = owner ? mirror(9*size+17) : 9*size+17;
      foes.push({kind:'tablet',cell:home,home,owner,sent:0,dir:null,t:0});
    }
    for (const p of players) p.rules.tablet = 2.15;
  }
  if (guards === 3 || guards === 5) {
    // An odd guard patrols the shared centre lane and hunts whichever rival comes closest.
    foes.push({
      kind: 'watch', cell: mid * size + 10, home: mid * size + 4, far: mid * size + 16,
      owner: null, target: null, sentTo: null, hunting: false, outbound: rand() < .5, sent: 0, dir: null, t: 0,
    });
  }
  players.forEach((p,id) => {
    const spawn = id ? mirror(size + 1) : size + 1;
    Object.assign(p, { id, m, spawn, flags, foes, bed: -1, charges: 1, respawn: 0, deaths: 0, caps: 0 });
    p.me.cell = spawn;
  });
  return { players, foes, flags, points: [0,0], elapsed: 0 };
}
const prey = foe => foe.owner === null ? (foe.sent > 0 ? foe.sentTo : foe.target) : (foe.sent > 0 ? 1 - foe.owner : foe.owner);
function moveBattleWatch(B, foe, dt) {
  const m = B.players[0].m;
  let go = dt * (foe.hunting ? 3.3 : 1.85);
  while (go > 0) {
    if (foe.dir === null) {
      let dist;
      if (foe.hunting && foe.target !== null) {
        const p = B.players[foe.target], me = p.me;
        const target = me.dir !== null && me.t > .5 ? step(m, me.cell, me.dir) : me.cell;
        dist = distances(m, [target]);
      } else {
        if (foe.cell === (foe.outbound ? foe.far : foe.home)) foe.outbound = !foe.outbound;
        dist = distances(m, [foe.outbound ? foe.far : foe.home]);
      }
      if (dist[foe.cell] === 0) return;
      foe.dir = exits(m, foe.cell).sort((a, b) => dist[step(m, foe.cell, a)] - dist[step(m, foe.cell, b)])[0];
    }
    const need = 1 - foe.t;
    if (go < need) { foe.t += go; return; }
    go -= need; foe.cell = step(m, foe.cell, foe.dir); foe.t = 0; foe.dir = null;
  }
}
function tickBattle(B, dt) {
  const events = [[], []];
  if (B.elapsed >= ROUND_SECONDS) return events;
  dt = Math.min(dt, ROUND_SECONDS - B.elapsed);
  B.players.forEach((p, i) => {
    if (p.respawn <= 0) return tickRunner(p, dt, events[i]);
    p.respawn = Math.max(0, p.respawn - dt);
    if (!p.respawn) {
      Object.assign(p.me, { cell: p.spawn, dir: null, t: 0 });
      Object.assign(p, { facing: null, slow: 0, boost: 0, stun: 2.5, sinceTrap: 0, hist: [], want: null });
      events[i].push({ type: 'respawn' });
    }
  });
  for (const foe of B.foes) {
    foe.sent = Math.max(0, foe.sent - dt);
    if (foe.owner !== null) {
      const i = prey(foe);
      if (!B.players[i].respawn) chase(B.players[i], foe, dt, events[i]);
      continue;
    }
    // Neutral centre watch: chases whoever is sent or closest within sight, and catches either rival.
    foe.nap = (foe.nap || 0) - dt;
    if (foe.sent > 0 && foe.sentTo !== null && !B.players[foe.sentTo].respawn) {
      foe.target = foe.sentTo; foe.hunting = true;
    } else {
      foe.sent = 0; foe.sentTo = null;
      const dist = distances(B.players[0].m, [foe.cell]);
      let best = null, bestD = 7;
      for (let i = 0; i < 2; i++) {
        const p = B.players[i];
        if (p.respawn || p.hidden > 0 || p.stun > 0) continue;
        const d = dist[p.me.cell];
        if (d < bestD || (d === bestD && foe.target === i)) { bestD = d; best = i; }
      }
      foe.target = best; foe.hunting = best !== null;
    }
    const stunned = foe.target !== null && B.players[foe.target].stun > 0;
    if (foe.nap <= 0 && !stunned) moveBattleWatch(B, foe, dt);
    const m = B.players[0].m, [fx, fy] = place(m, foe);
    foe.gap = Infinity;
    for (let i = 0; i < 2; i++) {
      const p = B.players[i];
      if (p.respawn) continue;
      const [x, y] = place(m, p.me), gap = Math.hypot(fx - x, fy - y);
      if (foe.target === i || foe.target === null) foe.gap = Math.min(foe.gap, gap);
      if (gap < .55 && p.stun <= 0 && p.hidden <= 0 && foe.nap <= 0) {
        p.deaths++; p.respawn = 2; p.want = null; p.echo = null;
        p.traps = []; p.forecast = null;
        if (foe.sentTo === i) { foe.sent = 0; foe.sentTo = null; }
        events[i].push({ type: 'down' });
      }
    }
  }
  for (const flag of B.flags) {
    const [a,b] = B.players.map(p => !p.respawn && p.me.cell === flag.cell && p.me.t < .5);
    if (a === b) continue;
    const i = a ? 0 : 1;
    if (flag.owner === i) continue;
    events[i].push({ type: 'capture', cell: flag.cell, stolen: flag.owner !== null });
    if (flag.owner !== null) events[1-i].push({ type: 'lostFlag', cell: flag.cell });
    flag.owner = i; B.players[i].caps++;
  }
  const prev = Math.floor(B.elapsed);
  B.elapsed = Math.min(ROUND_SECONDS, B.elapsed + dt);
  if (B.elapsed > ROUND_SECONDS - 1e-8) B.elapsed = ROUND_SECONDS;
  if (Math.floor(B.elapsed) > prev) {
    for (const f of B.flags) if (f.owner !== null) B.points[f.owner]++;
  }
  return events;
}
function send(B, i) {
  const p = B.players[i], hunting = B.foes.filter(f => prey(f) === i);
  if (p.charges < 1 || p.respawn || !hunting.length || B.elapsed >= ROUND_SECONDS) return false;
  p.charges--;
  for (const f of hunting) {
    if (f.owner === null) { f.sent = SEND; f.sentTo = 1 - i; f.target = 1 - i; f.hunting = true; }
    else f.sent = f.owner === i ? SEND : 0;
    f.nap = .6;
  }
  return true;
}
function winner(B) {
  if (B.elapsed < ROUND_SECONDS) return undefined;
  return B.points[0] === B.points[1] ? null : B.points[0] > B.points[1] ? 0 : 1;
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
  mochi(G) {
    G.fast = 2.5; G.slow = 0;
    const events = [];
    if (G.riddle?.hero === 'mochi' && !G.riddle.solved && !G.pages.size && G.me.cell === G.bed) {
      G.riddle.solved = true; events.push({ type: 'riddleSolved', hero: 'mochi' });
      G.over = 'bed'; events.push({ type: 'bed' });
    }
    return events;
  },
  boo(G) {
    G.hidden = 3; G.lastSeen = G.me.cell;
    const events = [];
    if (G.riddle?.hero === 'boo' && !G.riddle.solved && !G.pages.size && G.me.cell === G.bed) {
      G.riddle.solved = true; events.push({ type: 'riddleSolved', hero: 'boo' });
      G.over = 'bed'; events.push({ type: 'bed' });
    }
    return events;
  },
  bolt(G) {
    G.filter = 9; clearAlerts(G); G.slow = 0;
    const events = [];
    if (G.riddle?.hero === 'bolt' && !G.riddle.solved) {
      G.riddle.solved = true; events.push({ type: 'riddleSolved', hero: 'bolt' });
      if (!G.pages.size && G.me.cell === G.bed) { G.over = 'bed'; events.push({ type: 'bed' }); }
    }
    return events;
  },
  nana(G) {                                                                // Slipper: the closest screen flies home
    const foe = [...G.foes].sort((a, b) => (a.gap ?? Infinity) - (b.gap ?? Infinity))[0], from = place(G.m, foe);
    Object.assign(foe, { cell: foe.home, dir: null, t: 0, nap: 2 });
    const events = [{ type: 'slipper', from }];
    if (G.riddle?.hero === 'nana' && !G.riddle.solved) {
      G.riddle.solved = true; events.push({ type: 'riddleSolved', hero: 'nana' });
      if (!G.pages.size && G.me.cell === G.bed) { G.over = 'bed'; events.push({ type: 'bed' }); }
    }
    return events;
  },
  hoot(G) {                                                                // Blink: five squares ahead, over anything
    const { m, me } = G, events = [];
    if (G.riddle?.hero === 'hoot' && !G.riddle.solved) {
      G.riddle.solved = true; events.push({ type: 'riddleSolved', hero: 'hoot' });
    }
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

if (typeof module !== 'undefined') module.exports = { NAMES, seeded, step, exits, back, distances, makeMaze, newBrain, predict, learn, nightRules, rematchFork, newNight, tick, press, useSkill, SKILLS, UNLOCK_AT, RIDDLES, stars, goals, place, newBattle, tickBattle, send, prey, winner };
