# CardSchool IL — version tracker

Current behavior: [documentation index](README.md). This tracker is not a complete historical specification.

## Workflow
- Calendar version YYYY.MM.N is independent of GitHub PR numbers.
- Keep one pending implementation branch/PR. Accumulate related approved work; open numbered release PRs when requested.
- Do not merge/deploy during active tournaments without explicit owner approval. Mark a numbered release DEVELOPED with final implementation SHA, PR and actual verification; report blockers.
- Detailed past evidence belongs in Git history and merged PRs.

## Last numbered release: 2026.12.1 — DEVELOPED / MERGED
- [PR #100](https://github.com/ZakTreister/Pokemon-Israel/pull/100), merged 2026-12-08. Implementation `971f52854c2416ec74710306882febb9dad3184b`; merge `81b9f3577f33384c9f6bc95cec256baf3f859edd`.
- [PR CI](https://github.com/ZakTreister/Pokemon-Israel/actions/runs/48037773642) and [main CI](https://github.com/ZakTreister/Pokemon-Israel/actions/runs/48038067537): success.
- Public credited-round count and event-day check-in/transfer enforcement.

## Subsequent corrections
- [PR #101](https://github.com/ZakTreister/Pokemon-Israel/pull/101) merged: wheel labels and raffle placement. [Main CI passed](https://github.com/ZakTreister/Pokemon-Israel/actions/runs/48056166367).
- [PR #102](https://github.com/ZakTreister/Pokemon-Israel/pull/102) merged: list actions, removed nearest card, dedicated event creation, updated regression and AGENTS instructions. [CI after behavior changes passed](https://github.com/ZakTreister/Pokemon-Israel/actions/runs/48058744366). This run precedes the final instructions-only change. No browser/deployment verification inferred.
- Documentation consolidation is a separate docs-only correction, not a numbered product release.

## History
[Full previous tracker](https://github.com/ZakTreister/Pokemon-Israel/blob/7f183f637fc94683157746d5b23ece513559587d/docs/version.md) preserves past scopes, SHAs and verification. Old pending statuses do not reopen completed work.
