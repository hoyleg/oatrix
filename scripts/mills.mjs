import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { demand } from '../src/canonical.mjs';
import { issueDesign, verifyDesign } from '../experiments/quay-design.mjs';
import { parameters } from '../experiments/quay-policy.mjs';
import { runMarket, verifyMarket } from '../experiments/quay.mjs';
import { scenarios, townSuite, verifyTowns } from '../experiments/quay-cases.mjs';
import { readJSONFile } from './sweep-io.mjs';

export async function renderMills(report) {
  const template=await readFile(new URL('../web/quay.html',import.meta.url),'utf8');
  const marker='/*QUAY_DATA*/null';
  demand(template.split(marker).length===2,'MILLS_TEMPLATE');
  return template.replace(marker,()=>JSON.stringify(report).replaceAll('<','\\u003c'));
}

async function main([verb,path,...rest]) {
  demand(['build','verify'].includes(verb) && !rest.length,'Expected build or verify with one optional input.json');
  const entries=path ? [{id:'custom',title:'Your season',note:'Local inputs under the same market rules.',
    params:parameters(await readJSONFile(path,2048))}] : scenarios;
  const directory=path ? '.oatrix/mills-custom' : '.oatrix/mills';
  const file=name=>join(directory,name);
  if (verb==='build') {
    const report=townSuite(entries);
    const offer=issueDesign(), trace=runMarket(entries[0].params,offer);
    await mkdir(directory,{recursive:true});
    for (const [name,data] of Object.entries({offer,report,trace})) {
      await writeFile(file(name+'.json'),JSON.stringify(data)+'\n');
    }
    await writeFile(file('index.html'),await renderMills(report));
    console.table(report.cases.map(({id,summary:s})=>({id,requested:s.orders,sold:s.sold,shortage:s.shortage,
      adopters:s.adopters,bob:s.net.bob,dara:s.net.dara,bank:s.net.bank})));
    console.log(report.digest,file('index.html'));
    return;
  }
  const offer=await readJSONFile(file('offer.json'),4096);
  verifyDesign(offer);
  const report=await readJSONFile(file('report.json'),2_000_000);
  verifyTowns(report,entries);
  verifyMarket(entries[0].params,await readJSONFile(file('trace.json'),2_000_000),offer);
  demand(await readFile(file('index.html'),'utf8')===await renderMills(report),'MILLS_HTML');
  console.log('Reproduced offer, report, first trace and reader',report.digest);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) await main(process.argv.slice(2));
