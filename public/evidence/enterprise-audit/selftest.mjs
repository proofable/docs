// SPDX-License-Identifier: Apache-2.0
//
// Round trip on fresh keys: sign one decision record with Ed25519, add an
// ML-DSA-65 signature over the same bytes, and check that the SHAKE-256 qHash
// never moved. Nothing is written unless you pass --write <dir>.
//
//   node selftest.mjs
//   node selftest.mjs --write ./sample
//
// The samples committed beside this file were produced this way on 14 December
// 2026, with the keys discarded. Re-run it and you get an equivalent set that
// the same verify.mjs accepts.

import crypto from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  akpKeyId,
  base58Decode,
  base58Encode,
  computeQHash,
  ed25519PublicKeyFromBase58,
  mlDsa65PublicKeyFromJwk,
  signingMessage
} from './caip380.mjs';

const DECISION = {
  decision: 'allow',
  agent: 'did:pkh:eip155:8453:0x8f2f6d2b0a1b4f3c9d5e7a8b6c4d2e0f1a3b5c7d',
  action: 'tool_call',
  tool: 'stripe.create_refund',
  scope: 'refunds',
  spend: { amount: '25.00', asset: 'USDC', chain: 'eip155:8453' },
  policy: { gate: 'refunds-under-50', maxSpend: '50.00', expiresAt: 1797000600000 },
  reference: { type: 'other', id: 'enterprise-audit-sample' }
};

function envelopeFor(walletAddress, signature) {
  return {
    did: `did:pkh:solana:mainnet:${walletAddress}`,
    walletAddress,
    verifierIds: ['agent-delegation'],
    data: DECISION,
    signedTimestamp: 1797000000000,
    chain: 'solana:mainnet',
    signatureMethod: 'ed25519',
    signature,
    qHash: null
  };
}

function signEd25519(envelope, privateKey) {
  const message = signingMessage(envelope);
  return base58Encode(crypto.sign(null, Buffer.from(message, 'utf8'), privateKey));
}

function signMlDsa65(envelope, privateKey) {
  const exported = crypto.createPublicKey(privateKey).export({ format: 'jwk' });
  const akp = { kty: exported.kty, alg: exported.alg, pub: exported.pub };
  const message = signingMessage(envelope);
  const signature = crypto.sign(null, Buffer.from(message, 'utf8'), privateKey);
  return {
    profile: 'ml-dsa-65',
    alg: -49,
    kid: akpKeyId(akp),
    publicKey: akp,
    signature: Buffer.from(signature).toString('base64url')
  };
}

function verifyEd25519(envelope) {
  return crypto.verify(
    null,
    Buffer.from(signingMessage(envelope), 'utf8'),
    ed25519PublicKeyFromBase58(envelope.walletAddress),
    base58Decode(envelope.signature)
  );
}

function verifyMlDsa65(envelope) {
  const entry = envelope.pqSignatures[0];
  return crypto.verify(
    null,
    Buffer.from(signingMessage(envelope), 'utf8'),
    mlDsa65PublicKeyFromJwk(entry.publicKey),
    Buffer.from(entry.signature, 'base64url')
  );
}

export function buildSamples() {
  const ed25519 = crypto.generateKeyPairSync('ed25519');
  const address = base58Encode(Buffer.from(ed25519.publicKey.export({ format: 'jwk' }).x, 'base64url'));

  const classical = envelopeFor(address, null);
  classical.signature = signEd25519(classical, ed25519.privateKey);
  classical.qHash = computeQHash(classical);

  const pq = crypto.generateKeyPairSync('ml-dsa-65');
  const hybrid = { ...classical, pqSignatures: [signMlDsa65(classical, pq.privateKey)] };
  hybrid.qHash = computeQHash(hybrid);

  const tampered = JSON.parse(JSON.stringify(hybrid));
  tampered.data.spend.amount = '250.00';

  return { classical, hybrid, tampered };
}

const results = [];
function check(label, condition) {
  console.log(`${condition ? 'ok  ' : 'FAIL'}  ${label}`);
  results.push(Boolean(condition));
}

function main() {
  const { classical, hybrid, tampered } = buildSamples();

  check('the same record carries one qHash in both envelopes', classical.qHash === hybrid.qHash);
  check('signature fields sit outside the qHash input', computeQHash({ ...classical, signature: 'changed' }) === classical.qHash);
  check('the Ed25519 signature verifies over the six-line message', verifyEd25519(classical));
  check('the ML-DSA-65 signature verifies over the same message', verifyMlDsa65(hybrid));
  check('the ML-DSA-65 key ID matches the AKP public key', hybrid.pqSignatures[0].kid === akpKeyId(hybrid.pqSignatures[0].publicKey));
  check('a changed amount breaks the qHash', computeQHash(tampered) !== tampered.qHash);
  check('a changed amount breaks both signatures', !verifyEd25519(tampered) && !verifyMlDsa65(tampered));

  const writeIndex = process.argv.indexOf('--write');
  if (writeIndex !== -1) {
    const target = process.argv[writeIndex + 1];
    if (!target) throw new Error('--write needs a directory');
    mkdirSync(target, { recursive: true });
    const write = (name, value) => writeFileSync(join(target, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    write('envelope-classical-ed25519.json', classical);
    write('envelope-hybrid-ml-dsa-65.json', hybrid);
    write('envelope-tampered-ml-dsa-65.json', tampered);
    console.log(`\nwrote three envelopes to ${target}`);
  }

  const passed = results.every(Boolean);
  console.log(`\n${passed ? 'pass' : 'fail'}: ${results.filter(Boolean).length} of ${results.length} checks`);
  process.exit(passed ? 0 : 1);
}

main();
