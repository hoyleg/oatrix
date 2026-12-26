/** Offline generator and verifier. HTML is built from a fresh run only. */
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { readJSONFile } from './sweep-io.mjs';
import { suite, verifySuite, presets } from '../experiments/works-cases.mjs';
import { defaults, runTrial, validateInput, verifyTrial } from '../experiments/works.mjs';
import { demand } from '../src/canonical.mjs';

export async function renderWorks(report) {
  const template = await readFile(new URL('../web/works.html', import.meta.url), 'utf8');
  const marker = '/*WORKS_DATA*/null';
  demand(template.split(marker).length === 2, 'WORKS_TEMPLATE');
  return template.replace(marker, () => JSON.stringify(report).replaceAll('<', '\\u003c'));
}
async function main(args) {
  const [verb = 'build', source, custom] = args;
  const entry = async path => path ? [{ id: 'custom', title: 'Custom order',
    note: 'A local configuration with the same five workshop strategies.',
    input: validateInput(await readJSONFile(path, 2048)) }] : presets;
  const directory = '.oatrix/waterworks';
  const file = name => join(directory, name);
  if (verb === 'build' && args.length <= 2) {
    const report = suite(await entry(source));
    const trial = runTrial(defaults);
    await mkdir(directory, { recursive: true });
    await writeFile(file('report.json'), JSON.stringify(report) + '\n');
    await writeFile(file('waterworks.html'), await renderWorks(report));
    // Always the fixed rush order. The custom input applies only to the report.
    await writeFile(file('rush-trial.json'), JSON.stringify(trial) + '\n');
    console.table(report.cases.map(({ id, arms, effects, trial, screen }) => ({ id,
      ...Object.fromEntries(arms.map(x => [x.id, x.sold])), extraVsBest: effects.extraVsBest,
      feeTrialDelta: trial?.gainAfterFees ?? 'unfunded', screen: screen.skip ? 'skip' : 'try' })));
    console.log(report.digest, file('waterworks.html'));
    return;
  }
  if (verb === 'verify' && args.length <= 3) {
    const entries = await entry(custom);
    const report = await readJSONFile(source ?? file('report.json'), 2_000_000);
    verifySuite(report, entries);
    if (!source) verifyTrial(defaults, await readJSONFile(file('rush-trial.json'), 2_000_000));
    console.log('Reproduced against the chosen inputs:', report.digest);
    return;
  }
  throw new Error('Expected build [input.json] or verify [report.json] [input.json]');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv.slice(2));
