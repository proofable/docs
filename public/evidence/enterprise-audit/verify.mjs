// SPDX-License-Identifier: Apache-2.0
//
// Verify the sample envelopes offline. Node 24 or newer, no dependencies, no
// account, no network.
//
//   node verify.mjs                 # checks ./sample
//   node verify.mjs <dir>           # checks a set produced by selftest.mjs --write
//
// Exit 0 means every check held. Exit 1 means at least one did not, and the
// failing line names the field.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import {
  akpKeyId,
  base58Decode,
  computeQHash,
  ed25519PublicKeyFromBase58,
  mlDsa65PublicKeyFromJwk,
  signingMessage
} from './caip380.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] ? process.argv[2] : join(HERE, 'sample');

const CLASSICAL = 'envelope-classical-ed25519.json';
const HYBRID = 'envelope-hybrid-ml-dsa-65.json';
const TAMPERED = 'envelope-tampered-ml-dsa-65.json';

const results = [];

function check(subject, label, condition, detail = '') {
  results.push({ subject, label, ok: Boolean(condition), detail });
  const suffix = detail && !condition ? ` (${detail})` : '';
  console.log(`${condition ? 'ok  ' : 'FAIL'}  ${subject.padEnd(28)} ${label}${suffix}`);
}

function load(name) {
  return JSON.parse(readFileSync(join(target, name), 'utf8'));
}

function didFor(walletAddress, chain) {
  const [namespace, reference] = chain.split(':');
  return `did:pkh:${namespace}:${reference}:${walletAddress}`;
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

function verifyClassical(envelope, subject) {
  const recomputed = computeQHash(envelope);
  check(subject, 'qHash recomputes from the canonical subset', recomputed === envelope.qHash,
    `expected ${envelope.qHash}, recomputed ${recomputed}`);
  check(subject, 'did matches the signer and chain', didFor(envelope.walletAddress, envelope.chain) === envelope.did,
    `did is ${envelope.did}`);
  check(subject, 'Ed25519 signature over the six-line message', verifyEd25519(envelope));
}

console.log(`checking ${target}\n`);

const classical = load(CLASSICAL);
const hybrid = load(HYBRID);
const tampered = load(TAMPERED);

verifyClassical(classical, 'classical Ed25519');

const hybridQHash = computeQHash(hybrid);
check('hybrid ML-DSA-65', 'qHash recomputes from the canonical subset', hybridQHash === hybrid.qHash,
  `expected ${hybrid.qHash}, recomputed ${hybridQHash}`);
check('hybrid ML-DSA-65', 'did matches the signer and chain', didFor(hybrid.walletAddress, hybrid.chain) === hybrid.did,
  `did is ${hybrid.did}`);
check('hybrid ML-DSA-65', 'Ed25519 signature still verifies', verifyEd25519(hybrid));

const entry = hybrid.pqSignatures[0];
check('hybrid ML-DSA-65', 'signature profile is ml-dsa-65', entry.profile === 'ml-dsa-65', `profile is ${entry.profile}`);
check('hybrid ML-DSA-65', 'COSE algorithm is -49', entry.alg === -49, `alg is ${entry.alg}`);
check('hybrid ML-DSA-65', 'key ID matches the AKP public key', entry.kid === akpKeyId(entry.publicKey));
check('hybrid ML-DSA-65', 'ML-DSA-65 signature over the six-line message', verifyMlDsa65(hybrid));

check('both envelopes', 'one qHash for one record across signature families', classical.qHash === hybrid.qHash,
  `${classical.qHash} vs ${hybrid.qHash}`);

// The tampered sample must be rejected on every layer. A pass here means the
// verifier is doing its job, so these checks are inverted on purpose.
const tamperedQHash = computeQHash(tampered);
check('tampered copy', 'qHash no longer matches', tamperedQHash !== tampered.qHash);
check('tampered copy', 'Ed25519 signature no longer verifies', !verifyEd25519(tampered));
check('tampered copy', 'ML-DSA-65 signature no longer verifies', !verifyMlDsa65(tampered));

const failed = results.filter((result) => !result.ok);
console.log(`\n${failed.length === 0 ? 'pass' : 'fail'}: ${results.length - failed.length} of ${results.length} checks`);
console.log(`record qHash: ${hybrid.qHash}`);
console.log(`ml-dsa-65 key id: ${entry.kid}`);
process.exit(failed.length === 0 ? 0 : 1);
