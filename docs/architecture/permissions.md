# Permissions

This document is the authoritative current role matrix.

Backend authorization is mandatory. Frontend visibility is only a UX layer and must not be treated as security.

## Roles

### Admin
Highest management role for the current product.
Owns league configuration, teams, players, historical data, destructive actions, badges/Seasons and tournament administration.

### Judge
Operational role for running tournaments.
A judge is **not** a team/player administrator.

A judge may be assigned as the teacher of one or more teams. This relationship does not change the judge's authorization role or grant any admin-only mutations.

### Content editor (`content_editor`)
Content-only management with existing password login or a single revocable API token. May create, edit, publish and unpublish updates and content pages; edit static text (All Stars and rankings), gallery metadata and event marketing fields (title, description, HTML/mobile HTML, field-news visibility, featured); attach verified content media and change gallery visibility. May link updates to public teams/events as editorial metadata. Cannot create/delete events, change event dates/category/status/opening round/tournament associations, permanently delete records/assets, manage site settings, access private player photos or operate any tournament, player, integration or user management action. Content page-specific navigation flags remain editorial metadata.
The backend content-operation allowlist applies to both editor login and API tokens; only login JWTs may read their own auth profile and the aggregate site statistics report (read-only; no individual visitor data). Admins may also read the report; judges, players and editor API tokens may not. Admins issue/rotate/revoke one token per editor through user management. Tokens are 256-bit random secrets; only SHA-256 hash and last four characters are persisted. Role change/removal invalidates access. No new environment variables. The same allowlist generates OpenAPI at `/api/openapi.json`; see [agent setup](content-api.md).

## Permission matrix

| Action | Admin | Judge |
| --- | --- | --- |
| View teams and rosters | Yes | Yes, read-only |
| Create/edit/delete/deactivate team | Yes | No |
| Upload/change team logo | Yes | No |
| Upload/change/remove player photo | Yes | No |
| Assign/change team teacher | Yes | No |
| Create/edit/delete/deactivate player | Yes | No |
| Assign/unassign/transfer player | Yes | No |
| Change permanent roster | Yes | No |
| Open/start a tournament | Yes | Yes |
| Manage participants for next uncreated tournament round | Yes | Yes — tournament participation only |
| Enter live match result | Yes | Yes |
| Correct result while tournament is active | Yes | Yes |
| End/advance round | Yes | Yes |
| Generate next round | Yes | Yes |
| Finish/close tournament | Yes | Yes |
| Operate other live tournament controls required by the event | Yes | Yes |
| Edit completed/historical tournament data | Yes | No |
| Soft-delete tournament | Yes | No |
| Permanently hard-delete tournament | Yes | No |
| Manual historical internal-team tournament entry | Yes | No |
| Manage badge definitions, including badge image | Yes | No |
| Award/manage badges | Yes | No |
| Remove/revoke awarded badge | Yes | No |
| Transition badge Season | Yes | No |
| Soft-delete badge Season | Yes | No |
| Annual team-year reset | Yes | No |
| Manage league/system configuration | Yes | No |

## Important distinction: roster vs tournament participants

A judge may manage the live tournament's participant selection for the **next uncreated round**, both before round 1 and while a later current round is running.

That action changes tournament participation only. It must not rewrite an already-created round or change the permanent team roster.

It must not:
- remove the player from the All Stars team
- deactivate the player
- change the permanent roster
- modify the Player/Team relationship

## Completed tournaments

Once a tournament is closed/completed, the judge's score and tournament-structure mutation permissions end. Staff may operate the unified local prize wheel from the management dashboard for live tournaments of any type that closed today in Israel. It never edits results or persists raffle state; the backend exposes read-only completed tournament summaries and existing standings.

Any later administrative correction, soft/permanent deletion or historical operation is admin-only.

## UI behavior

For judges:
- hide or disable team/player configuration controls
- do not show historical manual-entry actions
- do not show tournament deletion controls
- do not show badges/Season administration
- show only controls required to open and operate a tournament

Read-only team/player information may still be shown when it helps the judge identify participants or open an event.

## API behavior

Every admin-only mutation must enforce role checks on the server.

A judge calling an admin-only endpoint directly must receive an authorization failure even if the frontend normally hides that control.


### Player deletion behavior
Admin may soft-delete/archive players. Judge may not.

Player deletion must preserve historical tournament/results integrity; do not hard-delete referenced historical Player records as part of the normal UI flow.


## Club attendance and registration

Judges and administrators may enroll existing eligible Players into open club tournaments and mark attendance using the current ticket scanner. The retired QR profile-creation flow is no longer available. General Player mutations remain admin-only, except for the separately scoped trial-player intake below.

## November 2026 — trial-player intake exception

| Trial membership action | Admin | Judge |
| --- | --- | --- |
| Search eligible unassigned team-type Players for a live internal tournament | Yes | Yes |
| Create or attach a trial Player to an open live internal tournament | Yes | Yes, only through the bounded tournament-specific intake endpoint |
| Promote a trial player to permanent team member | Yes | No |
| Dismiss a trial player from a team after the active tournament closes | Yes | No |

The trial intake endpoint validates team identity, tournament lifecycle and expected revision, applies roster locking and never permits transfer from another team. It is **not** a general-purpose Player creation/assignment permission for judges.
