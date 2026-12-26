import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash } from '../src/canonical.mjs';
import { fixtureKey, signPayload } from '../src/identity.mjs';
import { Journal } from '../src/journal.mjs';
import { bid, invite, settle } from '../scripts/quay-exchange.mjs';
import { renderMills } from '../scripts/mills.mjs';
import { issueDesign, verifyDesign, sourceHead } from '../experiments/quay-design.mjs';
import { scenarios, townSuite, verifyTowns } from '../experiments/quay-cases.mjs';
import { runMarket, initialBid, verifyMarket } from '../experiments/quay.mjs';
import { standard, parameters } from '../experiments/quay-policy.mjs';

const memo=new Map();
function run(id) {
  if (!memo.has(id)) memo.set(id,runMarket(scenarios.find(x=>x.id===id).params));
  return memo.get(id);
}
const stats=id=>run(id).report.summary;

test('a signed design must match the past experiment even if Alice signs new terms',()=>{
  const offer=issueDesign(), d=verifyDesign(offer);
  assert.equal(d.head,sourceHead);
  assert.deepEqual(d.candidates.map(x=>x.finish),[18,16,14,12]);
  assert.equal(d.digest,hash(d.program));
  offer.body.price++;
  assert.throws(()=>verifyDesign(offer),{code:'MILLS_AUTHOR'});
  offer.signature=signPayload('OATRIX-MILLS-DESIGN-1',offer.body,fixtureKey('alice'));
  assert.throws(()=>verifyDesign(offer),{code:'MILLS_DESIGN_CHANGED'});
});

test('bidder keys, challenge, opening head, primary and fallback are bound together',()=>{
  const packet=invite(), replies={bob:bid(packet,'bob'),dara:bid(packet,'dara')};
  assert.equal(replies.dara.body.primary.customer,'marsh');
  assert.equal(replies.dara.body.fallback.customer,'ridge');
  assert.throws(()=>settle(packet,{...replies,bob:replies.dara}),{code:'MILLS_SIGNATURE'});
  assert.throws(()=>settle(invite(),replies),{code:'MILLS_STALE_OR_CHANGED'});
  for (const alter of [body=>body.head=hash('stale'),body=>body.fallback.price++,body=>body.primary=null]) {
    const wrong=structuredClone(replies);
    alter(wrong.bob.body);
    wrong.bob.signature=signPayload('OATRIX-MILLS-BID-1',wrong.bob.body,fixtureKey('bob'));
    assert.throws(()=>settle(packet,wrong),{code:'MILLS_STALE_OR_CHANGED'});
  }
  assert.equal(initialBid('bob',packet.offer,{...standard,weather:'rain'}).primary,null);
  assert.throws(()=>initialBid('alice',packet.offer),{code:'MILLS_OWNER'});
});

test('the same design earns two independent fees, both paid once, across six settlements',()=>{
  const {report,bundle,target}=run('towns');
  const {summary,rounds}=report;
  const ledger=Journal.restore(bundle,target.genesisHash,target.head);
  assert.deepEqual([summary.adopters,summary.fees,summary.net.alice],[2,4,4]);
  assert.equal(ledger.state.tick,72);
  for (const owner of ['bob','dara']) {
    const contracts=rounds.flatMap(r=>r.contracts).filter(c=>c.body.owner===owner);
    const uses=contracts.filter(c=>c.body.controller);
    assert.equal(uses.length,owner==='bob'?2:1);
    assert.ok(uses.every(c=>c.body.controller===report.design));
    assert.deepEqual(uses.map(c=>c.body.plan.fee),owner==='bob'?[2,0]:[2]);
    // Both workshops also use the same design repeatedly after a refusal.
    const repeat=run('badloan').report.rounds.flatMap(r=>r.contracts)
      .filter(c=>c.body.owner===owner && c.body.controller);
    assert.deepEqual(repeat.map(c=>c.body.plan.fee),owner==='bob'?[2,0]:[2,0,0]);
    assert.deepEqual(ledger.state.identities[owner].delegates,{});
  }
  const delegated=bundle.events.filter(e=>e.envelope.body.action==='startJob');
  assert.equal(delegated.length,18*4);
  assert.ok(delegated.every(e=>e.envelope.body.controller.startsWith('work_')));
  assert.equal(Object.values(summary.net).reduce((a,b)=>a+b),0);
  assert.equal(Object.values(ledger.state.balances).reduce((a,b)=>a+b),ledger.state.supply);
});

test('one-sided access helps each workshop, joint access helps water supply but reduces both cash gains',()=>{
  const rows=['serial','bobonly','daraonly','towns'].map(id=>{
    const {net,shortage,sold}=stats(id);
    return [net.bob,net.dara,shortage,sold];
  });
  assert.deepEqual(rows,[[119,119,7,17],[151,101,2,19],[91,161,2,19],[113,104,0,18]]);
});

test('orders react to rain, price and prior delivery. The owner can veto even a profitable design',()=>{
  assert.equal(stats('rain').orders,0);
  assert.equal(stats('rain').adopters,0);
  assert.equal(stats('dry').sold,21);
  assert.ok(stats('serial').orders>stats('towns').orders);
  assert.equal(stats('cheap').sold,0);
  assert.equal(stats('cheap').orders,35);
  assert.equal(stats('risk').adopters,0);
  assert.ok(run('risk').report.rounds.every(r=>r.contracts.every(c=>c.body.plan.loss<=12)));
});

test('both sources of working capital cure the initial shortfall. A refused sale exposes different parties',()=>{
  assert.deepEqual(['tight','prepay','bridge'].map(id=>stats(id).shortage),[4,0,0]);
  assert.deepEqual(['prepay','bridge','lostdeposit','badloan'].map(id=>stats(id).net.bank),[0,2,0,-7]);
  assert.equal(stats('badloan').net.marsh-stats('lostdeposit').net.marsh,8);
  for (const [normal,defaulted] of [['prepay','lostdeposit'],['bridge','badloan']]) {
    const r=run(defaulted).report.rounds;
    assert.deepEqual(r[0].contracts,run(normal).report.rounds[0].contracts);
    assert.equal(r[0].shops[0].sold,0);
    assert.equal(r[0].shops[0].advance,8);
    assert.equal(r[0].shops[0].repayment,0);
    assert.ok(r.slice(1).some(x=>x.contracts.some(c=>c.body.plan.held.length)));
  }
});

test('the local forecast may change without changing a sale, or worsen outcomes at a lower price',()=>{
  assert.deepEqual(stats('learn'),stats('frozen'));
  assert.notDeepEqual(run('learn').report.rounds[1].shops[0].bids,run('frozen').report.rounds[1].shops[0].bids);
  assert.deepEqual(['thin','thinfixed'].map(id=>[stats(id).sold,stats(id).shortage]),[[11,47],[14,35]]);
});

test('verification regenerates the run, rejecting a self-consistent false summary and a changed journal',async()=>{
  const entries=scenarios.filter(x=>x.id==='rain');
  const data=townSuite(entries);
  data.cases[0].summary.sold++;
  const {digest,...rest}=data;
  data.digest=hash(rest);
  assert.throws(()=>verifyTowns(data,entries),{code:'MILLS_REPORT'});
  const trace=structuredClone(run('rain'));
  trace.bundle.events.pop();
  assert.throws(()=>verifyMarket(entries[0].params,trace),{code:'MILLS_MISMATCH'});
  data.cases[0].note='</script><script>bad()</script>';
  const html=await renderMills(data);
  assert.ok(!html.includes(data.cases[0].note) && !html.includes('/*QUAY_DATA*/null'));
  assert.throws(()=>parameters({...standard,cash:101}),{code:'BAD_INTEGER'});
  assert.throws(()=>parameters({...standard,owner:'alice'}),{code:'BAD_FIELDS'});
});

test('paying for water covers immediate unmet need only, after the customer takes title',()=>{
  const cells=scenarios.filter(x=>x.id.startsWith('tariff_') || x.id==='cheap');
  assert.equal(cells.length,40);
  assert.equal(new Set(cells.map(x=>[x.params.ceiling,x.params.service].join('/'))).size,40);
  assert.equal(stats('tariff_7_1').shortage,5);
  assert.equal(stats('tariff_7_4').shortage,0);
  assert.equal(stats('tariff_7_4').sold,17);
  for (const id of ['tariff_11_1','refused1']) {
    const {report,bundle}=run(id);
    for (const round of report.rounds) for (const {body:{plan,owner}} of round.contracts) {
      const d=round.districts.find(d=>d.id===plan.customer);
      const avoided=Math.min(d.received*4,Math.max(0,d.need-d.start-d.rain-4*d.active));
      const receipts=bundle.events.filter(e=>e.envelope.body.action==='settleService' &&
        e.envelope.body.args.receipt.service==='water_'+plan.id);
      assert.equal(receipts.length,avoided ? 1 : 0);
      if (avoided) {
        assert.equal(receipts[0].event.details.gross,avoided);
        const prior=bundle.events.slice(0,bundle.events.indexOf(receipts[0]));
        assert.equal(prior.filter(e=>e.envelope.body.action==='buy' &&
          e.envelope.body.args.offer.startsWith('buy_'+plan.id+'_')).length,plan.units);
      }
      if (round.shops.find(x=>x.id===owner).defaulted) assert.equal(avoided,0);
    }
  }
  const total=s=>-s.net.marsh-s.net.ridge;
  assert.deepEqual(['towns','tariff_13_0','tariff_11_1'].map(id=>[stats(id).shortage,total(stats(id))]),
    [[0,335],[0,231],[0,237]]);
});
