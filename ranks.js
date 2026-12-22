// Each course is fixed. Story progression and the personal Feed never affect ranked runs.
const raceTime = frames => (frames / 60).toFixed(2) + 's';
let track = 0, requestId = 0, shared = false;
save.times ??= {};
save.racer ??= Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
$('alias').value = save.alias || 'Kiko';
function renderRanks(rows) {
  $('times').replaceChildren();
  for (const [i, run] of rows.entries()) {
    const row = document.createElement('li'), pos = document.createElement('b'), time = document.createElement('strong');
    pos.textContent = '#' + (i + 1);
    time.textContent = raceTime(run.frames);
    row.append(pos, document.createTextNode(run.name), time);
    $('times').append(row);
  }
  if (!rows.length) {
    const row = document.createElement('li');
    row.textContent = 'Be the first to finish this course.';
    $('times').append(row);
  }
}
function localTimes(n) { return save.times[n] ?? []; }
async function openRanks(n) {
  G = null; B = null; show('ranks');
  track = n;
  const request = ++requestId;
  $('tracks').value = String(n);
  $('rankStatus').textContent = 'Loading times…';
  $('times').replaceChildren();
  $('race').textContent = 'Race level ' + (n + 1);
  $('race').disabled = true;
  let rows;
  try {
    if (!location.protocol.startsWith('http')) throw Error();
    const response = await fetch('api/times/' + n, {signal:AbortSignal.timeout(5000)});
    rows = await response.json();
    if (!response.ok || !Array.isArray(rows)) rows = null;
  } catch { rows = null; }
  if (request !== requestId) return;
  shared = !!rows;
  $('rankStatus').textContent = shared ? 'Server top 10 · Replay checked' : 'This browser only · Top 10';
  renderRanks(rows || localTimes(n));
  $('race').disabled = false;
}
$('tracks').onchange = () => openRanks(Number($('tracks').value));
$('toRanks').onclick = () => openRanks(track);
$('race').onclick = () => {
  const name = $('alias').value.trim();
  if (!/^[\p{L}\p{N} _.-]{1,16}$/u.test(name)) {
    $('rankStatus').textContent = 'Use 1–16 letters, digits, spaces, dots, dashes or underscores.';
    $('alias').focus(); return;
  }
  save.alias = name; store(); startTrial(track);
};
function startTrial(n) {
  G = Trial.start(n);
  Object.assign(G,{ready:false, zone:0, beat:0, danger:0, ending:0});
  enterGame();
  $('timer').textContent = '0.00s';
  $('cardTitle').textContent = NIGHTS[n].name;
  $('cardText').textContent = `Time trial · ${G.pages.size} pages, then bed. You have 3 minutes. Everyone runs as Kiko.`;
  $('cardGo').textContent = 'Move to start the clock';
}
function raceTick(dt) {
  G.accumulator += dt;
  while (G.accumulator >= 1/60 && !G.over) {
    G.accumulator -= 1/60;
    const dir = G.pendingTurn ?? held.at(-1);
    const cast = G.pendingSkill && G.charges;
    const code = (dir == null ? 0 : dir + 1) + (cast ? 5 : 0);
    G.pendingTurn = null; G.pendingSkill = false;
    if (cast) { ring(...spot(G.me), '#76ffe2', 6); beep(880,.14); say('Do Not Disturb. Run!'); }
    Trial.advance(G,code).forEach(e => react(e));
  }
  $('timer').textContent = raceTime(G.replay.length);
  hud(); mood(G,dt,G.foes);
}
function finishTrial() {
  const won = G.over === 'bed', frames = G.replay.length;
  const rows = localTimes(G.n), best = rows.find(r => r.name === save.alias);
  show('over');
  $('overNight').textContent = NIGHTS[G.n].name + ' · Time trial';
  $('overTitle').textContent = won ? raceTime(frames) : G.over === 'timeout' ? 'Time’s up!' : 'Caught!';
  $('unlock').hidden = $('overStars').hidden = true;
  $('overWhy').textContent = !won ? 'Same course. Try a different turn.' :
    !best || frames < best.frames ? 'Personal best on this device!' : 'Your best here is ' + raceTime(best.frames);
  $('read').innerHTML = runReport(null);
  $('again').disabled = false; $('again').textContent = 'Race again';
  $('home').textContent = 'Leaderboard';
  $('again').focus();
  if (!won) return;
  if (!best || frames < best.frames) {
    save.times[G.n] = [...rows.filter(r => r !== best), {name:save.alias,frames}]
      .sort((a,b) => a.frames - b.frames).slice(0,10);
    store();
  }
  if (shared) postTrialRun(G);
}
async function postTrialRun(run) {
  $('postTime').hidden = false;
  $('postTime').disabled = true;
  $('postTime').textContent = 'Posting to leaderboard…';
  try {
    const res = await fetch('api/times/' + run.n, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(10000),
      body:JSON.stringify({player:save.racer, name:save.alias, replay:run.replay})
    });
    const rows = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(rows)) throw Error();
    if (G !== run) return;
    const rank = rows.findIndex(r => r.name === save.alias && r.frames === run.replay.length);
    $('postTime').textContent = rank >= 0 ? `Leaderboard #${rank + 1} · View` : 'Posted to leaderboard · View';
    $('postTime').disabled = false;
    $('postTime').onclick = () => openRanks(run.n);
  } catch {
    if (G !== run) return;
    $('postTime').disabled = false;
    $('postTime').textContent = 'Not posted · Retry';
    $('postTime').onclick = () => postTrialRun(run);
  }
}
