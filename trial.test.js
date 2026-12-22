const Trial = require('./trial.js');
const {exits,step,back,distances,goals,seeded} = require('./core.js');
const assert = require('node:assert/strict');
for (let n=0;n<Trial.count;n++) {
  let success = false;
  for (let attempt=0;attempt<50 && !success;attempt++) {
    const g = Trial.start(n), rng = seeded(200 + attempt);
    let key;
    while (!g.over && g.time < 65) {
      const cell = g.me.dir===null ? g.me.cell : step(g.m,g.me.cell,g.me.dir);
      let code=0;
      if (key !== cell || g.me.dir === null) {
        key = cell;
        const d = distances(g.m,goals(g)), guard=g.foes.map(f=>distances(g.m,[f.cell]));
        const cost = a=>{
          const next=step(g.m,cell,a), gap=Math.min(...guard.map(row=>row[next]));
          return d[next]+(g.traps.some(t=>t.cell===next)?9:0)+Math.max(0,5-gap)*6+
            (a===back(g.me.dir??9)?1.5:0)+rng()*Math.min(3,.2+attempt*.12);
        };
        code=1+exits(g.m,cell).map(a=>[a,cost(a)]).sort((a,b)=>a[1]-b[1])[0][0];
      }
      if(g.charges && g.stun<=0 && g.foes.some(f=>f.gap<1.6))code+=5;
      Trial.advance(g,code);
    }
    if (g.over==='bed') {
      assert(Trial.verify(n,g.replay));
      assert(!Trial.verify(n,g.replay.slice(0,-1)));
      assert(!Trial.verify(n,g.replay+'0'));
      console.log(n,attempt,g.replay.length);
      success=true;
    }
  }
  assert(success, 'no path for course '+n);
}
