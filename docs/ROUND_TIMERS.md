# Live round timers — staff management (2026-11-24)

## Scope and behavior
- One shared `RoundTimer` UI is used in inter-team, regular/club Swiss and internal one-team tournament management screens.
- Every created round gets a server-persisted clock initially **ready and stopped**. Drawing pairings **never** starts it.
- Staff can start, pause, resume, reset (only when stopped), and configure the clock from 1 second to 180 minutes (only when stopped). A new round inherits the preceding round's configured duration but remains ready until staff explicitly start it.
- Expiry displays **00:00 / הזמן הסתיים** but never advances/closes the round or changes results. Staff can reset after pausing an expired running timer.
- The shared fullscreen coordinator allows one expanded area at a time. Management expansion retains the complete editor and hides site navigation; timer expansion displays the clock without controls. Expanded live projection displays clocks and matchups or live standings; each completed tournament displays its podium and places 4–8 only. Prize raffle remains in management.
- The UI derives remaining seconds from server-issued start timestamps plus a measured clock offset; it does not rely on a background browser interval for authoritative time.
- All clock actions are server persisted. The current clock synchronizes to other staff via the already-authenticated tournament Socket.IO room (`tournament:timer:updated`) and reconciles over HTTP on mount and every 15 seconds.
- Timer commands do not update the tournament structural revision, and the `roundTimers` Map is stored separately from `rounds`. Result/pairing writes that replace round arrays cannot overwrite running clocks.
- Each round owns its own timer state and monotonically increasing version. The server rejects stale timer actions, non-staff access, completed tournaments, and attempts to change clocks for non-current rounds. On next-round generation or tournament close, the old timer is frozen if still running. A cancelled round's old map entry is replaced on a new round with the same number.
- Public club and inter-team pages refetch their read-only timer snapshot on public identifier-only socket updates, with HTTP fallback. Internal tournaments remain private.

## Staff HTTP API
Both routes accept only authenticated judges/admins:
- `GET /api/inter-team/:id/rounds/:roundNumber/timer`
- `PUT /api/inter-team/:id/rounds/:roundNumber/timer`
- `GET /api/tournaments/:id/round-management/rounds/:roundNumber/timer`
- `PUT /api/tournaments/:id/round-management/rounds/:roundNumber/timer`

PUT: `{ "action": "start" | "pause" | "reset" | "configure", "expectedTimerVersion": number, "durationSeconds"?: number }`.
The response carries `roundNumber`, the canonical `timer` snapshot and `serverTime` (ISO 8601). The `configure` action requires valid `durationSeconds`. The server rejects conflicting versions with HTTP 409. No score entry or next-round endpoint accepts implicit timer start.

## Verification
- `server/tests/roundTimer.test.js` checks stopped initialization, timestamps across pause/resume, expiry, configurable duration, restrictions while running, and freezing the preceding clock.
- Manual smoke test: run two judges in separate browsers; draw round 1, verify 50:00 stopped on both; start on one, verify both count down; pause, configure and resume from the other; expand the timer while match scores update; refresh; finish scores, draw the next round and verify its clock is stopped and inherits duration.

## Projection
- Authenticated `GET /api/tournaments/presentation/:id` returns the read-only presentation DTO, current round identity and server clock.
- Authenticated `PUT /api/tournaments/presentation/timers` takes `{action, durationSeconds?, targets:[{id,roundId,roundNumber,expectedTimerVersion}]}`. A transaction updates all selected clocks at one server instant, or none. Multiple targets are limited to club tournaments (max four). `synchronize` explicitly resets mismatched clocks to a common stopped duration; selection and fullscreen do not write clocks. Socket updates emit after commit.
- Internal management supports GET/PUT `/api/internal-tournaments/:id/rounds/:roundNumber/timer`.
- From round 2 onward, a compact clock sits beside the local tables/standings toggle. Each selected running tournament still in round 1 keeps its tables; eligible tournaments display the selected view. Standings cards use canonical server position, points and credited rounds; equal positions receive the same medal color (gold/silver/bronze for 1/2/3). Switching views does not remount or mutate the clock. Each completed tournament independently displays its podium and places 4–8; completed clocks are excluded from shared clock control. No prize raffle or full standings table is projected on completion.
- URL stores selected tournament IDs and projection fullscreen only, not authoritative time.

## Staff round report (2026-12-10)
- On the tournament day, wherever the existing **מסך הקרנה** action is offered (club launch, club/internal round management, inter-team management), show **דיווח משולב** alongside it for the same authorized admin/judge roles. Use the existing protected presentation route with `mode=report` and its existing staff-only snapshot endpoint and live refresh; no new mutation endpoint.
- Reporting is single-tournament, read-only, and lists all canonical drawn rounds, including the current round and completed tournaments, with the latest round initially selected. Staff may choose any previous round; the explicit selection is stored in the URL as `round=<number>`, retaining `mode`, `kind`, and `from`. Reloading or navigating back/forward restores that selection. With no explicit selection, the latest round is followed; a cancelled or invalid selection is removed from the URL with history replacement and falls back to the latest. Cancelled/invalidated archived rounds are not shown. Display every table in numerical order with the same compact match cards/results/BYE and, for inter-team meetings, the selected round's bench. The responsive grid scrolls normally; no fullscreen, timer controls, standings or multi-tournament selection in report mode. Preserve the origin back link and unchanged projection behavior.
