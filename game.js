const $ = id => document.getElementById(id);
const SPAN = 720, TILE = 56; // logical height of the board, and of one square
const any = list => list[Math.floor(Math.random() * list.length)];

const REGIONS = ['Sunlit Reef', 'Sunken City', 'The Abyss'];
const NIGHTS = [
  ['Tutorial', 'Grab 2 gold pages, dodge pink AI alerts to send an echo, then reach bed.', 'You fooled the AI and made it to bed!'],
  ['Group Chat', 'The class chat found me. Amber alerts turn red in a second.', 'I muted the chat. A bigger screen lit up.'],
  ['Double Vision', 'My tablet synced with my phone. Now it cuts me off.', 'I pulled both plugs. For a second, silence.'],
  ['Blackout', 'Lights out. Follow the gold glints through the dark.', 'A blue glow leaked under the door.'],
  ['Undertow', 'The Feed welded the bed shut with spam.', 'I left my phone outside. My wrist started buzzing.'],
  ['Wrist Alarm', 'My watch patrols the ruins. Get too close and it gives chase.', 'A message flashed across the glass. “Still up?”'],
  ['Read Receipts', 'I opened the message. Now every screen knows where I am.', 'I switched off read receipts.'],
  ['Ghost Signal', 'A stubborn screen is hogging my pillow in the dark.', 'A row of windows lit up ahead.'],
  ['Infinite Feed', 'One swipe and my notes scattered across the city.', 'I found the last page under a ticking clock.'],
  ['Rush Hour', 'A sticky scroll trap surrounds the bed.', 'The city fell away. Below me, a sea of screens.'],
  ['Freefall', 'A glowing barrier seals the bed at the bottom.', 'I turned off the reminders. Autoplay stayed on.'],
  ['Afterglow', 'The next clip starts in the dark. Follow the gold.', 'I found the autoplay switch.'],
  ['Low Battery', 'One percent left. The Feed is speeding up.', 'The screen went black. My watch took over.'],
  ['Last Call', 'A motion scanner watches the bed. It locks if it sees me.', 'I set the alarm and took off my watch.'],
  ['Lights Out', 'One last dive. Finish the work and leave every screen outside.', 'The phone stayed in the hall. I slept through the night.']
].map(([name,text,end]) => ({name,text,end}));
const RIDDLE_CLUES = {
  bolt: {
    name: 'Spam Seal',
    intro: 'Spam alerts welded your bed shut. Think a robot with a filter could clean it up?',
    wrong: 'Too much spam on the bed... maybe a robot with a filter can clean it up?',
    right: 'Hit Space to run Spam Filter and wipe the bed seal!',
    solved: 'Spam seal wiped! Get to bed!',
  },
  nana: {
    name: 'Bed-Hog Screen',
    intro: 'A screen is refusing to leave your pillow. Wonder whose slipper could send it flying?',
    wrong: 'Someone won’t get off the bed... maybe grandma’s slipper can send it flying?',
    right: 'Hit Space for Flying Slipper to knock it off the bed!',
    solved: 'Direct hit! The bed is yours!',
  },
  mochi: {
    name: 'Sticky Scroll Moat',
    intro: 'Sticky scroll glue surrounds your bed. Slow feet won’t make it through...',
    wrong: 'Too sticky to walk in... maybe a fast cat with zoomies can dash right through?',
    right: 'Hit Space for Zoomies to blast straight into bed!',
    solved: 'Zoomed right through the scroll trap!',
  },
  hoot: {
    name: 'Locked Barrier',
    intro: 'I sealed the bed behind a barrier. Walking in won’t work this time...',
    wrong: 'No walking through that barrier... maybe you should use the bird?',
    right: 'Hit Space to Blink right past the barrier!',
    solved: 'Flew right over the barrier! Hop into bed!',
  },
  boo: {
    name: 'Motion Scanner',
    intro: 'My eye scanner locks the bed the instant it sees you...',
    wrong: 'The scanner locks whenever it sees you... maybe try someone invisible?',
    right: 'Hit Space to Vanish past the scanner into bed!',
    solved: 'Wait—where did you go?! Scanner bypassed!',
  },
};
const lastLevel = NIGHTS.length - 1;
const levelName = i => `${i+1}. ${NIGHTS[i].name}`;
// Falling asleep is a dive. Every ten rows the water, and the hour, changes.
const ZONES = [
  { name: 'The Shallows', hour: '9 PM', floor: '#1b5468', wall: '#46a3a8', side: '#2d757f', props: ['shelf', 'coral', 'plant', 'desk'] },
  { name: 'Twilight', hour: '11 PM', floor: '#25407a', wall: '#5a7cc4', side: '#3d5799', props: ['coral', 'fridge', 'weed', 'shell'] },
  { name: 'Midnight', hour: '1 AM', floor: '#2a2460', wall: '#6153b0', side: '#45398a', props: ['weed', 'shelf', 'shell', 'coral'] },
  { name: 'The Deep', hour: '3 AM', floor: '#190f36', wall: '#5a2f80', side: '#3c1f5a', props: ['heart', 'weed', 'play', 'coral'] },
];
const zoneAt = y => Math.min(ZONES.length - 1, Math.floor(y / 10)), metres = y => Math.max(0, Math.round(y - 1) * 10);
// A new runner joins after each night you clear.
const HEROES = [
  { id: 'kiko', name: 'Kiko', skill: 'Do Not Disturb', text: 'Every screen falls asleep for 3 seconds.', use: 'Do Not Disturb. Run!' },
  { id: 'mochi', name: 'Mochi', skill: 'Zoomies', text: 'Run much faster for a moment. Traps do nothing.', use: 'ZOOMIES!' },
  { id: 'bolt', name: 'Bolt', skill: 'Spam Filter', text: 'Deletes every trap and blocks new ones for 9 seconds.', use: 'Spam blocked. No traps for a while.' },
  { id: 'nana', name: 'Nana', skill: 'Flying Slipper', text: 'Send the closest screen home. Start with one use.', use: 'No phones at bedtime!' },
  { id: 'hoot', name: 'Hoot', skill: 'Blink', text: 'Jump five squares ahead, over traps and screens.', use: 'Blink!' },
  { id: 'boo', name: 'Boo', skill: 'Vanish', text: 'Vanish for 3 seconds. Start with one use.', use: 'Now you see me...' },
];
const heroOf = id => HEROES.find(h => h.id === id);
const LINES = {
  trap: ['Saved you a spot.', 'This way, right?', 'I know this turn.', 'You always do this one.', 'Something new for you, just ahead.'],
  dodge: ['...that was not like you.', 'Who taught you that?', 'Rude. I made that for you.', 'Fine. I am taking notes.', 'You thought about it. I hate that.'],
  page: ['One less excuse.', 'Homework? At this hour?', 'You could scroll instead.'],
  bed: ['Phone down. Lights out.', 'In bed. The Feed is sulking.', 'Good night. For real this time.'],
};
const COLORS = ['#ff7a9c', '#ffc857', '#7ad7f0', '#b79cff', '#8fe3a4'];

let save;
try { save = JSON.parse(localStorage.oms2); } catch {}
if (!save?.brain?.weight) save = { brain: newBrain(), stars: [], overtime: 0, daily: null, muted: false };
const clearedCount = () => save.stars.filter(Boolean).length;
const isUnlocked = h => !!h && clearedCount() >= (UNLOCK_AT[h.id] ?? 0);
if (!isUnlocked(heroOf(save.hero))) save.hero = 'kiko';
const store = () => { try { localStorage.oms2 = JSON.stringify(save); } catch {} };
const today = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD, local
save.calendar ??= {};
if (save.daily?.day && save.daily.best != null) {
  save.calendar[save.daily.day] ??= { best: save.daily.best, attempts: 1 };
  delete save.daily;
}
function weekMarks(day) {
  return Daily.week(save.calendar, day).map(d => {
    const result = { '★':'gold', '✓':'cleared', '·':'attempted', '–':'unplayed' }[d.mark];
    return `<span class="${result}" aria-label="${d.day} ${result}">${d.label}<b>${d.mark}</b></span>`;
  }).join('');
}
function dailyPreview() {
  const day = today(), entry = save.calendar[day];
  const text = entry?.gold ? `★ Gold · ${entry.best.toFixed(1)}s`
    : entry?.best != null ? `✓ ${entry.best.toFixed(1)}s · Try for gold` : '★ ' + Daily.target(day).label;
  $('dailyPreview').textContent = text;
  $('dailyGoal').textContent = Daily.target(day).label;
  $('dailyInfo').textContent = entry?.best != null ? text : 'Same maze for everyone · Kiko';
  $('dailyWeek').innerHTML = `<div class="week"><div>${weekMarks(day)}</div></div>`;
}
function dailyReport() {
  const entry = save.calendar[G.day];
  const won = G.over === 'bed', goal = Daily.target(G.day, G);
  const summary = won && goal.met(G) ? '★ Gold earned' : '★ ' + goal.label;
  return `<div class="week"><strong>${summary}</strong><span>Run ${entry.attempts}</span><div>${weekMarks(G.day)}</div></div>`;
}
const nightTitle = () => B ? `Round ${B.round}`
  : G.mode === 'daily' ? 'Daily maze' : G.mode === 'custom' ? 'Custom daily'
  : G.mode === 'overtime' ? `Endless ${G.n - lastLevel}` : levelName(G.n);
let G = null, B = null, net = null, time = 0, fx = [], floats = [], base = null, held = [];

/* ---------- flow ---------- */
function start(mode, n, retrySeed, memory) {
  B = null;
  const day = today();
  const daily = mode === 'daily' || mode === 'custom';
  const seed = mode === 'daily' ? +day.replaceAll('-', '') : retrySeed ?? Math.floor(Math.random() * 2 ** 31);
  const riddleHero = mode === 'week' ? (RIDDLES[n] ?? null) : null;
  G = newNight(n, seed, daily ? newBrain() : save.brain, mode === 'daily' ? 'kiko' : save.hero,
    mode === 'custom' ? save.custom : null, mode !== 'daily' && retrySeed !== undefined ? Math.random : null, riddleHero);
  Object.assign(G, { mode, seed, day, ready: false, zone: 0, beat: 0, danger: 0, ending: 0, closeCall: false });
  if (seed === retrySeed && memory) G.memory = memory;
  enterGame();
  $('timer').textContent = '0s';
  $('cardTitle').textContent = mode === 'week' && n === 0 ? 'Tutorial' : nightTitle();
  const goal = `Grab ${G.pages.size} pages. Reach bed.`;
  $('cardText').textContent = mode === 'week' && n === 0 ? '1) Grab 2 gold pages.  2) Dodge pink AI alerts to send an echo.  3) Reach bed.'
    : mode === 'daily' ? `${goal} ★ ${Daily.target(day, G).label}.`
    : mode === 'custom' ? `${levelName(n)} · ${G.foes.length} guard${G.foes.length === 1 ? '' : 's'}. ${goal}`
    : mode === 'overtime' ? `They get faster each dive. ${goal}` : `${NIGHTS[n].text} ${goal}`;
  if (n === 0 && mode === 'week') say('Tutorial: Grab the 2 gold pages. Dodge pink AI alerts to send an echo!');
  else if (G.riddle) say(G.hero === G.riddle.hero ? `Clever runner choice! Reach bed and use ${heroOf(G.hero).skill}.` : RIDDLE_CLUES[G.riddle.hero].intro);
  if (G.memory) {
    $('cardTitle').textContent = 'Rematch';
    $('cardText').textContent = `I remember you went ${NAMES[G.memory.dir]}. Take another exit at the pink ring for an echo and +1 skill.`;
  }
  $('cardGo').textContent = matchMedia('(pointer:coarse)').matches ? 'Swipe or tap to run' : 'Move · WASD / ↑↓←→    Skill · Space';
}
function enterGame() {
  base = null; fx = []; floats = []; held = [];
  document.activeElement?.blur();
  $('board').setAttribute('aria-label', B ? 'Capture the nine flags. Your color marks the guard chasing you.' : 'Collect the gold pages and reach bed.');
  show('game');
  $('card').className = '';
  $('game').classList.toggle('flags', !!B);
  say(B ? 'Let’s see who can hold the most flags.' : 'Just one more video before bed?'); hud();
}
function steer(dir) {
  if (!G || G.over) return;
  if (B) return battleSteer(B.me, dir);
  if (!G.ready) {
    if (!exits(G.m, G.me.cell).includes(dir)) {
      $('cardGo').textContent = 'Open paths  ' + exits(G.m, G.me.cell).map(d => '↑→↓←'[d]).join('   ');
      return;
    }
    G.ready = true; $('card').className = 'gone';
    if (G.mode === 'week' && G.n === 0) say('Tutorial: Follow the gold arrow to grab 2 homework pages.');
    else if (G.riddle && G.hero !== G.riddle.hero) say(RIDDLE_CLUES[G.riddle.hero].intro);
    else say('Grab the gold pages, then get to bed.');
  }
  if (G.mode === 'trial') G.pendingTurn = dir;
  else press(G, dir);
}
function skill() {
  if (B) return battleSend(B.me);
  if (!G?.ready) return;
  if (G.mode === 'trial') { G.pendingSkill = true; return; }
  const events = useSkill(G);
  if (!events) return;
  const [x, y] = place(G.m, G.me);
  events.forEach(e => react(e));
  if (G.pages.size || !events.length) say(heroOf(G.hero).use);
  beep(880, .1); beep(1320, .18, .08); ring(x, y, '#7ad7f0', G.hero === 'kiko' ? 6 : 2);
  hud();
}
const TELL = {
  memory: dir => `You went ${NAMES[dir]} here last time, too.`,
  goal: (dir, s) => s.toward.includes(dir) ? 'You always take the shortest way.' : 'You keep avoiding the short way. A habit too.',
  panic: dir => `When I am close, you run ${NAMES[dir]} here.`,
  momentum: (dir, s) => `After ${NAMES[s.hist.at(-1)]}, you go ${NAMES[dir]}.`,
  combo: dir => `I know this combo. It ends ${NAMES[dir]}.`,
  routine: dir => `Same three turns, then ${NAMES[dir]}.`,
  corner: dir => `You pick ${NAMES[dir]} at corners like this.`,
};
function react(e, P = G) {
  const [x, y] = spot(P.me);
  if (e.type === 'timeout') { G.ending = .25; return; }
  if (e.type === 'capture') {
    const [a,b] = [e.cell % P.m.size, Math.floor(e.cell / P.m.size)];
    ring(a,b,TEAM[P.id],1.7); float(e.stolen ? 'Stolen!' : 'Claimed!', a,b);
    beep(784,.14); beep(1175,.17,.08);
    say(e.stolen ? `${label(P.id)} stole a flag!` : `${label(P.id)} claimed a flag. Hold it!`);
  }
  if (e.type === 'lostFlag') say('Your rival stole a flag. Take it back!');
  if (e.type === 'down') {
    beep(195,.28,0,'triangle'); say(`Caught ${label(P.id)}. Back to base!`);
  }
  if (e.type === 'respawn') { ring(x,y,TEAM[P.id],2); beep(660,.17); say(`${label(P.id)} is back. Guards asleep for 2.5s.`); }
  if (e.type === 'wave') {
    say(`I dropped ${e.count} ${e.count === 1 ? 'alert' : 'alerts'} ahead. Watch for red!`);
    beep(466,.15); beep(349,.21,.12);
  }
  if (e.type === 'trap' && G.mode === 'week' && G.n === 0 && !G.sawFork) {
    G.sawFork = true;
    G.focus = 1.15;
  }
  if (e.type === 'trap') {
    save.traps = (save.traps || 0) + 1;
    const pct = Math.round((e.guess?.sure ?? .5) * 100), dirWord = NAMES[e.guess.dir].toUpperCase(), arrow = '↑→↓←'[e.guess.dir];
    if (e.memory) { G.focus = 1.05; say(`I remember you went ${dirWord} ${arrow}. Go the other way for +1 skill!`); }
    else if (!B) say(save.traps < 4 ? `AI predicts ${dirWord} ${arrow} (${pct}%). Turn the other way to send an echo!` : `Predicting ${dirWord} ${arrow} (${pct}% sure) — ${any(LINES.trap)}`);
    else if (save.traps < 4) say(`AI predicts ${dirWord} ${arrow}. Dodge it to charge Send!`);
    beep(1175, .09); beep(880, .13, .09);
  }
  if (e.type === 'echo') {
    float(e.bonus ? 'Loop broken! +1 skill' : 'Echo sent!', x, y);
    ring(x, y, '#65ffe4', 2.1);
    if (e.bonus) say('Pattern broken! Echo sent +1 skill — updating model...');
    else say(P.echoes === 1 ? 'Outsmarted! Phone is chasing your echo. Slip away!' : `Fooled me! Updating your turn model...`);
    [659, 988, 1319].forEach((f, i) => beep(f, .28, i * .065, 'sine', .075));
  }
  if (e.type === 'dodge' && e.rare) {
    const odds = Math.max(1, Math.round(e.odds * 100));
    save.rares = (save.rares || 0) + 1;
    if (!P.echo || P.echo.age > 0) {
      if (!B) say(save.rares < 4 ? `Only ${odds}% expected! You surprised the AI — speed boost!` : `Only ${odds}% chance! ${any(LINES.dodge)}`);
      float(`Boost! ${odds}%`, x, y);
      beep(700, .06); beep(1050, .12, .06); beep(1400, .16, .12);
      ring(x, y, '#7ff5e4', 2.2);
    }
  }
  if (e.type === 'caughtTurn') {
    if (e.trap.group) say('One group chat and you stopped running.');
    else if (!B) say(G.brain.turns < 4 || !e.trap.guess.why ? `Called it! You went ${NAMES[e.trap.guess.dir].toUpperCase()} ${'↑→↓←'[e.trap.guess.dir]} just like I predicted.` : `Called it! ${TELL[e.trap.guess.why](e.trap.guess.dir, e.trap.s)}`);
    float('Stuck scrolling!', x, y); shake(); beep(220, .25, 0, 'sawtooth', .1); navigator.vibrate?.(120);
  }
  if (e.type === 'slipper') { fx.push({ x: e.from[0], y: e.from[1], x0: x, y0: y, slipper: true, t: 0 }); shake(); beep(500, .1, 0, 'square', .06); beep(160, .2, .12, 'square', .08); }
  if (e.type === 'page') { float('Got it!', x, y); ring(x, y, '#ffc857', 2); beep(523, .08); beep(784, .14, .08); if (!B) say(any(LINES.page)); }
  if (e.type === 'open') {
    float(P.riddle && !P.riddle.solved ? `${RIDDLE_CLUES[P.riddle.hero].name}!` : 'Bed is ready. RUN!', x, y);
    if (P.riddle && !P.riddle.solved) say(P.hero === P.riddle.hero ? RIDDLE_CLUES[P.riddle.hero].right : RIDDLE_CLUES[P.riddle.hero].wrong);
    else say(P.mode === 'week' && P.n === 0 ? 'Homework done! Follow the gold arrow down to your bed!' : 'Homework done. Get to bed!');
    beep(523, .08); beep(784, .14, .08); beep(1047, .25, .18);
    ring(P.bed % P.m.size, Math.floor(P.bed / P.m.size), '#ffc857', 5);
  }
  if (e.type === 'riddleBlocked') {
    float(RIDDLE_CLUES[e.hero].name + '!', x, y);
    say(e.rightHero ? (P.charges ? RIDDLE_CLUES[e.hero].right : 'Send an echo to recharge your skill for the bed!') : RIDDLE_CLUES[e.hero].wrong);
    shake(); beep(240, .2, 0, 'sawtooth', .08);
  }
  if (e.type === 'riddleSolved') {
    const [bx, by] = [P.bed % P.m.size, Math.floor(P.bed / P.m.size)];
    ring(bx, by, '#65ffe4', 4); float('Seal broken!', bx, by);
    say(RIDDLE_CLUES[e.hero].solved);
    beep(784, .1); beep(1175, .2, .08);
  }
  if (e.type === 'locked') say('Homework first. Then bed.');
  if (e.type === 'caught') {
    G.ending = .28; shake(); beep(180, .3, 0, 'sawtooth', .14); beep(90, .7, .2, 'sawtooth', .14); navigator.vibrate?.(300);
  }
  if (e.type === 'bed') { G.ending = 1; [523, 659, 784, 1047].forEach((f, i) => beep(f, .25, i * .11)); for (let i = 0; i < 3; i++) ring(x, y, '#ffc857', 3 + i * 3); }
  hud();
}
function finish() {
  if (G.mode === 'trial') return finishTrial();
  const won = G.over === 'bed', n = G.n, got = stars(G), t = G.time.toFixed(1);
  const firstClear = !save.stars[n];
  if (won && G.mode === 'week') save.stars[n] = Math.max(save.stars[n] || 0, got);
  if (won && G.mode === 'overtime') save.overtime = Math.max(save.overtime, n - lastLevel);
  const old = save.calendar[G.day]?.best ?? null;
  if (G.mode === 'daily') Daily.record(save.calendar, G);
  store(); show('over');
  const joined = won && G.mode === 'week' && firstClear ? HEROES.find(h => UNLOCK_AT[h.id] === n + 1) : null;
  $('unlock').hidden = !joined;
  if (joined) {
    $('unlockName').textContent = `${joined.name} joins you!`;
    $('unlockText').textContent = `${joined.skill}: ${joined.text}`;
    $('unlockUse').textContent = `Run as ${joined.name}`; $('unlockUse').disabled = false;
    $('unlockUse').onclick = () => { save.hero = joined.id; store(); $('unlockUse').textContent = 'Ready to run'; $('unlockUse').disabled = true; $('again').focus(); };
  }
  G.joined = joined;
  const wrongRiddle = !won && G.riddle && !G.riddle.solved && G.hero !== G.riddle.hero;
  $('switchRunner').hidden = !wrongRiddle;
  const next = won && (G.mode === 'week' || G.mode === 'overtime');
  const fork = won || G.mode === 'daily' ? null : rematchFork(G);
  G.next = [next && n >= lastLevel ? 'overtime' : G.mode, next ? n + 1 : n, won ? undefined : G.seed, fork];
  $('overNight').textContent = G.mode === 'daily' ? `Daily maze · ${G.day}` : nightTitle();
  $('overTitle').textContent = won ? G.mode === 'week' ? `${NIGHTS[n].name} clear!` : any(LINES.bed) : 'Caught!';
  $('overStars').textContent = '★'.repeat(got) + '☆'.repeat(3 - got);
  $('overStars').hidden = !won || G.mode === 'daily';
  const pages = G.pages.size;
  $('overWhy').textContent = !won
    ? wrongRiddle ? RIDDLE_CLUES[G.riddle.hero].wrong
      : `The ${G.by} caught you ${pages ? `with ${pages} page${pages > 1 ? 's' : ''} left` : `${G.left} step${G.left === 1 ? '' : 's'} from bed`}.`
    : G.mode === 'daily' ? `${t} seconds. ${old === null ? 'First time today.' : G.time < old ? 'New best today!' : `${(G.time - old).toFixed(1)}s off your best.`}`
    : got === 3 ? `Perfect night in ${t} seconds.`
    : [G.hits ? 'Step in no traps for a star.' : '', G.time > G.par ? `Finish in ${G.par}s for a star. You took ${t}s.` : ''].filter(Boolean).join(' ');
  if (won && G.mode === 'week') $('overWhy').textContent = NIGHTS[n].end + ' ' + $('overWhy').textContent;
  $('read').innerHTML = runReport(fork) + (G.mode === 'daily' ? dailyReport() : '');
  $('home').textContent = 'Menu'; $('again').disabled = false;
  $('again').textContent = !won ? (fork ? 'Rematch' : 'Try again')
    : G.mode === 'daily' ? (save.calendar[G.day].gold ? 'Beat that time' : 'Go for gold')
    : G.mode === 'custom' ? 'Play again' : n >= lastLevel ? 'Dive deeper' : `Next · ${NIGHTS[n+1].name}`;
  $('again').focus();
}
// Draw the remembered fork clearly: gray arrow = where you came from, pink X = AI trap, green arrow = safe dodge.
function forkArt(f) {
  const end = (d, len = 40) => `${50 + len * DX[d]} ${50 + len * DY[d]}`;
  const lane = (d, color) => `<path d="M50 50L${end(d)}" stroke="${color}" stroke-width="15" stroke-linecap="round"/>`;
  const safe = f.legal.filter(d => d !== f.dir);
  const arrow = (d, color, at, flip = 0) => `<path d="M-6 -6L2 0L-6 6" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" transform="translate(${50 + at * DX[d]} ${50 + at * DY[d]}) rotate(${d * 90 - 90 + flip})"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    ${lane(back(f.from), '#46588a')}
    ${arrow(back(f.from), '#c8d6ff', 28, 180)}
    ${f.legal.map(d => lane(d, d === f.dir ? '#ff4d7d' : '#3eeed0')).join('')}
    ${safe.map(d => arrow(d, '#052b29', 30)).join('')}
    <circle cx="50" cy="50" r="10" fill="#0d1738" stroke="#ff86aa" stroke-width="3.5"/>
    <path d="M44 19L56 31M56 19L44 31" transform="rotate(${f.dir * 90} 50 50)" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
function habitReason(f) {
  const dir = NAMES[f.dir];
  if (f.why === 'goal') return f.toward ? 'You keep taking the shortest path to pages.' : 'You keep dodging the short path — the AI spotted that too.';
  if (f.why === 'panic') return `When chased, you usually bolt ${dir}.`;
  if (f.why === 'momentum' && f.prev != null) return `After going ${NAMES[f.prev]}, you usually turn ${dir}.`;
  if (f.why === 'combo') return `The AI learned your 2-turn combo ending ${dir}.`;
  if (f.why === 'routine') return `The AI recognized your 3-turn routine ending ${dir}.`;
  if (f.why === 'corner') return `At corners like this, you tend to turn ${dir}.`;
  return `The AI locked onto your ${dir} turn for the rematch.`;
}
function runReport(fork) {
  const pct = G.turns ? Math.round(G.called / G.turns * 100) : 0;
  const meter = `<div class="aiScore"><b>AI predicted ${pct}% of your turns</b><span>${G.called}/${G.turns} turns</span></div>
    <div class="aiMeter"><b style="width:${pct}%"></b></div>
    <div class="runStats"><span>${G.echoes} ${G.echoes === 1 ? 'echo' : 'echoes'} sent${G.brokeLoop ? ' · Loop broken' : ''}</span><span>${G.turns - G.called} turns fooled</span></div>`;
  let recap = '';
  if (fork) {
    const dir = NAMES[fork.dir].toUpperCase(), arrow = '↑→↓←'[fork.dir];
    const sure = Math.round((fork.sure ?? .5) * 100);
    const tip = fork.legal.filter(d => d !== fork.dir).map(d => `${NAMES[d].toUpperCase()} ${'↑→↓←'[d]}`).join(' or ');
    recap = `<div class="fork">${forkArt(fork)}<div>
      <strong>${fork.hit ? `AI predicted ${dir} ${arrow} (${sure}%)` : `Rematch trap: ${dir} ${arrow}`}</strong>
      <p>${habitReason(fork)}</p>
      <p class="tip">Next try: dodge the pink ring → go ${tip} (+1 skill)</p>
    </div></div>`;
  } else if (G.over === 'caught') {
    recap = `<div class="fork"><div><strong>${G.turns ? 'Close escape!' : 'Caught early'}</strong><p>${G.charges ? 'Hit Space (skill) right before a guard reaches you.' : 'Watch the pink alerts and turn the other way to send an echo.'}</p></div></div>`;
  }
  return meter + recap;
}
function show(id) {
  for (const s of ['title', 'menu', 'battle', 'game', 'over', 'ranks', 'runners', 'levels', 'dailySetup']) $(s).hidden = s !== id;
  $('postTime').hidden = true;
  $('switchRunner').hidden = true;
  document.body.dataset.screen = id;
  if (id === 'title' || id === 'menu') dailyPreview();
  const controls = $('audioControls');
  $('back').hidden = id === 'title';
  if (id === 'game') {
    $('nightName').before($('back'));
    $('skill').after(controls);
  } else {
    controls.prepend($('back'));
    document.querySelector('main').prepend(controls);
  }
  if (id === 'menu') { B = null; fromLevels = false; pickingForBattle = false; menu(); }
  scrollTo(0, 0);
}
let pickingForBattle = false;
function openRunners(forBattle = false) {
  pickingForBattle = forBattle;
  if (forBattle && !isUnlocked(heroOf(save.battleHero))) save.battleHero = save.hero;
  const active = forBattle ? save.battleHero : save.hero;
  const list = forBattle ? HEROES.filter(isUnlocked) : HEROES;
  $('heroes').innerHTML = '';
  list.forEach((h, i) => {
    const b = document.createElement('button'), locked = !isUnlocked(h), need = UNLOCK_AT[h.id];
    b.dataset.hero = h.id;
    b.innerHTML = `<canvas></canvas>${locked ? '?' : h.name}`;
    b.setAttribute('aria-pressed', h.id === active);
    b.setAttribute('aria-label', locked ? `Locked runner. Clear level ${need} to unlock` : `${h.name}, ${h.skill}`);
    b.onclick = () => {
      if (locked) { $('heroText').innerHTML = `<b>Locked.</b> Clear level ${need} to meet this runner.`; return; }
      if (forBattle) save.battleHero = h.id; else save.hero = h.id;
      store(); beep(600 + i * 60, .1); describe();
      for (const o of $('heroes').children) o.setAttribute('aria-pressed', o === b);
    };
    $('heroes').append(b);
  });
  describe();
  show('runners');
}
function menu() {
  const open = clearedCount(), n = Math.min(lastLevel, open), unlocked = HEROES.filter(isUnlocked).length;
  $('region').textContent = (open === 0 ? 'Tutorial' : REGIONS[Math.floor(n/5)]) + '  ·  ' + open + '/' + NIGHTS.length + ' cleared';
  $('destination').textContent = NIGHTS[n].name;
  $('runnerName').textContent = heroOf(save.hero).name;
  $('runnerSkill').textContent = heroOf(save.hero).skill;
  $('runner').querySelector('.change').textContent = unlocked > 1 ? 'Change ›' : `1/${HEROES.length} ›`;
  $('play').textContent = open === 0 ? '▶  Start Tutorial' : open > lastLevel ? `Replay level ${n+1}` : `▶  Play level ${n+1}`;
  $('play').onclick = () => start('week', n);
  $('nights').innerHTML = '';
  NIGHTS.forEach((night, i) => {
    if (i % 5 === 0) {
      const heading = document.createElement('h3');
      heading.textContent = REGIONS[i/5];
      $('nights').append(heading);
    }
    const b = document.createElement('button'), s = save.stars[i] || 0;
    b.disabled = i > open;
    const lock = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2M3 7h10v8H3Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
    const tag = RIDDLES[i] && !b.disabled ? '✦' : '';
    b.innerHTML = `${i+1}${tag}<span>${b.disabled ? lock : s ? '★'.repeat(s) : i === 0 ? 'Intro' : 'Play'}</span>`;
    b.setAttribute('aria-label', `Level ${i+1} · ${night.name}, ${b.disabled ? 'locked' : s + ' stars'}`);
    if (i === open) b.className = 'current';
    b.onclick = () => start('week', i);
    $('nights').append(b);
  });
  // Preserve Endless access for players who cleared the original five courses.
  $('overtime').disabled = open < 5;
  $('overtime').textContent = open < 5 ? 'Endless · Clear level 5' : 'Endless' + (save.overtime ? ' · Best ' + save.overtime : '');
}
function describe() {
  if (pickingForBattle) {
    const h = heroOf(save.battleHero), lockedCount = HEROES.length - HEROES.filter(isUnlocked).length;
    $('heroText').innerHTML = lockedCount
      ? `<b>${h.name}.</b> Clear Story levels to unlock ${lockedCount} more runner${lockedCount > 1 ? 's' : ''}.`
      : `<b>${h.name}.</b> Ready for Flag Control!`;
    return;
  }
  const h = heroOf(save.hero);
  $('heroText').innerHTML = `<b>${h.skill}.</b> ${h.text}`;
}
let spokeAt = 0, lastTaunt = -1;
function say(text) {
  if ($('say').textContent === text) return;
  $('say').textContent = text;
  spokeAt = time;
}
const TAUNTS = [
  'I am tracking every turn you take.', 'Your habits are showing. Let’s see the next fork.',
  'Take your favorite shortcut. I’ll beat you there.', 'Every corner feeds my prediction model.',
  'Try a turn I don’t expect. I dare you.', 'Autopilot makes my job too easy.'
];
function feedFace() {
  const speaker = $('speaker'), badge = $('aiBadge');
  const activeForecast = !B && G.forecast && G.traps.includes(G.forecast.trap);
  const fooled = G.echo != null;
  speaker.classList.toggle('lock', !!activeForecast && !fooled);
  speaker.classList.toggle('fooled', fooled);
  if (B) {
    badge.textContent = `${B.guards} GUARDS`;
  } else if (fooled) {
    badge.textContent = 'FOOLED · CHASING ECHO';
  } else if (activeForecast) {
    const d = G.forecast.guess.dir, pct = Math.round(G.forecast.guess.sure * 100);
    badge.textContent = `NEXT: ${NAMES[d].toUpperCase()} ${'↑→↓←'[d]} · ${pct}%`;
  } else if (G.mode === 'week' && G.n === 0 && G.turns === 0) {
    badge.textContent = 'TUTORIAL';
  } else if (G.turns > 0) {
    badge.textContent = `READ ${Math.round(G.called / G.turns * 100)}% (${G.called}/${G.turns})`;
  } else {
    badge.textContent = 'LEARNING TURNS';
  }
  if (G && !G.over && (B ? started() && !B.done : G.ready) && time-spokeAt > 4.4) {
    lastTaunt = (lastTaunt + 1) % TAUNTS.length;
    const unclaimed = B?.flags.filter(f => f.owner === null).length;
    say(B ? B.elapsed > 50 ? 'Last ten seconds. Steal one back!' :
      unclaimed ? `${unclaimed} free ${unclaimed === 1 ? 'flag' : 'flags'} left. Can you get there first?` : 'Every flag is taken. Time to steal one.'
      : G.riddle && !G.riddle.solved && G.hero !== G.riddle.hero ? RIDDLE_CLUES[G.riddle.hero].wrong
      : G.danger > .4 ? 'Right behind you. Don’t turn on autopilot.' : TAUNTS[lastTaunt]);
    spokeAt = time;
  }
  const c = prepare($('faceArt'),64,64), talking = time-spokeAt < 1.65;
  const tint = fooled ? '#59d9d0' : activeForecast ? '#ff2965' : '#ff4f80';
  const lx = activeForecast ? DX[G.forecast.guess.dir] : Math.sin(time * 3);
  const ly = activeForecast ? DY[G.forecast.guess.dir] : 0;
  c.translate(0,1.5*Math.sin(time*4));
  box(c,'#050e29',6,2,52,60,14); box(c,tint,9,5,46,54,11);
  box(c,'#33143b',24,8,16,4,3);
  if (activeForecast) {
    c.strokeStyle = '#fff3e0aa'; c.lineWidth = 2;
    c.beginPath(); c.arc(32, 29, 17, 0, 7); c.stroke();
  }
  if (time%3.6 < .11 && !activeForecast) line(c, INK,4,'M19 30H45');
  else eye(c,32,29,13,lx,ly,true);
  line(c,INK,3,fooled ? 'M22 52Q32 40 42 52' : 'M21 46Q31 56 43 45');
  if(talking) box(c,INK,25,46,14,3+6*Math.abs(Math.sin(time*17)),5);
}
function hud() {
  if (B) return battleHud();
  const total = G.rules.pages;
  $('nightName').textContent = G.mode === 'daily' ? 'Daily' : G.mode === 'overtime' ? nightTitle() : G.mode === 'week' && G.n === 0 ? 'Tutorial' : `Lv. ${G.n+1}`;
  $('objective').textContent = G.pages.size ? `Pages ${total - G.pages.size}/${total} · ${metres(place(G.m, G.me)[1])}m`
    : G.riddle && !G.riddle.solved ? RIDDLE_CLUES[G.riddle.hero].name + '!' : 'Get to bed!';
  if (G.mode === 'daily') {
    const goal = Daily.target(G.day, G);
    const bonus = goal.progress(G);
    $('objective').textContent = `${G.pages.size ? (total - G.pages.size) + '/' + total + ' pages' : 'Bed!'} · ${goal.met(G) ? '★' : '☆'} ${bonus}`;
  }
  $('objective').className = G.pages.size ? '' : 'go';
  const { skill } = heroOf(G.hero);
  $('skill').disabled = !G.charges;
  $('skill').textContent = G.charges ? `${skill} x${G.charges}` : `${skill} used`;
}
function shake() { const s = $('stage'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
const beep = score.cue;
for (const event of ['pointerdown', 'keydown', 'click']) {
  addEventListener(event, score.wake, { capture: true });
}

/* ---------- drawing (every sprite is drawn in a 64x64 square) ---------- */
function prepare(canvas, w, h) {
  const scale = canvas.clientWidth / w * devicePixelRatio, pw = Math.round(w * scale), ph = Math.round(h * scale);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, w, h);
  return c;
}
function box(c, color, x, y, w, h, r = 6) { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
function dot(c, color, x, y, r) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
const PROPS = {
  bed: c => { box(c, '#6b4a3a', 6, 4, 52, 56); box(c, '#5b74c9', 9, 20, 46, 37); box(c, '#fff3e0', 14, 8, 36, 14); box(c, '#7f96e0', 9, 20, 46, 8, 3); },
  desk: c => { box(c, '#8a5f42', 4, 12, 56, 42); box(c, '#a37452', 4, 12, 56, 34); box(c, '#222a4d', 17, 16, 30, 20, 3); box(c, '#7ad7f0', 20, 19, 24, 14, 2); },
  plant: c => { for (let i = 0; i < 7; i++) { c.save(); c.translate(32, 32); c.rotate(i * .9); c.fillStyle = i % 2 ? '#4fa56b' : '#3b8757'; c.beginPath(); c.ellipse(0, -15, 7, 14, 0, 0, 7); c.fill(); c.restore(); } dot(c, '#c9774a', 32, 32, 8); },
  shelf: c => { box(c, '#5d3f31', 4, 8, 56, 48); ['#ff7a9c', '#ffc857', '#7ad7f0', '#8fe3a4', '#b79cff', '#ffa45c'].forEach((k, i) => { box(c, k, 9 + i * 8, 12, 6, 17, 1); box(c, k, 49 - i * 8, 35, 6, 17, 1); }); },
  fridge: c => { box(c, '#b9cdd6', 8, 4, 48, 56); box(c, '#dbe8ee', 8, 4, 48, 20); box(c, '#7d939e', 46, 9, 4, 10, 2); box(c, '#7d939e', 46, 30, 4, 18, 2); },
  coral: c => { for (const [x, h, k] of [[16, 26, '#ff7a9c'], [30, 40, '#ff8f6b'], [45, 30, '#ff7a9c']]) { line(c, k, 9, `M${x} 58V${58 - h}M${x} ${58 - h * .4}q9 -2 9 -12`); dot(c, '#ffd0c2', x, 58 - h, 3); } },
  weed: c => { for (const [x, k] of [[18, '#3f9f77'], [32, '#57bf8c'], [46, '#3f9f77']]) line(c, k, 7, `M${x} 60q-10 -13 0 -26t0 -24`); },
  shell: c => { c.fillStyle = '#f3c6d8'; c.beginPath(); c.moveTo(32, 52); c.arc(32, 36, 24, 2.75, 6.67); c.fill(); for (const x of [16, 24, 32, 40, 48]) line(c, '#c98aa6', 2.5, `M32 50L${x} ${19 + Math.abs(x - 32) * .5}`); },
  stove: c => { box(c, '#56616b', 5, 5, 54, 54); for (const [x, y] of [[20, 20], [44, 20], [20, 44], [44, 44]]) { dot(c, '#2b333a', x, y, 10); dot(c, x + y === 40 ? '#ff7a4c' : '#46515a', x, y, 5); } },
  heart: c => { box(c, '#ff3d6e', 5, 5, 54, 54, 14); c.fillStyle = '#fff3e0'; c.beginPath(); c.moveTo(32, 48); c.bezierCurveTo(8, 32, 16, 12, 32, 24); c.bezierCurveTo(48, 12, 56, 32, 32, 48); c.fill(); },
  play: c => { box(c, '#7b4dff', 5, 5, 54, 54, 14); c.fillStyle = '#fff3e0'; c.beginPath(); c.moveTo(24, 18); c.lineTo(48, 32); c.lineTo(24, 46); c.fill(); },
};
function sprite(c, x, y, tile, draw, grow = 1) { // x, y in squares
  const s = tile / 64 * grow;
  c.save(); c.translate((x + .5) * tile, (y + .5) * tile); c.scale(s, s); c.translate(-32, -32); draw(c); c.restore();
}
const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
function tint(part, y) { // zones melt into each other over their last rows
  const z = zoneAt(y), next = Math.min(z + 1, ZONES.length - 1);
  const baseColor = blend(ZONES[z][part], ZONES[next][part], Math.max(0, (y % 10 - 6) / 4));
  if (G.n < 5) return baseColor;
  const palette = G.n < 10 ? {floor:'#142849',side:'#305182',wall:'#7397ca'}
    : {floor:'#130c34',side:'#422375',wall:'#8a58bc'};
  return blend(baseColor, palette[part], .65);
}
function drawMaze(scale) { // walls never change, so draw them once per size
  const { m } = G, b = document.createElement('canvas');
  b.width = m.size * TILE * scale; b.height = m.deep * TILE * scale;
  const c = b.getContext('2d'); c.scale(scale, scale);
  for (let y = 0; y < m.deep; y++) { c.fillStyle = tint('floor', y); c.fillRect(0, y * TILE - .5, m.size * TILE, TILE + 1); }
  const each = f => m.open.forEach((open, i) => f(open, i % m.size, Math.floor(i / m.size), i));
  const rand = seeded(m.size * m.deep), u = TILE;
  // Dark navigable channels, rounded raised reefs with a bright top lip.
  c.fillStyle = '#02103752'; c.fillRect(0, 0, m.size * u, m.deep * u);
  each((open, x, y) => {
    if (!open) return;
    for (let k = 0; k < 4; k++) dot(c, '#bdeaff24', (x + rand()) * u, (y + rand()) * u, rand() * 1.8);
    if (!(x % 2 && y % 2)) return;
    dot(c, '#bffaff2a', (x+.5)*u, (y+.5)*u, 3.2);
  });
  for (const layer of [0,1,2,3]) each((open, x, y, i) => {
    if (open) return;
    const wall = d => x + DX[d] >= 0 && x + DX[d] < m.size && m.open[step(m, i, d)] === false;
    const left = wall(3), up = wall(0), right = wall(1), down = wall(2);
    const k = layer === 0 ? -1 : 2, h = [10,6,-1,3][layer];
    const X = x*u + (left ? -.6 : k), Y = y*u + (up ? -.6 : k+h);
    const R = (x+1)*u + (right ? .6 : -k), D = (y+1)*u + (down ? .6 : -k + h);
    const color = ['#04112cbd', tint('side', y), blend(tint('wall',y),'#c0fcff',.52), tint('wall',y)][layer];
    box(c, color, X,Y,R-X,D-Y,[left||up?0:15,right||up?0:15,right||down?0:15,left||down?0:15]);
  });
  each((open, x, y, i) => {
    if (open) return;
    c.save(); c.translate(x*u,y*u);
    for (let j = 0; j < 4; j++) {
      const a = 10 + rand()*36, b = 10 + rand()*36, s = 1.6 + rand()*3.4;
      dot(c, '#dafdff35', a, b+1.7, s); dot(c, '#1029453d', a, b, s);
    }
    const z = zoneAt(y), choice = rand();
    if (G.n >= 10 && choice < .23) {
      // Cold light from clusters of crystals along the trench.
      ocean.glow(c,27,30,26,'#52eeff66');
      for (const [a,h] of [[14,17],[26,33],[39,21]]) {
        const y = 45-h;
        c.fillStyle = '#73e4fb';
        c.fill(new Path2D(`M${a-5} 45V${y+7}L${a} ${y}l6 7V45Z`));
        line(c,'#d0f8ff',2,`M${a} ${y+4}v${h-7}`);
      }
    } else if (G.n >= 5 && G.n < 10 && choice < .24) {
      // Submerged towers with a few windows still lit.
      for (const [a,h] of [[8,24],[21,38],[34,30]]) {
        box(c,'#264a78',a,46-h,14,h,2);
        for (let b=44-h; b<37;b+=8) box(c,rand()<.5?'#93dce9':'#ffcf80',a+4,b+5,6,4,1);
      }
    } else if (choice < .13) ocean.fan(c, 28, 49, 34, z > 1 ? '#ff8dc7' : '#ff9487');
    else if (choice < .24) {
      for (const a of [15,27,38]) ocean.kelp(c, a,48, 23 + rand()*21, z > 1 ? '#afa6ff' : '#5deab6', rand()*10-6);
    } else if (choice < .31) {
      c.translate(26,27); c.rotate(rand()*3);
      c.fillStyle = '#ffa670'; c.fill(new Path2D('M0 -19L5 -6L19 -6L8 3L12 16L0 9L-12 16L-8 3L-19 -6L-5 -6Z'));
      dot(c,'#ffdba7', 0,0,3);
    } else if (choice < .40 && !m.open[i+1]) sprite(c,0,0,u, PROPS[ZONES[z].props[Math.floor(rand()*4)]], .78);
    c.restore();
  });
  return b;
}
function eye(c, x, y, r, lx, ly, angry) {
  if (!angry) { c.strokeStyle = '#14060c'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(x, y - 4, r * .7, .5, 2.6); c.stroke(); return; } // asleep
  dot(c, '#fff3e0', x, y, r); dot(c, '#14060c', x + lx * r * .4, y + ly * r * .4, r * .5); dot(c, '#fff', x + lx * r * .4 - 2, y + ly * r * .4 - 3, r * .15);
  c.strokeStyle = '#14060c'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath();
  c.moveTo(x - r, y - r * 1.1); c.lineTo(x - r * .1, y - r * .7); c.moveTo(x + r, y - r * 1.1); c.lineTo(x + r * .1, y - r * .7); c.stroke();
}
const guardColor = kind => kind === 'phone' ? '#ff3d6e' : kind === 'watch' ? '#ff953e' : '#9d6bff';
const drawPhone = (kind, lx, ly, asleep, color = guardColor(kind)) => c => {
  if (kind === 'watch') {
    c.translate(0, Math.sin(time*9)*2);
    box(c, INK, 18, 0, 28, 64, 8);
    box(c, '#a16140', 22, 3, 20, 58, 5);
    box(c, INK, 6, 8, 52, 48, 15);
    box(c, asleep ? '#7d86ad' : color, 10, 12, 44, 40, 12);
    eye(c, 32, 33, 13, lx, ly, !asleep);
    return;
  }
  const phone = kind === 'phone', w = phone ? 34 : 52, h = phone ? 50 : 42, run = asleep ? 0 : Math.sin(time * 18) * 5;
  if (!asleep) dot(c, color + '3a', 32, 32, 40 + Math.sin(time * 6) * 3);
  box(c, '#14060c', 21, 52 + Math.max(0, run), 8, 10, 3); box(c, '#14060c', 35, 52 + Math.max(0, -run), 8, 10, 3);
  const top = 30 - h / 2 - Math.abs(run) * .5;
  box(c, '#14060c', 32 - w / 2 - 3, top - 3, w + 6, h + 6, 10); box(c, asleep ? '#7d86ad' : color, 32 - w / 2, top, w, h, 7);
  eye(c, 32, top + h / 2 + 2, 12, lx, ly, !asleep);
};
// Runners: a big head on small feet. Faces lean the way they run and blink now and then.
const line = (c, color, width, path) => { c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(path)); };
const shape = (c, color, path) => { const p = new Path2D(path); c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(p); c.fillStyle = color; c.fill(p); };
const INK = '#14060c';
function face(c, x, y, { gap = 8, size = 4.2, stuck, white }) {
  const shut = time % 3.1 < .12;
  for (const s of [-1, 1]) {
    if (white) dot(c, '#fff', x + s * gap, y, size * 1.9);
    if (stuck) line(c, INK, 2.5, `M${x + s * gap - 3} ${y - 3}l6 6m0 -6l-6 6`);          // dizzy
    else if (shut) line(c, INK, 2.5, `M${x + s * gap - 3.5} ${y}h7`);
    else { dot(c, INK, x + s * gap, y, size); dot(c, '#fff', x + s * gap - 1.2, y - 1.5, size * .36); }
  }
}
const cheeks = (c, x, y, gap = 14) => { for (const s of [-1, 1]) dot(c, '#ff7a9c99', x + s * gap, y, 3.6); };
const drawRunner = (id, dir, moving, stuck) => c => {
  const dx = DX[dir] * 4, dy = DY[dir] * 3, run = moving ? Math.sin(time * (stuck ? 7 : 20)) : 0, x = 32 + dx, y = 27 + dy;
  c.save(); c.fillStyle = '#0006'; c.beginPath(); c.ellipse(32, 58, 17, 5, 0, 0, 7); c.fill();
  c.translate(0, -Math.abs(run) * 3 + (moving ? 0 : Math.sin(time * 3)));
  const feet = color => { for (const s of [-1, 1]) { box(c, INK, 32 + s * 8 - 6, 50 + Math.max(0, s * run) * -6 + Math.abs(run) * 3, 12, 10, 5); box(c, color, 32 + s * 8 - 4, 51 + Math.max(0, s * run) * -6 + Math.abs(run) * 3, 8, 6, 3); } };
  const smile = (w = 4) => line(c, INK, 2.4, stuck ? `M${x - w} ${y + 11}q${w} -4 ${w * 2} 0` : `M${x - w} ${y + 9}q${w} 5 ${w * 2} 0`);
  if (id === 'kiko') {
    feet('#fff3e0'); shape(c, '#e8644a', 'M18 52V40q14 -10 28 0V52z');
    shape(c, '#e8644a', 'M32 4C10 4 6 22 10 34C14 46 50 46 54 34C58 22 54 4 32 4z');           // hood
    c.fillStyle = '#ffd9b8'; c.beginPath(); c.ellipse(x, y + 2, 17, 14, 0, 0, 7); c.fill();
    c.fillStyle = '#3a2620'; c.fill(new Path2D(`M${x - 17} ${y}q2 -15 17 -14q15 -1 17 14q-7 -7 -13 -6q2 3 0 4q-10 -5 -21 2z`));
    face(c, x, y + 4, { stuck }); cheeks(c, x, y + 10, 12); smile(3);
  } else if (id === 'mochi') {
    line(c, INK, 11, `M46 48q16 -2 ${12 + run * 3} -18`); line(c, '#ffb35c', 6, `M46 48q16 -2 ${12 + run * 3} -18`);
    feet('#fff3e0'); shape(c, '#ffb35c', 'M20 52V42q12 -8 24 0V52z');
    shape(c, '#ffb35c', 'M10 4L24 10Q32 7 40 10L54 4L55 26C56 48 8 48 9 26z');                  // head and ears
    c.fillStyle = '#ff7a9c'; c.fill(new Path2D('M13 9l7 4l-6 7zM51 9l-7 4l6 7z'));
    line(c, '#e08a34', 3, 'M28 11v6M36 11v6'); dot(c, '#fff3e0', x - 4, y + 9, 6); dot(c, '#fff3e0', x + 4, y + 9, 6);
    face(c, x, y + 1, { gap: 10, size: 4.8, stuck }); dot(c, '#ff5c7f', x, y + 5, 2.4);
    line(c, INK, 2, `M${x} ${y + 7}q-1 4 -5 3M${x} ${y + 7}q1 4 5 3`); line(c, INK, 1.5, `M${x - 14} ${y + 7}l-8 -2M${x - 14} ${y + 10}l-8 2M${x + 14} ${y + 7}l8 -2M${x + 14} ${y + 10}l8 2`);
  } else if (id === 'bolt') {
    line(c, INK, 5, 'M32 8V-2'); dot(c, INK, 32, -4, 6); dot(c, time % 1 < .5 ? '#ffc857' : '#ff7a4c', 32, -4, 3.8);
    feet('#c8d6e0'); box(c, INK, 18, 38, 28, 17, 6); box(c, '#3fb8a8', 21, 40, 22, 12, 4); dot(c, '#ffc857', 32, 46, 3);
    box(c, INK, 3, 18, 10, 14, 4); box(c, INK, 51, 18, 10, 14, 4); box(c, INK, 7, 6, 50, 38, 12); box(c, '#5fdcc8', 10, 9, 44, 32, 9);
    box(c, '#10252c', x - 18, y - 11, 36, 22, 7);
    for (const s of [-1, 1]) { if (stuck) line(c, '#ff7a9c', 3, `M${x + s * 8 - 3} ${y - 5}l6 6m0 -6l-6 6`); else box(c, '#7ff5e4', x + s * 8 - 3, y - 7, 6, time % 3.1 < .12 ? 2 : 9, 3); }
    line(c, stuck ? '#ff7a9c' : '#7ff5e4', 2.4, `M${x - 4} ${y + 6}${stuck ? 'l2.7 -2l2.7 2l2.7 -2' : 'q4 3 8 0'}`);
  } else if (id === 'nana') {
    feet('#ff7a9c'); shape(c, '#9d6bff', 'M16 53V42q16 -10 32 0V53z'); line(c, '#d9c4ff', 2.5, 'M32 40v12');
    dot(c, INK, 32, 1, 11); dot(c, '#e4e2ee', 32, 1, 8.5);                                         // bun
    shape(c, '#e4e2ee', 'M32 6C12 6 7 20 10 32C14 46 50 46 54 32C57 20 52 6 32 6z');
    c.fillStyle = '#ffd9b8'; c.beginPath(); c.ellipse(x, y + 3, 17, 13, 0, 0, 7); c.fill();
    c.fillStyle = '#e4e2ee'; c.fill(new Path2D(`M${x - 18} ${y + 1}q3 -14 18 -10q15 -4 18 10q-9 -7 -18 -6q-9 -1 -18 6z`));
    for (const s of [-1, 1]) dot(c, '#ffffffaa', x + s * 8, y + 4, 7);
    face(c, x, y + 4, { size: 3.4, stuck }); line(c, '#ff5c7f', 2.4, `M${x - 1.5} ${y + 4}h3`);
    c.lineWidth = 2.4; c.strokeStyle = '#ff5c7f'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * 8, y + 4, 6.6, 0, 7); c.stroke(); }
    line(c, INK, 2.4, stuck ? `M${x - 3} ${y + 14}q3 -3 6 0` : `M${x - 3} ${y + 12}q3 3 6 0`);
  } else if (id === 'hoot') {
    feet('#ffb35c'); shape(c, '#8a5a3c', 'M32 6C8 6 8 28 11 42C15 58 49 58 53 42C56 28 56 6 32 6z');
    c.fillStyle = '#e8c79a'; c.beginPath(); c.ellipse(32, 44, 13, 9, 0, 0, 7); c.fill(); line(c, '#b98a5c', 2, 'M25 42q3 3 6 0M33 42q3 3 6 0M29 47q3 3 6 0');
    const flap = moving ? run * 6 : 0; shape(c, '#6e452c', `M11 32q-8 ${8 - flap} -2 ${17 - flap}q6 -4 6 -12z`); shape(c, '#6e452c', `M53 32q8 ${8 - flap} 2 ${17 - flap}q-6 -4 -6 -12z`);
    for (const s of [-1, 1]) { dot(c, '#e8c79a', x + s * 9, y, 11); }
    face(c, x, y, { gap: 9, size: 5, white: true, stuck }); shape(c, '#ffc857', `M${x - 4} ${y + 6}h8l-4 7z`);
    shape(c, '#5b74c9', 'M12 14Q22 -4 46 -4Q56 0 58 10Q48 4 50 14Q32 6 12 14z'); dot(c, INK, 58, 12, 6); dot(c, '#fff3e0', 58, 12, 4); // night cap
  } else { // boo
    const w = Math.sin(time * 6) * 2;
    shape(c, '#f4f1ff', `M32 2C10 2 9 22 10 36L8 ${54 + w}q6 5 12 -1q6 6 12 0q6 6 12 0q6 6 12 1L54 36C55 22 54 2 32 2z`);
    face(c, x, y, { gap: 9, size: 5, stuck }); cheeks(c, x, y + 8, 15);
    c.fillStyle = INK; c.beginPath(); c.ellipse(x, y + 10, 4, stuck ? 2.5 : 5, 0, 0, 7); c.fill();
    shape(c, '#f4f1ff', `M10 32q-9 ${-2 + w} -6 8q4 4 8 0z`); shape(c, '#f4f1ff', `M54 32q9 ${-2 - w} 6 8q-4 4 -8 0z`);
  }
  c.restore();
  if (stuck) { const px = 32 + DX[dir] * 24, py = 40 + DY[dir] * 18; box(c, INK, px - 8, py - 12, 16, 24, 4); box(c, '#ff3d6e', px - 5, py - 9, 10, 18, 2); }
};
function portrait(canvas, id, locked) {
  const c = prepare(canvas, 80, 80);
  c.save(); c.translate(8, 12); drawRunner(id, 2, false, false)(c); c.restore();
  if (locked) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#38427a'; c.fillRect(0, 0, 80, 80); c.globalCompositeOperation = 'source-over'; }
}
const drawPage = c => {
  c.translate(32, 32 + Math.sin(time * 4) * 3); c.rotate(-.1);
  ocean.glow(c, 0, 0, 55, '#ffcb3a99');
  box(c, '#412532', -20, -23, 40, 46, 6);
  box(c, '#ffcb49', -17, -20, 34, 40, 4);
  line(c,'#fff2ad',3,'M-14 14V-17H13');
  const spark = 5 + Math.sin(time * 6)*3;
  line(c, '#fff9cc', 3, `M18 ${-19-spark}v${spark*2}M${18-spark} -19h${spark*2}`);
  c.fillStyle = '#8a5b00'; for (const [y, w] of [[-12, 24], [-4, 24], [4, 24], [12, 14]]) c.fillRect(-12, y, w, 3);
};
const drawFlag = flag => c => {
  const col = flag.owner === null ? '#ffe295' : TEAM[flag.owner];
  const bob = 3 * Math.sin(time*5 + flag.cell);
  dot(c, col+'50',32,34,31);
  line(c, '#07162c', 10, 'M19 9V55M9 56H30');
  line(c, '#fff9da', 5, 'M19 9V55M9 56H30');
  shape(c, col, `M21 8Q30 3 41 9T61 ${8+bob}L60 ${35+bob}Q52 41 41 35T21 35Z`);
  c.fillStyle='#112343'; c.font='900 21px sans-serif'; c.textAlign='center';
  c.fillText(flag.owner === null ? '★' : String(flag.owner+1),40,30);
};
const drawTrap = t => c => {
  if (t.warning) {
    c.strokeStyle = '#ffb04f'; c.lineWidth=5; c.beginPath(); c.arc(32,32,25,-1.57,6.28*t.warning-1.57); c.stroke();
    line(c,'#ffe2a0',6,'M32 19V34M32 43V44'); return;
  }
  const s = Math.max(.01, Math.min(1, .58 + (5 - t.left) * 7, t.left * 3));
  c.translate(32, 32); c.scale(s, s); c.rotate(Math.sin(time * 14) * .09);
  dot(c, '#ff3d6e33', 0, 0, 36); box(c, '#14060c', -29, -21, 58, 42, 11); box(c, '#ff3d6e', -26, -18, 52, 36, 9);
  box(c, '#fff3e0', -19, -11, 16, 22, 4); box(c, '#fff3e0', 2, -10, 18, 5, 2); box(c, '#ffb3c6', 2, 1, 13, 5, 2); dot(c, '#ffc857', 25, -18, 9);
  c.fillStyle = '#14060c'; c.fillRect(23.5, -23, 3, 6); c.fillRect(23.5, -15, 3, 2.5);
};
function ring(x, y, color, size) { fx.push({ x, y, color, size, t: 0 }); }
function float(text, x, y) { floats.push({ text, x, y: y - floats.length * .7, t: 1.3 }); }

const spot = a => a.shown ?? place(G.m, a); // an online guest glides between the places the host reports
function drawBoard() {
  const c = prepare($('board'), SPAN, SPAN), scale = $('board').width / SPAN;
  if (base?.scale !== scale) { base = drawMaze(scale); base.scale = scale; }
  drawView(c, 0, SPAN, G);
}
function drawView(c, left, width, P) { // what one runner sees; the camera follows them down
  const { m } = G, tile = TILE, [px, py] = spot(P.me), clamp = (v, max) => Math.max(0, Math.min(max, v));
  const ox = clamp((px + .5) * tile - width / 2, m.size * tile - width), oy = clamp((py + .5) * tile - SPAN / 2, m.deep * tile - SPAN);
  const at = i => [i % m.size, Math.floor(i / m.size)], ready = !P.pages.size, [bx, by] = at(P.bed);
  c.save(); c.beginPath(); c.rect(left, 0, width, SPAN); c.clip(); c.translate(left - ox, -oy);
  c.drawImage(base, 0, 0, m.size * tile, m.deep * tile);
  for (let i = 0; i < 9; i++) {
    const x = (i*123 + time*26) % (m.size * tile + 64) - 32;
    const y = 96 + i*117 + Math.sin(i + time*1.8) * 9;
    ocean.fish(c, x, y, .7, '#04183f57', time + i);
  }
  for (let i = 0; i < 16; i++) { // bubbles, always rising
    const x = ox + (i * 137 + Math.sin(time + i) * 14 + 14) % width, y = oy + SPAN - ((i * 211 + time * (30 + i * 4) + oy) % SPAN);
    c.globalAlpha = .28; c.strokeStyle = '#d8f3ff'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 3 + i % 4 * 2, 0, 7); c.stroke();
  }
  c.globalAlpha = 1;
  if (B) {
    for (const flag of B.flags) sprite(c, ...at(flag.cell), tile, drawFlag(flag), 1.04);
  } else {
  if (ready) { c.globalAlpha = .4 + .3 * Math.sin(time * 6); dot(c, '#ffc857', (bx + .5) * tile, (by + .5) * tile, tile * .95); }
  c.strokeStyle = '#ffc857'; c.lineWidth = 4; c.setLineDash(ready ? [] : [8, 6]); c.beginPath(); c.roundRect(bx * tile + 1, by * tile + 1, tile - 2, tile - 2, 8); c.stroke(); c.setLineDash([]);
  c.globalAlpha = ready ? 1 : .75; sprite(c, bx, by, tile, PROPS.bed, .95); c.globalAlpha = 1;
  if (P.riddle && !P.riddle.solved) {
    const cx = (bx + .5) * tile, cy = (by + .5) * tile, r = P.riddle.hero;
    c.save();
    if (r === 'bolt') {
      c.strokeStyle = '#ff4d7d'; c.lineWidth = 4; c.setLineDash([6, 6]); c.lineDashOffset = -time * 30;
      c.beginPath(); c.arc(cx, cy, tile * .68, 0, 7); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 3; i++) {
        const a = time * 2.2 + i * 2.09;
        dot(c, '#ff3d6e', cx + Math.cos(a) * tile * .56, cy + Math.sin(a) * tile * .56, 7);
        dot(c, '#ffc857', cx + Math.cos(a) * tile * .56 + 3, cy + Math.sin(a) * tile * .56 - 3, 3);
      }
    } else if (r === 'nana') {
      sprite(c, bx, by - .08, tile, drawPhone('phone', Math.sin(time * 4), 0, false), .82);
    } else if (r === 'mochi') {
      c.strokeStyle = '#d16bff'; c.lineWidth = 6;
      c.beginPath(); c.arc(cx, cy, tile * (.55 + .07 * Math.sin(time * 5)), 0, 7); c.stroke();
      dot(c, '#a542ff44', cx, cy, tile * .65);
    } else if (r === 'hoot') {
      c.strokeStyle = '#65ffe4'; c.lineWidth = 4;
      c.beginPath(); c.roundRect(bx * tile - 4, by * tile - 4, tile + 8, tile + 8, 12); c.stroke();
      for (const d of [-14, 0, 14]) line(c, '#ff5c8a', 4, `M${cx + d} ${by * tile - 2}V${(by + 1) * tile + 2}`);
    } else if (r === 'boo') {
      c.translate(cx, cy); c.rotate(time * 2.2);
      c.fillStyle = '#ff3d6e44'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, tile * .9, -.45, .45); c.fill();
      c.rotate(-time * 2.2);
      dot(c, '#14060c', 0, 0, 12); dot(c, '#ff3d6e', 0, 0, 9); dot(c, '#fff3e0', 0, 0, 5); dot(c, '#14060c', Math.cos(time * 2.2) * 2, Math.sin(time * 2.2) * 2, 2.5);
    }
    c.restore();
  }
  for (const p of P.pages) sprite(c, ...at(p), tile, drawPage);
  }
  if (P.memory) {
    const [x, y] = at(P.memory.cell);
    c.strokeStyle = '#ff86aa'; c.lineWidth = 5;
    c.beginPath(); c.arc((x+.5)*tile, (y+.5)*tile, 24 + Math.sin(time*7)*3, 0, 7); c.stroke();
  }
  for (const t of P.traps) {
    if (t.junction == null) continue;
    const [x, y] = at(t.junction), [a, b] = at(t.cell);
    c.save(); c.translate((x + .5) * tile, (y + .5) * tile);
    if (P.focus > 0 && P.forecast?.trap === t) {
      for (const d of P.forecast.s.legal) {
        if (d === t.guess.dir) continue;
        c.save(); c.rotate(d * Math.PI / 2 - Math.PI / 2);
        c.translate(tile * .77 + Math.sin(time * 9) * 5, 0);
        for (const u of [-14, 2]) line(c, '#65ffe4', 7, `M${u} -11l11 11 -11 11`);
        c.restore();
      }
    }
    c.rotate(Math.atan2(b - y, a - x));
    line(c, '#ff6886', 5, 'M12 -9L28 9M12 9L28 -9');
    c.restore();
  }
  if (P.echo) {
    const e = P.echo, [x, y] = spot(e);
    c.save();
    c.strokeStyle = '#6dffe4'; c.lineWidth = 5; c.lineJoin = 'round';
    c.setLineDash([9, 8]); c.lineDashOffset = -time * 45;
    c.beginPath();
    for (const j of e.route.slice(0, Math.floor(e.age * RUN) + 1)) {
      const [a, b] = at(j); c.lineTo((a + .5) * tile, (b + .5) * tile);
    }
    c.lineTo((x + .5) * tile, (y + .5) * tile); c.stroke();
    c.globalAlpha = .63;
    dot(c, '#2de9cf77', (x + .5) * tile, (y + .5) * tile, 34);
    sprite(c, x, y, tile, drawRunner(P.hero, e.dir, true, false), 1.16);
    c.globalAlpha = .88; c.strokeStyle = '#63ffe2'; c.lineWidth = 3;
    c.beginPath(); c.arc((x+.5)*tile,(y+.5)*tile,31,0,7); c.stroke();
    c.restore();
  }
  for (const t of P.traps) sprite(c, ...at(t.cell), tile, drawTrap(t));
  if (B) { c.globalAlpha = .75; drawPlayer(c, B.players[1 - P.id]); c.globalAlpha = 1; }
  drawPlayer(c, P);
  if (G.rules.dark && !G.over) {
    const X = (px + .5) * tile, Y = (py + .5) * tile, g = c.createRadialGradient(X, Y, tile * 1.8, X, Y, tile * 4.6);
    g.addColorStop(0, '#050a1400'); g.addColorStop(1, '#050a14f0'); c.fillStyle = g; c.fillRect(ox, oy, width, SPAN);
    // Goals still glimmer: the dark hides the walls, not the point of the game.
    c.globalAlpha = .6; for (const i of goals(P)) { const [x, y] = at(i); dot(c, '#ffc857', (x + .5) * tile, (y + .5) * tile, tile * .16); } c.globalAlpha = 1;
  }
  for (const f of G.foes) { // drawn over the dark: screens glow
    const who = B ? prey(f) : null, target = B ? (who === null ? null : B.players[who]) : P, [x, y] = spot(f);
    let lx = f.dir != null ? DX[f.dir] : 0, ly = f.dir != null ? DY[f.dir] : 0;
    if (target) {
      const [tx, ty] = spot(f.kind === 'phone' && target.echo || target.me), len = Math.hypot(tx - x, ty - y) || 1;
      lx = (tx - x) / len; ly = (ty - y) / len;
    }
    // In battle a guard wears the colour of the runner it is hunting, or amber while neutral.
    const col = B ? (who === null ? guardColor(f.kind) : TEAM[who]) : undefined;
    sprite(c, x, y, tile, drawPhone(f.kind, lx, ly, (target?.stun > 0) || f.nap > 0, col), 1.15);
  }
  for (const r of fx.filter(r => r.slipper)) { // Nana's aim is perfect
    const k = Math.min(1, r.t * 2);
    c.save(); c.translate((r.x0 + (r.x - r.x0) * k + .5) * tile, (r.y0 + (r.y - r.y0) * k + .5) * tile); c.rotate(r.t * 22); c.scale(tile / 64, tile / 64);
    box(c, '#14060c', -21, -12, 42, 24, 12); box(c, '#ff7a9c', -18, -9, 36, 18, 9); box(c, '#fff3e0', -2, -9, 9, 18, 3); c.restore();
  }
  for (const r of fx.filter(r => !r.slipper)) { c.globalAlpha = 1 - r.t; c.strokeStyle = r.color; c.lineWidth = 8 * (1 - r.t) + 1; c.beginPath(); c.arc((r.x + .5) * tile, (r.y + .5) * tile, tile * (.4 + r.size * r.t), 0, 7); c.stroke(); }
  c.globalAlpha = 1;
  c.font = '700 25px "Trebuchet MS",sans-serif'; c.textAlign = 'center'; c.lineWidth = 7; c.strokeStyle = '#0e1226'; c.lineJoin = 'round'; c.fillStyle = '#fff3e0';
  for (const f of floats) {
    const half = c.measureText(f.text).width / 2 + 8, x = Math.min(ox + width - half, Math.max(ox + half, (f.x + .5) * tile)), y = Math.max(oy + 28, f.y * tile - 14 - (1.3 - f.t) * 26);
    c.globalAlpha = Math.min(1, f.t * 2); c.strokeText(f.text, x, y); c.fillText(f.text, x, y);
  }
  c.globalAlpha = 1;
  // From here on, screen space: danger, the way to the next goal, the map.
  c.translate(ox, oy);
  if (P.danger > 0) {
    const g = c.createRadialGradient(width / 2, SPAN / 2, SPAN * .35, width / 2, SPAN / 2, SPAN * .72);
    g.addColorStop(0, '#ff3d6e00'); g.addColorStop(1, `rgba(255,61,110,${.55 * P.danger})`); c.fillStyle = g; c.fillRect(0, 0, width, SPAN);
  }
  const [near] = goals(P).map(at).sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py));
  if (near) {
  const gx = (near[0] + .5) * tile - ox, gy = (near[1] + .5) * tile - oy;
  if (gx < 0 || gy < 0 || gx > width || gy > SPAN) {
    const X = Math.max(38, Math.min(width - 38, gx)), Y = Math.max(38, Math.min(SPAN - 38, gy));
    c.save(); c.translate(X, Y); c.rotate(Math.atan2(gy - Y, gx - X)); c.translate(Math.sin(time * 6) * 4, 0);
    dot(c, INK, 0, 0, 25); c.fillStyle = '#ffc857'; c.fill(new Path2D('M18 0L-8 -15L-2 0L-8 15z')); c.restore();
  }
  }
  // Keep overlays out of the runner's way at the top corners.
  const sx = (px + .5) * tile - ox, sy = (py + .5) * tile - oy;
  drawMap(c, width, P, at, sx > width - m.size * 5 - 60 && sy < m.deep * 5 + 60);
  if (B && (P.respawn || B.done)) {
    box(c, '#0e1226cc', width / 2 - 130, SPAN / 2 - 34, 260, 68, 14); c.textAlign = 'center'; c.font = '700 34px "Trebuchet MS",sans-serif';
    c.fillStyle = TEAM[P.id]; c.fillText(B.done ? 'Time!' : `Respawn · ${Math.ceil(P.respawn)}s`, width / 2, SPAN / 2 + 12);
  }
  c.restore();
}
function drawPlayer(c, P) {
  if (P.respawn) return;
  const tile = TILE, [px, py] = spot(P.me), X = (px + .5) * tile, Y = (py + .5) * tile, moving = P.me.dir !== null, full = c.globalAlpha;
  if (B) { c.strokeStyle = TEAM[P.id]; c.lineWidth = 4; c.beginPath(); c.ellipse(X, Y + tile * .42, tile * .42, tile * .16, 0, 0, 7); c.stroke(); }
  if (!B) {
    ocean.glow(c, X, Y, 60, '#4dffe656');
    c.fillStyle = '#08163292'; c.beginPath(); c.ellipse(X,Y+tile*.44,21,7,0,0,7); c.fill();
  }
  if (P.slow > 0) {
    // A tiny feed keeps scrolling while the runner is distracted.
    c.save(); c.translate(X + 24, Y - 13);
    box(c, '#090b26', -14, -24, 28, 48, 6);
    c.beginPath(); c.roundRect(-11, -20, 22, 40, 4); c.clip();
    const pos = (1.4 - P.slow) * 6;
    for (let i = 0; i < 4; i++) {
      const y = -20 + (i - pos % 1) * 18;
      box(c, COLORS[(Math.floor(pos) + i) % COLORS.length], -11, y, 22, 16, 3);
      box(c, '#fff6e6', -8, y+4, 7, 7, 3); box(c, '#fff6e6', 1, y+5, 7, 2, 1);
    }
    c.restore();
    c.strokeStyle = '#ff3d6e'; c.lineWidth = 5; c.beginPath(); c.arc(X, Y, tile * .75, -1.57, -1.57 + 6.28 * P.slow / 1.4); c.stroke(); }
  if (P.filter > 0) { c.strokeStyle = '#7ad7f0'; c.lineWidth = 4; c.globalAlpha = full * Math.min(1, P.filter); c.beginPath(); c.arc(X, Y, tile * .8, 0, 7); c.stroke(); }
  const runner = drawRunner(P.hero, P.facing ?? 2, moving, P.slow > 0);
  if ((P.fast > 0 || P.boost > 0) && moving) for (const k of [.9, .45]) { c.globalAlpha = full * (.5 - k * .35); sprite(c, px - DX[P.me.dir] * k, py - DY[P.me.dir] * k, tile, runner, 1.25); }
  c.globalAlpha = full * (P.hidden > 0 ? .4 : 1);
  sprite(c, px, py, tile, runner, 1.25); c.globalAlpha = full;
}
function drawMap(c, width, P, at, lower) { // the whole dive at a glance
  const { m } = G, k = 5, w = m.size * k, h = m.deep * k, left = width - w - 12, top = lower ? SPAN - h - 12 : 12;
  c.globalAlpha = .85; box(c, '#0e1226', left - 3, top - 3, w + 6, h + 6, 6);
  c.fillStyle = '#334778';
  m.open.forEach((open, i) => { if (open) c.fillRect(left + (i % m.size) * k, top + Math.floor(i / m.size) * k, k+.2, k+.2); });
  c.globalAlpha = 1;
  const mark = ([x, y], color, r) => { dot(c, INK, left + (x + .5) * k, top + (y + .5) * k, r + 1.5); dot(c, color, left + (x + .5) * k, top + (y + .5) * k, r); };
  if (B) {
    for (const f of B.flags) {
      const [x,y] = at(f.cell);
      box(c, f.owner === null ? '#ffdb78' : TEAM[f.owner], left+x*k-2,top+y*k-2,9,9,1);
    }
  } else {
  for (const p of P.pages) mark(at(p), '#ffc857', 3);
  const [bx, by] = at(P.bed); box(c, '#ffc857', left + bx * k - 3, top + by * k - 2, 11, 8, 2);
  }
  for (const f of G.foes) {
    const who = B ? prey(f) : null;
    mark(spot(f), B ? (who === null ? guardColor(f.kind) : TEAM[who]) : guardColor(f.kind), 3.5);
  }
  if (B && !B.players[1-P.id].respawn) mark(spot(B.players[1 - P.id].me), TEAM[1-P.id], 4.5);
  if (P.memory) {
    const [x,y] = at(P.memory.cell);
    c.strokeStyle = '#ff86aa'; c.lineWidth = 3; c.beginPath();
    c.arc(left + (x+.5)*k, top + (y+.5)*k, 7, 0, 7); c.stroke();
  }
  if (P.echo) mark(spot(P.echo), '#66ffe2', 3);
  mark(spot(P.me), '#ffffff', 4 + Math.sin(time * 6));
}
function drawStrip() {
  // One repeating example of the fork. The screen follows the echo, not the runner.
  const c = prepare($('hero'), 420, 160), t = time % 5;
  const x = Math.min(182, 18 + t * 104), split = Math.max(0, t - 164 / 104);
  const smooth = Math.min(1, split / 1.65);
  c.globalAlpha = Math.max(0, Math.min(1, (5 - t) * 3, t * 5));
  const a = c.globalAlpha;
  for (const [dy,col] of [[6,'#051238'],[0,'#2567a2'],[3,'#103065']]) {
    for (const sy of [-1,1]) line(c,col,dy===3?58:66,`M-35 ${80+dy}H157Q185 ${80+dy} 201 ${80+dy+sy*18}L224 ${80+dy+sy*32}H460`);
  }
  c.setLineDash([5,11]); c.lineDashOffset = -time * 32;
  line(c,split ? '#63ffe2' : '#ff6586',3,'M168 80Q185 80 201 62L224 48H405'); c.setLineDash([]);
  sprite(c, 354 / 58 - .5, 112 / 58 - .5, 58, PROPS.bed);
  const actor = (X, Y, draw, s) => { c.save(); c.translate(X,Y); c.scale(s/64,s/64); c.translate(-32,-32); draw(c); c.restore(); };
  if (!split) actor(264,48,drawTrap({left:3}),54);
  if (split) {
    const ex = Math.min(389, x + 107 * split), ey = 80 - 32 * Math.min(1, split * 2.4);
    c.globalAlpha = a * .75; c.globalCompositeOperation = 'lighter';
    dot(c,'#37eac875',ex,ey,29); actor(ex,ey,drawRunner(save.hero,1,true,false),65);
    c.globalAlpha = a; c.globalCompositeOperation = 'source-over';
  }
  if (smooth < .47) actor(284,112,drawPage,47);
  if (smooth < 1) actor(x + 168 * smooth,80 + 32 * Math.min(1,split*2.4),drawRunner(save.hero,1,true,false),71);
  else { c.font = 'bold 22px sans-serif'; c.fillStyle = '#fff'; c.fillText('z Z', 336,82); }
  actor(Math.min(314,t*98-64),80 - 32 * Math.min(1,Math.max(0,t-2.4)*2),drawPhone('phone',1,0,false),63);
  c.globalAlpha=1;
}

/* ---------- loop and input ---------- */
let last = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt; requestAnimationFrame(frame); // rAF stops in hidden tabs, so the game pauses too
  ocean.render(time);
  if (!$('title').hidden) drawStrip();
  if (!$('battle').hidden) portrait($('pick1').firstElementChild, save.battleHero, false);
  if (!$('menu').hidden) portrait($('runnerArt'),save.hero,false);
  if (!$('runners').hidden) for (const b of $('heroes').children) { const h = heroOf(b.dataset.hero); portrait(b.firstChild, h.id, !isUnlocked(h)); }
  if (G?.joined && !$('over').hidden) portrait($('unlockArt'), G.joined.id, false);
  if (G && !$('game').hidden) { update(dt); if (!$('game').hidden) { drawBoard(); feedFace(); } }
}
function update(dt) {
  fx = fx.filter(r => (r.t += dt * 1.8) < 1); floats = floats.filter(f => (f.t -= dt) > 0);
  if (B) return updateBattle(dt);
  if (G.over) {
    G.ending -= dt;
    if (G.ending <= 0) finish();
    return;
  }
  if (!G.ready) return;
  if (G.mode === 'trial') return raceTick(dt);
  if (held.length) press(G, held.at(-1));
  // Give beginners time to read the first fork. Slow every actor together.
  const focus = G.focus > 0 && G.traps.includes(G.forecast?.trap);
  if (G.focus > 0) G.focus -= dt;
  tick(G, focus ? dt * .16 : dt).forEach(e => react(e));
  if (G.focus > 0 && G.traps.includes(G.forecast?.trap)) say(G.forecast.memory ? 'Green exit = echo and +1 skill!' : 'Go with the green arrows to send an echo!');
  else if (focus && G.traps.includes(G.forecast?.trap)) say('Dodge red alerts to send an echo.');
  $('timer').textContent = `${Math.floor(G.time)}s`;
  hud(); mood(G, dt, G.foes);
}
function mood(P, dt, hunting) { // heartbeat, close calls, and a word when the water changes
  const gap = P.stun > 0 || P.hidden > 0 ? 9 : Math.min(9, ...hunting.map(f => f.gap ?? 9)), [x, y] = spot(P.me), zone = zoneAt(y);
  P.danger = Math.max(0, Math.min(1, (4 - gap) / 3));
  if (!B && zone > P.zone) { P.zone = zone; float(`${ZONES[zone].name}, ${ZONES[zone].hour}`, x, y - 1); beep(330 - zone * 50, .5, 0, 'sine', .08); }
  if (P.danger > 0 && (P.beat -= dt) <= 0) { P.beat = .75 - .45 * P.danger; beep(62, .12, 0, 'sine', .12 + .2 * P.danger); }
  if (gap < 1.15) P.closeCall = true;
  else if (P.closeCall && gap > 2.2) { P.closeCall = false; if (P.stun <= 0) float('Close call!', x, y); }
}

let quickDaily = false, fromLevels = false;
for (let n=0; n<NIGHTS.length; n++) {
  for (const id of ['dailyLevel','tracks']) $(id).add(new Option(levelName(n), n));
}
function setDailyTab(custom) {
  $('custom').setAttribute('aria-pressed', custom);
  $('official').setAttribute('aria-pressed', !custom);
  $('dailyStandard').hidden = custom;
  $('dailyOptions').hidden = !custom;
  $('startDaily').textContent = custom ? 'Play custom' : 'Play daily';
}
function dailySetup(custom) {
  dailyPreview();
  const opts = save.custom ?? {level:2, catchers:3, pace:1, dark:false};
  $('dailyLevel').value = opts.level;
  $('catchers').value = opts.catchers;
  $('pace').value = opts.pace;
  $('lights').value = opts.dark ? 'off' : 'on';
  setDailyTab(custom);
  show('dailySetup');
}
$('quickDaily').onclick = $('daily').onclick = e => {
  quickDaily = e.currentTarget === $('quickDaily');
  dailySetup(false);
};
$('custom').onclick = () => setDailyTab(true);
$('official').onclick = () => setDailyTab(false);
$('startDaily').onclick = () => {
  if ($('dailyOptions').hidden) return start('daily', 2);
  save.custom = {level:+$('dailyLevel').value, catchers:+$('catchers').value,
    pace:+$('pace').value, dark:$('lights').value === 'off'};
  store();
  start('custom', save.custom.level);
};
$('toLevels').onclick = () => { fromLevels = true; show('levels'); };
$('runner').onclick = () => openRunners(false);
$('choose').onclick = () => pickingForBattle ? openLobby() : show('menu');
$('overtime').onclick = () => start('overtime', NIGHTS.length);
$('again').onclick = () => B ? battleAgain() : G.mode === 'trial' ? startTrial(G.n) : start(...G.next);
function leaveRun(backPressed = false) {
  held = [];
  touch = null;
  if (B) return openLobby();
  // Preserve a completed run even if Back is pressed during the final animation.
  if (G?.over && !$('game').hidden) finish();
  if (G?.mode === 'trial') return openRanks(G.n);
  const mode = G?.mode;
  G = null;
  if (backPressed && fromLevels && (mode === 'week' || mode === 'overtime')) { menu(); return show('levels'); }
  if (backPressed && (mode === 'daily' || mode === 'custom')) return dailySetup(mode === 'custom');
  show('menu');
}
$('home').onclick = () => leaveRun();
$('switchRunner').onclick = () => { G = null; menu(); openRunners(false); };
$('skill').onclick = () => { skill(); $('skill').blur(); };
$('start').onclick = () => { show('menu'); $('play').focus(); };
function goBack() {
  switch (document.body.dataset.screen) {
    case 'game':
    case 'over':
      return leaveRun(true);
    case 'dailySetup':
      show(quickDaily ? 'title' : 'menu');
      return;
    case 'levels':
      show('menu');
      return;
    case 'runners':
      return pickingForBattle ? openLobby() : show('menu');
    case 'battle':
      if (net) return openLobby();
      show('menu');
      return;
    case 'ranks':
      show('menu');
      return;
    case 'menu':
      show('title');
  }
}
$('back').onclick = goBack;
function muteText() {
  const musicOn = !save.noMusic && !save.muted;
  $('music').textContent = musicOn ? '♫ On' : '♫ Off';
  $('music').title = musicOn ? 'Turn music off' : 'Turn music on';
  $('music').setAttribute('aria-label', $('music').title);
  $('music').setAttribute('aria-pressed', musicOn);
  $('mute').textContent = save.muted ? '🔇' : '🔊';
  $('mute').title = save.muted ? 'Unmute all sound' : 'Mute all sound';
  $('mute').setAttribute('aria-label', $('mute').title);
  $('mute').setAttribute('aria-pressed', !!save.muted);
}
$('mute').onclick = () => { save.muted = !save.muted; score.wake(); score.levels(); store(); muteText(); $('mute').blur(); };
$('music').onclick = () => {
  if (save.muted || save.noMusic) save.noMusic = save.muted = false;
  else save.noMusic = true;
  score.wake(); store(); muteText(); $('music').blur();
};
const KEYS = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3 };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.key === 'Escape' && !$('back').hidden) {
    e.preventDefault();
    if (!e.repeat) goBack();
    return;
  }
  if ($('game').hidden) return;
  const dir = KEYS[e.key.toLowerCase()];
  if (dir !== undefined) {
    e.preventDefault();
    if (e.repeat) return;
    held = [...held.filter(h => h !== dir), dir]; steer(dir);
  } else if (e.key === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) skill(); }
});
addEventListener('keyup', e => { const dir = KEYS[e.key.toLowerCase()]; held = held.filter(h => h !== dir); });
addEventListener('blur', () => held = []);
document.querySelectorAll('[data-dir]').forEach(b => b.onpointerdown = e => { e.preventDefault(); steer(+b.dataset.dir); });
let touch = null;
$('stage').onpointerdown = e => { touch = [e.clientX, e.clientY]; $('stage').setPointerCapture(e.pointerId); };
$('stage').onpointermove = e => { // turn as soon as the finger has moved far enough; one drag can hold several turns
  if (!touch) return;
  const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); touch = [e.clientX, e.clientY];
};
$('stage').onpointerup = $('stage').onpointercancel = () => touch = null;
addEventListener('focus', dailyPreview);
setInterval(dailyPreview, 60000);
muteText();
show('title');
$('start').focus();
requestAnimationFrame(frame);
