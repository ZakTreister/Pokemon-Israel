# Tournaments

> **November 2026 event-hub specification overrides conflicting Stage A details below.** See [event-hub-rollout.md](./event-hub-rollout.md). Public `/tournaments` lists Event records; staff `/manage/tournaments` lists all tournament types. Weekly internal All-Stars tournaments need no Event.


## Tournament types
- `team_internal`: internal tournament for one All Stars team
- `inter_team`: official encounter between teams
- `quarterly`: regular/club tournament (legacy internal name currently used by the project)

## Tournament permissions
A judge is a **live-tournament operator**, not a league/team administrator.

Judge may:
- open/start a tournament
- enter the active tournament management screen
- manage the tournament participant set for the next uncreated round, including before round 1 and while later rounds are active (this changes tournament participation only, not the team roster)
- enter and correct match results while the tournament is active
- complete/end a round and generate/proceed to the next round
- view standings/results needed to operate the event
- finish/close the tournament
- perform other actions directly required to operate that live tournament

Judge may NOT:
- create/edit/delete teams or players
- alter permanent team rosters
- delete tournaments
- edit historical/completed tournament data after the event is closed
- manually enter historical internal-team tournaments
- import historical regular/club tournaments from Excel
- manage badges/Seasons or other league configuration

Admin retains those administrative permissions as specified elsewhere.

See `docs/architecture/permissions.md`.

## Public tournament/event exposure
The public **אירועים** experience exposes all non-deleted canonical tournament types through one public list and public-safe detail/result views.

Public list requirements:
- include `quarterly`, `team_internal`, and `inter_team`
- support lifecycle/status filtering
- support tournament-type filtering
- support useful text search
- allow filters to be combined
- do not exclude `swiss-v1` / internal-team tournaments merely because they use a newer engine

Public detail/result requirements:
- a public tournament link must resolve for every supported canonical tournament type
- the public tournament page is primarily the **results page for that specific tournament**, not an aggregate league-ranking page
- completed tournaments show the final standings/results of that tournament
- active tournaments may show the current standings/results already recorded for that tournament, clearly labeled as current/in progress
- upcoming tournaments do not invent results; show event details/registration state until results exist
- results must be derived only from that tournament's canonical stored participants/rounds/final standings/results
- adapt the result presentation to the tournament type rather than sending public users to management
- for All Stars/team-player result rows, link/navigate to the public player profile where applicable
- expose only public-safe fields/standings/results
- never expose staff/audit/revision/deletion/permission metadata
- use HTTP/API loading only; no public tournament WebSocket subscription
- exclude soft-deleted tournaments

Registration actions are type-aware: show registration only where public registration is supported.

The public and management tournament lists should share presentation/filter primitives and canonical lifecycle/type semantics instead of reimplementing two disconnected tournament-list systems.

Visually, **אירועים** should be recognizably the public version of management **טורנירים**:
- reuse the same tournament summary/card/row component or a thin shared presentation component
- reuse the same filter bar/options where relevant
- keep the same status/type badges and summary-field ordering
- public rows/cards navigate to public tournament details/results
- management rows/cards add only management-specific actions/permissions

Do not duplicate nearly identical tournament-list markup merely because one page is public and one is authenticated.

See `docs/product/news-events.md`.

## Unified management page
The user-facing management page is **טורנירים** and contains all tournament types.

Do not expose a separate **טורנירים פנימיים** management tab.

The unified list must support:
- all tournaments
- filter by lifecycle/status: upcoming/future, active/in progress, completed
- filter by tournament type
- opening the relevant tournament-management page when the current user has permission
- super-admin tournament deletion for any tournament, including completed tournaments; soft delete is the default, with explicit optional permanent deletion

If the underlying schema uses slightly different internal status names, the UI should still expose the product concepts above clearly.

## Deletion
Tournament deletion is super-admin only.

This applies to:
- regular/club tournaments
- internal team tournaments
- inter-team tournaments
- completed tournaments

The previous rule that past/completed tournaments cannot be deleted is superseded.

### Default: soft delete
The normal **מחק** action opens a confirmation dialog and performs a **soft delete** by default.

The dialog contains an explicit **מחיקה לצמיתות** checkbox/toggle:
- it is **unchecked by default**
- if it remains unchecked, confirm performs soft delete
- only when the super-admin explicitly checks it does confirm perform permanent hard delete
- the destructive permanent state must be visually and textually clear

A soft-deleted tournament:
- remains stored in the database with deletion metadata such as `deletedAt` and `deletedBy`
- is excluded from normal public pages, management tournament lists/history, event feeds and normal lookup flows
- immediately stops contributing to rankings, statistics, counts and standings
- is not considered an open/live tournament and must not block creation of a new internal tournament
- cannot continue to receive normal tournament mutations
- preserves its embedded rounds/results/history for future administrative recovery/audit

No restore UI is required in this iteration unless one already exists, but the data model must preserve enough information to allow a future restore flow.

### Permanent deletion
When **מחיקה לצמיתות** is explicitly selected:
- permanently remove the tournament
- remove/clean dependent tournament state or embedded rounds/results
- ensure deleted results no longer contribute to derived rankings
- avoid orphaned references
- preserve existing concurrency protections so a concurrent mutation cannot recreate the deleted tournament

Judges must not receive either soft-delete or hard-delete permission.

## Shared tournament-engine requirements
The intended tournament engine is server-backed Swiss.

### Match/result UX
- Best of 3.
- A judge selects the winner by clicking a player name, or selects Draw.
- Then the score dropdown becomes enabled.
- Valid result shapes include 1-0 when applicable.
- Results must support normal Bo3 outcomes and draws.

### Result save state
Submitting a match result is asynchronous and the UI must show that state explicitly.

Immediately after submit:
- do NOT temporarily show “לא הוזנה תוצאה למשחק זה”
- show a concise saving state such as **שומר את התוצאה…**
- prevent accidental duplicate submission for that same match while its save is in flight

After confirmed server success:
- show the canonical saved result

If save fails:
- restore an editable/retryable state
- show a short Hebrew error explaining that the result was not saved
- tell the judge what to do next
- do not pretend the result is committed

### Independent match drafts and saves
Judges must be able to enter several match results before saving them and then save those matches one after another without the first successful save invalidating the unsaved drafts of sibling matches.

Requirements:
- an ordinary result save for one match must not make a different match's draft stale merely because the tournament-wide revision changed
- each match carries its own result/version counter (for example `resultRevision`)
- ordinary current-round result saves use an expected match/result revision for optimistic concurrency
- saving match A may update the canonical tournament snapshot/revision for synchronization, but match B can still save if match B itself has not changed since its draft was created
- a live canonical update must not erase or reset dirty local drafts for other matches
- two judges may save results for two different matches concurrently
- two judges editing the **same** match concurrently must still receive a clear conflict rather than silently overwriting one another

When a result correction has structural consequences — for example changing an earlier round while later rounds exist — it is no longer an ordinary independent match save. It must use the tournament-wide structural revision/concurrency path and the existing explicit downstream-round invalidation rules.

### Approved internal-tournament operation layout
For the current approved screen hierarchy, match-card placement, mobile density, error-space behavior, and connection-info placement, follow:

- `docs/product/internal-tournament-ui.md`

That document is the more specific source of truth for this screen.

### Mobile tournament management layout
Tournament operation on mobile must be intentionally designed, not merely the desktop layout stacked vertically.

Requirements:
- balanced, symmetrical spacing
- player/winner controls should have equal visual weight
- result/score controls must be easy to tap and not squeezed
- use a consistent grid/stack appropriate to viewport width
- avoid awkward uneven button widths
- keep the primary action easy to reach
- no horizontal overflow
- preserve RTL reading order
- statuses/errors/saving indicators should not cause disruptive layout jumps

On very narrow screens, prefer clean full-width stacking over compressed multi-column controls.

### Standings
Swiss standings use:
- Points
- OMP
- GWP
- OGP

Pairing/standings logic must be canonical on the server, including equivalents of:
- `calculateStandings()`
- `generatePairings()`
- `pairCost()`

The frontend must not be the authoritative implementation.

### Participant lifecycle during a live tournament

Do not treat `playerParticipants` as a mutable "current roster" once play begins. It is the historical union/snapshot of players who have been introduced into the tournament and must retain players needed for past rounds/results.

Maintain a separate canonical saved set for the **next uncreated round** (for example `nextRoundParticipantIds`).

Rules:
- initial creation preloads the active team roster into the historical participant snapshots and next-round selection
- saving the Participants view may append newly selected eligible team players to the historical participant snapshots
- saving never removes prior participant snapshots required by existing rounds/results
- pairing uses only the saved next-round participant IDs as eligible players
- once a round is created, its matches are immutable with respect to later participant-list edits
- the saved participant set remains the baseline for the following round until staff changes it
- standings continue to calculate from canonical tournament history; a late joiner has no prior matches and therefore 0 points for missed rounds
- a dropped player remains in historical standings/results but is excluded from future pairing while unchecked

Participant-plan saves are tournament-structural mutations and use tournament revision/CAS protection. Ordinary current-match result saves remain match-version scoped and must not become stale solely because another judge changed the future participant plan.

### Round flow
#### Round 1 randomization
The first round of a live Swiss tournament must be genuinely randomized on the server.

Requirements:
- do not derive round-1 pairings from roster order, alphabetical name order, Player ID order or UI order
- shuffle/randomize the eligible participants on the server before creating round-1 pairings
- if there is an odd participant count, the round-1 bye is determined from the same randomized process rather than alphabetical/seed order
- persist the generated round immediately; refresh/reconnect must show the same already-created pairings rather than re-randomizing them
- the frontend must not be the source of randomness
- use a randomization implementation that can be deterministically controlled/injected in tests so tests do not rely on chance

From round 2 onward, use the normal server-authoritative Swiss rules: standings, point proximity, rematch avoidance, bye distribution and the existing tie-break/pair-cost policy.

After a round:
- allow “Pair another round”
- allow “Show results”
- allow continuing to new rounds after viewing results
- support returning to/editing a previous round

If editing an earlier result invalidates later pairings/standings, the server must handle that consistently rather than silently leaving inconsistent later rounds.

### Cancel latest round
A live internal tournament must allow staff who are authorized to operate the tournament to cancel the **latest/current round**.

User-facing action:
- label: **בטל סיבוב**
- show a confirmation before applying it
- make the destructive/reversal meaning clear

Behavior:
- only the latest active round may be cancelled through this action
- a completed/historical tournament cannot use this action
- cancellation is a server-authoritative structural mutation and must use the same revision/concurrency protection as round creation
- remove the cancelled round from the active `rounds` list
- archive a snapshot of the cancelled round in the tournament audit/history structure (for example `invalidatedRounds`) with reason, timestamp and actor
- results from the cancelled round must immediately stop contributing to standings/rankings
- previous rounds remain untouched
- the next generated round reuses the correct next round number based on the remaining active rounds
- participant planning remains editable independently of round cancellation; cancelling the latest round does not erase the saved participant selection for the next round to be generated
- broadcast the canonical updated tournament state through the existing live synchronization path

Do not implement arbitrary deletion of an older/middle round from the active round selector. Corrections to earlier rounds continue to use the existing downstream-invalidation behavior.

### Persistence
Every material mutation must persist to the server:
- tournament creation
- next-round participant planning
- round creation
- match result entry
- result correction
- tournament close

Refreshing, leaving the page, or opening the tournament from another device must reload the current server state.

### Live synchronization
Use the project's existing Socket.IO infrastructure **only inside the operational management screen of a live tournament**.

Expected behavior while an authorized user is actively operating a live tournament:
- initial page entry fetches canonical server state
- the client subscribes to that tournament's live channel/room
- after canonical server mutations, connected tournament operators receive an update event
- clients reconcile to the server state
- multiple judges can see new results/state without pressing a manual refresh button

Do **not** keep a WebSocket/Socket.IO connection for:
- the public site
- homepage
- rankings
- events/news pages
- management overview
- tournament list/history pages
- team/player administration
- historical tournament entry
- other non-live-management screens

Those screens use normal HTTP/API loading and explicit refetch/state updates after mutations.

The Socket.IO connection must be created when entering live tournament management and cleaned up when leaving it.

Remove the normal-user **refresh from server** button from live tournament operation.
A browser refresh or fresh navigation still works by loading state from the server.

### Network and live-sync errors
Do not show raw “Network Error” or similar technical messages.

Use concise Hebrew messaging based on what actually failed.

Examples:
- save/result mutation failed:
  - **לא הצלחנו לשמור את התוצאה. בדוק את החיבור ונסה שוב. אל תעבור לסבב הבא עד שהשמירה תצליח.**
- live Socket.IO connection dropped but current state remains visible:
  - **העדכון החי נותק. אפשר להמשיך לצפות; אנחנו מנסים להתחבר מחדש.**
- initial tournament load failed:
  - **לא הצלחנו לטעון את הטורניר. בדוק את החיבור ונסה שוב.**

Equivalent shorter copy is acceptable if it preserves the same meaning.

### Concurrency
Multiple judges may enter match results.

Use two concurrency scopes:
- **match-level optimistic concurrency** for ordinary result entry/correction that affects only one current match
- **tournament-level structural concurrency** for participant changes, round creation/cancellation, tournament close, and any earlier-result correction that invalidates later rounds

Ordinary saves to different matches must not conflict merely because they occur against different tournament-wide revisions.
Concurrent edits to the same match must not silently overwrite one another.

Structural operations must remain protected against duplicate execution by tournament-level revision/versioning/locking/atomic transition logic.
The server state is canonical.

## Internal team tournaments

### One open internal tournament per mode and team
A team may have **one ranked and one unranked internal tournament open at the same time**.

An open internal tournament means a live `team_internal` tournament for that team that has not reached the completed/closed state.

Requirements:
- before creating a new live internal tournament, the server must check whether the team already has one open in the requested mode
- this must be enforced on the backend, not only by disabling/hiding a button
- concurrent requests must not be able to create two open internal tournaments in the same mode for the same team
- use an atomic/database-enforced uniqueness strategy appropriate to the current standalone Mongo architecture
- if creation is attempted while one of that mode already exists, return a clear conflict response that identifies the existing tournament when practical
- historical completed tournament creation does not count as an open live tournament
- completed/closed live tournaments no longer block a new one

UI behavior:
- the team management pages offer only ranked practice, and the assigned teacher’s dashboard offers an action for each mode
- show **התחל אימון** or **התחל טורניר ללא ניקוד** when that mode is available to start
- show the corresponding **המשך** action while that mode is open
- if a stale UI still sends a create request and the server reports an existing tournament, recover by directing the user to that existing tournament rather than creating a duplicate

From a team page, staff can create a `team_internal` tournament.
It starts with the active roster preloaded as the saved participant set for round 1.

Staff may change the saved participant set at any time while the live tournament is open:
- before round 1, the selection controls round-1 eligibility
- after a round has been created, edits apply only to the next uncreated round
- already-created pairings/results never change because of participant selection
- late joiners have 0 match points for rounds they missed
- players removed from future rounds retain all historical matches/results and their effect on standings/tie-break calculations
- re-adding an eligible player is allowed and affects only future pairing
- these changes never alter permanent team membership

No separate check-in workflow is required for team tournaments.

Internal team tournaments are the source for the player ranking **inside the relevant All Stars team**.

Do not derive or expose an overall cross-team All Stars player ranking.

### Internal tournament history
Internal tournament history belongs under the relevant team context.

Do not create a separate “internal tournaments” tab merely to expose this history.

When a user enters tournament history or another team-specific subpage, the management navigation should remain in the **נבחרות All-Stars** context, except when the user enters the actual tournament-management screen itself.

Always provide a clear back-navigation action, and do not render duplicate back actions for the same page.

## Historical internal-team result entry
Stage A requires manual historical entry for already-completed internal team tournaments.

The entry point belongs on the relevant team page/history area and is **admin-only**. Judges must not see or invoke the historical-entry action.

### Approved primary input flow: paste external standings
The primary UX is a large textarea where the admin pastes standings/results copied from another tournament system.

After paste:
1. parse the text into result rows
2. extract all recognized standings columns that are present and can be parsed safely, including:
   - position
   - player name
   - points
   - OMP
   - GWP
   - OGP
3. Do not reduce a richer pasted standings row to points only. When recognized standings fields are present, preserve them in the parsed preview and submit them through the historical-result model.
4. Prefer header-aware parsing: when the pasted table contains column headers, use the header names/order to map values instead of assuming that the first numeric token after the name is the only meaningful value.
5. Support normal pasted-table separators such as tabs and repeated whitespace.
6. For recognized percentage columns `OMP`, `GWP` and `OGP`, accept both explicit percentage formats such as `62.5%` / `62,5%` and bare numeric values between `0` and `100` when the column header makes the meaning unambiguous. Bare values are percentages, not fractions: for example `55.56` must be stored as `0.5556`, `75` as `0.75`, and `100` as `1`.
7. If an optional recognized value cannot be parsed safely, leave that field unresolved/empty and surface the issue in the preview rather than silently assigning it to the wrong column.
8. try to match every parsed player name to an existing Player record relevant to the selected All Stars team
9. show the parsed preview before saving
10. for unresolved or ambiguous rows, require the admin to explicitly choose the correct existing player
11. do not allow final save while any required player mapping is unresolved
12. save the completed historical event through the canonical historical `team_internal` result model so it contributes to rankings exactly like other historical internal tournaments

### Reuse the legacy implementation
This exact interaction existed in repository history and should be used as implementation reference rather than reinvented.

Useful historical commits:
- `b894982f22386fdcebdd6724ae84b0540df6e171` — added textarea standings input, player matching and manual player selection when unmatched
- `e2c9cf3b983672793eaeffd538afd47e9d242fb8` — improved parsing of pasted standings/points

The old implementation lived in `src/pages/admin/AdminTournaments.tsx`.

Do **not** blindly restore the old User-based tournament model, deck-autocomplete behavior, alerts, or obsolete scoring conversion.
Extract/reuse the parsing and matching UX ideas and adapt them to the current Player-based All Stars historical endpoint/model.

### Matching rules for pasted names
Matching must be conservative, but a unique first name is sufficient:
- normalize whitespace, punctuation/case and harmless formatting differences before comparison
- prefer a unique exact normalized full-name match
- when the pasted value contains only one token / first name, auto-match it if exactly one relevant Player has that normalized first name
- if two or more relevant Players share that first name, do not guess; leave the row unresolved for explicit user selection
- a unique containment/legacy-style match may also be used when clearly safe
- never auto-match when multiple plausible players remain
- unresolved/ambiguous rows must display a selector
- the selector may expose the broader All Stars player pool when necessary, with team context, so transferred/former players can still be mapped intentionally
- prevent the same Player from being mapped to two different pasted rows in one historical tournament

Preserve the original pasted player name in the preview so the admin can see what is being matched.

### Historical-entry semantics
It remains:
- manual/paste-based, not Excel-based
- team-specific
- stored as a completed `team_internal` tournament
- included in the same ranking source-of-truth model as normal internal tournaments

The current checkbox/table workflow for individually selecting players and typing every position/point manually is no longer the preferred primary flow.
It may remain only as a fallback/editing aid if useful, but paste + parse + match is the normal workflow.

## Inter-team encounters
When implemented:
- pairings must not pair teammates against one another in the team-vs-team context
- team encounter standings are separate from internal player ranking
- team league scoring follows the dedicated ranking rules

## Regular / club tournaments
Regular tournaments remain separate from the team tournament world for scoring purposes.
They do not depend on badge Seasons.
Their player ranking accumulates over the player's lifetime.

## Future regular-tournament historical import
The unified **טורנירים** page should reserve a visible future action/button for importing historical regular/club tournament results from approximately the last five years.

That future import action is **admin-only**. Judges must not see or invoke it.

Stage A must NOT implement the Excel workflow itself.

Known future Excel fields are expected to include at least:
- first name
- last name
- city
- score/points

It is not yet known whether the file will contain one lifetime aggregate row per player or tournament-by-tournament data.
Do not design the actual importer until the real file is available and inspected.


## Tournament list pagination
Tournament collection/list screens must use server-side pagination and must not load the entire tournament collection into the browser.

This applies to:
- management **טורנירים**
- public **אירועים**

Requirements:
- default page size: **25**
- filters/search/lifecycle/type restrictions are applied on the server before pagination
- soft-deleted tournament exclusion happens before counting/pagination
- use a stable deterministic sort
- response includes pagination metadata such as `total`, `page`, `pageSize`, and `totalPages`
- changing filters/search resets to page 1
- page navigation fetches only the requested page
- public and management list endpoints/presentation may share pagination/query primitives where appropriate
- do not fetch all tournaments and slice client-side

### Count-only usage
Where a UI needs only a count, do not load full tournament records merely to count them.

Prefer:
- pagination metadata `total` from the relevant filtered query, or
- a lightweight count-only form of the same canonical query

Examples:
- completed tournament count on a team summary
- number of matching tournaments for a filter
- homepage/overview counters that do not render tournament rows

The count query must apply the same canonical visibility/deletion/filter rules as the corresponding list query.


## Tournament list pagination
Tournament collection/list endpoints must use server-side pagination rather than returning the entire tournament collection.

This applies to:
- management **טורנירים**
- public **אירועים**
- other growing tournament-list/history surfaces where loading the full collection is unnecessary

Requirements:
- default page size: **25**
- return current-page items plus pagination metadata: `total`, `page`, `pageSize`, `totalPages`
- apply visibility/deletion rules, lifecycle/type filters and text search on the server before pagination
- use a stable deterministic sort
- changing filters/search resets to page 1
- page navigation fetches only the requested page
- public and management APIs may share the same pagination/query semantics while preserving their different DTO/permission boundaries
- do not load all tournaments and slice client-side

### Count-only usage
When a screen only needs a count — for example a team tournament count, total player count, or dashboard summary — do not fetch the full underlying Player/Tournament collection merely to call `.length`.

Prefer:
- a lightweight count endpoint/query, or
- a paginated endpoint mode that returns the canonical `total` without loading unnecessary rows

The exact transport shape may be `countOnly=true`, a dedicated count endpoint, or equivalent, as long as:
- authorization/filter semantics are identical to the corresponding list
- the database performs a count query rather than materializing the entire collection
- callers do not depend on hidden full-list fetches just to display a number

## November 2026 — public tournament live view and pairing overrides

This section supersedes the October 2026 HTTP-only public tournament decision for a **genuinely running** Swiss tournament.

- Before the first round exists, the public details page shows the event image and ordinary details only; logged-in self-registration is removed.
- After the first round has been created and while the tournament is running, the public details page displays round/table matchups, entered scores and BYEs. Subscribe to the tournament-scoped, **anonymous public Socket.IO channel** only during this interval. The channel emits only the tournament identifier; the browser refetches the public-safe DTO using HTTP.
- When the tournament closes, show final standings and optional round history, immediately stop the socket subscription. Visiting a completed tournament uses HTTP only.
- Staff management Socket.IO authorization remains unchanged. Public subscribers must not receive staff events, raw match documents, audit trails or private player identifiers.
- The QR registration success link opens the canonical managed club tournament route, not public details.
- On desktop, the start/round-management action and the add-participant action share one responsive action row.
- Live operators can edit **only the latest active round** via tap-to-swap players or swapping table numbers. The server validates one appearance per player, unique tables and preserving the exact participant set. Score-bearing matches changed by a reassignment require explicit confirmation; only affected scores are reset, with originals archived. Concurrent edits are revision-guarded.
- This iteration applies to **team-internal** and **club/quarterly** tournaments. Inter-team encounters are not implemented and are out of scope.

## November 2026 — club-only public Events and improved results

The public **אירועים** list shows **club/quarterly tournaments only**, including legacy `type: null` club records. Apply the quarterly filter in the server-paginated request (before count/pagination), not after slicing the displayed rows. Remove the tournament-type picker from the public Events page. Staff management lists still offer all types. Internal All-Stars tournaments retain their existing direct public detail links and team history; their visibility is not affected by the public index restriction.

During an active tournament, public matchups use touch-friendly, two-column (desktop) read-only cards inspired by round-management layout. Present table number, both player names, centrally aligned scores, clear winner/draw/BYE state and a round selector. Show the same visual cards for completed round history; do not expose any action to change a score or pairing. Preserve the existing anonymous read-only Socket.IO subscription only while the tournament is actually running.

## November 2026 — fullscreen pairings presentation
- **Club tournament management** has a four-corner fullscreen control at the top of the management area. It expands the **existing interactive management screen** with the round selector, editable match tables, save-result buttons, pairing editor, participants, standings, errors, live connection state and next-round/completion actions. No read-only conversion or hidden management controls; in-progress edits retain their local state.
- **Inter-team meeting management** uses the same control around the complete editable meeting UI, including both team scores, match editors, pairing controls, bench, next-round participants and meeting actions (see `docs/INTER_TEAM_MEETINGS.md`).
- The button switches to an inward-corners icon. Browser Escape and the exit icon restore the standard page without navigating or reloading; browsers without the Fullscreen API use a viewport-covering fallback. The same mounted React management subtree and staff Socket.IO connection remain active in either display mode. Browser fullscreen is requested on the document root so confirmation dialogs are not excluded. No change to saved tournament state, scoring rules or permissions.
- In expanded mode only, the existing match-table grid uses responsive auto-fit columns (minimum practical table width 20rem), instead of a hard two-column limit. Depending on available width, three or four complete interactive tables can fit on one row. Normal mode keeps its existing two-column desktop layout.

## November 2026 — manual live round timers
Both regular/club Swiss management and inter-team encounter management display the same authoritative per-round timer. Generating pairings always leaves the newly created timer **ready/stopped**, so players may find their tables before staff explicitly start play. Staff can start, pause, resume, reset and set minutes/seconds between rounds or during a paused round. The timer is independent of result-entry concurrency, persists on the server, synchronizes over the existing authenticated management Socket.IO connection and can take over the viewport without changing tournament state. A new round inherits the prior duration but never inherits a running clock. At zero, only the timer expires; the round remains open for results. See [ROUND_TIMERS.md](../ROUND_TIMERS.md).

## 2026-11-29 — public inter-team meeting view
Event-linked inter-team tournaments open the existing public `/tournaments/:id` page in setup, running and completed states. Reuse public matchup cards, round selection, standings and anonymous identifier-only Socket.IO. Staff mutation routes remain authenticated. Connect only while running, refetch on reconnect/update and disconnect on completion. Individual meeting standings become available after the first fully scored round and include fully completed rounds only; an in-progress round does not change that ranking. Completed meetings retain final standings and round history. This supersedes previous club-only live-view restrictions; the homepage live discovery remains club-only.

## Event results links and LIVE state (2026-11-29)
Event tournament buttons use **צפייה בתוצאות** in every lifecycle. An accessible red pulsing LIVE dot is displayed only once at least one round exists, while phase is running and lifecycle is active. Setup and completed events have no LIVE dot. Use a shared indicator that respects reduced motion. The public summary supplies `isLive` derived from persisted tournament state.

## Public bench and mobile results action (2026-11-29)
Event tournament cards stack the results action below the text on mobile; desktop can place them side by side. Public inter-team rounds expose bench player names grouped by saved team name, without participant/team identifiers or operational metadata. Show the bench below the selected round's matchups, update it through the existing public live subscription, and include each round's bench in completed history. Empty benches show an explicit empty message. Reuse the same read-only bench component in live and historical views; management behavior is unchanged.

Public live pages display a red pulsing dot beside **מתעדכן בזמן אמת** only after the anonymous subscription is acknowledged. While connecting or disconnected, show truthful connection status without the LIVE dot. Remove the indicator on completion; use the existing shared reduced-motion-aware red dot and public Socket.IO connection.

## Public match score orientation (2026-11-29)
Public match cards use an explicit RTL player grid and matching RTL score layout. Render each player's game-win count as a separate isolated number, associated with that player's name; do not use a forced-LTR combined score string inside RTL player positions. Winner highlighting, result values and historical records are unchanged.

## Primary public inter-team scoreboard (2026-11-29)
The public meeting header shows the cumulative two-team balance before the cover image and matchups: saved team name/logo, display match points (3 per match win + 1 per match draw), match victories, draws and game victories. Reuse the management scoreboard component and the existing canonical `calculateInterTeamScore` backend calculation. Every saved match result contributes immediately, even within an unfinished round; the individual standings' completed-round restriction does not apply to the team balance. Round selection does not reset the cumulative balance. Setup shows 0–0; completed meetings keep their final balance. The existing public live refetch updates it. Public score projections expose no team/Player identifiers or operational metadata; benches and unscored matches award no points. Official league-table meeting points are unchanged.

## Public clock and participating-player standings (2026-11-29)
Public running club/inter-team pages display the selected round's persisted clock through the existing RoundTimer in read-only mode. Only fullscreen viewing is available; no start/pause/reset/duration controls or staff timer requests. Public projections include safe clock fields and server time; client receipt time preserves clock offset across round selection. Timer changes emit only an identifier on the existing public channel, causing HTTP refetch; a 15-second fallback reconciles missed events. Completion stops public live subscriptions and polling.
For Swiss public tournament standings, include only Players appearing in a saved match (including a legitimate bye). Bench-only/unselected snapshots are omitted and visible positions renumbered without recalculating scores or opponent percentages. Do not check current activity/membership: a Player who already played keeps results when unchecked later or deactivated. Old historical imports with genuine standings but no recorded rounds retain their result rows. Pairings, benches, historical snapshots and team balance are unchanged.

## December 2026 — Unranked team practice and mixed club rosters

- Admins and the judge assigned as team teacher can open an unranked practice from team management. It uses the existing internal tournament workflow and appears in the team's tournament history. Its results contribute neither points nor a participation to the internal team ranking. Each mode can have one open tournament per team. The team dashboard provides a separate start or resume action for each mode. Existing internal tournaments continue to count toward the team ranking.
- Active All-Stars players can enter club tournaments through the staff roster or QR registration. Use the existing Player ID and leave team membership unchanged. Results earned in completed club tournaments contribute to the national league ranking. The All-Stars filter controls their visibility in that table.
