import {hash,demand} from '../src/canonical.mjs';
import {baseline,validate,runValley} from './valley.mjs';

const choices=[
  ['control','Two seasons ahead','Owners weigh two seasons of likely earnings before committing cash. The pump price is capped at 13.',{}],
  ['short','One season ahead','Each owner chooses the largest forecast gain for the coming season alone.',{strategy:'short'}],
  ['replace','Replace on wear','Replace the forge when last season’s output exceeds remaining capacity, if affordable.',{strategy:'replace'}],
  ['return','Buy back spent pumps','A workshop can buy each spent pump from its customer for one unit and recover the materials.',{buyback:true}],
  ['cheap','Lower the cap to 11','The lower selling price leaves less money to maintain a forge.',{ceiling:11}],
  ['circular','Buy back at 11','The same lower price with the option to buy back and dismantle old pumps.',{ceiling:11,buyback:true}],
  ['half','Only half come back','At the cap of 11, each town offers every second spent pump for one unit. The rest stay with the town.',{ceiling:11,buyback:true,partial:true}],
  ['two','Pay two for a return','The pump cap stays at 11. A workshop pays two for each spent pump it buys back.',{ceiling:11,buyback:true,returnPrice:2}],
  ['three','Pay three for a return','At the cap of 11, a spent pump costs as much as extracting fresh materials. Ties favour recovery.',{ceiling:11,buyback:true,returnPrice:3}],
  ['toll','Pay for water','The cap is 11. The town adds one for each unit of immediate need the delivery covers.',{ceiling:11,service:1}],
  ['rain','A season without orders','Rain meets all water needs in season two. The usual rainfall returns in season three.',{shock:'rain'}],
  ['wait','Wait for an order','The same wet season. Owners wait for a posted request before committing cash. They remember their last trading season.',{shock:'rain',wait:true}],
  ['early','A rainy opening','In season two, heavy rain lasts just the opening round. Owners commit cash before demand becomes visible.',{shock:'shower'}],
  ['late','Reopen when needed','The same brief rain. Owners wait for the first request before deciding whether to invest.',{shock:'shower',wait:true}],
  ['refusal','Marsh stops collecting','Marsh refuses its first three rounds of deliveries in season two. Workshops keep any unsold stock.',{shock:'refusal'}],
  ['scarcity','Scarcity pricing','The pump price can rise to 24 as water runs short. Town wallets start at 600 and receive no automatic top-up.',{ceiling:24}]
];
export const cases=Object.freeze(choices.map(([id,title,note,changes])=>Object.freeze({
  id,title,note,params:Object.freeze(validate({...baseline,...changes}))
})));
export function valleySuite(entries=cases) {
  const data={version:'valley-1',cases:entries.map(({id,title,note,params})=>({
    id,title,note,...runValley(params).report
  }))};
  return {...data,digest:hash(data)};
}
export function verifyValleySuite(data,entries=cases) {
  demand(hash(valleySuite(entries))===hash(data),'VALLEY_REPORT');
  return true;
}
