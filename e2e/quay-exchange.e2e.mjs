import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('a fresh offer reaches two isolated bidders and the settler admits both signed plans', t=>{
  const root=mkdtempSync(join(tmpdir(),'mills-exchange-'));
  t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:5}));
  function job(name, input={}) {
    const GITHUB_OUTPUT=join(root,name);
    const env={...process.env,GITHUB_OUTPUT,OFFER:'',BOB:'',DARA:'',...input};
    const child=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/quay-exchange.mjs',import.meta.url)),name],{env,encoding:'utf8'});
    assert.equal(child.status,0,child.stderr);
    if (name==='settle') return JSON.parse(child.stdout);
    const output=readFileSync(GITHUB_OUTPUT,'utf8').trim();
    assert.match(output,/^packet=[A-Za-z0-9_-]+$/);
    return output.slice(7);
  }
  const OFFER=job('issue'),BOB=job('bob',{OFFER}),DARA=job('dara',{OFFER});
  assert.notEqual(BOB,DARA);
  const result=job('settle',{OFFER,BOB,DARA});
  assert.deepEqual(result.awards,[
    {owner:'bob',customer:'marsh',units:3,fee:2},
    {owner:'dara',customer:'ridge',units:3,fee:2}
  ]);
  assert.equal(result.head,'2992314e69fb1a0613ee7124611df34949cb99adade7f5e717a8c624aeaf25c0');
  assert.equal(result.sold,18);
  assert.equal(result.shortage,0);
});
