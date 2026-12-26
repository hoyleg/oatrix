import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hash } from '../src/canonical.mjs';
import { decide } from '../experiments/valley-capital.mjs';
import { baseline, validate, runValley } from '../experiments/valley.mjs';
import { cases, valleySuite, verifyValleySuite } from '../experiments/valley-cases.mjs';
import { scheduleFor } from '../experiments/quay-policy.mjs';
import { plannerExpression } from '../scripts/valley.mjs';

const run=id=>runValley(cases.find(c=>c.id===id).params);

test('replacement settles against the old forge, owner, cash and previous productive season',()=>{
  const {bundle,report}=runValley(baseline,2);
  const [a,b]=report.seasons;
  assert.equal(a.sequence,177);
  assert.equal(b.sequence,336);
  assert.equal(bundle.events[a.sequence].previous,a.head);
  for (const f of b.shops) {
    const prev=a.shops.find(x=>x.id===f.id);
    assert.deepEqual([f.start,f.wearStart,f.choice,f.cost,f.wearAfter],
      [prev.end,prev.wearEnd,'rebuild',64,18]);
    const actions=bundle.events.slice(a.sequence).map(x=>x.envelope.body).filter(x=>x.principal===f.id);
    const retirement=actions.find(x=>x.action==='dismantle');
    assert.equal(retirement.args.asset,prev.forge);
    const start=actions.find(x=>x.action==='startJob');
    assert.equal(start.args.machine,f.id+'_workbench');
    assert.equal(start.args.id,f.forge);
    assert.ok(actions.some(x=>x.action==='startJob' && x.args.machine===f.forge));
    assert.ok(!actions.some(x=>x.action==='startJob' && x.args.machine===prev.forge));
  }
  for (const t of b.towns) assert.equal(t.start,a.towns.find(x=>x.id===t.id).end);
});

test('a cheap first season can be followed by two solvent exits with no compulsory orders',()=>{
  const {report,memory}=run('cheap');
  assert.deepEqual(report.seasons[0].shops.map(x=>x.margin),[37,46]);
  assert.deepEqual(report.seasons[1].shops.map(x=>x.choice),['close','close']);
  assert.ok(report.seasons.slice(1).every(s=>s.sold===0 && s.orders>0 &&
    s.shops.every(x=>x.end===x.start && x.end>0)));
  assert.ok(Object.values(memory.mills).every(x=>x.closed));
  assert.equal(report.summary.shortage,364);
});

test('buyback recovers each spent set once, after two periods, and preserves cash and physical inputs',()=>{
  const {bundle,report}=run('circular');
  const {sold,recovered,ore,wood,open,shortage,net}=report.summary;
  assert.deepEqual([sold,recovered,ore,wood,open,shortage],[65,57,16,8,2,4]);
  assert.equal(Object.values(net).reduce((a,b)=>a+b),0);
  const offers=new Map(), installed=new Map(), taken=new Set(), retired=new Set();
  for(const {envelope:{body:b},event:e} of bundle.events) {
    const arg=b.args;
    if (b.action==='offer') offers.set(arg.id,{...arg,owner:b.principal});
    if (b.action==='buy') {
      const item=offers.get(arg.offer);
      if (arg.offer.startsWith('return_')) {
        assert.equal(item.price,1);
        assert.ok(!taken.has(item.asset));
        assert.equal(installed.get(item.asset).owner,item.owner);
        assert.ok(e.tick-installed.get(item.asset).tick>=12);
        taken.add(item.asset);
      } else installed.set(item.asset,{owner:b.principal,tick:e.tick});
    }
    if (b.action==='dismantle' && arg.asset.startsWith('pump_')) {
      assert.ok(taken.has(arg.asset));
      retired.add(arg.asset);
      assert.deepEqual(e.details.returned,{ore:2,wood:1});
    }
  }
  assert.equal(taken.size,recovered);
  assert.deepEqual(taken,retired);
});

test('the serial option can finish three in twelve ticks when two input sets are recovered',()=>{
  for(const [returned,finish] of [[0,18],[1,15],[2,12],[3,9]]) {
    const serial=scheduleFor(3,'serial',1,returned);
    assert.equal(serial.finish,finish);
    assert.equal(serial.jobs.filter(x=>x.kind==='ore').length,(3-returned)*2);
    for(let i=1;i<serial.jobs.length;i++) assert.equal(serial.jobs[i].start,
      serial.jobs[i-1].start+serial.jobs[i-1].duration);
  }
  assert.equal(scheduleFor(3,'overlap',1,1).finish,9);
});

test('waiting preserves money and experience through temporary lack of demand, without foreknowledge',()=>{
  const wet=run('rain').report, standby=run('wait').report;
  assert.deepEqual(wet.seasons[0],standby.seasons[0]);
  assert.equal(wet.seasons[1].orders,0);
  assert.equal(wet.summary.shortage,238);
  assert.ok(standby.seasons[1].shops.every(x=>x.choice==='idle' && x.start===x.end && x.cost===0));
  assert.ok(standby.seasons[2].shops.every(x=>x.choice==='rebuild' && x.made>0));
  assert.equal(standby.summary.shortage,0);
  assert.equal(standby.summary.open,2);
});

test('re-signing a report digest does not validate a fabricated decision',()=>{
  const entries=[{id:'low',title:'Low',note:'',params:{...baseline,ceiling:7}}];
  const data=valleySuite(entries);
  data.cases[0].seasons[1].shops[0].choice='rebuild';
  const {digest,...rest}=data;
  data.digest=hash(rest);
  assert.throws(()=>verifyValleySuite(data,entries),{code:'VALLEY_REPORT'});
  assert.throws(()=>validate({...baseline,life:19}),{code:'BAD_INTEGER'});
  assert.throws(()=>validate({...baseline,returnPrice:4}),{code:'BAD_INTEGER'});
  assert.throws(()=>validate({...baseline,force:'close'}),{code:'BAD_FIELDS'});
});

test('the offline what-if panel uses the same integer decision code as the market',()=>{
  const adviser=vm.runInNewContext(plannerExpression(),Object.create(null));
  for (const strategy of ['short','plan','replace']) for (const cash of [0,6,69,70,82,200]) {
    const q={strategy,cash,volume:9,margin:58,wear:1,fixed:18,repair:22,rebuild:46};
    assert.deepEqual(JSON.parse(JSON.stringify(adviser(q))),decide(q));
  }
});
