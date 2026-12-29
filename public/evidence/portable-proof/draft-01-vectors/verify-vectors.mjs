#!/usr/bin/env node
/**
 * Offline verifier for draft-leal-portable-proof-01 interoperability vectors.
 *
 * Verifies:
 * 1. Exact SHA-256 digests of the save_report request and tool definitions.
 * 2. Canonical JSON + SHAKE-256 qHash of every envelope (Node built-in crypto).
 * 3. Detached EIP-191 signatures against the pinned test signer (via @proofable/sdk).
 * 4. Independent receiver appraisal assertions across all 13 vectors:
 *    - Tool definition change (DENY vs STEP_UP policies reporting the same finding)
 *    - Same-expiry supersession (11:55 replacement preserving 12:00 expiry, stale at 12:01)
 *    - Must-fail unobserved authority (NOT_EVALUABLE, never ALLOW or REFUSE)
 *    - Must-fail stale status read (STALE / status_observation_expired)
 *    - Recorded ALLOW appraised past grant expiry (effective STALE / grant_expired)
 *    - Compound verified revocation + unrelated unavailable check (REFUSE preserving both)
 *
 * Usage:
 *   npm install @proofable/sdk
 *   node verify-vectors.mjs
 */

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const qHashOnly = process.argv.includes('--qhash-only');

const sha256 = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');

function canonicalize(value) {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite number in canonical JSON');
    return Object.is(value, -0) ? '0' : String(value);
  }
  if (t === 'string') return JSON.stringify(value.normalize('NFC'));
  if (Array.isArray(value)) return `[${value.map((v) => canonicalize(v)).join(',')}]`;
  if (t === 'object') {
    const entries = Object.keys(value).map((k) => [k.normalize('NFC'), value[k]]);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (let i = 1; i < entries.length; i += 1) {
      if (entries[i][0] === entries[i - 1][0]) throw new Error(`Duplicate NFC key: ${entries[i][0]}`);
    }
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(',')}}`;
  }
  throw new Error(`Unsupported value type in canonical JSON: ${t}`);
}

function computeLocalQHash(env) {
  const subset = {
    did: env.did,
    verifierIds: env.verifierIds,
    data: env.data,
    signedTimestamp: env.signedTimestamp
  };
  if (env.chain !== undefined && env.chainId !== undefined) throw new Error('Both chain and chainId set');
  if (env.chain !== undefined) subset.chain = env.chain;
  else if (env.chainId !== undefined) subset.chainId = env.chainId;
  else throw new Error('Neither chain nor chainId set');
  const hex = createHash('shake256', { outputLength: 32 })
    .update(Buffer.from(canonicalize(subset), 'utf8'))
    .digest('hex');
  return `0x${hex}`;
}

function parseContent(env) {
  const raw = env?.data?.content;
  if (typeof raw === 'string') return JSON.parse(raw);
  return env?.data || null;
}

function referenceAppraise(env, cryptoResult, options = {}) {
  const content = parseContent(env);
  const now = Number.isFinite(options.now) ? options.now : env.signedTimestamp;
  const requireToolDefinition = options.requireToolDefinition === true;
  const dispatchOutcome = typeof content?.outcome === 'string' ? content.outcome.toUpperCase() : null;
  const approvedDigest = typeof content?.definitionDigestAtApproval === 'string'
    ? content.definitionDigestAtApproval.toLowerCase()
    : null;
  const dispatchDigest = typeof content?.definitionDigestAtDispatch === 'string'
    ? content.definitionDigestAtDispatch.toLowerCase()
    : null;
  const declaredChanged = typeof content?.definitionChanged === 'boolean' ? content.definitionChanged : null;

  let definitionCheck;
  if (approvedDigest && dispatchDigest) {
    const changed = approvedDigest !== dispatchDigest;
    definitionCheck = {
      status: declaredChanged !== null && declaredChanged !== changed ? 'inconsistent' : (changed ? 'changed' : 'unchanged'),
      changed,
      approvedDigest,
      dispatchDigest
    };
  } else {
    definitionCheck = { status: 'unavailable', changed: null, approvedDigest, dispatchDigest };
  }

  const statusReadAtMs = Number.isInteger(content?.statusReadAtMs) && content.statusReadAtMs > 0 ? content.statusReadAtMs : null;
  const maxStatusAgeMs = Number.isInteger(content?.maxStatusAgeMs) && content.maxStatusAgeMs > 0 ? content.maxStatusAgeMs : null;
  const expiresAt = Number.isInteger(content?.grant?.expiresAt ?? content?.expiresAt) ? (content?.grant?.expiresAt ?? content?.expiresAt) : null;
  const supersedes = typeof content?.supersedes === 'string' ? content.supersedes.toLowerCase() : null;
  const recordedEvidence = typeof content?.evidenceState === 'string' ? content.evidenceState.toLowerCase() : null;
  const recordedLifecycle = typeof content?.lifecycleState === 'string' ? content.lifecycleState.toLowerCase() : 'unknown';
  const findings = Array.isArray(content?.evidenceChecks) ? content.evidenceChecks.map((x) => ({ ...x })) : [];

  const statusAgedOut = statusReadAtMs !== null && maxStatusAgeMs !== null && (now - statusReadAtMs) > maxStatusAgeMs;
  const grantExpired = expiresAt !== null && now >= expiresAt;
  const hasPositiveDenial =
    (recordedLifecycle === 'revoked' || recordedLifecycle === 'denied') ||
    findings.some((f) => f.state === 'established' && (f.result === 'revoked' || f.result === 'denied'));

  let effectiveLifecycleState = grantExpired && !hasPositiveDenial ? 'expired' : recordedLifecycle;
  let effectiveEvidenceState = recordedEvidence;
  let staleReason = null;

  if (effectiveEvidenceState === 'unavailable' || effectiveEvidenceState === 'insufficient') {
    // preserve gap
  } else if (statusAgedOut || effectiveEvidenceState === 'stale') {
    effectiveEvidenceState = 'stale';
    staleReason = 'status_observation_expired';
  } else if (statusReadAtMs === null || maxStatusAgeMs === null) {
    effectiveEvidenceState = hasPositiveDenial || definitionCheck.status === 'changed' ? 'established' : 'unavailable';
  } else {
    effectiveEvidenceState = effectiveEvidenceState || 'established';
  }

  if (effectiveLifecycleState === 'expired') {
    staleReason = 'grant_expired';
    if (effectiveEvidenceState === 'established') effectiveEvidenceState = 'stale';
  }

  let supersessionValid = true;
  if (supersedes && Array.isArray(options.supersessionRecords)) {
    const prior = options.supersessionRecords.find((r) => r.qHash.toLowerCase() === supersedes);
    if (!prior) supersessionValid = false;
    else {
      const priorExp = parseContent(prior)?.expiresAt ?? parseContent(prior)?.grant?.expiresAt ?? null;
      if (content?.renewalType === 'correction' && priorExp && expiresAt && expiresAt > priorExp) {
        supersessionValid = false;
      }
    }
  }

  let appraisalVerdict;
  if (!cryptoResult.valid || definitionCheck.status === 'inconsistent' || !supersessionValid) appraisalVerdict = 'INVALID';
  else if (hasPositiveDenial) appraisalVerdict = 'REFUSE';
  else if (definitionCheck.status === 'changed') appraisalVerdict = dispatchOutcome === 'STEP_UP' ? 'HOLD' : 'REFUSE';
  else if (effectiveEvidenceState === 'unavailable' || effectiveEvidenceState === 'insufficient' || (requireToolDefinition && definitionCheck.status === 'unavailable')) appraisalVerdict = 'NOT_EVALUABLE';
  else if (effectiveEvidenceState === 'stale' || effectiveLifecycleState === 'expired') appraisalVerdict = 'STALE';
  else if (dispatchOutcome === 'STEP_UP') appraisalVerdict = 'HOLD';
  else if (dispatchOutcome === 'ALLOW') appraisalVerdict = 'ALLOW';
  else appraisalVerdict = 'REFUSE';

  return {
    valid: cryptoResult.valid && definitionCheck.status !== 'inconsistent' && supersessionValid,
    dispatchOutcome,
    definitionCheck,
    effectiveEvidenceState,
    effectiveLifecycleState,
    staleReason,
    expiresAt,
    supersedes,
    findings,
    appraisalVerdict,
    targetEffect: content?.effect || 'unknown'
  };
}

let sdk = null;
if (!qHashOnly) {
  try {
    sdk = await import('@proofable/sdk');
  } catch {
    console.error('Missing @proofable/sdk. Install once with: npm install @proofable/sdk');
    console.error('(Or pass --qhash-only to verify SHA-256 fixture digests and SHAKE-256 qHashes without signature checks.)');
    process.exit(2);
  }
}

const toolPack = JSON.parse(readFileSync(path.join(__dirname, 'save-report-appendix-c-vectors.json'), 'utf8'));
const evidencePack = JSON.parse(readFileSync(path.join(__dirname, 'authority-evidence-state-vectors.json'), 'utf8'));

let failures = 0;
const fail = (msg) => {
  console.error(`FAIL  ${msg}`);
  failures += 1;
};

// 1. Verify raw Appendix C fixture SHA-256 digests
const f = toolPack.fixture;
for (const [label, item] of [
  ['request', f.request],
  ['approved_definition', f.approved_definition],
  ['case_A_definition', f.cases[0].definition_at_dispatch],
  ['case_B_definition', f.cases[1].definition_at_dispatch]
]) {
  const actual = sha256(item.utf8);
  if (actual !== item.sha256) fail(`fixture ${label} sha256 mismatch: ${actual} !== ${item.sha256}`);
  else console.log(`PASS  fixture:${label} sha256=${actual.slice(0, 12)}...`);
}

async function verifyAndAppraise(env, signerAddress, options) {
  const computedQHash = computeLocalQHash(env);
  if (computedQHash !== env.qHash) {
    return { valid: false, appraisalVerdict: 'INVALID', errors: [`qHash mismatch: ${computedQHash} !== ${env.qHash}`] };
  }
  if (qHashOnly) {
    return referenceAppraise(env, { valid: true }, options);
  }
  if (typeof sdk.appraiseAuthorityDecision === 'function') {
    return sdk.appraiseAuthorityDecision(env, {
      ...options,
      trustedSigners: [signerAddress]
    });
  }
  const envRes = await sdk.verifyPortableProofEnvelope(env, { now: options.now });
  const signerMatches = envRes.valid &&
    typeof envRes.signer === 'string' &&
    envRes.signer.toLowerCase() === signerAddress.toLowerCase();
  return referenceAppraise(env, { valid: signerMatches }, options);
}

// 2. Verify approval records in toolPack
const approvalRecords = [toolPack.approvals.originalApproval, toolPack.approvals.replacementApproval];
for (const [name, env] of Object.entries(toolPack.approvals)) {
  const computed = computeLocalQHash(env);
  if (computed !== env.qHash) {
    fail(`approval:${name} qHash mismatch`);
    continue;
  }
  if (!qHashOnly) {
    const res = await sdk.verifyPortableProofEnvelope(env, { now: env.signedTimestamp });
    if (!res.valid || res.signer?.toLowerCase() !== toolPack.testSigner.address.toLowerCase()) {
      fail(`approval:${name} signature check failed`);
      continue;
    }
  }
  console.log(`PASS  approval:${name} qHash=${env.qHash.slice(0, 14)}...`);
}

// Verify supersession link & preserved noon expiry between replacementApproval and originalApproval
const origContent = parseContent(toolPack.approvals.originalApproval);
const replContent = parseContent(toolPack.approvals.replacementApproval);
if (replContent.supersedes !== toolPack.approvals.originalApproval.qHash) {
  fail('replacementApproval does not reference originalApproval qHash in supersedes');
} else if (replContent.expiresAt !== origContent.expiresAt) {
  fail('replacementApproval altered original expiresAt');
} else {
  console.log(`PASS  supersession:same_expiry original=${origContent.expiresAt} replacement=${replContent.expiresAt}`);
}

// 3. Verify Suite 1 (Tool definition & supersession vectors)
for (const vec of toolPack.vectors) {
  const res = await verifyAndAppraise(vec.envelope, toolPack.testSigner.address, {
    now: vec.appraisalTimeMs,
    requireToolDefinition: Boolean(vec.requireToolDefinition),
    supersessionRecords: approvalRecords
  });
  const e = vec.expected;
  const checks = [
    [res.valid === e.valid, `valid=${res.valid} expected ${e.valid}`],
    [res.dispatchOutcome === e.dispatchOutcome, `dispatchOutcome=${res.dispatchOutcome} expected ${e.dispatchOutcome}`],
    [res.definitionCheck?.changed === e.definitionChanged, `definitionChanged=${res.definitionCheck?.changed} expected ${e.definitionChanged}`],
    [res.definitionCheck?.status === e.definitionStatus, `definitionStatus=${res.definitionCheck?.status} expected ${e.definitionStatus}`],
    [res.appraisalVerdict === e.appraisalVerdict, `appraisalVerdict=${res.appraisalVerdict} expected ${e.appraisalVerdict}`],
    [res.targetEffect === e.targetEffect, `targetEffect=${res.targetEffect} expected ${e.targetEffect}`]
  ];
  if (e.staleReason) checks.push([res.staleReason === e.staleReason, `staleReason=${res.staleReason} expected ${e.staleReason}`]);
  if (e.supersedes) checks.push([res.supersedes === e.supersedes, `supersedes=${res.supersedes} expected ${e.supersedes}`]);
  if (e.effectiveLifecycleState) checks.push([res.effectiveLifecycleState === e.effectiveLifecycleState, `effectiveLifecycleState=${res.effectiveLifecycleState} expected ${e.effectiveLifecycleState}`]);
  const bad = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  if (bad.length > 0) fail(`tool:${vec.id} -> ${bad.join('; ')}`);
  else console.log(`PASS  tool:${vec.id} dispatch=${res.dispatchOutcome} defChanged=${res.definitionCheck.changed} verdict=${res.appraisalVerdict} effect=${res.targetEffect}`);
}

// 4. Verify Suite 2 (Authority evidence-state must-fail vectors)
for (const vec of evidencePack.vectors) {
  const res = await verifyAndAppraise(vec.envelope, evidencePack.testSigner.address, {
    now: vec.appraisalTimeMs
  });
  const e = vec.expected;
  const checks = [
    [res.valid === e.valid, `valid=${res.valid} expected ${e.valid}`],
    [res.dispatchOutcome === e.dispatchOutcome, `dispatchOutcome=${res.dispatchOutcome} expected ${e.dispatchOutcome}`],
    [res.appraisalVerdict === e.appraisalVerdict, `appraisalVerdict=${res.appraisalVerdict} expected ${e.appraisalVerdict}`],
    [res.targetEffect === e.targetEffect, `targetEffect=${res.targetEffect} expected ${e.targetEffect}`]
  ];
  if (e.effectiveEvidenceState) checks.push([res.effectiveEvidenceState === e.effectiveEvidenceState, `effectiveEvidenceState=${res.effectiveEvidenceState} expected ${e.effectiveEvidenceState}`]);
  if (e.staleReason) checks.push([res.staleReason === e.staleReason, `staleReason=${res.staleReason} expected ${e.staleReason}`]);
  if (Array.isArray(e.forbiddenVerdicts)) {
    checks.push([!e.forbiddenVerdicts.includes(res.appraisalVerdict), `returned forbidden verdict ${res.appraisalVerdict}`]);
  }
  if (Array.isArray(e.requiredFindings)) {
    for (const req of e.requiredFindings) {
      const found = (res.findings || []).some((item) =>
        item.check === req.check && item.state === req.state && item.result === req.result
      );
      checks.push([found, `missing finding ${req.check}:${req.state}:${req.result}`]);
    }
  }
  const bad = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  if (bad.length > 0) fail(`evidence:${vec.id} -> ${bad.join('; ')}`);
  else console.log(`PASS  evidence:${vec.id} dispatch=${res.dispatchOutcome} evState=${res.effectiveEvidenceState} verdict=${res.appraisalVerdict}`);
}

if (failures > 0) {
  console.error(`\nFAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log(`\nALL 13 VECTORS AND 4 FIXTURE DIGESTS PASSED (${qHashOnly ? 'qHash + appraisal only' : 'full signature + qHash + appraisal'}).`);
