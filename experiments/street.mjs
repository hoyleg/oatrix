import { fork } from 'node:child_process';
import { demand, fields, integer, RuleError } from '../src/canonical.mjs';
import { homes } from './neighbourhood.mjs';

function startNode() {
  const child = fork(new URL('./house-node.mjs', import.meta.url), [], {
    execArgv: [], env: {}, stdio: ['ignore', 'ignore', 'inherit', 'ipc']
  });
  const pending = new Map();
  let next = 0, running = true;
  const closed = new Promise(resolve => child.once('close', resolve));
  function offline() {
    running = false;
    for (const reply of pending.values()) reply(null);
    pending.clear();
  }
  child.on('error', offline);
  child.on('close', offline);
  child.on('message', message => pending.get(message?.ticket)?.(message));
  return {
    get running() { return running; },
    stop() { offline(); child.kill(); return closed; },
    request(payload) {
      demand(running, 'NODE_OFFLINE');
      const ticket = ++next;
      return new Promise((resolve, reject) => {
        // An uncertain write retires the node. Recover only confirmed room data.
        const timeout = setTimeout(() => { offline(); child.kill(); }, 5000);
        pending.set(ticket, reply => {
          clearTimeout(timeout);
          pending.delete(ticket);
          if (!reply) reject(new RuleError('NODE_OFFLINE'));
          else resolve(reply);
        });
        child.send({ ticket, ...payload }, error => { if (error) offline(); });
      });
    }
  };
}

// The fixture owner keeps the last acknowledged lamp setting off the node.
// Only one operation per home may be in flight. Session identity fences old handles.
export function openStreet({ towerGravity = 3 } = {}) {
  integer(towerGravity, 1, 6);
  const houses = new Map(homes.map(home => [home, {
    gravity: home === 'tower' ? towerGravity : 3, lit: false, active: null, busy: false
  }]));
  const nodes = new Map([['north', startNode()], ['south', startNode()]]);
  function nodeFor(name) {
    const node = nodes.get(name);
    demand(node, 'UNKNOWN_NODE');
    return node;
  }

  async function wake(home, name) {
    const house = houses.get(home), node = nodeFor(name);
    demand(house, 'UNKNOWN_HOME');
    demand(!house.busy && !house.active?.running(), 'OCCUPIED');
    demand(node.running, 'NODE_OFFLINE');

    async function run(action) {
      demand(house.active === session && node.running, 'STALE_SESSION');
      demand(!house.busy, 'BUSY');
      house.busy = true;
      try {
        const snapshot = action === 'wake' ? { gravity: house.gravity, lit: house.lit } : undefined;
        const reply = await node.request({ home, action, snapshot });
        demand(house.active === session && node.running, 'STALE_SESSION');
        fields(reply, ['ticket', 'lit', 'height']);
        integer(reply.height, 0, 21);
        demand(reply.lit === (action === 'lamp' ? !house.lit : house.lit), 'BAD_LAMP');
        house.lit = reply.lit;
        if (action === 'sleep') house.active = null;
        return { home, node: name, furniture: ['chair', 'table', 'lamp'], lit: house.lit, height: reply.height };
      } catch (error) {
        house.active = null;
        throw error;
      } finally {
        house.busy = false;
      }
    }
    const session = Object.freeze({
      running: () => node.running,
      play(action) {
        demand(['look', 'lamp', 'jump', 'sleep'].includes(action), 'LOCAL_ACTION_ONLY');
        return run(action);
      }
    });
    house.active = session;
    await run('wake');
    return session;
  }
  return {
    wake,
    loseNode(name) { return nodeFor(name).stop(); },
    close() { return Promise.all([...nodes.values()].map(node => node.stop())); }
  };
}
