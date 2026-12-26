import { demand, hash } from '../src/canonical.mjs';
import { issueDesign, verifyDesign } from './quay-design.mjs';
import { standard, parameters } from './quay-policy.mjs';
import { runMarket } from './quay.mjs';

const cases = [
  ['towns','An ordinary season','Both workshops can adopt Alice’s design. Each starts with 24 and finances its own work.',{}],
  ['serial','Keep the old schedule','Same rainfall and opening balances. Only one job at a time is available. Later requests adjust to earlier deliveries.',{design:false}],
  ['bobonly','Only Bob has access','Dara has the same orders and machines, but cannot license the new design. Bob decides whether to buy it.',{access:'bob'}],
  ['daraonly','Only Dara has access','Now Dara alone can buy the design. Both workshops still compete for the same districts.',{access:'dara'}],
  ['rain','Full reservoirs','Abundant rain meets demand without any new machinery. Watch what the workshops do.',{weather:'rain'}],
  ['dry','A dry season','Six rounds without rainfall put the same equipment under pressure.',{weather:'dry'}],
  ['tight','Twelve units each','With only 12 each and no outside funding, the workshops have to cover every job before anyone collects.',{cash:12}],
  ['prepay','A customer deposit','Each workshop starts with 12. Districts can commit up to 8 before collection, credited against the bill.',{cash:12,funding:'deposit'}],
  ['bridge','A working capital advance','Each starts with 12. The bank can advance up to 8 and earns 1 on collection. It bears a loss if the customer refuses.',{cash:12,funding:'advance'}],
  ['lostdeposit','A lost deposit','Marsh refuses its first collection. The workshop keeps the reservation payment and can resell the pumps.',{cash:12,funding:'deposit',refusal:'first'}],
  ['badloan','An unpaid advance','Marsh refuses its first collection. Compare the bank and the workshops with the lost deposit case.',{cash:12,funding:'advance',refusal:'first'}],
  ['learn','Repeated refusals','Marsh refuses collection in rounds 1 to 3. Each workshop updates its own forecast from direct experience.',{refusal:'repeat'}],
  ['frozen','Ignore experience','Marsh makes the same refusals. Both workshops keep their initial 75% estimate.',{refusal:'repeat',learning:false}],
  ['thin','Learning at a price of 10','Marsh refuses in rounds 1 to 3. The lower price ceiling makes forecasts decisive.',{refusal:'repeat',ceiling:10}],
  ['thinfixed','Fixed forecast at 10','Same price ceiling and refusals. Both workshops keep their initial 75% estimate.',{refusal:'repeat',ceiling:10,learning:false}],
  ['risk','Strict loss limit','Each owner caps the possible cash loss at 12 per order. No permit can enlarge it.',{maxLoss:12}],
  ['cheap','Prices too low','The price ceiling is 7. Districts still need water but workshops can refuse the business.',{ceiling:7}]
];
// A bounded price comparison. Reuse the existing failing control at (7,0).
for (let ceiling=6;ceiling<=13;ceiling++) for (let service=0;service<=4;service++) {
  if (ceiling===7 && service===0) continue;
  cases.push(['tariff_'+ceiling+'_'+service,'Pump cap '+ceiling+' · water fee '+service,
    'The town offers up to '+ceiling+' per pump. '+(service ?
      'It also pays '+service+' per unit of current water need covered by the new delivery.' :
      'It makes no extra payment for water supplied.'),{ceiling,service}]);
}
// Follow-up checks on the two least costly complete seasonal offers, one
// with and one without payment for water. No retuning in the stress cases.
for (const [id,label,change] of [['drought','No rain',{weather:'dry'}],
  ['refused','One refusal',{refusal:'first'}],['credit','Cash 12 and credit',{cash:12,funding:'advance'}]]) {
  for (const [ceiling,service] of [[13,0],[11,1]]) {
    cases.push([id+service,label+' · '+(service?'water fee':'pump only'),
      label+'. The pump price is capped at '+ceiling+(service ?
        ', plus 1 per unit of immediate need met by the delivery.' : ' with no service payment.'),
      {ceiling,service,...change}]);
  }
}
export const scenarios = Object.freeze(cases.map(([id,title,note,overrides])=>Object.freeze({
  id,title,note,params:Object.freeze(parameters({...standard,...overrides}))
})));
export function townSuite(entries=scenarios) {
  const offer=issueDesign(), {digest,head}=verifyDesign(offer);
  const data={version:'mills-1',design:{digest,head},cases:entries.map(({id,title,note,params})=>{
    const {report}=runMarket(params,offer);
    return {id,title,note,...report};
  })};
  return {...data,digest:hash(data)};
}
export function verifyTowns(report,entries=scenarios) {
  demand(hash(townSuite(entries))===hash(report),'MILLS_REPORT');
  return true;
}
