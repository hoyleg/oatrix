/** Six trading rounds in one shared journal. Water, private choices and
 * contracts are experiment policy. Title and settlement always use rules v3. */
import { clone, hash, demand, hashBytes } from '../src/canonical.mjs';
import { fixtureKey, publicKey, signPayload, verifyPayload } from '../src/identity.mjs';
import { PortableSigner } from '../src/local-signer.mjs';
import { Journal } from '../src/journal.mjs';
import { workMandateGenesis, recipeHash, FORGE_CONTENT } from '../src/industrial-genesis.mjs';
import { issueDesign, verifyDesign } from './quay-design.mjs';
import { towns, shops, parameters, standard, demandFor, settleWater, useful, scheduleFor, optionsFor, pick, clearMarket } from './quay-policy.mjs';

const DOMAIN = 'OATRIX-MILLS-CONTRACT-1';
const roots = new Map();
function key(id) {
  if (!roots.has(id)) roots.set(id,fixtureKey(id));
  return roots.get(id);
}
export function opening(p) {
  const s = workMandateGenesis();
  s.world = 'oatrix-mills-v1';
  for (const id of ['dara','bank',...towns]) {
    s.identities[id] = { ...clone(s.identities.bob),publicKey:publicKey(key(id)) };
    s.inventory[id]={ ore:0,wood:0 };
  }
  // Fixed total. Unused subsidy capacity goes to an idle account.
  s.balances = {bob:p.cash,dara:p.cash,marsh:600,ridge:600,alice:0,bank:100,
    host_a:0,host_b:0,treasury:100000,founder:s.supply-101300-2*p.cash};
  s.balances.reviewer = 0;
  s.assets.dara_extractor={...clone(s.assets.alice_extractor),owner:'dara'};
  delete s.assets.alice_extractor;
  for (const id of shops) {
    s.reserve.ore-=4; s.reserve.wood-=2;
    s.assets[id+'_forge']={kind:'machine',owner:id,machineClass:'forge',embodied:{ore:4,wood:2},
      locked:null,deployed:null,busy:null,content:hashBytes(FORGE_CONTENT)};
  }
  // Equal-priced local execution lanes isolate the market and funding variables.
  s.executionProviders.host_b = clone(s.executionProviders.host_a);
  return s;
}

export function ledger(genesis, j=new Journal(genesis)) {
  const signers = new Map();
  function send(who,action,args,delegate=null) {
    const state=j.state;
    if (delegate) {
      const epoch=state.identities[who].delegates[delegate].epoch;
      const body={v:2,world:state.world,principal:who,controller:delegate,epoch,
        nonce:1+(state.nonces[who+':'+delegate+':'+epoch]??0),expires:state.tick+1,
        action,args,expectedHead:j.head,expectedStateHash:hash(state)};
      return j.submit({body,signature:signPayload('OATRIX-COMMAND-2',body,key(who+'_'+delegate))});
    }
    if (!signers.has(who)) signers.set(who,new PortableSigner({principal:who,world:state.world,
      privateKey:key(who),audiences:['http://127.0.0.1']}));
    return j.submit(signers.get(who).signIntent({state,head:j.head},{action,args,expectedHead:j.head,expiresIn:1}));
  }
  return { j,send };
}

function contract(s, head, owner, plan, design) {
  const parties=[owner,plan.customer];
  if (plan.funding==='advance') parties.push('bank');
  if (plan.fee) parties.push('alice');
  const body={v:1,world:s.world,head,owner,plan,deliverAt:s.tick+12,
    controller:plan.mode==='overlap' ? design.digest : null,
    defaultRule:'Customer keeps unpaid balance. Deposit retained. Unrepaid advance borne by bank.'};
  const signatures=Object.fromEntries(parties.map(id=>[id,signPayload(DOMAIN,body,key(id))]));
  for (const id of parties) demand(verifyPayload(DOMAIN,body,signatures[id],s.identities[id].publicKey),'MILLS_CONTRACT');
  return {body,signatures};
}

export function service({j,send}, who, provider, amount, id, termsHash, outputHash) {
  send(who,'openService',{id,provider,budget:amount,until:j.state.tick+12,termsHash});
  const receipt={world:j.state.world,service:id,request:'receipt',amount,termsHash,outputHash};
  send(who,'settleService',{receipt,providerSignature:signPayload('OATRIX-SERVICE-1',receipt,key(provider))});
}

function admit(lab, shop, plan, signed, design, schedule) {
  const {j,send}=lab, id=shop.id, termsHash=hash(signed);
  if (plan.funding==='advance') send('bank','transfer',{amount:plan.advance,to:id});
  if (plan.funding==='deposit') service(lab,plan.customer,id,plan.advance,'reserve_'+plan.id,termsHash,hash(plan));
  if (plan.fee) service(lab,id,'alice',plan.fee,'use_'+plan.id,termsHash,design.digest);
  if (!plan.make) return;
  const recovered=plan.returns?.length??0;
  for (const [index,asset] of (plan.returns??[]).entries()) {
    const sale='return_'+plan.id+'_'+index;
    send(plan.customer,'offer',{id:sale,asset,price:plan.returnPrice,until:j.state.tick+1});
    send(id,'buy',{offer:sale,termsHash:hash(j.state.offers[sale])});
    const retired=send(id,'dismantle',{asset});
    demand(hash(retired.event.details.returned)===hash({ore:2,wood:1}),'MILLS_RECOVERY');
  }
  const s=j.state, provider=plan.provider, providerHash=hash(s.executionProviders[provider]);
  const materials={ore:2*plan.make,wood:plan.make};
  const mandate='work_'+plan.id;
  const recipes={pump:hash(design.recipe),ore:recipeHash(s,'mine_ore'),wood:recipeHash(s,'mine_wood')};
  const forge=plan.forge??id+'_forge', fresh=plan.make-recovered;
  const scope={recipes:fresh?Object.values(recipes):[recipes.pump],machines:fresh?[id+'_extractor',forge]:[forge],
    providers:[{id:provider,termsHash:providerHash}],inputs:materials,
    extraction:{ore:2*fresh,wood:fresh},jobs:plan.make+3*fresh};
  send(id,'delegateWork',{id:mandate,publicKey:publicKey(key(id+'_'+mandate)),budget:plan.cost-plan.fee-recovered*(plan.returnPrice??0),
    until:s.tick+12,scope});
  const timeline=scheduleFor(plan.make,plan.mode,design.program.lookahead,recovered);
  demand(timeline.finish<=12,'MILLS_WINDOW');
  for (const [i,job] of timeline.jobs.entries()) {
    const product=job.kind==='pump';
    const args={id:product ? 'pump_'+plan.id+'_'+job.n : 'raw_'+plan.id+'_'+i,
      machine:product?forge:id+'_extractor',provider,termsHash:providerHash,recipe:recipes[job.kind]};
    schedule[job.start].push({id,mandate,args});
  }
}

function closeOrder(lab, shop, signed, refused, town, rate) {
  const {j,send}=lab, {plan}=signed.body;
  const {id}=shop;
  if (plan.make) send(id,'revoke',{id:'work_'+plan.id});
  const products=[...plan.held,...Array.from({length:plan.make},(_,n)=>'pump_'+plan.id+'_'+n)];
  const deposit=plan.funding==='deposit' ? plan.advance : 0;
  shop.paid=deposit;
  for (const [n,asset] of products.entries()) {
    const item=j.state.assets[asset];
    demand(item.owner===id && item.kind==='pump' && item.locked===null,'MILLS_STOCK');
    if (refused) continue;
    const sale='buy_'+plan.id+'_'+n, price=plan.price-(n===0?deposit:0);
    send(id,'offer',{id:sale,asset,price,until:j.state.tick+1});
    send(plan.customer,'buy',{offer:sale,termsHash:hash(j.state.offers[sale])});
    demand(j.state.assets[asset].owner===plan.customer,'MILLS_TITLE');
    shop.paid+=price;shop.sold++;
  }
  if (!refused && plan.bonus) {
    demand(products.length===shop.sold && plan.bonus===rate*useful(town,shop.sold),'MILLS_BONUS');
    service(lab,plan.customer,id,plan.bonus,'water_'+plan.id,hash(signed),hash({town,products,rate}));
    shop.paid+=plan.bonus;
  }
  if (plan.funding==='advance' && !refused) {
    shop.repayment=plan.advance+1;
    demand(shop.repayment<=shop.paid,'MILLS_RECOURSE');
    send(id,'transfer',{to:'bank',amount:shop.repayment});
  }
  shop.defaulted=refused;
  shop.end=j.state.balances[id];
  demand(shop.end-shop.start===(refused ? -plan.loss : plan.gain),'MILLS_ACTUAL_MARGIN');
  return refused ? [] : products;
}

function menu(s, memory, round, p, design, participants=shops, cycle=null) {
  const district=towns.map(id=>{
    const active=memory.active[id].filter(asset=>s.assets[asset].owner===id).length;
    return demandFor(id,cycle?.period??round,memory.water[id],active,s.balances[id],p);
  });
  const input={};
  for (const owner of participants) {
    const options=optionsFor({s,owner,round,district,terms:design,owns:memory.owns[owner],p,cycle});
    input[owner]={owner,p,round,options,history:memory.history[owner]};
  }
  return {district,input};
}

function newSeason(p, design) {
  const g=opening(p), lab=ledger(g);
  lab.send('alice','publishRecipe',{recipe:design.recipe});
  const memory={active:{marsh:[],ridge:[]},water:{marsh:0,ridge:0},owns:{bob:false,dara:false},history:{bob:[],dara:[]}};
  return {g,lab,memory};
}

// A bidder sees only its menu. Sign both its choice and the sole permitted
// fallback in case the other mill wins the same district. Null means abstain.
export function initialBid(owner, offer, input=standard) {
  demand(shops.includes(owner),'MILLS_OWNER');
  const p=parameters(input), design=verifyDesign(offer);
  const {lab:{j},memory}=newSeason(p,design);
  const own=menu(j.state,memory,1,p,design,[owner]).input[owner];
  const primary=pick(own).selected;
  const fallback=primary ? pick({...own,options:own.options.filter(o=>o.customer!==primary.customer)}).selected : null;
  return {owner,head:j.head,offer:hash(offer),primary,fallback};
}

export function runRound(lab, memory, round, p, design, approvals, cycle=null) {
  const {j,send}=lab, s=j.state,head=j.head;
  const {district,input}=menu(s,memory,round,p,design,shops,cycle);
  const decisions=clearMarket(input), contracts=[];
  if (approvals && round===1) {
    for (const id of shops) {
      const {primary,fallback}=approvals[id];
      const choice=decisions[id].selected;
      const plan=choice?.customer===primary?.customer ? primary : fallback;
      demand(approvals[id].head===head && hash(choice)===hash(plan),'MILLS_NO_APPROVAL');
      decisions[id].selected=plan;
    }
  }
  const schedule=Array.from({length:12},()=>[]);
  const results=shops.map(id=>{
    const {selected:plan,reason,scores}=decisions[id];
    const bids=scores.map(({customer,mode,units,funding,score,probability})=>({customer,mode,units,funding,score,probability}));
    const row={id,start:s.balances[id],end:s.balances[id],choice:plan?.customer??null,reason,
      mode:plan?.mode??'idle',adopted:false,owns:memory.owns[id],planned:plan?.units??0,sold:0,paid:0,
      advance:plan?.advance??0,repayment:0,fee:plan?.fee??0,funding:plan?.funding??'idle',
      probability:null,defaulted:false,bids};
    if (!plan) return row;
    // Rebuild admissible plans at the frozen opening state before signing.
    const safe=optionsFor({s,owner:id,round,district,terms:design,owns:memory.owns[id],p,cycle});
    demand(safe.some(x=>hash(x)===hash(plan)),'MILLS_UNAUTHORISED_BID');
    const signed=contract(s,head,id,plan,design);
    contracts.push(signed);
    row.probability=scores.find(x=>x.id===plan.id).probability;
    admit(lab,row,plan,signed,design,schedule);
    if (plan.fee) row.owns=memory.owns[id]=row.adopted=true;
    return row;
  });
  demand(new Set(contracts.map(x=>x.body.plan.customer)).size===contracts.length,'MILLS_DOUBLE_AWARD');
  for (const [offset,batch] of schedule.entries()) {
    if (!batch.length) continue;
    const ticks=s.tick+offset-j.state.tick;
    if (ticks) send('founder','advance',{ticks});
    for (const {id,mandate,args} of batch) send(id,'startJob',args,mandate);
  }
  send('founder','advance',{ticks:s.tick+12-j.state.tick});
  for (const id of towns) memory.active[id]=[];
  for (const row of results) {
    const {selected:plan}=decisions[row.id];
    if (!plan) continue;
    // This fact is never passed to the adviser. Collection happens after work.
    const period=cycle?.period??round;
    const refused=plan.customer==='marsh' &&
      ((p.refusal==='first' && period===1) || (p.refusal==='repeat' && period<=3));
    const town=district.find(d=>d.id===plan.customer);
    const signed=contracts.find(c=>c.body.owner===row.id);
    const products=closeOrder(lab,row,signed,refused,town,p.service);
    memory.history[row.id].push({id:plan.id,customer:plan.customer,honoured:!refused});
    memory.active[plan.customer]=products;
    town.received=products.length;
  }
  const districts=district.map(settleWater);
  for (const d of districts) memory.water[d.id]=d.end;
  return {round,tick:s.tick+12,head:j.head,districts,shops:results,contracts};
}

export function runMarket(input=standard, offer=issueDesign(), approvals=null) {
  const p=parameters(input), design=verifyDesign(offer);
  const {g,lab,memory}=newSeason(p,design), {j}=lab;
  const rounds=Array.from({length:6},(_,i)=>runRound(lab,memory,i+1,p,design,approvals));
  const bundle=j.export(), target={v:1,genesisHash:j.genesisHash,sequence:bundle.events.length,head:j.head};
  const replay=Journal.restore(bundle,target.genesisHash,target.head), s=replay.state;
  demand(hash(j.state)===hash(s) && s.tick===72,'MILLS_REPLAY');
  const net=Object.fromEntries(Object.keys(s.balances).map(k=>[k,s.balances[k]-g.balances[k]]));
  const all=rounds.flatMap(r=>r.shops), districts=rounds.flatMap(r=>r.districts);
  const sum=(items,k)=>items.reduce((n,x)=>n+x[k],0);
  const waterFees=districts.reduce((n,d)=>n+p.service*useful(d,d.received),0);
  const receipts=bundle.events.filter(({envelope:{body}})=>body.action==='settleService' &&
    body.args.receipt.service.startsWith('water_'));
  demand(receipts.reduce((n,e)=>n+e.event.details.gross,0)===waterFees,'MILLS_SERVICE_TOTAL');
  const summary={waterFees,orders:sum(districts,'request'),sold:sum(all,'sold'),shortage:sum(districts,'shortage'),
    adopters:all.filter(x=>x.adopted).length,fees:sum(all,'fee'),defaults:all.filter(x=>x.defaulted).length,
    levy:net.treasury,net};
  const pumpCount=Object.values(s.assets).filter(a=>a.kind==='pump' && towns.includes(a.owner)).length;
  demand(summary.sold===pumpCount && summary.sold===sum(districts,'received') &&
    sum(all,'paid')===-net.marsh-net.ridge && summary.adopters<=2 &&
    summary.adopters*design.price===summary.fees && Object.values(net).reduce((n,x)=>n+x,0)===0 &&
    Object.values(s.services).every(service=>service.remaining===0) &&
    shops.every(owner=>!Object.keys(s.identities[owner].delegates).length),'MILLS_ACCOUNTING');
  const report={params:p,design:design.digest,summary,rounds,head:j.head,sequence:target.sequence};
  return {bundle,target,report};
}

export function verifyMarket(input, supplied, offer=issueDesign()) {
  demand(hash(runMarket(input,offer))===hash(supplied),'MILLS_MISMATCH');
  return true;
}
