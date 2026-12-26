/** Generate and validate the Valley Ledger. No wallet in the reader. */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { capitalPlanner } from '../experiments/valley-capital.mjs';
import { RuleError, demand, fields, integer } from '../src/canonical.mjs';
import { validate } from '../experiments/valley.mjs';
import { cases, valleySuite, verifyValleySuite } from '../experiments/valley-cases.mjs';
import { readJSONFile } from './sweep-io.mjs';

export function plannerExpression() {
  // Only checked-in functions are serialised here. Never interpret a report
  // or any user-supplied strings as source.
  const code='(()=>{'+[RuleError,demand,fields,integer,capitalPlanner].map(fn=>fn.toString()).join('\n')+
    '\nreturn capitalPlanner(demand,fields,integer);})()';
  demand(!/<\/script/i.test(code),'VALLEY_SCRIPT');
  return code;
}

export async function renderValley(data) {
  const html=await readFile(new URL('../web/valley.html',import.meta.url),'utf8');
  const marker='/*VALLEY_DATA*/null';
  demand(html.split(marker).length===2,'VALLEY_TEMPLATE');
  const planner='/*VALLEY_PLANNER*/null';
  demand(html.split(planner).length===2,'VALLEY_PLANNER');
  return html.replace(planner,plannerExpression).replace(marker,()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}

async function main([verb,path,...rest]) {
  demand(['build','verify'].includes(verb) && !rest.length,'VALLEY_USAGE');
  const inputs=path ? [{id:'custom',title:'Your valley',note:'Four seasons using the supplied terms.',
    params:validate(await readJSONFile(path,2048))}] : cases;
  const directory=path ? '.oatrix/valley-custom' : '.oatrix/valley';
  const file=name=>join(directory,name);
  if (verb==='build') {
    const data=valleySuite(inputs);
    await mkdir(directory,{recursive:true});
    await writeFile(file('report.json'),JSON.stringify(data)+'\n');
    await writeFile(file('index.html'),await renderValley(data));
    console.table(data.cases.map(({id,summary:s})=>({id,open:s.open,sold:s.sold,unmet:s.shortage,
      cost:s.spent,bob:s.net.bob,dara:s.net.dara,recovered:s.recovered,ore:s.ore})));
    console.log(data.digest,file('index.html'));
  } else {
    const data=await readJSONFile(file('report.json'),2_000_000);
    verifyValleySuite(data,inputs);
    demand(await renderValley(data)===await readFile(file('index.html'),'utf8'),'VALLEY_HTML');
    console.log('Reproduced the seasons, decisions, journal checkpoints and reader',data.digest);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) await main(process.argv.slice(2));
