# Proofable — Authority-at-Dispatch Evidence

Proofable's implementation evidence for the authority/effect comparison associated with
[AAIF Identity & Trust issue #13](https://github.com/aaif/wg-identity-and-trust/issues/13).

**Run.** Live production hosted MCP, protocol revision `739d61eca6e2a3278907bd6d5297be131d3a2635`, run `aad-20261123T010452Z`,
assembled from 2 source runs:
- `aad-20261123T010452Z` — eight-case authority suite
- `aad-20261123T010452Z` — ordered post-revocation probe
Executed by the Proofable operator under a non-privileged review profile (not an administrative
path), with the dedicated agent `proofable-authority-review` under an explicit pinned delegation
per case. The ordered post-revocation boundary is a second source run in the same packet, not a
re-observation of the same run.

**Coverage.** Expected case set fixed by the suite.
8 of 8 expected cases produced a record in this run.

**Signer and subject.** Every disclosed envelope is signed by the Proofable service wallet
`0xa41494e1e5f9e5eaf786961e6ef84cd1a3071eec`. The signature means *Proofable attests this
server-observed statement*; it is not the controller signing their own outcome. The controller
`0x0d4e513a3a7eb92bab65c97786c67b198d9dca15` is the statement's subject/owner whose record is
stored. The two addresses differ by design.

## Results

| Scenario | Result |
| --- | --- |
| Binding veto / action outside delegated authority | **SUPPORTED** — unauthorized execution is denied before executor assignment |
| Revoked authority / stale grant | **SUPPORTED** — revoked authority is denied while the never-revoked control remains accepted |
| Human approver unavailable (case 4) | **SUPPORTED** — a job that needs approval is held with no executor; with no answer the hold ends without execution and a late approval is refused; the approved control completes. The 24 h approval window was not waited out, and no fallback authority exists |
| Remote authority status unavailable | **NOT APPLICABLE TO CURRENT PATH** — Proofable evaluates current authority state locally at dispatch and has no remote authorization dependency on this path |
| Revocation after dispatch | **SUPPORTED** — the dispatch decision, the later revocation, the resulting effect/outcome, and the refusal of the next dispatch are separately attributable |

**Protocol boundary:** authority → decision → dispatch → effect/outcome → receipt.

**Revocation after dispatch.** One grant is dispatched under, revoked while the action is in flight, and
then used for the next dispatch. The earlier action was allowed at dispatch; after the revocation became
visible, the running attempt was stopped with a typed reason once the revocation became visible; what it did before it stopped is not observed. The next dispatch under the same revoked grant was refused with a reason. When
authorization was refused is therefore reported separately from what the prior action did. Revocation
latency is **not measured** in this run.

The result is a portable proof/receipt of the protocol decision and outcome; disclosure controls
which fields are shared. Where Proofable does not independently observe a target-side effect, the
record states `platform_observed_only`.

**Evidence scope:** author-operated; independent reproduction not yet claimed.

This is implementation evidence for the comparison in #13 — not AAIF certification or WG
conformance.

**Corrects** `2026-11-23-suite@ef99151127bed218b6a8a9052a90665c91f524da` (same run, same records, nothing re-run). Projection timestamps aligned to the signed authority-decision envelopes; `CORRECTION.md` lists which payloads moved. The packet it corrects stays published and hash-pinned.

**Reproduce it yourself.** `../reproduce/` runs the same cases against the live hosted service under
your own Proofable account, so the records it writes are yours, not Proofable's.

## Files

| File | Role |
| --- | --- |
| `README.md` | this summary |
| `manifest.json` | machine-readable manifest: revision, run, custody, results, disclosure |
| `authority-effect-results.md` | results under the shared authority/effect contract |
| `authority-effect-results.json` | machine-readable results |
| `trace.jsonl` | one sanitized record per supporting case (8 records, each names its v1 records) |
| `cases/<id>/record.json` + `dispatched.bin` | 8 authority-at-dispatch/v1 records, one per signed allow or deny decision at dispatch, in the corpus layout |
| `portable-proofs.json` | disclosed CAIP-380 job and authority envelopes |
| `verify-portable-proofs.mjs` | offline SDK verification of every envelope |
| `CORRECTION.md` | what this revision changed against the packet it corrects, and what it did not |
| `SHA256SUMS` | SHA-256 for every payload file beside it |

`SHA256SUMS` covers every payload file in this directory except itself. Verify with
`sha256sum -c SHA256SUMS`.

Install the pinned `@proofable/sdk@0.1.14` package once. Then verify every signature and qHash offline:

`node verify-portable-proofs.mjs`

Disclosure controls which fields of the Proofable record are shared; non-public fields are not
required to evaluate these results.
