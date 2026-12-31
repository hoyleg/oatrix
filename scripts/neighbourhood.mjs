// One operator can try all roles. No remote users or real accounts.
import { createInterface } from 'node:readline';
import { RuleError } from '../src/canonical.mjs';
import { cloakTrial, homes, neighbourhoodAccounts } from '../experiments/neighbourhood.mjs';
import { openStreet } from '../experiments/street.mjs';

const tour = [
  'willow', 'lamp', 'mill', 'share', 'jump', 'tower', 'jump', 'magic', 'street',
  'balance', 'gift', 'gift', 'refill', 'offline', 'gift', 'mill', 'move',
  'lose', 'willow', 'online', 'gift', 'balance'
];
const help = [
  'Walk      willow, mill, tower, street, look, lamp, jump',
  'Cloak     share (toggle Willow permission), wear, mute, magic (toggle Tower power)',
  'Hosting   move (sleep and migrate this home), lose (stop North), offline, online',
  'Budget    balance, gift (Willow gives Alice 75), refill (seller pays Willow 50)',
  'Other     help, quit'
].join('\n');

const accounts = neighbourhoodAccounts();
const { approve, settle } = accounts;
settle(approve.bob('exchange', 150));
settle(approve.exchange('willow', 100));
const trial = cloakTrial(), cloak = trial.weaveAtWillow();
const street = openStreet({ towerGravity: 1 });
const rooms = new Map();
let here = 'street', shared = false, worn = true, muted = false, magic = false, lost = false;

async function enter(home, node) {
  rooms.set(home, { node, session: await street.wake(home, node) });
}

async function describe(action = 'look') {
  const view = trial.alice(here, worn ? cloak : null, { muted });
  const details = [here];
  if (here !== 'street') {
    const room = await rooms.get(here).session.play(action);
    details.push(room.node, room.furniture.join(', '), room.lit ? 'lamp on' : 'lamp off');
    if (action === 'jump') details.push('jump height ' + room.height);
  }
  details.push(view.appearance ?? 'local clothes');
  if (view.audio) details.push(view.audio);
  details.push(view.guardSeesYou ? 'guard sees Alice' : 'Alice slips past the guard');
  console.log(details.join(' · '));
}

async function step(command) {
  if (homes.includes(command) || command === 'street') here = command;
  else switch (command) {
    case 'look': break;
    case 'lamp': case 'jump':
      if (here === 'street') return console.log('Enter a house first.');
      return describe(command);
    case 'share':
      shared = !shared;
      for (const destination of ['street', 'mill', 'tower']) trial.allowFromWillow(destination, shared);
      console.log(shared ? 'Willow permits recognition elsewhere.' : 'Willow withdraws permission.');
      break;
    case 'wear': worn = !worn; break;
    case 'mute': muted = !muted; break;
    case 'magic':
      magic = !magic;
      trial.enableTowerMagic(magic);
      console.log(magic ? 'Tower enables invisibility.' : 'Tower disables invisibility.');
      break;
    case 'move': {
      if (here === 'street' || lost) return console.log('Moving requires a house and two live nodes.');
      const room = rooms.get(here);
      await room.session.play('sleep');
      await enter(here, room.node === 'north' ? 'south' : 'north');
      break;
    }
    case 'lose':
      if (lost) return console.log('North is already offline.');
      lost = true;
      await street.loseNode('north');
      for (const [home, room] of rooms) if (room.node === 'north') await enter(home, 'south');
      console.log('North stopped. Its houses reopened on South.');
      break;
    case 'online': case 'offline':
      accounts.setOnline(command === 'online');
      return console.log('Settlement is ' + command + '.');
    case 'gift': case 'refill': case 'balance': {
      try {
        if (command === 'gift') settle(approve.willow('alice', 75));
        if (command === 'refill') settle(approve.exchange('willow', 50));
      } catch (error) {
        if (!(error instanceof RuleError) || !['INSUFFICIENT_FUNDS', 'SETTLEMENT_OFFLINE'].includes(error.code)) throw error;
        console.log('No payment made · ' + error.code);
      }
      const { balances, supply } = accounts.replay();
      return console.log('Willow ' + balances.willow + ' · Alice ' + balances.alice +
        ' · seller ' + balances.exchange + ' · universe supply ' + supply);
    }
    default: return console.log(help);
  }
  await describe();
}

try {
  await enter('willow', 'north');
  await enter('mill', 'north');
  await enter('tower', 'south');
  console.log('Alice wove a cloak in Willow. She wears it, but Willow has yet to approve sharing.');
  console.log('Bob funded the seller with 150 test units. The seller sent 100 to Willow. No fiat changes hands.');
  if (process.argv.includes('--play')) {
    console.log(help);
    await describe();
    const input = createInterface({ input: process.stdin, output: process.stdout });
    try {
      if (process.stdin.isTTY && !input.closed) input.prompt();
      for await (const line of input) {
        const command = line.trim().toLowerCase();
        if (command === 'quit') break;
        await step(command);
        if (process.stdin.isTTY && !input.closed) input.prompt();
      }
    } finally { input.close(); }
  } else {
    for (const command of tour) {
      console.log('> ' + command);
      await step(command);
    }
  }
} finally { await street.close(); }
