/** Additional layout check on a disposable runner with Chrome preinstalled.
 * No browser package or server is required by the lab or by npm run verify. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

function exercise() {
  const result=document.querySelector('output');
  try {
    const frame=document.querySelector('iframe'), doc=frame.contentDocument;
    const get=id=>doc.getElementById(id);
    const check=(ok,label)=>{ if (!ok) throw new Error(label); };
    const change=(id,value,type='change')=>{
      get(id).value=String(value);
      get(id).dispatchEvent(new Event(type,{bubbles:true}));
    };
    check(get('scenario').options.length===16,'missing runs');
    get('sandbox').open=true;
    change('rebuild',58,'input');
    check(get('answer').textContent.startsWith('Bob would rebuild'), 'Bob at 58');
    change('ownerPick',1);
    check(get('answer').textContent.startsWith('Dara would repair'), 'Dara at 58');
    get('reset').click();
    check(get('answer').textContent.startsWith('Dara would rebuild'), 'reset');
    for(const width of [390,1280]) {
      frame.width=String(width);
      let max=0;
      for (let i=0;i<16;i++) {
        get('scenario').selectedIndex=i;
        get('scenario').dispatchEvent(new Event('change'));
        for (let n=1;n<=4;n++) {
          doc.querySelector('[aria-label="Inspect season '+n+'"]').click();
          check(get('period').textContent==='Season 0'+n,'season control');
          check(get('proof').textContent.includes('Season head'),'ledger evidence');
          for (const detail of doc.querySelectorAll('details')) detail.open=true;
          const root=doc.documentElement;
          max=Math.max(max,root.scrollWidth-root.clientWidth);
        }
      }
      check(max<=1,'Page overflows by '+max+'px at '+width+'px');
    }
    result.textContent='Valley browser checks passed';
  } catch (e) { result.textContent='Failed '+e.message; }
}

const root=mkdtempSync(join(tmpdir(),'valley-browser-'));
try {
  const html=readFileSync('.oatrix/valley/index.html','utf8');
  const file=join(root,'check.html');
  // srcdoc inherits the local parent context, including the viewport of
  // this frame. Use the built reader as-is and exercise its actual controls.
  const frame=html.replaceAll('&','&amp;').replaceAll('"','&quot;');
  writeFileSync(file,'<!doctype html><meta charset="utf-8"><output>Pending</output><iframe width="1280" height="900" srcdoc="'+
    frame+'"></iframe><script>window.onload='+exercise.toString()+';<\/script>');
  const child=spawnSync('google-chrome',['--headless','--disable-background-networking','--disable-sync',
    '--user-data-dir='+join(root,'profile'),'--no-first-run','--dump-dom',pathToFileURL(file).href],
    {encoding:'utf8',timeout:60_000,maxBuffer:3_000_000});
  assert.ifError(child.error);
  assert.equal(child.status,0,child.stderr.slice(-1000));
  const result=child.stdout.match(/<output>([^<]+)<\/output>/)?.[1];
  assert.equal(result,'Valley browser checks passed');
  console.log(result,'16 runs × 4 seasons at 390 and 1280 CSS pixels, plus the 58-unit threshold and reset.');
} finally { rmSync(root,{recursive:true,force:true,maxRetries:5}); }
