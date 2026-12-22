// Flag Control. The host decides captures, guard contacts, respawns and points.
const TEAM = ['#7ad7f0', '#ffa45c'], WINS = 2, PREFIX = 'oms-flags-2-';
let sinceFrame = 0, pending = [[], []];
const label = i => i === B.me ? 'You' : heroOf(B.heroes[i]).name;
const started = () => B.ready[0] && B.ready[1];

function openLobby(note = '') {
  hangUp(); B = null; G = null;
  if (!isUnlocked(heroOf(save.battleHero))) save.battleHero = save.hero;
  const savedGuards = [2, 3, 4, 5].includes(save.battleGuards) ? save.battleGuards : 2;
  $('guards').value = String(savedGuards);
  show('battle');
  $('netNote').textContent = note;
  $('invite').hidden = $('cancelRoom').hidden = true;
  $('roomActions').hidden = $('pick1').disabled = false;
  $('code').textContent = '';
  $('copyCode').textContent = 'Copy code';
  if (!note) $('joinCode').value = '';
  drawPick();
  $('hostGame').focus();
}
function drawPick() {
  const unlocked = HEROES.filter(isUnlocked).length;
  $('pick1').querySelector('b').textContent = heroOf(save.battleHero).name;
  $('pick1').querySelector('.change').textContent = unlocked > 1 ? 'Change ›' : `1/${HEROES.length} ›`;
}

function newMatch(me, heroes) {
  clearTimeout(net.timer);
  const g = Number($('guards').value);
  B = { me, heroes, guards: [2, 3, 4, 5].includes(g) ? g : 2, wins: [0, 0], round: 0, brains: [newBrain(), newBrain()] };
}
function startRound(seed = Math.floor(Math.random() * 2 ** 31)) {
  if (Math.max(...B.wins) >= WINS) { B.wins = [0, 0]; B.round = 0; }
  Object.assign(B, newBattle(seed, B.heroes, B.brains, B.guards), { round: B.round + 1, ready: [false, false], done: false });
  B.players.forEach((p, i) => Object.assign(p, { mode: 'battle', id: i, beat: 0, danger: 0, closeCall: false, zone: 0 }));
  G = B.players[B.me];
  sinceFrame = 0; pending = [[], []];
  enterGame();
  $('cardTitle').textContent = `Flag Control · ${B.round}`;
  $('cardText').textContent = `${B.guards} guards on patrol. Hold flags (1 pt/s). First to 2 rounds wins.`;
  waiting();
  if (net?.host) net.send({ type: 'round', seed, guards: B.guards, heroes: B.heroes, wins: B.wins, round: B.round });
}
function waiting() {
  $('cardGo').textContent = B.ready[B.me] ? 'Waiting for your rival...' : matchMedia('(pointer:coarse)').matches ? 'Swipe or tap an arrow when you are ready' : 'Press a direction when you are ready';
}
function battleSteer(i, dir) {
  const guest = net && !net.host;
  if (guest) net.send({ type: 'dir', dir });
  if (!B.ready[i]) {
    B.ready[i] = true; beep(660, .1); waiting();
    if (started()) { $('card').className = 'gone'; beep(990, .25); }
  }
  if (!guest) press(B.players[i], dir);
}
function battleSend(i) {
  if (!started() || B.done) return;
  if (net && !net.host) return net.send({ type: 'send' });
  if (send(B, i)) tellSent(i);
}
function tellSent(i) {
  if (net?.host) net.send({ type: 'sent', i });
  const [x, y] = spot(B.players[1 - i].me);
  ring(x, y, TEAM[i], 3); beep(400, .1, 0, 'square', .06); beep(800, .15, .1, 'square', .06);
  say(i === B.me ? "Sent! Guards are chasing your rival." : 'Your rival sent the guards after you. Run!');
}

// What the guest needs to draw a frame. Everything else stays with the host.
const PLAYER = ['respawn', 'caps', 'deaths', 'echo', 'echoes', 'facing', 'slow', 'fast', 'boost', 'stun', 'charges', 'over', 'by', 'time', 'turns', 'called', 'rarest'], SPOT = ['cell', 'dir', 't'], FOE = [...SPOT, 'sent', 'sentTo', 'target', 'hunting', 'nap', 'gap'];
function sendFrame() {
  net.send({
    type: 'frame', elapsed: B.elapsed, points: B.points, owners: B.flags.map(f => f.owner), ready: B.ready, events: pending[1],
    players: B.players.map(p => ({ ...Object.fromEntries(PLAYER.map(k => [k, p[k]])), me: p.me, pages: [...p.pages], traps: p.traps.map(t => ({ cell: t.cell, left: t.left, junction: t.junction })) })),
    foes: B.foes.map(f => Object.fromEntries(FOE.map(k => [k, f[k]]))),
  });
  sinceFrame = 0; pending = [[], []];
}
function applyFrame(f) {
  const copy = (to, from, keys) => { for (const k of keys) to[k] = from[k]; };
  B.players.forEach((p, i) => {
    const from = f.players[i];
    copy(p, from, PLAYER); copy(p.me, from.me, SPOT); p.pages = new Set(from.pages); p.traps = from.traps;
  });
  B.foes.forEach((foe, i) => copy(foe, f.foes[i], FOE));
  B.ready = f.ready;
  B.elapsed = f.elapsed; B.points = f.points;
  B.flags.forEach((flag, i) => flag.owner = f.owners[i]);
  if (started()) $('card').className = 'gone'; else waiting();
  f.events.forEach(e => react(e, G));
}
// The guest hears about places 30 times a second and glides between them.
function glide(dt) {
  for (const a of [...B.players.map(p => p.me), ...B.foes]) {
    const to = place(G.m, a), k = 1 - Math.exp(-dt * 20);
    a.shown = !a.shown || Math.hypot(to[0] - a.shown[0], to[1] - a.shown[1]) > 2.5 ? to : a.shown.map((v, i) => v + (to[i] - v) * k);
  }
}
// shortcut: the round pauses when the host's tab is hidden (no animation frames), move to a worker timer if that hurts
function updateBattle(dt) {
  sinceFrame += dt;
  if (net && !net.host) {
    glide(dt);
    if (held.length && !B.done && sinceFrame > .2) { sinceFrame = 0; battleSteer(B.me, held.at(-1)); }
  } else if (!B.done) {
    if (held.length) press(G, held.at(-1));
    if (started()) tickBattle(B, dt).forEach((list, i) => {
      if (net && i === 1) pending[i].push(...list);
      if (i === B.me) list.forEach(e => react(e, B.players[i]));
    });
    if (net && (sinceFrame > 1 / 30 || winner(B) !== undefined)) sendFrame();
  }
  if (started() && !B.done) mood(G, dt, B.foes.filter(f => prey(f) === G.id));
  battleHud();
  if (winner(B) === undefined) return;
  if (!B.done) { B.done = true; B.ending = 1.6; if (winner(B) !== null) B.wins[winner(B)]++; }
  else if ((B.ending -= dt) <= 0) finishBattle();
}
function battleHud() {
  const teamName = i => B.me === i ? 'You' : 'Rival';
  const heldBy = i => B.flags.filter(f => f.owner === i).length;
  $('nightName').textContent = `${teamName(0)}  ${B.points[0]} · ⚑${heldBy(0)}`;
  $('timer').textContent = `⚑${heldBy(1)} · ${B.points[1]}  ${teamName(1)}`;
  $('objective').textContent = Math.ceil(ROUND_SECONDS - B.elapsed) + 's';
  $('objective').className = B.elapsed > 50 ? 'go' : '';
  const n = Math.floor(G.charges), hunting = B.foes.some(f => prey(f) === G.id);
  $('skill').disabled = !n || G.respawn > 0 || !hunting;
  $('skill').textContent = n ? (hunting ? `Send guards x${n}` : 'Guards sent!') : `Send: ${G.charges ? '1 more rare turn' : '2 rare turns'}`;
}
function finishBattle() {
  const w = winner(B), over = w !== null && B.wins[w] >= WINS, names = [label(0), label(1)], you = i => names[i] === 'You';
  show('over');
  $('overNight').textContent = `Flag Control · Round ${B.round} · Match ${B.wins.join(' – ')}`;
  $('overTitle').textContent = w === null ? 'Draw!' : `${names[w]} ${you(w) ? 'win' : 'wins'} ${over ? 'the match!' : 'the round'}`;
  $('overStars').hidden = false; $('overStars').textContent = B.points.join(' : ');
  $('overWhy').textContent = w === null ? 'Equal points. Play another round.' : `${names[w]} held flags for ${B.points[w]} points.`;
  $('unlock').hidden = true;
  $('read').innerHTML = B.players.map((p, i) =>
    `${names[i]} · ${p.caps} captures · ${p.deaths} deaths<i style="--p:${B.points[i]*100/Math.max(1,...B.points)}%;--team:${TEAM[i]}"></i>`
  ).join('');
  $('again').textContent = over ? 'Rematch' : 'Next round'; $('again').disabled = true;
  $('home').textContent = 'Leave battle';
  const round = B;
  setTimeout(() => { if (B === round && B.done && net?.gone !== true) { $('again').disabled = false; $('again').focus(); } }, 700);
}
function battleAgain() {
  if (!net || net.host) return startRound();
  net.send({ type: 'again' }); $('again').textContent = 'Starting...'; $('again').disabled = true;
}

/* ---------- online ---------- */
// PeerJS finds the other browser through a free public broker; after that the two talk directly.
function loadPeer() {
  return window.Peer ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
    s.integrity = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = () => { s.remove(); no(); };
    document.head.append(s);
  });
}
const ROOM_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newRoomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ROOM_CHARS[b % ROOM_CHARS.length]).join('');
}
function hangUp() {
  const old = net;
  net = null;
  clearTimeout(old?.timer);
  old?.peer?.destroy();
}
const WHY = {
  'peer-unavailable': 'Room not found. Check the code or ask for a new one.',
  'browser-incompatible': 'Try Chrome, Edge, Firefox or Safari for online play.',
};
async function connect(code, retries = 2) {
  hangUp();
  const host = !code, mine = net = { host, send: d => mine.conn?.open && mine.conn.send(d) };
  code ||= newRoomCode();
  $('roomActions').hidden = $('pick1').disabled = true;
  $('cancelRoom').hidden = false;
  $('cancelRoom').focus();
  $('netNote').textContent = host ? 'Creating room…' : 'Joining room…';
  const lost = text => { if (net === mine) openLobby(text); };
  const timeout = () => lost('Connection timed out. Check your network and try again.');
  mine.timer = setTimeout(timeout, 18000);
  try {
    await loadPeer();
    if (net !== mine) return;
    mine.peer = host ? new Peer(PREFIX + code) : new Peer();
  } catch { return lost('Online play needs an internet connection.'); }
  const peer = mine.peer;
  peer.on('error', e => {
    if (net !== mine || mine.conn?.open) return;
    if (host && e.type === 'unavailable-id' && retries > 0) return connect(null, retries - 1);
    lost(WHY[e.type] ?? 'Could not connect. Try again in a moment.');
  });
  peer.on('disconnected', () => {
    // Once paired, the players no longer need the room broker.
    if (!mine.conn?.open) lost('Room disconnected. Please try again.');
  });
  peer.on('open', () => {
    if (net !== mine || mine.conn) return;
    if (!host) return wire(peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
    clearTimeout(mine.timer);
    $('code').textContent = code;
    $('invite').hidden = false;
    $('copyCode').focus();
    $('netNote').textContent = 'Waiting for your friend to join…';
  });
  peer.on('connection', conn => {
    // Reserve the only guest slot before the data channel opens.
    if (!host || net !== mine || mine.conn) return conn.on('open', () => conn.close());
    mine.timer = setTimeout(timeout, 18000);
    wire(conn);
  });
  function wire(conn) {
    mine.conn = conn;
    conn.on('open', () => {
      if (net !== mine) return;
      $('netNote').textContent = 'Connected. Starting…';
      if (!host) mine.send({ type: 'hello', hero: save.battleHero });
    });
    conn.on('data', d => {
      if (net !== mine || mine.gone) return;
      (host ? fromGuest : fromHost)(d);
    });
    function onLeave() {
      if (net !== mine || mine.gone) return;
      if (!B) return lost('Room full or closed. Ask your friend for a new code.');
      if ($('over').hidden) return lost('Your rival left the battle.');
      mine.gone = true;
      $('again').textContent = 'Your rival left';
      $('again').disabled = true;
    }
    conn.on('close', onLeave);
    conn.on('error', onLeave);
  }
}
function fromGuest(d) { // never trust the other side: only known moves get through
  if (d?.type === 'hello' && !B) { newMatch(0, [save.battleHero, heroOf(d.hero) ? d.hero : 'kiko']); startRound(); }
  if (!B) return;
  if (d?.type === 'dir' && [0, 1, 2, 3].includes(d.dir)) battleSteer(1, d.dir);
  if (d?.type === 'send') battleSend(1);
  if (d?.type === 'again' && B.done) startRound();
}
function fromHost(d) {
  if (d?.type === 'round' && d.heroes?.length === 2 && d.heroes.every(heroOf)) {
    if (!B) newMatch(1, d.heroes);
    B.guards = [2, 3, 4, 5].includes(d.guards) ? d.guards : 2;
    B.wins = d.wins.map(Number); B.round = d.round - 1; startRound(d.seed);
  }
  if (!B) return;
  if (d?.type === 'frame' && !B.done) applyFrame(d);
  if (d?.type === 'sent') tellSent(d.i ? 1 : 0);
}

$('toBattle').onclick = () => openLobby();
$('pick1').onclick = () => openRunners(true);
$('guards').onchange = () => { save.battleGuards = Number($('guards').value); store(); };
$('hostGame').onclick = () => connect();
$('cancelRoom').onclick = () => openLobby();
$('joinCode').oninput = e => {
  e.target.value = e.target.value.toUpperCase();
  $('netNote').textContent = '';
};
$('joinCode').onpaste = e => {
  const text = e.clipboardData.getData('text').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (text.length !== 5) return;
  e.preventDefault();
  $('joinCode').value = text;
  $('netNote').textContent = '';
};
$('join').onsubmit = e => {
  e.preventDefault();
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 5 || [...code].some(c => !ROOM_CHARS.includes(c))) {
    $('netNote').textContent = 'Enter the 5 characters on your friend’s screen.';
    return $('joinCode').select();
  }
  connect(code);
};
$('copyCode').onclick = async () => {
  const room = net;
  try {
    await navigator.clipboard.writeText($('code').textContent);
    if (net !== room) return;
    $('copyCode').textContent = 'Copied!';
    setTimeout(() => { if (net === room) $('copyCode').textContent = 'Copy code'; }, 1600);
  } catch {
    if (net !== room) return;
    const range = document.createRange();
    range.selectNodeContents($('code'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    $('netNote').textContent = 'Copy the selected code and send it to your friend.';
  }
};
