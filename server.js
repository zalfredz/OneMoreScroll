// Start with Node 24: node server.js. Use an external persistent directory for SCORE_DB.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const Trial = require('./trial.js');
const db = new DatabaseSync(process.env.SCORE_DB || path.join(__dirname, 'scores.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS times_v1 (level INTEGER, player TEXT, name TEXT, frames INTEGER, PRIMARY KEY(level,player))');
const save = db.prepare(`INSERT INTO times_v1 VALUES (?,?,?,?) ON CONFLICT(level,player)
  DO UPDATE SET frames=excluded.frames,name=excluded.name WHERE excluded.frames<times_v1.frames`);
const top = db.prepare('SELECT name,frames FROM times_v1 WHERE level=? ORDER BY frames,name LIMIT 10');
const files = new Set(['index.html','style.css','logo.svg','core.js','game.js','battle.js','ocean.js','music.js','daily.js','trial.js','ranks.js']);
const types = { '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml' };
const rooms = new Map();
const sseSend = (res, data) => { if (res && !res.writableEnded) res.write(`data: ${JSON.stringify(data)}\n\n`); };
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.created > 1800000 && (!room.host || !room.guest)) {
      room.host?.end(); room.guest?.end(); rooms.delete(code); continue;
    }
    if (room.host && !room.host.writableEnded) room.host.write(': ping\n\n');
    if (room.guest && !room.guest.writableEnded) room.guest.write(': ping\n\n');
  }
}, 15000).unref();

const server = http.createServer(async (req, res) => {
  const json = (status, data) => {
    res.writeHead(status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    res.end(JSON.stringify(data));
  };
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname;
  if (route === '/healthz' && req.method === 'GET') return json(200, { ok: true });
  const roomMatch = /^\/api\/room\/([A-Z0-9]{5})$/.exec(route);
  if (roomMatch) {
    const code = roomMatch[1], role = url.searchParams.get('role');
    if (role !== 'host' && role !== 'guest') return json(400, { error: 'Invalid role' });
    if (req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders?.();
      if (role === 'host') {
        if (rooms.has(code)) { sseSend(res, { type: 'err', code: 'taken' }); return res.end(); }
        const room = { host: res, guest: null, created: Date.now() };
        rooms.set(code, room);
        sseSend(res, { type: 'ready' });
        req.on('close', () => {
          if (rooms.get(code) !== room) return;
          if (room.guest) { sseSend(room.guest, { type: 'leave' }); room.guest.end(); }
          rooms.delete(code);
        });
        return;
      }
      const room = rooms.get(code);
      if (!room || !room.host) { sseSend(res, { type: 'err', code: 'not-found' }); return res.end(); }
      if (room.guest) { sseSend(res, { type: 'err', code: 'full' }); return res.end(); }
      room.guest = res;
      sseSend(res, { type: 'joined' });
      sseSend(room.host, { type: 'joined' });
      req.on('close', () => {
        if (rooms.get(code) !== room || room.guest !== res) return;
        room.guest = null;
        sseSend(room.host, { type: 'leave' });
      });
      return;
    }
    if (req.method === 'POST') {
      const room = rooms.get(code);
      const target = role === 'host' ? room?.guest : room?.host;
      if (!room || !target || target.writableEnded) return json(404, { error: 'Room closed' });
      try {
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 24000) return json(413, { error: 'Payload too large' });
        }
        sseSend(target, JSON.parse(body));
        res.writeHead(204);
        return res.end();
      } catch { return json(400, { error: 'Bad message' }); }
    }
    return json(405, { error: 'Method not allowed' });
  }
  const board = /^\/api\/times\/(0|[1-9]\d?)$/.exec(route);
  if (!board) {
    const file = route === '/' ? 'index.html' : route.slice(1);
    if (req.method !== 'GET' || !files.has(file)) return json(404,{error:'Not found'});
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8', 'Cache-Control':'no-cache' });
    return fs.createReadStream(path.join(__dirname,file)).pipe(res);
  }
  const n = Number(board[1]);
  if (n >= Trial.count) return json(404,{error:'Unknown course'});
  if (req.method === 'GET') return json(200,top.all(n));
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return json(400,{error:'JSON required'});
  try {
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 12000) return json(413,{error:'Run too long'});
    }
    const {name,player,replay} = JSON.parse(body);
    if (typeof player !== 'string' || !/^[a-z0-9-]{12,48}$/i.test(player) ||
        typeof name !== 'string' || !/^[\p{L}\p{N} _.-]{1,16}$/u.test(name) || !name.trim() ||
        !Trial.verify(n,replay)) return json(422,{error:'Invalid run'});
    save.run(n, player, name.trim(), replay.length);
    return json(200,top.all(n));
  } catch { return json(400,{error:'Could not record this run'}); }
});
server.listen(Number(process.env.PORT || 8090), process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1'), () => console.log('Flag Control & time trials',server.address()));
