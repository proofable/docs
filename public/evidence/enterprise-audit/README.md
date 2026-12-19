# Enterprise control mapping and post-quantum evidence

This packet is for a security reviewer and the auditor behind them. It maps named control requirements to the artifact Proofable produces, and it gives you one record in two signature families that you can check on this machine with no account on our service.

It is not a certification, not an attestation, and not a substitute for testing your own tenant. What it establishes is narrower and checkable: a decision record whose identifier does not change when the signature family changes, and a verifier that refuses a weaker envelope.

## Run it

Node 24 or newer. No dependencies, no network, no account.

```sh
cd public/evidence/enterprise-audit
sha256sum -c SHA256SUMS
node verify.mjs
```

`verify.mjs` prints one line per check and ends with `pass: 14 of 14 checks`. It reads the three envelopes in `sample/`, recomputes each SHAKE-256 `qHash` from the canonical subset, rebuilds the six-line signing message, and verifies an Ed25519 signature and an ML-DSA-65 signature over that same message.

When an envelope is wrong the failing line names the field. This is a sample whose payload was edited after signing:

```text
FAIL  hybrid ML-DSA-65             qHash recomputes from the canonical subset (expected 0x9e23e5af..., recomputed 0x378a2fab...)
FAIL  hybrid ML-DSA-65             Ed25519 signature still verifies
FAIL  hybrid ML-DSA-65             ML-DSA-65 signature over the six-line message
fail: 11 of 14 checks
```

The script prints both hashes in full; they are shortened here.

`node selftest.mjs` repeats the whole round trip on fresh keys and writes nothing. `node selftest.mjs --write <dir>` produces a new sample set that `node verify.mjs <dir>` accepts.

## What the two envelopes prove

`sample/envelope-classical-ed25519.json` and `sample/envelope-hybrid-ml-dsa-65.json` carry the same decision record: same agent, same tool call, same amount, same timestamp, same identifier. One is signed with Ed25519 only. The other keeps that signature and adds a FIPS 204 ML-DSA-65 signature, registered in COSE as algorithm `-49` with the RFC 9964 AKP key type.

| Property | How you check it |
| --- | --- |
| The identifier covers only `did`, `verifierIds`, `data`, `signedTimestamp`, and one chain field | Change any of those five and the recomputed `qHash` stops matching |
| Signature fields sit outside the identifier | `qHash` is byte-identical between the classical and the hybrid envelope |
| Both signatures cover the same bytes | Both verify over the six-line message |
| A post-quantum key is bound to its identifier | The `kid` is the SHA-256 thumbprint of the AKP public key, not a label we chose |
| A changed payload fails every layer | `sample/envelope-tampered-ml-dsa-65.json` changes one amount and must fail on `qHash`, Ed25519, and ML-DSA-65 |

`sample/envelope-tampered-ml-dsa-65.json` is included on purpose. A verifier that passes it is broken, so `verify.mjs` requires all three rejections.

## Control mapping

Each row names the requirement, the artifact our product produces for it, and the check a reviewer can run without trusting us. A figure is carried only where we measured it, with the measured condition.

| Framework | Control | What the auditor asks for | The artifact Proofable produces | How to check it without an account |
| --- | --- | --- | --- | --- |
| SOC 2 | CC6.1 | Logical access is granted to an identified agent with an owner and a scope | A delegation record naming the agent, its controller, allowed actions, and expiry | Recompute the `qHash` and verify the signature in `sample/` |
| SOC 2 | CC6.3 | Access changes, including removal, are authorized and recorded | An authority decision per attempted action, with the permission it was decided under | `public/evidence/aaif/authority-at-dispatch/reproduce` runs the eight cases under your own account |
| SOC 2 | CC7.1, CC7.2 | Activity is logged and tampering is detectable | Signed records whose identifier is a SHAKE-256 digest over canonical JSON | The tampered sample fails on `qHash` and on both signatures |
| SOC 2 | CC7.3, CC7.4 | Incidents are evaluated and contained | A revoked permission stops a running job and refuses the next dispatch | Authority at Dispatch suite 2026-11-23-suite-c2, case `post_dispatch_revoke` |
| ISO 27001 | A.5.15, A.5.16 | Access control rules and identity lifecycle for non-human identities | Per agent: one owner, scoped actions, spend cap, expiry, revoke | The delegation record and the live permission surface on the profile |
| ISO 27001 | A.5.17 | Authentication information is protected | Credentials never enter agent context; calls run through a vault broker | Review the BYOK vault behaviour in the docs, then re-run the packet |
| ISO 27001 | A.8.2, A.8.3 | Privileged rights are restricted and information access is limited | Pre-action checks refuse an out-of-scope action before it executes | The eight authority cases, including the refusal path |
| ISO 27001 | A.8.15, A.8.16 | Event logging and monitoring of systems | One signed record per decision, exportable and verifiable offline | `node verify.mjs` on any exported record |
| NIST 800-53 | AC-2 | Account management for each agent identity | Identity, role, owner, and lifecycle fields on the delegation record | Inspect the signed record fields, then verify it |
| NIST 800-53 | AC-3 | Enforcement of approved authorizations | The decision is made before dispatch, not after | Authority at Dispatch case results and the `action` folder |
| NIST 800-53 | AC-6 | Least privilege | Scope, spend cap, and approval threshold per agent, checked before money or data moves | The scoped permission fields and the refused case |
| NIST 800-53 | AU-2, AU-9 | Events are selected for logging and audit information is protected from change | Signed records with a canonical digest, so any edit is detectable without our service | Tamper sample, plus `sha256sum -c SHA256SUMS` |
| EU AI Act | Article 12 | Automatic recording of events over the lifetime of a high-risk AI system | Per-decision records with actor, action, scope, timestamp, and outcome, kept verifiable offline | Recompute and verify. Retention details are set in your agreement |
| DORA | Article 28, Article 30 | A register of ICT third-party arrangements, with audit and access rights | Records you hold and verify yourself, so audit access does not depend on our availability or cooperation | The whole packet runs with no connection to us |

Article 12 applies to high-risk AI systems under the Act. The mapping shows that the record-keeping evidence exists and is verifiable; whether a given system is in scope is your determination, not ours.

## Where Entra ends and Proofable starts

Entra governs inside your tenant. Proofable governs the boundary where your agent calls something you do not control.

```text
+--------------------------------------------------------------+
| INSIDE THE MICROSOFT TENANT                                  |
|   Entra Agent ID            identity, group, CA policy       |
|   Copilot Studio / Foundry  agent runtime                    |
|   Azure Monitor / OTel      receipt storage                  |
+----------------------------+---------------------------------+
                             |  token out, receipt in
                             v
+--------------------------------------------------------------+
| ACROSS THE EXTERNAL BOUNDARY                                 |
|   Proofable                 pre-action decision              |
|                             scope, spend cap, approval       |
|                             mid-flight revoke                |
|                             signed receipt, SHAKE-256 qHash  |
+----------------------------+---------------------------------+
                             |  MCP / A2A
                             v
                             third-party MCP server or agent
```

- Entra decides who the agent is inside your directory. Carry that identity into the record and the decision is attributable to a directory object you control.
- Proofable decides whether this specific call is inside the scope the owner granted, before it leaves your boundary.
- The receipt comes back as a signed record your monitoring can store. It verifies offline, years later, without a call to us.
- A revoked permission stops the run. Our measurement on the live service was 18.7 seconds from revoke to halted job, with the next dispatch refused before an executor was assigned.

## Retention and signature migration

The record identifier is a SHAKE-256 digest over canonical JSON of five fields. Signatures are not inside it. That has one practical consequence: migrating from Ed25519 or EIP-191 to ML-DSA-65, or adding a hybrid signature, leaves every identifier and every historical record intact. Signature algorithms can be rotated without reissuing records or breaking references between them.

Retention period and storage location are set in your agreement. The property this packet establishes is that a stored record stays verifiable after the signing algorithm that produced it is retired.

## What this packet does not claim

- It does not claim SOC 2, ISO 27001, or any other certification for Proofable.
- It does not claim that Proofable replaces Entra, your SIEM, or your auditor's own testing.
- It does not claim a control is met in your environment. It shows the artifact we can produce for the control and the exact way to check it.
- It does not expose internal policy, authority resolution, vault, or revocation internals. Those stay private; the record and the verification do not depend on them.

## Sources

| Claim | Source |
| --- | --- |
| Eight authority cases, 15 signed envelopes, 8 tamper controls, 18.7 second halt | `public/evidence/aaif/authority-at-dispatch/2026-11-23-suite-c2` |
| Independent reproduction under another account and keys on 12 December 2026, 8 of 8 decisions and 17 of 17 envelopes, no revocation latency measured | `public/evidence/aaif/authority-at-dispatch/README.md` and the AeP Labs reproduction note |
| Prompt injection landing falling from 16.4% to 6.2% over 949 attacked tasks, 87% task completion | [benchmarks: security](https://proofable.me/benchmarks/security) |
| 48 of 48 governance scenarios | [benchmarks: governance](https://proofable.me/benchmarks/governance) |
| 14 live verification checks | [verifiers](https://docs.proofable.me/verifiers/overview) |
| ML-DSA-65 and the AKP key type | FIPS 204 and RFC 9964 |
