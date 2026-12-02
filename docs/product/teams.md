# Teams

> **November 2026 event-hub specification overrides conflicting Stage A details below.** See [event-hub-rollout.md](./event-hub-rollout.md). Public `/tournaments` lists Event records; staff `/manage/tournaments` lists all tournament types. Weekly internal All-Stars tournaments need no Event.


## Team entity
An All Stars team has at least:
- name
- optional logo / emblem
- active state
- one assigned teacher
- roster of team players

Team names must remain uniquely normalized as in the existing model.

## Team logo upload
Team logos use the shared AWS S3 upload/storage capability defined in `docs/architecture/media-upload.md`.

Requirements:
- the team logo is optional; team creation/editing must succeed without a logo
- admin can upload a logo during team creation/editing
- admin can replace or remove the logo
- judges may view but may not change permanent team media
- new logos are stored under `public/teams/<team-id>/...`
- public team surfaces use the CloudFront media URL derived from the stored key
- persist provider-neutral storage metadata; new code must not depend on Cloudinary `publicId`
- reuse the shared image-upload component and normal preview/progress/error behavior
- preserve legacy team logo URLs while migrating existing records; do not break existing logos merely because storage provider changes

## Creating and managing teams
- Team configuration is admin-only.
- Judges may view team information as needed to open/manage tournaments, but may not change team settings.
- Only admin may create, edit, activate/deactivate or delete a team.
- Only admin may upload/change a team logo.
- Only admin may assign or change the team's teacher.
- Only admin may add, edit, transfer, assign, remove or unassign players from a team roster.
- Team creation is NOT blocked by an active Season.
- General team/roster administration is not globally locked because a Season is active.
- A player may belong to only one active team at a time.
- Do not deactivate a team while active players are still assigned to it. Require transfer/unassignment first.

## Team teacher
Every active All Stars team should have one assigned **מורה**.

Data/validation:
- store the teacher as a reference to the staff User record
- the referenced user must currently have role `admin` or `judge`
- this is a one-teacher-per-team relationship; one teacher may teach multiple teams
- teacher assignment/change is admin-only
- do not expose the teacher/staff identity in public team DTOs unless a later product decision explicitly makes teachers public
- existing legacy teams without a teacher must remain readable, but management should make the missing assignment visible and allow admin to assign one
- new team creation should require selecting a teacher

Permissions:
- teacher assignment does not grant new global permissions
- an admin teacher keeps admin permissions
- a judge teacher keeps judge permissions
- a judge teacher may use the same live-tournament operational actions already allowed to judges, but still may not edit the permanent team configuration or members

Management UI:
- show the assigned teacher in management team summary/details
- admin changes the teacher from the team **הגדרות נבחרת** area rather than as a prominent list-card action
- teacher picker lists eligible staff users (admin/judge) only

## Management label
The management navigation label is **נבחרות All-Stars**.
Do not use **נבחרות וסגלים** as the primary label.

## Team-list primary actions
The main team-management list should optimize for the common operational task and avoid presenting all team administration as equally important.

Each team card should expose at most these common actions directly:
- **התחל טורניר** — the primary action when no open internal tournament exists
- **המשך טורניר** — replaces **התחל טורניר** when an open tournament exists
- **חברי נבחרת** — secondary navigation to the team page/details

The team name/card itself may also navigate to the team page so navigation does not require another large button.

A team must never be offered a second simultaneous live internal tournament.

The **התחל טורניר** / **המשך טורניר** action is the single visually dominant action.

Do not put low-frequency administration beside it as equal-size primary buttons.

Move low-frequency admin actions such as:
- edit name/logo
- change teacher
- activate/deactivate team
- historical data entry/maintenance

into the team page's **הגדרות נבחרת** / secondary actions area. Very rare/destructive operations may live under a compact **עוד פעולות** menu.

Permanent configuration controls remain admin-only. Judges may use the tournament-start action according to live-tournament permissions.

See `docs/product/internal-tournament-ui.md`.

## Team-management list density
The main `/manage/teams` page is a team overview, not a permanently expanded child directory.

For each team card:
- show the team summary and player count without automatically rendering every child
- if the inline member list is retained for quick admin actions, place it under a disclosure labeled **חברי נבחרת (N)**
- that disclosure is **collapsed by default** on every page load
- expanding one team must not require expanding all teams
- the collapsed state must remain compact on mobile
- existing inline member actions such as remove/unassign may remain inside the expanded area
- do not eagerly create a long page containing every child from every team

User-facing team-management copy should use **חברי נבחרת** instead of **סגל**. The technical/domain term `roster` may remain in code and architecture where appropriate.

## Team page
The team page is the home for team information and less-frequent team administration.

It should organize content into clear tabs/sections rather than a long row of action buttons.

Primary team tabs:

### חברי נבחרת
Use one unified active-team-member table. Do **not** keep a separate **דירוג וסטטיסטיקה** tab/view.

The unified table includes:
- **מיקום**
- **שם מלא**
- **עיר**
- **מספר שחקן**
- **נקודות**
- **טורנירים**

In RTL, **מיקום** appears immediately to the right of the player name.

Default ordering is canonical team rank ascending (place 1 first). Team members without ranking history remain visible in the table with empty/zero ranking fields as appropriate.

The ranking information is the ranking inside this team only; there is no cross-team overall All Stars player ranking.

The entire player row/card remains navigable to the public team-player profile where applicable.

For admin, row-level member management belongs here:
- **עריכת שחקן**
- **הסרה מהנבחרת**

Keep these as compact contextual actions (for example a small action control or accessible `עוד פעולות` menu) rather than large peer buttons.

Editing from this team context edits the Player record (including team-player fields such as name, city and player number). Removing unassigns the player from the team; it does not delete the Player record. Preserve confirmation for removal.

Additional team areas:
- **היסטוריית טורנירים**
- **הגדרות נבחרת** for admin-only configuration

Do not show a separate **דירוג וסטטיסטיקה** tab.

The page header shows team logo/name and the relevant primary tournament action.

Admin-only **הגדרות נבחרת** contains configuration such as name/logo, assigned teacher and active state.

Historical internal-tournament entry belongs with the tournament-history/secondary administration context rather than as a prominent everyday button.

Avoid creating separate large buttons merely to navigate between sections that can be represented as tabs/sections within the team page.

Team-specific subpages/history should preserve the **נבחרות All-Stars** navigation context.
Entering the actual tournament-management screen may switch to the Tournament context.
Always provide a visible back-navigation action.

## Internal tournament launch
Opening an internal tournament from the team page must:
- first resolve whether an open live internal tournament already exists for that team
- if one exists, open that tournament instead of creating another
- otherwise create a `team_internal` tournament linked to that team
- preload all active players currently assigned to the team
- allow the judge to manage which eligible team players participate in the next uncreated tournament round
- before round 1 this defines round-1 attendance; after play starts it may still be changed while the current round runs
- participant changes never alter an already-created round and never alter the permanent team roster

## Team creation on mobile
The create-team form must be intentionally responsive:
- no awkward compressed horizontal layout
- fields stack cleanly on narrow screens
- image/logo upload remains usable
- primary actions remain prominent and reachable

## Team statistics
When inter-team competition exists:
- games/matches played = completed official inter-team encounters in which the team participated
- win rate = won completed inter-team encounters / completed inter-team encounters * 100
- draws count as played but not won

Do not derive team win rate from internal tournaments.

## Team history
History must be preserved across team competition years:
- the team identity/name as needed for historical display
- roster membership for that year
- year-specific team standings/statistics
Historical data must not be lost when a new competition year starts.


## Team-page player edit action
In management context, every player row in **חברי נבחרת** exposes an explicit admin-only **עריכת שחקן** action/link.

It opens the canonical Player edit flow and remains independent from whole-row navigation to the public player profile.


### Managed team player edit action
In management context, each row in **חברי נבחרת** includes an admin-only compact **עריכת שחקן** action/link.

The action opens the canonical Player edit flow for that Player. It must remain independent from the row's public-profile navigation and should preserve the current team as the return/context destination where practical. Do not duplicate player-edit business logic inside the team page.


## Teams management list presentation
In **ניהול → נבחרות All-Stars**, each team summary/card/row must show the team's current logo/image when one exists.

Requirements:
- use the existing canonical team logo/media field
- keep a sensible neutral placeholder when no logo exists
- do not require a logo in order for the team to render correctly
- preserve responsive layout and compact management density

For admin, each team summary/card/row must also expose a clear **עריכת נבחרת** action.

The edit action opens the existing canonical team settings/edit flow for that team. Do not create a second independent team-edit implementation.

Judges may view team identity/logo but must not see or use the edit action.


## Shared team editor dialog
The approved **עריכת נבחרת** experience is a reusable dialog, not a separate page.

Create one canonical reusable `TeamEditDialog` that can be opened from:
- **ניהול → נבחרות All-Stars**
- the managed team page

The dialog edits the team's core settings:
- team name
- optional logo/image
- assigned teacher
- active/inactive status when this status is exposed as part of team settings

Architecture:
- keep the dialog UI reusable
- keep form/loading/upload/save state in a reusable team-edit controller/hook where useful
- keep persistence/API calls in the existing teams service/Redux layer
- do not duplicate the same edit form in `ManageTeams`, `TeamPage` or `TeamAdministration`

The dialog should close after a successful save and refresh the calling surface's canonical team data.

Roster/player assignment operations are not part of `TeamEditDialog`; keep them in their appropriate team-management context.

## November 2026 — trial players for internal team tournaments

An authorized tournament operator may add a **trial player** directly from the internal tournament's participant-management area before or during an open live tournament. The player may be a new canonical team-type Player (no child login and no initial player number required) or an existing unassigned team-type Player selected after a name search. Never silently transfer a Player from another team's roster or reuse a regular/quarterly Player identity. Check duplicates when creating a new Player.

A trial is attached to the selected team with `teamMembershipStatus: trial`, and added to the upcoming/uncreated round's saved participant selection. Past rounds/results remain unchanged. Trial players are listed with a **שחקן ניסיון** marker and may appear in the team's live roster and ranking while their trial membership remains. Judges may add trial participants only through the scoped live-tournament route; permanent membership decisions are administrator-only.

The administrator may **confirm** the trial into permanent team membership (requiring the approved player number) or **dismiss** it from the team, leaving the canonical Player active and unassigned, with a `dismissed` membership marker. Dismissals are blocked until the team's live internal tournament closes to avoid clashes with in-progress pairings. Dismissed players disappear from the current team roster and team ranking, but their Player record, historical matches, completed standings and tie-break evidence remain intact. Team ranking totals must only aggregate internal tournaments **belonging to the selected team**, never carry another team's past results across a transfer.

Ordinary remove/unassign must not silently bypass the trial approval/dismissal flow; use the explicit trial-resolution route.

### Teacher overview response
The authenticated judge overview (`/api/teams/overview`) resolves the assigned teacher reference to the same `{id, name, role}` shape as the management team list. Return only the requesting judge's assigned teams; never expose credentials or change the public team DTO. The shared operational card must display the actual assigned teacher rather than a missing-assignment message.

## Teacher profiles on All-Stars

An admin can upload or remove a user photo and edit an optional description in the user editor. The public All-Stars page shows assigned staff teachers on active teams and displays their name, team, and any saved photo and description.
