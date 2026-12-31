// Disposable lab. The parent arranges the roles, the node running a house gets none of them.
import { demand } from '../src/canonical.mjs';
import { freshKey, publicKey } from '../src/identity.mjs';
import { industrialGenesis } from '../src/industrial-genesis.mjs';
import { Journal } from '../src/journal.mjs';
import { PortableSigner } from '../src/local-signer.mjs';

export const homes = Object.freeze(['willow', 'mill', 'tower']);

// The seller authorises replenishment. The world separately authorises each gift.
// No receipt, prize claim or room state is input to the journal.
export function neighbourhoodAccounts() {
  const seed = industrialGenesis();
  seed.world = 'oatrix-neighbourhood-lab';
  const approve = {};
  for (const id of [...Object.keys(seed.identities), ...homes, 'exchange']) {
    // Fresh per run so a process with the public lab fixtures cannot sign for a visitor.
    const privateKey = freshKey();
    seed.identities[id] = { publicKey: publicKey(privateKey), epoch: 1, delegates: {}, nextDelegateEpoch: 1 };
    seed.balances[id] ??= 0;
    seed.inventory[id] ??= { ore: 0, wood: 0 };
    const signer = new PortableSigner({ principal: id, privateKey, world: seed.world,
      audiences: ['http://127.0.0.1:8787'] });
    approve[id] = (to, amount) => signer.signIntent({ state: journal.state, head: journal.head }, {
      action: 'transfer', args: { to, amount }, expectedHead: journal.head, expiresIn: 20
    });
  }
  const journal = new Journal(seed);
  let online = true;
  return {
    approve,
    get state() { return journal.state; },
    setOnline(value) { online = value === true; },
    settle(envelope) {
      demand(online, 'SETTLEMENT_OFFLINE');
      return journal.submit(envelope);
    },
    replay() { return Journal.restore(journal.export(), journal.genesisHash, journal.head).state; }
  };
}

// Only this exact Willow creation can be recognised. The reference is public.
// The owner, approved destinations and local rules live outside node snapshots.
const cloak = 'willow/loom/cloak/1';
const destinations = new Map([
  ['street', {}],
  ['willow', { look: 'midnight velvet', power: true }],
  ['mill', { look: 'opaque wool', sound: 'soft chime' }],
  ['tower', { look: 'silver mantle', power: true }]
]);

export function cloakTrial() {
  const exports = new Set();
  let owner;
  let towerMagic = false;
  // Each resident gets their own bound view. The input is a reference, never an
  // imported object, a host-provided power, or a caller's assertion of ownership.
  function resident(id) {
    return function visit(destination, worn, { muted = false } = {}) {
      const rules = destinations.get(destination);
      demand(rules, 'UNKNOWN_DESTINATION');
      const present = owner === id && worn === cloak &&
        (destination === 'willow' || exports.has(destination));
      const hidden = present && rules.power === true && (destination === 'willow' || towerMagic);
      return {
        avatar: 'local_traveller',
        appearance: present && rules.look ? rules.look : null,
        audio: present && !muted && rules.sound ? rules.sound : null,
        guardSeesYou: !hidden
      };
    };
  }
  return {
    alice: resident('alice'), bob: resident('bob'),
    weaveAtWillow() {
      demand(!owner, 'ALREADY_WOVEN');
      owner = 'alice';
      return cloak;
    },
    allowFromWillow(destination, allowed) {
      demand(owner && destinations.has(destination) && destination !== 'willow', 'BAD_EXPORT');
      if (allowed === true) exports.add(destination);
      else exports.delete(destination);
    },
    enableTowerMagic(enabled) { towerMagic = enabled === true; }
  };
}
