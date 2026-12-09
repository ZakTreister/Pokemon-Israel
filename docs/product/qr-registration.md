# Club tournament management

The standalone QR profile enrollment flow has been retired. For current ticket check-in and Google Sheets enrollment, see [registration integrations](registration-integrations.md). Previously registered players and results remain valid.

## Club event creation and management

Regular/club tournaments have **unlimited participants**. The creation form has no capacity field, and staff registration and legacy User enrollment ignore any old `maxParticipants` caps for club tournaments. Team tournament participant limits remain unchanged.

Club events are scheduled by **date only**, without event time. New and edited event dates are represented using an Israel calendar day (stored at UTC noon for stable display). Registration and lifecycle checks use calendar-day comparisons rather than times. The regular event detail page shows no hour.

Admins can edit the event title, description, date, location and image directly on `/manage/tournaments/regular/:id`. Judges cannot edit tournament metadata.

## Starting a club tournament (staff)

The club/tournament management view offers **התחל טורניר** to logged-in Judges and Admins. A single server-side atomic transition:

1. Reads canonical `clubRegistrations[].player` IDs, plus any legacy registered `User.player` links.
2. Refuses to start if any legacy User lacks a linked Player, any canonical identity is duplicated, or fewer than two eligible club Players are registered.
3. Shuffles eligible Players using the shared Swiss `generatePairings` service, creates round 1 including a randomized bye if necessary, and persists that round exactly once with a tournament-revision compare-and-set.
4. Switches the event's engine to `swiss-v1`, `phase: running`, `source: live`. Closes registration paths. All-Stars entrants retain membership; club points belong to the national ranking.
5. Navigates to `/manage/tournaments/regular/:id/rounds`, reusing the complete existing Swiss rounds UI with a club-specific API adapter. Judges/Admins may enter results, create later rounds, cancel the latest, manage next-round participants, and close the tournament. On the event day during a running club tournament, place the existing **קליטת מאחרים** link next to **עריכת צימודים** when those round actions are shown; otherwise retain access in the tournament header. Reuse the existing participant-manager route and preserve server-side admission rules.

The internal-team endpoints are still restricted to `type: team_internal`. Club round endpoints are separately scoped to `type: quarterly`; they cannot be used to alter a team event.

A started club event remains editable by Admins for its metadata through `/manage/tournaments/regular/:id`; modifying round outcomes is done through the rounds UI.

**Known migration boundary:** Legacy `User` registrations that have no linked canonical `Player` are not silently converted or omitted. Staff will receive a clear blocking message to reconcile those identities before starting. No child login is created automatically.

The reusable Swiss engine uses 3/1/0 match scoring with OMP/GWP/OGP and persists round 1; all club final standings are sent to the regular national ranking, not the All Stars/team ranking.

## Unified club participant management

On both Admin and Judge club-tournament pages, the **single** participant list combines legacy `participants[].user` and `clubRegistrations[].player`, resolves legacy `User.player` / reverse `Player.user` identities where possible, and shows the canonical Player name. Legacy entries that cannot be matched to a Player are visibly flagged as needing reconciliation before Swiss start.

- `GET /api/tournaments/:id/club-participants` returns the combined `registered` list and `available` club Players. The available list includes active regular and All-Stars Players (`playerType: quarterly` or `team`) not already registered via either mechanism and excludes linked staff (admin/judge) accounts. Never use `/api/users` as a child picker.
- `POST /api/tournaments/:id/club-participants` accepts only an existing eligible `Player` ID; it checks canonical duplicate identity and performs a revision-guarded append to `clubRegistrations`.
- `DELETE /api/tournaments/:id/club-participants/:source/:registrationId` removes a registration from the correct historical backing array without deleting the Player or User identity; the visible list remains unified.
- The list and add/remove controls are identical for Judges and Admins. Ordinary registration closes at start; event-day late admission is documented in [registration](registration-integrations.md). Staff accounts cannot register as club competitors through legacy endpoints.

Tournament storage and legacy result compatibility remain intact; no migration is applied to prior registration records.
