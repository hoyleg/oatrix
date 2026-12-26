/** Transport-neutral one-round exchange. Fixture keys prove attribution in
 * the protocol only. The participants all have the same public test seeds. */
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { canonical, demand, digest, fields, hash } from '../src/canonical.mjs';
import { fixtureKey, publicKey, signPayload, verifyPayload } from '../src/identity.mjs';
import { issueDesign, verifyDesign } from '../experiments/quay-design.mjs';
import { shops } from '../experiments/quay-policy.mjs';
import { initialBid, runMarket } from '../experiments/quay.mjs';

const domain='OATRIX-MILLS-BID-1';
export function invite() {
  return {v:1,challenge:randomBytes(32).toString('hex'),offer:issueDesign()};
}
function validate(packet) {
  fields(packet,['v','challenge','offer']);
  demand(packet.v===1,'MILLS_VERSION');
  digest(packet.challenge);
  verifyDesign(packet.offer);
}
function proposal(packet,owner) {
  return {challenge:packet.challenge,...initialBid(owner,packet.offer)};
}
export function bid(packet,owner) {
  validate(packet);
  const body=proposal(packet,owner);
  return {body,signature:signPayload(domain,body,fixtureKey(owner))};
}

export function settle(packet, replies) {
  validate(packet);
  fields(replies,shops);
  const approvals={};
  for (const owner of shops) {
    fields(replies[owner],['body','signature']);
    const {body,signature}=replies[owner];
    demand(verifyPayload(domain,body,signature,publicKey(fixtureKey(owner))),'MILLS_SIGNATURE');
    demand(hash(body)===hash(proposal(packet,owner)),'MILLS_STALE_OR_CHANGED');
    approvals[owner]=body;
  }
  const {report}=runMarket(undefined,packet.offer,approvals);
  const awards=report.rounds[0].contracts.map(({body:{owner,plan,controller}})=>{
    demand(controller===packet.offer.body.digest && plan.fee===packet.offer.body.price,'MILLS_ADOPTION');
    return {owner,customer:plan.customer,units:plan.units,fee:plan.fee};
  });
  demand(awards.length===2,'MILLS_AWARDS');
  return {exchange:hash({packet,replies}),design:report.design,awards,entries:report.sequence,
    head:report.head,shortage:report.summary.shortage,sold:report.summary.sold};
}

function decode(value) {
  demand(typeof value==='string' && value.length<=8192 && /^[A-Za-z0-9_-]+$/.test(value),'MILLS_PACKET');
  const bytes=Buffer.from(value,'base64url');
  const data=JSON.parse(bytes.toString('utf8'));
  demand(Buffer.from(canonical(data)).toString('base64url')===value,'MILLS_ENCODING');
  return data;
}
function send(packet) {
  const value=Buffer.from(canonical(packet)).toString('base64url');
  demand(value.length<=8192,'MILLS_PACKET');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,'packet='+value+'\n');
  else console.log(value);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const job=process.argv[2];
  if (job==='issue') send(invite());
  else if (shops.includes(job)) send(bid(decode(process.env.OFFER),job));
  else if (job==='settle') console.log(canonical(settle(decode(process.env.OFFER),{
    bob:decode(process.env.BOB),dara:decode(process.env.DARA)})));
  else if (!job) {
    const packet=invite();
    console.log(JSON.stringify(settle(packet,{bob:bid(packet,'bob'),dara:bid(packet,'dara')}),null,2));
  } else throw new Error('Expected issue, bob, dara or settle');
}
