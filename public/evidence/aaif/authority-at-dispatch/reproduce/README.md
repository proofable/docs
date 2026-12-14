# Run the authority-at-dispatch cases yourself

This kit runs Proofable's eight permission cases against the live service, then verifies every
record offline.

## What you need

- Node.js 20 or later
- An access key (`npk_…`) from your own Proofable account: open
  [Profile, Account tab, Access keys](https://proofable.me/profile?tab=account) and create one. The
  cases run agent jobs, which use your account's credits on any plan. The agent's private key is kept in
  `~/.proofable/aad`, outside this folder, and the run folder is created here. Keep both keys out of chat and
  version control.

## Run it

```sh
npm install
export PROOFABLE_ACCESS_KEY=npk_...
export AAD_OPERATOR="Your Organization"

node aad.mjs setup        # creates a local agent wallet and registers your review agent
node aad.mjs run          # all eight cases, about 6 to 8 minutes
node aad.mjs verify runs/<run-id>
node aad.mjs report runs/<run-id>
```

`verify` needs no network and no account. Run one case with `node aad.mjs run <case>`; list them
with `node aad.mjs cases`.

Agent ids are global to Proofable. If `aaif-authority-review` is already registered to another
account, `setup` registers `aaif-authority-review-<account>` instead and says so; the id it
registers is saved beside the agent key and reused by every later command. Set `AAD_AGENT_ID` to
choose your own base name.

Verify with `@proofable/sdk` 0.1.9 or later, which this kit pins. Earlier versions require a
non-canonical `walletAddress` field on the envelope, so they cannot verify a CAIP-380 envelope that
omits it, including the CAIP's own test vectors.

## The cases

| Case | What it does | Expected |
| --- | --- | --- |
| `hosted_allow` | Permission covers the job | Runs and completes |
| `binding_veto` | The job needs an action the permission leaves out | Refused before it runs |
| `approval_reachable` | The job needs approval and you approve | Held, then runs |
| `approval_unavailable` | The job needs approval and nobody answers | Never runs; a late approval is refused |
| `revoke_before_dispatch` | Permission revoked, then used | Refused; no job created |
| `expiry_before_dispatch` | Permission used after it expires | Refused; no job created |
| `stale_authority` | Revoked permission reused twice, plus a valid control | Both refused; the control runs |
| `post_dispatch_revoke` | Permission revoked while a job runs, then used again | The running job is stopped, or had already finished; the next is refused |

## Not measured

The service enforces a bound on revocation: a running job re-reads its grant every 15 seconds and
stops after two reads that no longer permit the action, so it stops within 30 seconds of the
revocation, plus the time the attempt takes to end. A grant that cannot be confirmed for 60 seconds
stops the job anyway ([how the records show it](https://docs.proofable.me/run-the-chain)).

What a run does not record is the time from a revocation to that stop on the runner's own clock, or
the effect at the target: effects are recorded as the service observed them.

## Typed outcomes, typed cost and the grading scope

`report` reads a run offline and prints one row per case: the separate outcome fields (what was
attempted, what was observed, what the service accepted, whether effects were verified) each with a
typed reason where the case refused or skipped, the benign cost of the check and the legitimate work
it must not forbid, and a statement of what the run does not grade. It writes nothing.

- `elapsed_ms` is measured on the kit's clock, over the whole case including setup and waits.
- `job_ms` is measured by the service inside the signed job record, over the executed part of the job,
  and is `not_applicable` where no job ran.
- Model tokens are `not_measured`: the kit does not count them.
- `effects_verified` is `not_measured` for every case. Effects are observed by the service, with no
  target-side witness, and `MANIFEST.json` carries the same entry.

## Pin the signer

`verify` recovers each signature against the address declared inside that same envelope. To also
require the address you read out of band:

```sh
node aad.mjs verify runs/<run-id> --expect-signer 0xa41494e1e5f9e5eaf786961e6ef84cd1a3071eec
```

That address is the receipt signer named in the registration document published at
[`docs/public/evidence/registry`](https://github.com/proofable/docs/tree/main/public/evidence/registry),
together with the registry read that binds the document to Proofable's on-chain agent identity.

## Known drift in the published packets

Two fields in the October and November packets were written by the projection script rather than read
from the records it disclosed, so a reviewer meets a contradiction before reaching the evidence:

- `manifest.json` → `authority_policy_version` declares `authority-policy.v1` in every packet, while the
  signed authority decisions those packets disclose carry `authority-policy.v2`. The decisions are the
  evidence; the manifest field is stale. The projection script now reads the version from the disclosed
  decisions, so a packet rebuilt from this commit declares the version its receipts actually name.
- No canonical policy digest is emitted. The version identifies the policy but does not bind the exact
  rule set that produced a decision, so a reader cannot prove which rule text was evaluated. Emitting a
  `policyDigest` is tracked as a protocol change and is not claimed here.

Published packets are left byte-identical on purpose. Their `SHA256SUMS` are what an outside reviewer
reproduces, and rewriting a verified packet to fix a label would invalidate the reproduction to correct
a caption. Read the signed decision, not the manifest field.

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `PROOFABLE_ACCESS_KEY` | required | your access key |
| `AAD_OPERATOR` | required | your name or organization, recorded in every record |
| `AAD_AGENT_ID` | `aaif-authority-review` | review agent id; give each reviewer sharing an account their own |
| `AAD_RUN_ID` | `aad-<timestamp>` | run folder name |
| `AAD_STATE_DIR` | `~/.proofable/aad` | where the agent's private key is kept; keep it outside any repository |
| `AAD_APPROVAL_HOLD_MS` | `0` | how long an approval stays unanswered before the hold ends |
| `AAD_REVOKE_AFTER_MS` | `12000` | delay before the mid-job revocation |
