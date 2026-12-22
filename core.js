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
  const dist = Array(m.size * m.size).fill(Infinity), queue = [...goals];
  for (const g of goals) dist[g] = 0;
  for (const c of queue) for (const d of exits(m, c)) {
    const n = step(m, c, d);
    if (dist[n] === Infinity) { dist[n] = dist[c] + 1; queue.push(n); }
  }
  return dist;
}
function makeMaze(size, rand) {
  const m = { size, open: Array(size * size).fill(false) };
  const pick = list => list[Math.floor(rand() * list.length)];
  const inside = (c, d) => { const x = c % size + DX[d] * 2, y = Math.floor(c / size) + DY[d] * 2; return x > 0 && y > 0 && x < size - 1 && y < size - 1; };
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
  for (let y = 1; y < size; y += 2) for (let x = 1; x < size; x += 2) {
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
  return { dir: s.legal[top], sure: sum ? mix[top] / sum : 1 / s.legal.length, why: loudest?.name, share: loudest?.p[top] };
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
function nightRules(n) { // 0 = Monday ... 4 = Friday, then overtime
  const at = list => list[Math.min(n, list.length - 1)], extra = Math.max(0, n - 4);
  return {
    size: at([11, 13, 15, 15, 17]), pages: at([2, 3, 3, 3, 3, 4]),
    phone: Math.min(4.7, at([3.1, 3.5, 2.9, 3.1, 3.5]) + extra * .1), tablet: n >= 2 ? Math.min(3.6, 1.4 + n * .22) : 0,
    ahead: at([4, 4, 3, 3, 3]),   // squares of warning before a predicted junction
    cool: at([3, 2, 2, 2, 1.4]),  // seconds between traps
    dark: n === 3 || (n > 5 && n % 3 === 0),
  };
}
function newNight(n, seed, brain, hero = 'kiko') {
  const rules = nightRules(n), rand = seeded(seed), m = makeMaze(rules.size, rand), { size } = m;
  const cells = m.open.flatMap((o, c) => o ? [c] : []);
  const corners = [size + 1, 2 * size - 2, (size - 2) * size + 1, (size - 1) * size - 2];
  const start = corners.splice(Math.floor(rand() * 4), 1)[0], away = distances(m, [start]);
  const bed = corners[Math.floor(rand() * 3)], pages = new Set();
  for (let gap = 5, tries = 0; pages.size < rules.pages; tries++) {
    if (tries === 200) { gap--; tries = 0; }
    const c = cells[Math.floor(rand() * cells.length)], near = distances(m, [start, bed, ...pages]);
    if (near[c] >= gap) pages.add(c);
  }
  // Par: a clean greedy route, with room left for running away
  let route = 0, at = start;
  for (const left = new Set(pages); left.size;) { const d = distances(m, [at]); at = [...left].sort((a, b) => d[a] - d[b])[0]; route += d[at]; left.delete(at); }
  route += distances(m, [at])[bed];
  const far = [...cells].sort((a, b) => away[b] - away[a]);
  const G = {
    n, rules, m, brain, hero, pages, bed, me: { cell: start, dir: null, t: 0 }, want: null, wantAge: 0, hist: [], traps: [], forecast: null,
    foes: [{ kind: 'phone', cell: far[0], dir: null, t: 0 }], time: 0, sinceTrap: 0, sinceFlip: 1, slow: 0, stun: 1.5, charges: n < 2 ? 1 : 2, fast: 0, hidden: 0, filter: 0,
    turns: 0, called: 0, hits: 0, par: Math.ceil(route / RUN * 2.5), over: null,
  };
  if (rules.tablet) G.foes.push({ kind: 'tablet', cell: far[Math.floor(far.length * .4)], dir: null, t: 0 });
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
// The guess is made, and shown as a trap, BEFORE you reach the junction.
function lookAhead(G, events) {
  const { m, me, forecast } = G;
  if (me.dir === null) return;
  const j = nextJunction(m, me.cell, me.dir, G.rules.ahead);
  if (!j || (forecast?.cell === j.cell && forecast.from === j.from)) return;
  const s = situation(G, j.cell, j.from), guess = predict(G.brain, s), cell = step(m, j.cell, guess.dir);
  G.forecast = { ...j, s, guess, trap: null };
  if (G.filter > 0 || G.sinceTrap < G.rules.cool || cell === G.bed || cell === me.cell || G.traps.some(t => t.cell === cell)) return;
  G.sinceTrap = 0;
  G.forecast.trap = { cell, left: 5, guess, s };
  G.traps.push(G.forecast.trap);
  events.push({ type: 'trap', guess });
}
function turned(G, cell, from, dir, events) {
  if (from === null || dir === back(from)) return;
  const f = G.forecast?.cell === cell && G.forecast.from === from ? G.forecast : null;
  const s = f?.s ?? situation(G, cell, from);
  if (s.legal.length < 2) return;
  if (f) {
    const hit = f.guess.dir === dir;
    G.turns++; G.brain.turns++;
    if (hit) { G.called++; G.brain.hits++; }
    else if (f.trap) events.push({ type: 'dodge', guess: f.guess });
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
  let go = RUN * (G.fast > 0 ? 1.7 : G.slow > 0 ? .3 : 1) * dt;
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
  let go = dt * (foe.kind === 'phone' ? Math.min(4.8, G.rules.phone + G.time * .012) : G.rules.tablet);
  while (go > 0) {
    if (foe.dir === null) {
      let target = me.dir !== null && me.t > .5 ? step(m, me.cell, me.dir) : me.cell;
      if (G.hidden > 0) target = G.lastSeen;
      let dist = distances(m, [target]);
      if (G.hidden <= 0 && foe.kind === 'tablet' && dist[foe.cell] > 4) dist = distances(m, [predictedSpot(G)]);
      if (dist[foe.cell] === 0) return;
      foe.dir = exits(m, foe.cell).sort((a, b) => dist[step(m, foe.cell, a)] - dist[step(m, foe.cell, b)])[0];
    }
    const need = 1 - foe.t;
    if (go < need) { foe.t += go; return; }
    go -= need; foe.cell = step(m, foe.cell, foe.dir); foe.t = 0; foe.dir = null;
  }
}
function tick(G, dt) {
  const events = [];
  if (G.over) return events;
  G.time += dt; G.sinceTrap += dt; G.sinceFlip += dt; G.wantAge += dt; G.slow -= dt; G.stun -= dt; G.fast -= dt; G.hidden -= dt; G.filter -= dt;
  G.traps = G.traps.filter(t => (t.left -= dt) > 0);
  movePlayer(G, dt, events);
  if (G.over) return events;
  const [x, y] = place(G.m, G.me);
  for (const foe of G.foes) {
    foe.nap = (foe.nap || 0) - dt;
    if (G.stun <= 0 && foe.nap <= 0) moveFoe(G, foe, dt);
    const [fx, fy] = place(G.m, foe);
    foe.gap = Math.hypot(fx - x, fy - y);
    if (foe.gap < .55 && G.stun <= 0 && G.hidden <= 0 && foe.nap <= 0) {
      G.over = 'caught'; G.by = foe.kind;
      G.left = distances(G.m, goals(G))[G.me.cell];
      events.push({ type: 'caught' });
      return events;
    }
  }
  return events;
}
function press(G, dir) { G.want = dir; G.wantAge = 0; }
// One skill per runner. Each returns the events it caused.
const SKILLS = {
  kiko(G) { G.stun = 3; G.traps = []; G.forecast = null; return []; },     // Do Not Disturb: every screen sleeps
  mochi(G) { G.fast = 2.5; G.slow = 0; return []; },                       // Zoomies: faster, and traps do nothing
  boo(G) { G.hidden = 3; G.lastSeen = G.me.cell; return []; },             // Boo: they search where you were
  bolt(G) { G.filter = 9; G.traps = []; G.forecast = null; G.slow = 0; return []; }, // Spam filter: no traps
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

if (typeof module !== 'undefined') module.exports = { NAMES, seeded, step, exits, back, distances, makeMaze, newBrain, predict, learn, newNight, tick, press, useSkill, SKILLS, stars, goals, place };
