/**
 * Read-only examples for ADR-009. One trusted v2 lab journal stands in for
 * one universe. No login, order settlement or transfer is implemented here.
 * The caller supplies an already identified visitor and an open destination.
 */
import { hash } from '../src/canonical.mjs';

export function cloakRecipe() {
  return {
    v: 1, id: 'wool_cloak', revision: 1, label: 'Travelling cloak', duration: 1,
    machineClass: 'workbench', inputs: { ore: 1, wood: 1 },
    output: { type: 'asset', kind: 'cloak', content: hash('plain wool'), machineClass: null }
  };
}

// The receiving realm curates this mapping. A matching label alone is insufficient.
const catalogue = new Map([[hash(cloakRecipe()), { category: 'clothing', look: 'local_wool_cloak' }]]);
const realms = new Map([
  ['commons', { display: [], oreLimit: 0 }],
  ['storybook', { display: ['clothing'], oreLimit: 0 }],
  ['port', { display: [], oreLimit: 2 }]
]);

export function previewVisit(journal, realm, visitor, worn = []) {
  const policy = realms.get(realm);
  const { assets, jobs, identities } = journal.state;
  if (!policy || typeof visitor !== 'string' || !Object.hasOwn(identities, visitor)) return { admitted: false };
  const looks = new Set();
  for (const id of worn) {
    if (typeof id !== 'string' || !Object.hasOwn(assets, id) || assets[id].owner !== visitor) continue;
    const entry = catalogue.get(jobs[id]?.recipe);
    if (entry && policy.display.includes(entry.category)) looks.add(entry.look);
  }
  // Build a local rendering from scratch. Never pass through an object or its contents.
  return { admitted: true, avatar: 'local_traveller', appearance: [...looks] };
}

// Compare one ordered batch in one market period. The cap is shared by every
// seller in this batch. Nothing is reserved between calls or debited in the lab.
export function previewOreMarket(journal, realm, orders) {
  const { inventory } = journal.state;
  const limit = realms.get(realm)?.oreLimit ?? 0;
  let remaining = limit;
  const used = new Map();
  return orders.map(({ seller, amount }) => {
    if (!Number.isSafeInteger(amount) || amount <= 0) return 'invalid quantity';
    if (limit === 0) return 'category closed';
    const committed = used.get(seller) ?? 0;
    if (typeof seller !== 'string' || !Object.hasOwn(inventory, seller)) return 'unknown seller';
    if (amount > inventory[seller].ore - committed) return 'insufficient stock';
    if (amount > remaining) return 'market limit';
    used.set(seller, committed + amount);
    remaining -= amount;
    return 'fits';
  });
}
