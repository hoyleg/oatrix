/** One planned transfer between two cooperating local writers. Write control is
 * external to the world rules. Host identity, the operator key and a retained
 * checkpoint are trusted configuration. A filesystem owner can bypass this. */
import { DatabaseSync } from 'node:sqlite';
import { createPrivateKey } from 'node:crypto';
import { closeSync, openSync, lstatSync } from 'node:fs';
import { canonical, demand, digest, fields, hash } from './canonical.mjs';
import { freshKey, publicKey, signPayload, validatePublicKey, verifyPayload } from './identity.mjs';
import { sameCheckpoint, validateCheckpoint } from './replication.mjs';
import { transition } from './world.mjs';

const READY = 'OATRIX-QUAY-READY-1', RETIRE = 'OATRIX-QUAY-RETIRE-1';
const RETIRED = 'OATRIX-QUAY-RETIRED-1', ACTIVATE = 'OATRIX-QUAY-ACTIVATE-1';

function validate(plan) {
  fields(plan, ['v', 'owner', 'source', 'destination', 'target']);
  demand(plan.v === 1 && new Set([plan.owner, plan.source, plan.destination]).size === 3, 'HANDOVER_PAIR');
  for (const key of [plan.owner, plan.source, plan.destination]) validatePublicKey(key);
  validateCheckpoint(plan.target);
}

// Operator functions run outside both hosts. The caller selects the plan and
// first continuation independently of the receipts supplied by either host.
export function retirementIntent(plan, ready, ownerKey) {
  validate(plan);
  demand(publicKey(ownerKey) === plan.owner, 'HANDOVER_OWNER');
  demand(verifyPayload(READY, plan, ready, plan.destination), 'HANDOVER_NOT_READY');
  return { plan, ready, consent: signPayload(RETIRE, plan, ownerKey) };
}

export function activationIntent(plan, receipt, first, ownerKey) {
  validate(plan);
  demand(publicKey(ownerKey) === plan.owner, 'HANDOVER_OWNER');
  demand(verifyPayload(RETIRED, plan, receipt, plan.source), 'HANDOVER_NO_RETIREMENT');
  const body = { plan, receipt, firstHash: hash(first) };
  return { ...body, approval: signPayload(ACTIVATE, body, ownerKey) };
}

function configure(db) {
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=2000; PRAGMA synchronous=EXTRA;');
  demand(db.prepare('PRAGMA journal_mode').get().journal_mode === 'delete' &&
    db.prepare('PRAGMA synchronous').get().synchronous === 3, 'HANDOVER_STORAGE');
}

/** Only in an operator-created, private, disposable lab directory. Explicit
 * bootstrap once per host. Never reinitialize a missing role on restart. */
export function initializeRole(file, journal, owner, role) {
  validatePublicKey(owner);
  demand(role === 'source' || role === 'waiting', 'HANDOVER_ROLE');
  closeSync(openSync(file, 'wx', 0o600));
  const db = new DatabaseSync(file, { allowExtension: false });
  try {
    configure(db);
    db.exec(`CREATE TABLE local_role (
      id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, identity BLOB NOT NULL,
      checkpoint TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('source','waiting','retired','active')),
      plan_hash TEXT, first_hash TEXT
    ) STRICT`);
    const key = freshKey().export({ type: 'pkcs8', format: 'der' });
    db.prepare('INSERT INTO local_role VALUES(1,?,?,?,?,NULL,NULL)').run(owner, key, canonical(journal.checkpoint()), role);
  } finally { db.close(); }
}

export class QuayHost {
  #db; #key; #owner; #journal; #target;
  get id() { return publicKey(this.#key); }
  constructor(file, journal, owner, target) {
    const stat = lstatSync(file);
    demand(stat.isFile() && stat.nlink === 1, 'HANDOVER_STORAGE');
    this.#db = new DatabaseSync(file, { allowExtension: false });
    try {
      configure(this.#db);
      const row = this.#db.prepare('SELECT * FROM local_role WHERE id=1').get();
      demand(row?.owner === owner, 'HANDOVER_OWNER');
      validateCheckpoint(target);
      demand(row.checkpoint === canonical(target), 'HANDOVER_TARGET');
      this.#journal = journal;
      this.#target = JSON.parse(row.checkpoint);
      this.#owner = owner;
      this.#key = createPrivateKey({ key: Buffer.from(row.identity), type: 'pkcs8', format: 'der' });
      this.#locked(() => {});
    } catch (e) { this.close(); throw e; }
  }

  // Every write takes this same local lock before checking permissions.
  // Never cache 'source' through a retirement by another process.
  #locked(fn) {
    const db = this.#db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db.prepare('SELECT role, plan_hash, first_hash FROM local_role WHERE id=1').get();
      const cp = this.#journal.checkpoint();
      demand(cp.genesisHash === this.#target.genesisHash && cp.sequence >= this.#target.sequence, 'HANDOVER_TARGET');
      if (row.role === 'active') digest(row.first_hash);
      if (cp.sequence === this.#target.sequence) {
        demand(sameCheckpoint(cp, this.#target), 'HANDOVER_TARGET');
      } else {
        demand(row.role === 'source' || row.role === 'active', 'HANDOVER_TARGET');
        const events = this.#journal.events, n = this.#target.sequence;
        demand((n === 0 ? cp.genesisHash : events[n - 1]?.hash) === this.#target.head, 'HANDOVER_TARGET');
        if (row.role === 'active') demand(hash(events[n].envelope) === row.first_hash, 'HANDOVER_FIRST');
      }
      const value = fn(row, cp);
      db.exec('COMMIT');
      return value;
    } catch (e) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw e;
    }
  }
  #check(plan, cp, endpoint) {
    validate(plan);
    demand(plan.owner === this.#owner, 'HANDOVER_OWNER');
    demand(plan[endpoint] === this.id, 'HANDOVER_HOST');
    demand(sameCheckpoint(plan.target, this.#target) && sameCheckpoint(cp, plan.target), 'HANDOVER_TARGET');
  }
  ready(plan) {
    return this.#locked(({ role }, cp) => {
      demand(role === 'waiting', 'HANDOVER_ROLE');
      this.#check(plan, cp, 'destination');
      return signPayload(READY, plan, this.#key);
    });
  }
  retire({ plan, ready, consent }) {
    this.#locked(({ role, plan_hash }, cp) => {
      this.#check(plan, cp, 'source');
      demand(verifyPayload(READY, plan, ready, plan.destination), 'HANDOVER_NOT_READY');
      demand(verifyPayload(RETIRE, plan, consent, this.#owner), 'HANDOVER_NO_CONSENT');
      // A lost reply can be reissued only for the exact committed destination.
      if (role === 'retired') return demand(plan_hash === hash(plan), 'HANDOVER_SEALED');
      demand(role === 'source', 'HANDOVER_ROLE');
      this.#db.prepare("UPDATE local_role SET role='retired',plan_hash=? WHERE id=1").run(hash(plan));
    });
    // No proof can escape before the local writer has durably stood down.
    return signPayload(RETIRED, plan, this.#key);
  }
  activate({ plan, receipt, firstHash, approval }, first) {
    this.#locked(({ role }, cp) => {
      demand(role === 'waiting', 'HANDOVER_USED');
      this.#check(plan, cp, 'destination');
      demand(verifyPayload(RETIRED, plan, receipt, plan.source), 'HANDOVER_NO_RETIREMENT');
      demand(verifyPayload(ACTIVATE, { plan, receipt, firstHash }, approval, this.#owner), 'HANDOVER_NO_APPROVAL');
      demand(first?.body?.v === 2 && hash(first) === firstHash, 'HANDOVER_FIRST');
      // Dry-run at the exact tip. If interrupted after activation, no different
      // command may use the same predecessor, including after a process restart.
      transition(this.#journal.state, first, cp.head);
      this.#db.prepare("UPDATE local_role SET role='active',plan_hash=?,first_hash=? WHERE id=1")
        .run(hash(plan), firstHash);
    });
  }
  submit(envelope) {
    return this.#locked(({ role, first_hash }, cp) => {
      demand(role === 'source' || role === 'active', 'HANDOVER_READ_ONLY');
      demand(envelope?.body?.v === 2, 'HANDOVER_PIN_REQUIRED');
      if (role === 'active' && cp.sequence === this.#target.sequence) {
        demand(hash(envelope) === first_hash, 'HANDOVER_FIRST');
      }
      return this.#journal.submit(envelope);
    });
  }
  close() { this.#db.close(); }
}
