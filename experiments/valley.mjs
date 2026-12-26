/** The same two towns, continuously settled on one v3 journal. A season is
 * six trading periods. Only weather and collection shocks change by date. */
import {clone,hash,integer,demand,fields} from '../src/canonical.mjs';
import {Journal} from '../src/journal.mjs';
import {recipeHash} from '../src/industrial-genesis.mjs';
import {opening,ledger,service,runRound} from './quay.mjs';
import {standard,shops,towns,demandFor} from './quay-policy.mjs';
import {issueDesign,verifyDesign} from './quay-design.mjs';
import {decide} from './valley-capital.mjs';

export const baseline=Object.freeze({ceiling:13,service:0,strategy:'plan',fixed:18,
  repair:22,rebuild:46,life:10,buyback:false,returnPrice:1,partial:false,wait:false,shock:'none'});
export function validate(input) {
  fields(input,Object.keys(baseline));
  integer(input.ceiling,6,50); integer(input.service,0,6);
  integer(input.fixed,0,100); integer(input.repair,1,100); integer(input.rebuild,2,200);
  integer(input.life,1,18);
  integer(input.returnPrice,1,3);
  demand(typeof input.buyback==='boolean' && typeof input.partial==='boolean' && typeof input.wait==='boolean' &&
    ['none','rain','dry','refusal','shower'].includes(input.shock) &&
    ['plan','short','replace'].includes(input.strategy),'VALLEY_INPUT');
  return clone(input);
}

function begin(p,design) {
  const g=opening(standard);
  g.world='oatrix-valley-v1';
  g.assets.dara_workbench={...g.assets.alice_workbench,owner:'dara'};
  delete g.assets.alice_workbench;
  const lab=ledger(g);
  lab.send('alice','publishRecipe',{recipe:design.recipe});
  const memory={active:{marsh:[],ridge:[]},water:{marsh:0,ridge:0},owns:{bob:false,dara:false},
    history:{bob:[],dara:[]},mills:Object.fromEntries(shops.map(id=>[id,{
      forge:id+'_forge',wear:p.life,closed:false,volume:0,margin:0
    }]))};
  if (p.partial) memory.collection={counts:{marsh:0,ridge:0},eligible:[]};
  return {lab,g,memory,seasons:[]};
}

function restore(p,resume,total) {
  const n=integer(resume.report.seasons.length,1,total-1);
  // A valid ledger alone cannot tell us whether an owner actually closed,
  // or how much water, capacity and customer experience remain. Recompute
  // those facts from independently chosen rules before using supplied state.
  demand(hash(runValley(p,n))===hash(resume),'VALLEY_PREFIX');
  const {bundle,target,report,memory}=clone(resume);
  const journal=Journal.restore(bundle,target.genesisHash,target.head);
  return {lab:ledger(bundle.genesis,journal),g:bundle.genesis,memory,seasons:report.seasons};
}

function invest(lab,memory,season,p,idle=false) {
  const {j,send}=lab, before=j.state, head=j.head;
  const decisions=shops.map(id=>{
    const mill=memory.mills[id], {wear,closed,volume,margin}=mill;
    const start=before.balances[id], {fixed,repair,rebuild,strategy}=p;
    const decision=idle && !closed ?
      {choice:'idle',cost:0,wearAfter:wear,forecast:null,options:[],reason:'No request arrived. No operating costs were committed.'} :
      closed || season===1 ?
      {choice:closed?'closed':'opening',cost:0,wearAfter:wear,forecast:null,options:[],
        reason:closed?'The owner has left the market.':'The first season is already funded.'} :
      decide({cash:start,wear,volume,margin,fixed,repair,rebuild,strategy});
    return {id,start,wearStart:wear,...decision,forge:mill.forge,made:0,sold:0,recovered:0};
  });
  // Both owners price their choices before either owner acts. The operating
  // service is paid to the maintenance contractor. Rebuilding also consumes
  // the old forge and two paid workbench ticks at the existing provider.
  for (const row of decisions) {
    const {id,cost,choice,wearAfter}=row, mill=memory.mills[id];
    demand(before.assets[mill.forge]?.owner===id,'VALLEY_TITLE');
    if (choice==='close' || choice==='closed') { mill.closed=true; continue; }
    if (choice==='opening' || choice==='idle') continue;
    const quote=p.fixed+(choice==='rebuild'?p.rebuild:choice==='repair'?p.repair:0);
    demand(cost===quote && row.start>=cost+6 && wearAfter===(choice==='rebuild'?18:
      choice==='repair'?Math.min(18,mill.wear+6):mill.wear),'VALLEY_AUTHORITY');
    const invoice=cost-(choice==='rebuild'?2:0);
    if (invoice) service(lab,id,'reviewer',invoice,'care_'+season+'_'+id,
      hash({id,season,head,choice,asset:mill.forge,invoice}),hash({wearAfter,choice}));
    if (choice==='rebuild') {
      const provider=id==='bob'?'host_a':'host_b';
      send(id,'dismantle',{asset:mill.forge});
      mill.forge=row.forge=id+'_forge_s'+season;
      send(id,'startJob',{id:mill.forge,machine:id+'_workbench',provider,
        termsHash:hash(before.executionProviders[provider]),recipe:recipeHash(before,'forge')});
    }
    mill.wear=wearAfter;
  }
  if (decisions.some(d=>d.choice==='rebuild')) send('founder','advance',{ticks:2});
  const after=j.state;
  for (const row of decisions) demand(after.balances[row.id]===row.start-row.cost &&
    after.assets[row.forge]?.owner===row.id && after.assets[row.forge].machineClass==='forge','VALLEY_CAPITAL');
  return decisions;
}

const sum=(rows,k)=>rows.reduce((n,x)=>n+x[k],0);
function trade(ctx,season,p,design) {
  const {lab,memory}=ctx, {j}=lab, start=j.state;
  let firms=p.wait && season>1?null:invest(lab,memory,season,p);
  const weather=season===2 && ['rain','dry'].includes(p.shock)?p.shock:'seasonal';
  const refusal=season===2 && p.shock==='refusal'?'repeat':'none';
  const config={...standard,weather,refusal,ceiling:p.ceiling,service:p.service};
  const buyers=towns.map(id=>({id,start:start.balances[id],orders:0,received:0,shortage:0}));
  const rounds=[];
  for (let period=1;period<=6;period++) {
    const round=period+6*(season-1);
    const now=season===2 && p.shock==='shower' && period===1 ? {...config,weather:'rain'} : config;
    if (firms===null) {
      const s=j.state;
      // Only posted demand at this very period is visible. No future orders,
      // rain, or collection results are inspected by the capital adviser.
      if (towns.some(id=>demandFor(id,period,memory.water[id],memory.active[id].length,s.balances[id],now).request))
        firms=invest(lab,memory,season,p);
    }
    const data=runRound(lab,memory,round,now,design,null,{
      period,mills:memory.mills,active:memory.active,buyback:p.buyback,returnPrice:p.returnPrice,
      eligible:memory.collection?.eligible??null
    });
    demand(firms!==null || data.contracts.length===0,'VALLEY_STANDBY');
    if (p.partial) for (const id of towns) for (const asset of memory.active[id]) {
      if (++memory.collection.counts[id]%2===0) memory.collection.eligible.push(asset);
    }
    for (const {body:{owner,plan}} of data.contracts) {
      const mill=memory.mills[owner], firm=firms.find(x=>x.id===owner);
      demand(!mill.closed && plan.forge===mill.forge && plan.make<=mill.wear,'VALLEY_WEAR');
      firm.made+=plan.make; firm.recovered+=plan.returns.length;
      mill.wear-=plan.make;
    }
    for (const f of firms??[]) f.sold+=data.shops.find(x=>x.id===f.id).sold;
    for (const d of data.districts) {
      const b=buyers.find(x=>x.id===d.id);
      b.received+=d.received; b.orders+=d.request; b.shortage+=d.shortage;
    }
    rounds.push({round,orders:sum(data.districts,'request'),sold:sum(data.shops,'sold'),
      shortage:sum(data.districts,'shortage')});
  }
  firms??=invest(lab,memory,season,p,true);
  const end=j.state;
  for (const b of buyers) { b.end=end.balances[b.id]; b.water=memory.water[b.id]; }
  for (const f of firms) {
    const mill=memory.mills[f.id];
    f.end=end.balances[f.id]; f.margin=f.end-f.start+f.cost;
    f.wearEnd=mill.wear;
    if (f.choice!=='idle') { mill.volume=f.made; mill.margin=f.margin; }
    demand(f.wearAfter-f.wearEnd===f.made && f.wearEnd>=0 &&
      Object.keys(end.identities[f.id].delegates).length===0,'VALLEY_CLOSE_BOOKS');
  }
  const recovered=sum(firms,'recovered'), ore=start.reserve.ore-end.reserve.ore,wood=start.reserve.wood-end.reserve.wood;
  demand(ore===wood*2 && wood+recovered===sum(firms,'made') &&
    sum(buyers,'received')===sum(firms,'sold'),'VALLEY_MATERIALS');
  return {season,weather:season===2 && p.shock==='shower'?'shower':weather,refusal,tick:end.tick,head:j.head,sequence:j.events.length,
    orders:sum(buyers,'orders'),sold:sum(firms,'sold'),shortage:sum(buyers,'shortage'),
    spent:sum(buyers,'start')-sum(buyers,'end'),recovered,ore,wood,shops:firms,towns:buyers,rounds};
}

export function runValley(input=baseline,count=4,resume=null) {
  integer(count,1,4);
  const params=validate(input), design=verifyDesign(issueDesign());
  const ctx=resume===null?begin(params,design):restore(params,resume,count);
  const {lab:{j},seasons,memory,g}=ctx;
  while (seasons.length<count) seasons.push(trade(ctx,seasons.length+1,params,design));
  const bundle=j.export(),target={v:1,genesisHash:j.genesisHash,sequence:bundle.events.length,head:j.head};
  const end=Journal.restore(bundle,target.genesisHash,target.head).state;
  demand(hash(end)===hash(j.state),'VALLEY_REPLAY');
  const net=Object.fromEntries(Object.keys(end.balances).map(id=>[id,end.balances[id]-g.balances[id]]));
  const decisions=seasons.flatMap(s=>s.shops);
  const summary={...Object.fromEntries(['sold','shortage','spent','recovered','ore','wood'].map(k=>[k,sum(seasons,k)])),
    open:shops.filter(id=>!memory.mills[id].closed).length,repairs:decisions.filter(d=>d.choice==='repair').length,
    rebuilds:decisions.filter(d=>d.choice==='rebuild').length,net};
  demand(Object.values(net).reduce((n,x)=>n+x,0)===0 && summary.spent===-net.marsh-net.ridge &&
    summary.sold-summary.recovered===Object.values(end.assets).filter(x=>x.kind==='pump' && towns.includes(x.owner)).length &&
    Object.values(end.services).every(v=>v.remaining===0),'VALLEY_ACCOUNTING');
  const report={params,summary,seasons,head:j.head,sequence:target.sequence};
  return {bundle,target,report,memory};
}
