import test from 'node:test';
import assert from 'node:assert/strict';
import { Journal } from '../src/journal.mjs';
import { command, fixtureKey } from '../src/identity.mjs';
import { industrialGenesis, recipeHash } from '../src/industrial-genesis.mjs';
import { hash } from '../src/canonical.mjs';
import { cloakRecipe, previewVisit, previewOreMarket } from '../experiments/realm-entry.mjs';

function universe() {
  const seed = industrialGenesis(), journal = new Journal(seed);
  function act(p, action, args) {
    return journal.submit(command(journal.state, p, action, args, fixtureKey(p)));
  }
  function make(p, id, recipe, tool) {
    act(p, 'startJob', { id, recipe, machine: p + '_' + tool,
      provider: 'host_a', termsHash: hash(seed.executionProviders.host_a) });
    act('founder', 'advance', { ticks: 1 });
  }
  function mine(p, id, raw = 'ore') {
    make(p, id, recipeHash(seed, 'mine_' + raw), 'extractor');
  }
  function build(id, recipe) {
    mine('alice', id + '_ore');
    mine('alice', id + '_wood', 'wood');
    act('alice', 'publishRecipe', { recipe });
    make('alice', id, hash(recipe), 'workbench');
  }
  return { journal, act, mine, build };
}

const plain = { admitted: true, avatar: 'local_traveller', appearance: [] };

test('An open realm admits the avatar alone. A fantasy realm can allow a local cloak appearance.', () => {
  const { journal, build } = universe();
  const cloak = cloakRecipe();
  build('cloak', cloak);
  build('rifle', { ...cloak, id: 'plasma_rifle', label: 'Plasma rifle',
    output: { ...cloak.output, kind: 'rifle', content: hash('plasma rifle') } });
  build('imitation', { ...cloak, id: 'other_cloak' });
  const before = journal.export();
  const worn = ['rifle', 'cloak', 'cloak', 'imitation', 'unknown'];
  assert.deepEqual(previewVisit(journal, 'commons', 'alice', worn), plain);
  assert.deepEqual(previewVisit(journal, 'storybook', 'alice', worn),
    { ...plain, appearance: ['local_wool_cloak'] });
  assert.deepEqual(previewVisit(journal, 'storybook', 'alice', ['imitation', 'rifle']), plain);
  assert.deepEqual(previewVisit(journal, 'storybook', 'bob', worn), plain);
  assert.deepEqual(previewVisit(journal, 'missing', 'alice', worn), { admitted: false });
  assert.deepEqual(previewVisit(journal, 'storybook', 'unknown', worn), { admitted: false });
  assert.deepEqual(previewVisit(journal, 'storybook', ['alice'], worn), { admitted: false });
  assert.deepEqual(journal.export(), before);
});

test('A stale outfit cannot resurrect a dismantled cloak, including after replay.', () => {
  const { journal, build, act } = universe();
  build('cloak', cloakRecipe());
  act('alice', 'dismantle', { asset: 'cloak' });
  const restored = Journal.restore(journal.export(), journal.genesisHash, journal.head);
  for (const j of [journal, restored]) {
    assert.deepEqual(previewVisit(j, 'storybook', 'alice', ['cloak']), plain);
    assert.deepEqual(j.state.inventory.alice, cloakRecipe().inputs);
  }
});

test('Finite universe ore can still exceed a local market limit, even in split shipments.', () => {
  const { journal, mine } = universe();
  const reserve = journal.state.reserve.ore;
  mine('alice', 'a1'); mine('alice', 'a2'); mine('bob', 'b1');
  const before = journal.export();
  assert.equal(journal.state.reserve.ore, reserve - 3);
  const alice = { seller: 'alice', amount: 1 }, bob = { seller: 'bob', amount: 1 };
  assert.deepEqual(previewOreMarket(journal, 'storybook', [alice]), ['category closed']);
  assert.deepEqual(previewOreMarket(journal, 'port', [alice, alice, bob]), ['fits', 'fits', 'market limit']);
  assert.deepEqual(previewOreMarket(journal, 'port', [bob, bob, alice]), ['fits', 'insufficient stock', 'fits']);
  assert.deepEqual(previewOreMarket(journal, 'port', [
    { seller: 'alice', amount: -1 }, { seller: 'offline', amount: 1 },
    { seller: ['bob'], amount: 1 }, { seller: 'alice', amount: 2 }
  ]), ['invalid quantity', 'unknown seller', 'unknown seller', 'fits']);
  assert.deepEqual(journal.export(), before);
});
