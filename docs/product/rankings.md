# Rankings

> **November 2026 event-hub specification overrides conflicting Stage A details below.** See [event-hub-rollout.md](./event-hub-rollout.md). Public `/tournaments` lists Event records; staff `/manage/tournaments` lists all tournament types. Weekly internal All-Stars tournaments need no Event.


## Principle
Rankings are derived from tournament/result records. Do not use opaque manually updated counters as the primary source of truth.

## Ranking table ordering and sorting
Ranking tables must be sortable by meaningful displayed columns.

Default ordering on every child/player ranking page is by the canonical **place/rank ascending**:
- place 1 first
- then place 2
- then place 3
- and so on

The default view must never appear in incidental API/insertion order.

Users may change the sort by interacting with sortable column headers and may reverse ascending/descending order where meaningful.

Sorting the view does not change the canonical ranking calculation or persisted tournament data.

In team-specific All Stars player ranking tables, the **entire team-player row is clickable** and opens that player's public All Stars profile page. The name may also render as a semantic link, but it must not be the only clickable target.

Club/regular ranking rows remain non-profile links because club players do not have public individual pages.

## Regular / club national ranking
- Applies to regular/club points, including All-Stars Players who participate in those tournaments.
- Uses regular/club tournament results only.
- Accumulates across the entire lifetime of the player.
- Does not reset by Season.
- Does not reset each September.
- Uses the retained one-time historical baseline; no importer remains.

## All Stars team-player ranking
Team-related scoring is separate from regular club scoring.

Internal team tournaments contribute to the **ranking inside that player's team**.

The team page does not have a separate ranking tab.

Team-specific ranking fields are shown directly in the unified **חברי נבחרת** table:
- **מיקום**
- **שם מלא**
- **עיר**
- **מספר שחקן**
- **נקודות**
- **טורנירים**

In RTL, **מיקום** appears immediately to the right of the player name.

Default sort is canonical position ascending. Players without ranking data remain visible in the member table.

There is no product-level **overall All Stars player ranking across different teams**. Do not calculate, display or expose a cross-team individual All Stars ranking.

Completed inter-team encounters contribute to the represented team's individual totals under the bench rules below.

## Team standings
Official standings derive from completed inter-team meetings, not training. Rank by cumulative real individual match points; bench points never count for the team. See inter-team score domains below and [meeting rules](../INTER_TEAM_MEETINGS.md).

## Team competition year
Team competitive scoring resets once per year, around September 1, through an explicit super-admin action such as:
**התחל שנה חדשה / אפס ניקוד נבחרות**

The reset:
- must not delete historical tournaments/results
- must preserve previous-year team standings/history
- opens a new team competition year with zeroed derived standings

Do not couple this annual reset to badge Seasons.

## Seasons do not reset ranking
Badge Seasons have no scoring reset semantics.


## Historical regular ranking baseline (November 2026)

The owner's historical Excel contains aggregate lifetime points and participation counts, not per-tournament results. This approved import is a one-time opening-balance exception to the event-derived ranking rule. Do not create fake tournaments, placements, event history or best-rank data.

The imported ranking baseline is through **2026-11-16** local Israel date. Only later completed regular tournaments may add to it; earlier DB tournament results must not be double-counted. The source has no city or participant IDs. Import creates canonical regular Players with missing city flagged as historical-import records, and links existing Players (especially existing All-Stars team players) only after review of a live identity-matching report. Never guess ambiguous identities or recreate an existing All-Stars player. Imported `HistoricalRanking` records link to canonical Players for future scores.

The default national ranking page **excludes imported All-Stars players**. A checkbox **הצג שחקני All-Stars** includes them as grey/muted rows marked **All-Stars**. This is not an overall cross-team All Stars competitive ranking. Ranking places are computed from descending cumulative points among the currently eligible cohort, with dense shared positions for equal points and participations, Hebrew name and stable ID ordering rows inside a tie only, before search or pagination. Search never renumbers the ranking. Imported historical source row numbers/ranking positions are discarded and not persisted.

The table displays **מקום, שחקן, נקודות, השתתפויות**. Search, global column sorting and paging are server-side. Default page size **25**; show previous/next and current/total pages. Changing search, sorting or All-Stars visibility resets to page 1. Remain RTL and mobile-friendly.

### Strict scoring separation for an All-Stars Player who also competes in regular tournaments (2026-11-17)
Player identity is shared; **competitive score is not**. The import CSV's historical points and participations are *regular/quarterly tournament* totals even when `isAllStars=true`. They belong exclusively to the national **regular** ranking baseline. Existing and future team-internal `team_internal` scores remain part of the **within-team All-Stars ranking** and must not be added to the national regular score. Inter-team `inter_team` competition has its own team standings and also must not flow into national player scores. New regular tournaments add to the same ordinary baseline by Player ID, regardless of whether the player belongs to All-Stars. The All-Stars visibility checkbox only controls whether these **regular points** are shown on the national ranking; it never shows or imports internal team points. National regular ranking is lifetime; internal team ranking follows its independent competition-year semantics.

## Ranking freshness and national tie-break (2026-11-25)
Above the national table show only the date and title of the newest included regular tournament (owner clarification: do not display a separate last-update line because results are derived immediately). The API retains the saved source timestamp for compatibility; the historical source's latest confirmed competition is אליפות ישראל, July 2026, month precision only. Do not change the November snapshot deduplication cutoff or invent a day. Upcoming tournaments, team tournaments and empty results do not extend national coverage. Team standings show the latest persisted update of completed official current-year meetings counted in the standings; no completed results means טרם עודכן. National positions follow the dense shared rank rule below. Team standings and individual internal tournament tie-breaks are unchanged. Source timestamps are read-only and survive reloads; legacy timestamps are record-level, so non-result edits to a completed source may advance the displayed date. Permanent deletion/reopening can remove a source timestamp; an immutable change audit would be a separate enhancement.

## Owner correction — dense shared national positions (2026-11-26)
This supersedes every earlier unique-rank/alphabetical tie-break rule. Order by points descending then participation descending. Equal points and participation share the same dense position; increment position by one only when either value changes (1,2,2,3). Hebrew name and stable ID determine display order inside a tie only. Calculate before search/paging; top movers use the same dense ranks. Add a separate unlabeled, non-sortable serial column numbering displayed rows 1..N across loaded batches. Keep team/tournament rankings unchanged. Distinguish loading and errors from confirmed empty results.


## 2026-11-30 — inter-team score domains (supersedes earlier exclusions)
Team standings use cumulative real individual match points (3/1/0), and real match counts, wins, draws and losses. Sort by points only; equal points share rank. No game differential. Home displays points only alongside team and position. Personal meeting standings and within-team rankings include three points per completed bench round only for players with at least one completed real match in that meeting. Bench-only and absent players earn nothing and are excluded from meeting standings. Historical round participation, not current roster selection, controls eligibility; removal affects future rounds only. Bench points never affect team score, team standings or meeting winner. Public individual rows show the historical team logo. Completed meetings contribute to within-team rankings only for the represented team; derive totals from saved rounds to avoid double counting.

## 2026-12-17 — national rank movers by event
Compare current canonical national ranks against ranks excluding all contributing completed regular tournaments with the latest contributing event ID (ordered by tournament date, not result-edit time). Archived and empty tournaments do not select an event. When no contributing tournament has an event ID, fall back to the latest standalone tournament. Existing eligibility, ties, search and paging semantics remain unchanged.
