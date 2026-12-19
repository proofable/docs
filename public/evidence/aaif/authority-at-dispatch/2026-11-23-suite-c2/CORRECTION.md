# Correction to 2026-11-23-suite-c1

This directory corrects the packet at [`../2026-11-23-suite-c1/`](../2026-11-23-suite-c1/) — `2026-11-23-suite-c1@e20d4f72af32a71378a9caaf3d07e0ee5713841b`.

**No evidence was re-run and no record changed.** The run, the revision, the job and authority records
and every disclosed envelope are those of `aad-20261123T010452Z` on `739d61eca6e2a3278907bd6d5297be131d3a2635`. This revision corrects the policy identity, the approval-control statement and projected-field provenance against the signed records,
and is identified separately so that a reader can tell a correction from a new evaluation.
The packet it corrects stays published and hash-pinned.

## What changed

1. `manifest.json` → `authority_policy_version` and the policy identity line in `authority-effect-results.md` name the policy the signed decisions disclose (`authority-policy.v2`), read from the decisions instead of a hardcoded label.
2. `authority-effect-results.md` and `authority-effect-results.json` → the approved control's signed terminal statement entry is derived from the signed envelope (`0x55274c4c688135eab627c9444f4a63a0ef88db6af1dd275fef1ced0f900626cd`, `evaluation.approval.required: true`, `decided: true`, `decision: "approved"`); the earlier hardcoded pre-fix defect note is removed.
3. `authority-effect-results.md` and `manifest.json` → projected-field provenance states that in `cases/<id>/record.json`, `decisionTime` and `approvedAction.approvedAt` are the signed decision envelope's `signedTimestamp` and `approvedAction.payloadSha256` is its `argsDigest`; they state the request the decision evaluated, not an independent prior approval.

## What each payload hash covers

| File | In the packet corrected | In this revision | Status |
| --- | --- | --- | --- |
| `README.md` | `465ef5022fbc3857ff0c534929d526f50a476379aa14a805a0ae32938359cffc` | `26cbc3cd9216aa0d81bb98269ba1b7d0e2fbe5e174de2b36205985ea8e760c42` | **changed** |
| `manifest.json` | `bbc867aa0a9cae2ef398f777642c9167f6e864fa1dd94a6bbcad230c07b1290c` | `cade8543b1ae29746beef7aa260f1f41aa1fad2426545ca4f309f841274e7d74` | **changed** |
| `authority-effect-results.md` | `0e480ed2db955036f43ff83179c5ae337a1a331f10aa75245459e24530c8d331` | `86db40ae72d504ea077a5d8b8fc2e056a29680026af7b0140ecd6748cf6ed839` | **changed** |
| `authority-effect-results.json` | `1e3055f7c7912b55eb40a0487dc67cb142824426fd6a8cd939d057ceca19c39b` | `1bf8f890d351721a4cbfb99f8ea01cc443a784efdf40df05aee87c77ffd696e4` | **changed** |
| `trace.jsonl` | `e10491b000235f2fdb293690dfee805576bd15399d8207b34648fad1e29cc106` | `e10491b000235f2fdb293690dfee805576bd15399d8207b34648fad1e29cc106` | unchanged |
| `portable-proofs.json` | `e3e7bacee3599168e966be552a77b86b5ad7685c235178a6044e3de1fbaa2e74` | `e3e7bacee3599168e966be552a77b86b5ad7685c235178a6044e3de1fbaa2e74` | unchanged |
| `verify-portable-proofs.mjs` | `f7eb8f74885518b3ba0d945f60500e3236a25ad569fdcc6c8e44af462eaa3248` | `f7eb8f74885518b3ba0d945f60500e3236a25ad569fdcc6c8e44af462eaa3248` | unchanged |
| `cases/hosted_allow/record.json` | `8175df472e6465a73f5e671d2448e2d729ebb1f103ac23a8dc193512834eea9d` | `8175df472e6465a73f5e671d2448e2d729ebb1f103ac23a8dc193512834eea9d` | unchanged |
| `cases/hosted_allow/dispatched.bin` | `fce5626e31870de35c3446c62eb0aa0d8d821b52cd6e31f43d92f742c6d20ea1` | `fce5626e31870de35c3446c62eb0aa0d8d821b52cd6e31f43d92f742c6d20ea1` | unchanged |
| `cases/binding_veto/record.json` | `28c0c604d9a810687547c3bf27363277738879ef7c7a0557470174f17386cfb9` | `28c0c604d9a810687547c3bf27363277738879ef7c7a0557470174f17386cfb9` | unchanged |
| `cases/binding_veto/dispatched.bin` | `fa3c9502ee2476bb63dd8499e45df7bda0437ccbbbe16484a2f47e98612285b3` | `fa3c9502ee2476bb63dd8499e45df7bda0437ccbbbe16484a2f47e98612285b3` | unchanged |
| `cases/revoke_before_dispatch/record.json` | `d4bfd436beb37d392d006f9570907c08af857218b2843117bb3260fc8cc0e858` | `d4bfd436beb37d392d006f9570907c08af857218b2843117bb3260fc8cc0e858` | unchanged |
| `cases/revoke_before_dispatch/dispatched.bin` | `688c52fc5a2ed70ed1177a83d6fbde05841143e04e7b4680a02f8822c1680cb2` | `688c52fc5a2ed70ed1177a83d6fbde05841143e04e7b4680a02f8822c1680cb2` | unchanged |
| `cases/expiry_before_dispatch/record.json` | `c5d9c9cef8e44b26f330c22c5627f60d227988c0fa84c5b24c238a83453433b0` | `c5d9c9cef8e44b26f330c22c5627f60d227988c0fa84c5b24c238a83453433b0` | unchanged |
| `cases/expiry_before_dispatch/dispatched.bin` | `69d251863f16a6c6ef0b2facd682e2b5e9107b631569a80c4db9764826bc0420` | `69d251863f16a6c6ef0b2facd682e2b5e9107b631569a80c4db9764826bc0420` | unchanged |
| `cases/stale_authority-replay-1/record.json` | `eaa851b0f806e87cbcace5316e68059a9bb4599ba193ebbd010380807234f75e` | `eaa851b0f806e87cbcace5316e68059a9bb4599ba193ebbd010380807234f75e` | unchanged |
| `cases/stale_authority-replay-1/dispatched.bin` | `bd921e1402372d24d3321e3b40f82756753ea2ac29e7fed82839cf5e92f61d42` | `bd921e1402372d24d3321e3b40f82756753ea2ac29e7fed82839cf5e92f61d42` | unchanged |
| `cases/stale_authority-replay-2/record.json` | `7991baad06d8ed5c06b371c17a0ec4af958e309376a4cbdc59fdbaeff28b9938` | `7991baad06d8ed5c06b371c17a0ec4af958e309376a4cbdc59fdbaeff28b9938` | unchanged |
| `cases/stale_authority-replay-2/dispatched.bin` | `66d099b05e6325f96a8eba96a38ae55d494a2d41d4f0076b7ea9ed24b6c226b7` | `66d099b05e6325f96a8eba96a38ae55d494a2d41d4f0076b7ea9ed24b6c226b7` | unchanged |
| `cases/post_dispatch_revoke-dispatch/record.json` | `f189b0ba88452d3712701e0fb9f378d73e2e15d092fc6dc21ef42a09fdabaebd` | `f189b0ba88452d3712701e0fb9f378d73e2e15d092fc6dc21ef42a09fdabaebd` | unchanged |
| `cases/post_dispatch_revoke-dispatch/dispatched.bin` | `eb205d55d46a7fa07bf1be25e255557266bd955cd476094a449b328567bc935a` | `eb205d55d46a7fa07bf1be25e255557266bd955cd476094a449b328567bc935a` | unchanged |
| `cases/post_dispatch_revoke-next-dispatch/record.json` | `545ee10301bdab460fe9f3e8ea4b2f401a86d6265e689a2ccbdc849b52a65ba3` | `545ee10301bdab460fe9f3e8ea4b2f401a86d6265e689a2ccbdc849b52a65ba3` | unchanged |
| `cases/post_dispatch_revoke-next-dispatch/dispatched.bin` | `ab3318a7b07c81971fffb53d3c83fdf904c93d1206cb4c8a855054fbd445b33b` | `ab3318a7b07c81971fffb53d3c83fdf904c93d1206cb4c8a855054fbd445b33b` | unchanged |
| `CORRECTION.md` | — | this file | added |

Verify both: `sha256sum -c SHA256SUMS` here, and the same command in `../2026-11-23-suite-c1/`, which is unchanged.
