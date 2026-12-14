// SPDX-License-Identifier: Apache-2.0
//
// The CAIP-380 canonical subset, the SHAKE-256 anchor, and the six-line signing
// message, written against Node's standard library only. This file is a
// reproduction of the rule that `@proofable/sdk` implements, kept small enough
// for an auditor to read in one sitting. When the two disagree, the SDK is the
// owner of the rule and this file is wrong.

import crypto from 'node:crypto';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(bytes) {
  let zeroes = 0;
  while (zeroes < bytes.length && bytes[zeroes] === 0) zeroes += 1;
  let value = 0n;
  for (const byte of bytes) value = (value * 256n) + BigInt(byte);
  let out = '';
  while (value > 0n) {
    out = BASE58_ALPHABET[Number(value % 58n)] + out;
    value /= 58n;
  }
  return BASE58_ALPHABET[0].repeat(zeroes) + out;
}

export function base58Decode(text) {
  let zeroes = 0;
  while (zeroes < text.length && text[zeroes] === '1') zeroes += 1;
  let value = 0n;
  for (const character of text) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit === -1) throw new Error(`not base58: ${character}`);
    value = (value * 58n) + BigInt(digit);
  }
  let hex = value.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  return Buffer.concat([Buffer.alloc(zeroes), value === 0n ? Buffer.alloc(0) : Buffer.from(hex, 'hex')]);
}

function compareCodePoints(left, right) {
  const a = Array.from(left, (character) => character.codePointAt(0));
  const b = Array.from(right, (character) => character.codePointAt(0));
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

export function canonicalize(value, path = '$') {
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'string') return JSON.stringify(value.normalize('NFC'));
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`${path} must be a finite JSON number`);
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (type !== 'object') throw new TypeError(`${path} is not valid canonical JSON`);

  if (Array.isArray(value)) {
    const items = value.map((item, index) => canonicalize(item, `${path}[${index}]`));
    return `[${items.join(',')}]`;
  }

  const entries = Object.keys(value).map((key) => {
    if (value[key] === undefined) throw new TypeError(`${path}.${key} is undefined`);
    return { key: key.normalize('NFC'), value: value[key], sourceKey: key };
  });
  entries.sort((a, b) => compareCodePoints(a.key, b.key));
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.key)) throw new TypeError(`${path} has duplicate keys after NFC normalization`);
    seen.add(entry.key);
  }
  return `{${entries
    .map((entry) => `${JSON.stringify(entry.key)}:${canonicalize(entry.value, `${path}.${entry.sourceKey}`)}`)
    .join(',')}}`;
}

export function canonicalSubset(envelope) {
  const hasChain = typeof envelope.chain === 'string' && envelope.chain.trim().length > 0;
  const hasChainId = typeof envelope.chainId === 'number' && Number.isFinite(envelope.chainId) && envelope.chainId > 0;
  if (hasChain === hasChainId) {
    throw new Error('an envelope carries exactly one of chain or chainId');
  }
  return {
    did: envelope.did,
    verifierIds: envelope.verifierIds,
    data: envelope.data,
    signedTimestamp: envelope.signedTimestamp,
    ...(hasChain ? { chain: envelope.chain.trim() } : { chainId: envelope.chainId })
  };
}

export function computeQHash(envelope) {
  const canonical = canonicalize(canonicalSubset(envelope));
  const digest = crypto.createHash('shake256', { outputLength: 32 }).update(canonical, 'utf8').digest('hex');
  return `0x${digest}`;
}

export function addressFromDid(did) {
  if (typeof did !== 'string' || !did.startsWith('did:pkh:')) return null;
  return did.slice(did.lastIndexOf(':') + 1) || null;
}

export function signingMessage(envelope) {
  const walletAddress = envelope.walletAddress || addressFromDid(envelope.did);
  if (!walletAddress) throw new Error('the envelope needs walletAddress or a did:pkh identifier');

  let chainLine;
  if (typeof envelope.chain === 'string' && envelope.chain.length > 0) {
    const evm = envelope.chain.match(/^eip155:(\d+)$/);
    chainLine = evm ? Number(evm[1]) : envelope.chain;
  } else if (typeof envelope.chainId === 'number') {
    chainLine = envelope.chainId;
  } else {
    throw new Error('the envelope needs chain or chainId');
  }

  const namespace = typeof envelope.chain === 'string' && envelope.chain.includes(':')
    ? envelope.chain.split(':')[0]
    : 'eip155';
  const wallet = namespace === 'eip155' ? walletAddress.toLowerCase() : walletAddress;

  return [
    'Portable Proof Verification Request',
    `Wallet: ${wallet}`,
    `Chain: ${chainLine}`,
    `Verifiers: ${envelope.verifierIds.join(',')}`,
    `Data: ${canonicalize(envelope.data)}`,
    `Timestamp: ${envelope.signedTimestamp}`
  ].join('\n').normalize('NFC');
}

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function ed25519PublicKeyFromBase58(address) {
  const raw = base58Decode(address);
  if (raw.length !== 32) throw new Error('an Ed25519 address is 32 bytes');
  return crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki'
  });
}

export function akpKeyId(jwk) {
  const thumbprintInput = JSON.stringify({ alg: jwk.alg, kty: jwk.kty, pub: jwk.pub });
  return crypto.createHash('sha256').update(thumbprintInput, 'utf8').digest('base64url');
}

export function mlDsa65PublicKeyFromJwk(jwk) {
  if (jwk.kty !== 'AKP') throw new Error('the JWK key type must be AKP');
  if (jwk.alg !== 'ML-DSA-65') throw new Error('the JWK algorithm must be ML-DSA-65');
  const material = Buffer.from(jwk.pub, 'base64url');
  if (material.length !== 1952) throw new Error('an ML-DSA-65 public key is 1952 bytes');
  return crypto.createPublicKey({ key: { kty: jwk.kty, alg: jwk.alg, pub: jwk.pub }, format: 'jwk' });
}
