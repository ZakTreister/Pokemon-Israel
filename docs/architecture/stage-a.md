# Architecture and tournament-engine invariants

Legacy filename retained for links. [Original history](https://github.com/ZakTreister/Pokemon-Israel/blob/7f183f637fc94683157746d5b23ece513559587d/docs/architecture/stage-a.md).

## Runtime
- React/TypeScript/Redux Toolkit/Vite/React Router; Node/Express/Mongoose/MongoDB; JWT and Socket.IO.
- One staff area `/manage`; old `/admin` redirects. Backend permissions authoritative. Child identities are canonical Players, not newly created User logins. Preserve legacy User-linked records.
- Swiss `swiss-v1` and legacy records remain compatible. Tournament state and clocks are server-authoritative.
- Public Event directory and tournament details are separate. Running public details receive identifier-only socket updates, reconcile HTTP; staff channels are authenticated. Non-live lists do not maintain unnecessary sockets.
- S3/CloudFront is active storage; see [media](media-upload.md), [permissions](permissions.md), [tournament rules](../product/tournaments.md) and [timers](../ROUND_TIMERS.md).

## Persisted Swiss workflow

Create a tournament from the active team roster. Keep a historical participant
snapshot/union plus a separate saved next-round participant set. Before round 1
the set defines initial attendance; while later rounds are running it remains
editable and applies only to the next uncreated round.

Concurrency is split by mutation scope.

Structural tournament mutations carry `expectedRevision` and use the tournament
revision as an atomic compare-and-swap guard. This includes next-round participant-plan changes,
round creation/cancellation, tournament closure, and corrections to earlier
rounds that invalidate downstream rounds. Two judges cannot perform the same
structural transition from one revision.

Ordinary match-result saves use per-match optimistic concurrency instead. Each
match carries a result/version counter (for example `resultRevision`), and a
result save compares the expected version of that specific match. A successful
save may still increment the tournament revision for canonical snapshots/live
notifications, but that new tournament revision must not make untouched sibling
match drafts stale. Different matches may therefore be saved concurrently while
concurrent edits to the same match conflict cleanly.

Use atomic version-guarded writes. Registration, transfers and multi-target timer actions require transactions and replica-set support.

Results select a winner or draw before a Bo3 score. Wins support 2–0, 2–1 and
1–0 (and reverse scores); draws support 0–0 and 1–1. Optional drawn-game counts
allow accurate GWP/OGP when games themselves ended in draws; no more than three
games can be recorded. Missing results block pairing and closure.

Round 1 is randomized server-side rather than derived from roster/alphabetical
seed order. The randomized pairings (and randomized round-1 bye when needed) are
persisted as the created round and are not regenerated on refresh/reconnect.
From round 2 onward, the normal Swiss standings/rematch/bye rules apply. The
random source should be injectable/mockable for deterministic automated tests.

Correcting an earlier result requires explicit `invalidateLaterRounds: true`.
Later rounds are removed from current play and archived with actor/time/reason;
new pairings are calculated from the corrected state. Unchanged results do not
invalidate rounds. Completed tournaments are immutable and retain participants,
rounds, final standings and closure metadata. Reloading uses server state only.

Roster operations acquire team document leases in sorted ID order, release them
in `finally`, and compare the original Player membership when transferring.
Leases expire after 60 seconds to recover from process failure. Roster changes,
team deactivation, child loading and roster snapshots share these locks.

## Scoring policy

The product specs name the tie-breakers without specifying formulas. Stage A
records the explicit policy `swiss-3-1-0-opponent-floor-1/3-v1` on tournaments:

- Match points: win 3, draw 1, loss 0. Bye: 3 match points.
- GWP: `(3 × game wins + drawn games) / (3 × games played)`.
- OMP: mean opponent match-point percentage, each floored at 1/3.
- OGP: mean opponent GWP, each floored at 1/3.
- Byes supply no games/opponent and are excluded from opponent-percentage
  denominators. Empty denominators yield zero.
- Standings compare Points, OMP, GWP, OGP, then original deterministic roster seed.
- Pairing minimizes rematches first, then point differences and rank distance.
  A bounded deterministic minimum-cost search supports up to 128 participants;
  large searches may return the best solution found within the search budget.
  Byes go to players with the fewest previous byes, then the lowest standing.

All Stars team-player rankings are **per team** and sum final match points over
completed internal records for that team. Historical entries supply final
positions and points; unknown percentages remain null. Positions must be
unique/contiguous and consistent with descending points. Tournament
roster/name snapshots preserve event history after transfers or renames.
Do not calculate or expose an overall cross-team individual All Stars ranking.
Completed inter-team meetings also contribute to the represented team's individual totals under the bench rules in [rankings](../product/rankings.md). Regular results are separate.

## Verification
See [TESTING.md](../TESTING.md). Original Cloudinary setup, old type errors and pre-inter-team limitations are historical.
