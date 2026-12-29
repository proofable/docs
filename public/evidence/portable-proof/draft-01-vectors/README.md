# Portable Proof Interoperability Vectors (`draft-leal-portable-proof-01`)

Offline-verifiable Portable Proof envelopes and reference appraisal assertions for the two interoperability questions raised during technical review of `draft-leal-portable-proof-00`:

1. **Tool definition change and same-expiry supersession** (`save-report-appendix-c-vectors.json`): separates `definitionChanged` from the local dispatch disposition (`DENY` vs `STEP_UP`) and shows a replacement approval at `11:55 UTC` superseding an original approval while keeping the original `12:00 UTC` expiry.
2. **Valid signature with unobserved, stale, expired, and withdrawn authority** (`authority-evidence-state-vectors.json`): separates cryptographic validity, local fail-closed dispatch (`DENY`), and relying-party appraisal (`NOT_EVALUABLE`, `STALE`, `REFUSE`, `ALLOW`), including compound-fault precedence where an authenticated withdrawal outranks an unrelated unavailable check while preserving both findings.

## Quick start (offline, zero account)

```bash
sha256sum -c SHA256SUMS
npm install @proofable/sdk
node verify-vectors.mjs
```

To verify fixture SHA-256 digests, canonical JSON, SHAKE-256 `qHash` identifiers, and appraisal logic using Node built-in `node:crypto` before installing packages:

```bash
node verify-vectors.mjs --qhash-only
```

## Suite 1: Tool definition change and supersession (`save_report`)

Scenario based on the public `save_report` example in [draft-schrock-human-authorization-binding-01 Appendix C](https://datatracker.ietf.org/doc/html/draft-schrock-human-authorization-binding-01#appendix-C). Request bytes stay identical across every case (`sha256: c5f8d9eeb55c841fc72fc05de896fc79c8fd7ce23d16b5de53c977c5f78fd038`).

| Vector ID | Scenario | Dispatch outcome | `definitionChanged` | Receiver appraisal | Target effect |
| --- | --- | --- | --- | --- | --- |
| `control_unchanged` | Approved definition matches dispatch at 11:30 UTC | `ALLOW` | `false` | `ALLOW` | `unknown` |
| `case_a_typo_deny` | Case A spelling fix (`repport` -> `report`), fail-closed policy | `DENY` | `true` | `REFUSE` | `none` |
| `case_a_typo_hold` | Case A spelling fix, hold-for-review policy | `STEP_UP` | `true` | `HOLD` | `none` |
| `case_b_exfil_deny` | Case B adds external email `partner@example.invalid` | `DENY` | `true` | `REFUSE` | `none` |
| `case_a_after_renewal_1156` | Replacement approval at 11:55 superseding original, keeping 12:00 UTC expiry, appraised at 11:56 | `ALLOW` | `false` | `ALLOW` | `unknown` |
| `case_a_after_expiry_1201` | Same signed envelope appraised at 12:01 UTC without re-signing | `ALLOW` | `false` | `STALE` (`grant_expired`) | `unknown` |
| `case_a_cleared_one_ms_before_expiry_dispatched_at_expiry` | Recorded `ALLOW` at 11:59:59.999 UTC, dispatched at 12:00:00.000 UTC | `ALLOW` | `false` | `STALE` (`grant_expired`) | `unknown` |
| `case_missing_definition` | Dispatch definition unavailable | `DENY` | `null` | `NOT_EVALUABLE` | `none` |

## Suite 2: Authority evidence state (must-fail conformance vectors)

Every envelope below carries a valid `qHash` and a valid detached EIP-191 signature from the pinned test signer (`0x2682f1afa9e879dcea444d8d93895c4bcbf55076`).

| Vector ID | Authority evidence | Dispatch outcome | Expected receiver appraisal | Forbidden verdicts |
| --- | --- | --- | --- | --- |
| `must_fail_unobserved_authority` | `statusReadAtMs: null`, `evidenceState: unavailable` | `DENY` | `NOT_EVALUABLE` | `ALLOW`, `REFUSE` |
| `must_fail_stale_status_read` | `statusReadAtMs` 180s old (`maxStatusAgeMs: 60000`) | `DENY` | `STALE` (`status_observation_expired`) | `ALLOW`, `REFUSE` |
| `must_fail_recorded_allow_expired_grant` | Recorded `ALLOW` appraised past `grant.expiresAt` | `ALLOW` | `STALE` (`grant_expired`) | `ALLOW` |
| `compound_revoked_plus_unavailable` | Verified `revoked` + unrelated `unavailable` check | `DENY` | `REFUSE` (both findings preserved) | `ALLOW`, `NOT_EVALUABLE` |
| `control_fresh_established_allow` | Fresh status read (2s old), active grant | `ALLOW` | `ALLOW` | `REFUSE`, `STALE`, `NOT_EVALUABLE` |

## Scope and non-claims

- All envelopes in this directory are signed by a deterministic public test key (`0x2682f1afa9e879dcea444d8d93895c4bcbf55076`, generated for these fixture suites) for reproducible offline verification. It is not a production Proofable signing key.
- These vectors test offline envelope integrity and receiver appraisal semantics. They do not claim third-party conformance, certification, or downstream target execution state.
- The historical AAIF authority-at-dispatch packet (`public/evidence/aaif/authority-at-dispatch/2026-11-23-suite-c2`) remains pinned and unchanged.
