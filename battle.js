// Flag Control. The host decides captures, guard contacts, respawns and points.
// Local: split screen, one keyboard. Online: the host's browser runs the round and streams it to the guest.
const TEAM = ['#7ad7f0', '#ffa45c'], WINS = 2, PREFIX = 'oms-flags-2-';
let rivalHero = 'mochi', sinceFrame = 0, pending = [[], []];
const label = i => B.local ? `${heroOf(B.heroes[i]).name} (P${i + 1})` : i === B.me ? 'You' : heroOf(B.heroes[i]).name;
const started = () => B.ready[0] && B.ready[1];

function openLobby(note = '') {
  hangUp(); B = null; G = null;
  save.battleHero ??= save.hero;
  show('battle');
  $('netNote').textContent = note;
  $('invite').hidden = true;
  drawPicks();
}
function drawPicks() {
  $('pick1').querySelector('b').textContent = heroOf(save.battleHero).name;
  $('pick2').querySelector('b').textContent = heroOf(rivalHero).name;
}
const nextHero = id => HEROES[(HEROES.findIndex(h => h.id === id) + 1) % HEROES.length].id;

function newMatch(local, me, heroes) {
  B = { local, me, heroes, guards: Number($('guards').value), wins: [0, 0], round: 0, brains: [newBrain(), newBrain()] };
}
function startRound(seed = Math.floor(Math.random() * 2 ** 31)) {
  if (Math.max(...B.wins) >= WINS) { B.wins = [0, 0]; B.round = 0; }
  Object.assign(B, newBattle(seed, B.heroes, B.brains, B.guards), { round: B.round + 1, ready: [false, false], done: false });
  B.players.forEach((p, i) => Object.assign(p, { mode: 'battle', id: i, beat: 0, danger: 0, closeCall: false, zone: 0 }));
  G = B.players[B.me];
  sinceFrame = 0; pending = [[], []];
  enterGame();
  $('cardTitle').textContent = `Flag Control · ${B.round}`;
  $('cardText').textContent = 'Each flag earns 1 point per second. Send guards after your rival. First to win two rounds wins.';
  waiting();
  if (net?.host) net.send({ type: 'round', seed, guards: B.guards, heroes: B.heroes, wins: B.wins, round: B.round });
}
function waiting() {
  $('cardGo').textContent = B.local
    ? B.ready.map((r, i) => `${label(i)}: ${r ? 'ready!' : i ? 'press an arrow key' : 'press W, A, S or D'}`).join('  ·  ')
    : B.ready[B.me] ? 'Waiting for your rival...' : matchMedia('(pointer:coarse)').matches ? 'Swipe or tap an arrow when you are ready' : 'Press a direction when you are ready';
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
  say(B.local ? `${label(i)} sent the phones after ${label(1 - i)}!` : i === B.me ? "Sent! Now it is your rival's problem." : 'Your rival sent the phones after you. Run!');
}

// What the guest needs to draw a frame. Everything else stays with the host.
const PLAYER = ['respawn', 'caps', 'deaths', 'echo', 'echoes', 'facing', 'slow', 'fast', 'boost', 'stun', 'charges', 'over', 'by', 'time', 'turns', 'called', 'rarest'], SPOT = ['cell', 'dir', 't'], FOE = [...SPOT, 'sent', 'nap', 'gap'];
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
    if (B.local) held.forEach(([i, dir]) => press(B.players[i], dir));
    else if (held.length) press(G, held.at(-1));
    if (started()) tickBattle(B, dt).forEach((list, i) => {
      if (net && i === 1) pending[i].push(...list);
      if (B.local || i === B.me) list.forEach(e => react(e, B.players[i]));
    });
    if (net && (sinceFrame > 1 / 30 || winner(B) !== undefined)) sendFrame();
  }
  if (started() && !B.done) for (const p of B.players) if (B.local || p === G) mood(p, dt, B.foes.filter(f => prey(f) === p.id));
  battleHud();
  if (winner(B) === undefined) return;
  if (!B.done) { B.done = true; B.ending = 1.6; if (winner(B) !== null) B.wins[winner(B)]++; }
  else if ((B.ending -= dt) <= 0) finishBattle();
}
function battleHud() {
  const teamName = i => B.local ? 'P' + (i+1) : B.me === i ? 'You' : 'Rival';
  const heldBy = i => B.flags.filter(f => f.owner === i).length;
  $('nightName').textContent = `${teamName(0)}  ${B.points[0]} · ⚑${heldBy(0)}`;
  $('timer').textContent = `⚑${heldBy(1)} · ${B.points[1]}  ${teamName(1)}`;
  $('objective').textContent = Math.ceil(ROUND_SECONDS - B.elapsed) + 's';
  $('objective').className = B.elapsed > 50 ? 'go' : '';
  const n = Math.floor(G.charges);
  $('skill').disabled = !n || G.respawn > 0;
  $('skill').textContent = n ? `Send your phone x${n}` : `Send: ${G.charges ? 'one more rare turn' : 'make 2 rare turns'}`;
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
  // Enter is also player two's Send: wait a moment so a late press does not skip the result.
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
function hangUp() { const old = net; net = null; old?.peer?.destroy(); }
const WHY = { 'peer-unavailable': 'No battle with that code. Check it, or ask your friend for a new one.', 'browser-incompatible': 'This browser cannot play online. Try Chrome, Edge, Firefox or Safari.' };
async function connect(code) { // no code: host a new battle
  hangUp();
  const host = !code, mine = net = { host, peer: null, conn: null, send: d => mine.conn?.open && mine.conn.send(d) };
  code ||= Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
  $('invite').hidden = true;
  $('netNote').textContent = host ? 'Opening a battle...' : 'Looking for your friend...';
  const lost = text => { if (net === mine) openLobby(text); };
  try { await loadPeer(); } catch { return lost('Online play needs an internet connection.'); }
  if (net !== mine) return; // left the lobby meanwhile
  const peer = mine.peer = host ? new Peer(PREFIX + code) : new Peer();
  let open = false; // once the invite is out, a dropped broker connection is only a hiccup
  peer.on('disconnected', () => { if (host && open && net === mine && !mine.conn?.open) setTimeout(() => { if (net === mine && !peer.destroyed) peer.reconnect(); }, 2000); });
  peer.on('error', e => { if (!mine.conn?.open && !(host && open)) lost(WHY[e.type] ?? 'Could not connect. Try again in a moment.'); });
  peer.on('open', () => {
    open = true;
    if (net !== mine || mine.conn) return;
    if (!host) return wire(peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
    $('invite').hidden = false; $('code').textContent = code;
    $('netNote').textContent = 'Send the code to a friend. The battle starts when they join.';
  });
  if (host) peer.on('connection', c => { if (mine.conn?.open) c.on('open', () => c.close()); else wire(c); });
  else setTimeout(() => { if (!mine.conn?.open) lost('Could not reach your friend. Some networks block direct connections.'); }, 15000);
  function wire(conn) {
    mine.conn = conn;
    conn.on('open', () => { if (!host) { $('netNote').textContent = 'Connected. Starting...'; mine.send({ type: 'hello', hero: save.battleHero }); } });
    conn.on('data', d => { if (net === mine && mine.conn === conn) (host ? fromGuest : fromHost)(d); });
    conn.on('close', () => {
      if (net !== mine || mine.conn !== conn) return;
      if ($('over').hidden) return lost('Your rival left the battle.');
      mine.gone = true; $('again').textContent = 'Your rival left'; $('again').disabled = true; // let them read the result
    });
  }
}
function fromGuest(d) { // never trust the other side: only known moves get through
  if (d?.type === 'hello' && !B) { newMatch(false, 0, [save.battleHero, heroOf(d.hero) ? d.hero : 'mochi']); startRound(); }
  if (!B) return;
  if (d?.type === 'dir' && [0, 1, 2, 3].includes(d.dir)) battleSteer(1, d.dir);
  if (d?.type === 'send') battleSend(1);
  if (d?.type === 'again' && B.done) startRound();
}
function fromHost(d) {
  if (d?.type === 'round' && d.heroes?.length === 2 && d.heroes.every(heroOf)) {
    if (!B) newMatch(false, 1, d.heroes);
    B.guards = d.guards === 4 ? 4 : 2;
    B.wins = d.wins.map(Number); B.round = d.round - 1; startRound(d.seed);
  }
  if (!B) return;
  if (d?.type === 'frame' && !B.done) applyFrame(d);
  if (d?.type === 'sent') tellSent(d.i ? 1 : 0);
}

$('toBattle').onclick = () => { openLobby(); $('local').focus(); };
$('pick1').onclick = () => { save.battleHero = nextHero(save.battleHero); store(); drawPicks(); };
$('pick2').onclick = () => { rivalHero = nextHero(rivalHero); drawPicks(); };
$('local').onclick = () => { hangUp(); newMatch(true, 0, [save.battleHero, rivalHero]); startRound(); };
$('hostGame').onclick = () => connect();
$('join').onsubmit = e => { e.preventDefault(); const code = $('joinCode').value.trim().toUpperCase(); if (code) connect(code); };
$('copyLink').onclick = async () => {
  const code = $('code').textContent, text = location.protocol.startsWith('http') ? `${location.href.split('#')[0]}#${code}` : code;
  try { await navigator.clipboard.writeText(text); $('copyLink').textContent = 'Copied'; } catch { $('copyLink').textContent = 'Could not copy'; }
  setTimeout(() => $('copyLink').textContent = 'Copy invite', 1500);
};
function followInvite() { // opened from an invite link
  if (!/^#[A-Za-z0-9]{5}$/.test(location.hash) || B) return;
  const code = location.hash.slice(1).toUpperCase();
  history.replaceState(null, '', location.pathname + location.search);
  openLobby(); connect(code);
}
addEventListener('hashchange', followInvite);
followInvite();
