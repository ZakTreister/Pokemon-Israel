# CardSchool IL — Version Tracker

This file is the canonical implementation-version tracker for approved product/spec work.

## Versioning rule

Use calendar versions in the form `YYYY.MM.N`, for example `2026.10.1`, then `2026.10.2`.

Rules:
- One approved specification batch gets one new version number.
- Product/architecture docs remain the detailed source of truth; this file defines the implementation batch and status.
- A version moves through `PLANNING` → `READY_FOR_DEVELOPMENT` → `DEVELOPED`.
- Codex implements the requested version and updates this file in the same implementation PR.
- When finished, Codex marks the version `DEVELOPED`, records the PR URL, final SHA, verification, and known gaps.
- A new version starts only after the previous version is marked `DEVELOPED`, unless the product owner explicitly queues another version.
- Clarifications made before development begins may update the current pending version scope, but may not create hidden untracked requirements.

## Previous developed version

**Version:** `2026.10.1`  
**Status:** `DEVELOPED`\
**Previous developed baseline:** repository implementation before version tracking began  
**Implementation PR:** [Create/review work → main](https://github.com/ZakTreister/Pokemon-Israel/compare/main...work?expand=1) — create-PR fallback; actual PR URL pending.\
**Implementation commit:** `840af32aad4579814fc7e10ac206d589d2bb451c`\
**Developed on:** `2026-10-11`

### Scope

#### 1. Team-player number and team-page player management
- add canonical `playerNumber` for All Stars/team players
- require it for new team players; preserve legacy records without it for backfill
- global **ניהול → שחקנים → הוסף שחקן נבחרת** requires selecting an active team and assigns the player in the same flow
- team page **חברי נבחרת** shows full name, city and player number
- admin can edit a team player from the member row
- admin can remove/unassign a player from the member row without deleting the Player
- **דירוג וסטטיסטיקה** shows position, name, points and tournaments in canonical team-rank order

#### 2. Live tournament participant editing
- rename existing **דירוג ותוצאות** to **טבלה** without changing its behavior
- add **משתתפים** beside it
- reuse the checkbox participant/team-member selector where practical
- before round 1, selection defines round-1 participants
- while a current round runs, selection defines the next uncreated round
- participant edits never rewrite already-created pairings/results
- late joiners start next round with 0 match points for missed rounds
- unchecked players keep historical results/standings impact and are excluded from future pairing
- eligible players may be re-added for a later round
- tournament participant changes never change permanent team membership
- preserve historical participant snapshots and store the future eligible set separately
- keep structural concurrency safe and do not break unrelated match drafts/saves

Manual pairing override/editing is explicitly **not** part of this version.

#### 3. Public Events mirrors management Tournaments
- public **אירועים** uses the same compact tournament-list visual language as management **טורנירים**
- reuse shared filter/list/summary primitives where sensible
- keep public PageHero/chrome
- remove the separate oversized image-card-grid presentation
- public actions remain details/registration/results only
- never expose management-only actions

#### 4. Remove overall cross-team All Stars individual ranking
- All Stars individual ranking is team-specific only
- remove remaining `overallRanking` UI/API dependencies
- public player profile shows team-specific ranking only

#### 5. Route navigation starts at the top
- implement one central React Router/layout scroll-to-top behavior for route changes
- include Link/NavLink/programmatic navigation/clickable rows/cards/back-forward
- do not reset scroll for same-page state changes
- preserve explicit hash/anchor behavior

#### 6. Homepage hero trading cards: touch drag + approved artwork
Keep all three hero trading cards at their current sizes.

Interaction:
- on touch/mobile, users can drag/swipe the cards horizontally with a finger
- use lightweight natural snap/settling behavior
- mouse/trackpad drag may follow the same interaction where practical
- do not substitute automatic floating animation
- respect `prefers-reduced-motion`
- preserve the existing hero layout and card dimensions

Artwork:
- center/main card uses the site's existing Pikachu image asset
- one side card uses a Poké Ball illustration
- the other side card uses a trophy illustration
- do not enlarge the center card or otherwise change relative card sizes


#### 4. Team management: show image and edit action
In **ניהול → נבחרות All-Stars**:

- each team summary/card/row shows the current team logo/image when one exists
- show a neutral placeholder when no logo exists
- team image remains optional
- add a clear admin-only **עריכת נבחרת** action
- reuse/open the canonical team edit/settings flow; do not duplicate team-edit logic
- judges can view the logo but cannot edit the team
- preserve **התחל טורניר / המשך טורניר** as the primary action; **עריכת נבחרת** is secondary


#### 5. Reusable Player editor and dialog layout
Refactor the current Player editing implementation so it can be opened from multiple management contexts without duplicated logic.

Architecture:
- shared canonical `PlayerEditDialog` / player form UI
- reusable player-edit state/controller/hook for form state, validation, upload/save lifecycle
- keep persistence calls in the existing player service/Redux/API layer
- **ניהול → שחקנים** and the managed team page both open the same editor
- do not put React UI inside an API service

Layout:
- dialog must not overflow the viewport
- use a viewport-bounded max height with internally scrollable body
- keep header/close and save/cancel reachable
- desktop: suitable fields in a two-column grid
- mobile: one column
- long description/media/Pokémon controls may span both columns

#### 6. Additional All Stars player fields
Add these optional fields to the shared team-player editor.

**תאריך הצטרפות / ותק**
- persist optional date-only `joinedAt`
- reject future dates
- calculate/display user-facing **וותק** from this date
- do not store an aging free-text tenure value

**דק אישי**
- optional personal deck image
- upload/replace/remove using the shared AWS S3 image uploader
- separate from profile photo
- use a distinct `player-deck` purpose and public player deck namespace
- may appear on the approved public All Stars player profile

**עד 6 פוקימונים**
- initially show one compact Pokémon-name field
- allow adding/removing fields up to 6
- English letters and spaces only
- trim and collapse repeated spaces
- URL slug: lowercase + spaces → hyphens
- image URL is derived from:
  `https://r2.limitlesstcg.net/pokemon/gen9/<pokemon-name>.png`
- add tooltip/help text explaining the naming restriction and example
- persist normalized Pokémon names, not derived image URLs



#### 7. Shared team edit dialog
The approved **עריכת נבחרת** action opens a reusable dialog rather than navigating to a separate page.

Requirements:
- implement one canonical `TeamEditDialog`
- open it from **ניהול → נבחרות All-Stars**
- reuse the same dialog from the managed team page
- edit core team settings: name, optional logo/image, assigned teacher and active status when applicable
- keep roster/player assignment/removal outside this dialog
- reuse existing teams service/Redux persistence
- do not duplicate form state/edit logic in multiple pages
- successful save closes the dialog and refreshes canonical team/list data without a full-page reload


#### 8. Complete Updates / News
Complete the existing Updates capability as the canonical News system.

Fields:
- **כותרת** — required
- **תיאור** — optional
- **תמונה** — optional
- **קריאה לפעולה** — optional CTA button text
- **קישור קריאה לפעולה** — optional CTA destination URL

Compatibility:
- preserve existing `content` records and treat them as description content
- do not create a second News model

Management:
- make create/edit/delete fully functional through the existing API/service
- delete requires confirmation
- title is trimmed and required
- CTA text and destination form one optional action: if either is supplied, require both
- CTA destination must be a valid `http://` or `https://` URL
- use shared Modal/Dialog
- image upload uses shared S3/ImageUpload with an `update-image` purpose
- successful mutations update/refetch canonical state without full-page reload

Public:
- News list/full post show image when present
- show description/content
- show an explicit CTA button only when both CTA text and destination exist
- use the exact CTA text entered by the manager
- external CTA destination opens safely in a new tab
- homepage news banner/latest-update continue using the same Update records
- homepage **העדכון האחרון** uses the update's configured title/description/image/CTA rather than hard-coded CTA text


#### 9. Server-side pagination for Players management
**ניהול → שחקנים** must not fetch the full Player collection.

Requirements:
- implement real server-side pagination
- default page size: **25**
- Players API returns current-page rows and pagination metadata: total, page, pageSize and totalPages
- apply existing authorization/role visibility, type filter and text search before pagination
- use a stable deterministic sort
- changing search/filter resets to page 1
- next/previous page fetches only the requested page
- do not implement client-side fake pagination over a full fetch
- after create/edit/delete, refresh the current page; if deleting the last row makes the page invalid/empty, move to the previous valid page
- show clear previous/next navigation and page context in the management UI


#### 10. Regular players use city, not club
Remove the regular/quarterly-player `club` field and use canonical **עיר / `city`** for both player types.

Requirements:
- regular-player create/edit forms show **עיר**
- remove **חוג** from player forms and management tables/search where it refers to the Player field
- remove `club` from Player DTOs, create/update payloads and active model/business logic
- no backward-compatibility requirement for legacy `club` data
- regular-player duplicate detection becomes normalized first name + last name + city
- Players-management search uses city rather than club
- regular/quarterly players have no player-photo field/upload in this version
- keep optional player photo only for team/All Stars players


#### 11. Shared registration destination and footer contrast
Registration:
- homepage **הרשמה לחוג הקרוב לביתכם** uses the same centrally configured URL as the floating registration CTA
- approved canonical destination: `https://lp.cardschool.co.il`
- do not hard-code a separate homepage-only URL
- keep the destination centralized in one shared configuration

Footer:
- improve contrast of footer text and links against the existing footer background
- preserve the footer's current structure/layout
- ensure hover/focus states remain clearly distinguishable
- avoid low-opacity essential text
- verify desktop and mobile


#### 12. Tournament pagination and count-only queries
Tournament lists:
- management **טורנירים** uses real server-side pagination
- public **אירועים** uses the same pagination semantics
- default page size: **25**
- return items plus `total`, `page`, `pageSize`, `totalPages`
- apply authorization/public visibility, soft-delete exclusion, type/lifecycle filters and text search before pagination
- stable deterministic sort
- filter/search changes reset to page 1
- do not fetch all tournaments and slice client-side

Count-only optimization:
- where a surface needs only a Player/Tournament count, do not fetch all records
- use a lightweight database count/count-only API or equivalent paginated-total request
- count semantics must match the corresponding list's authorization/filters
- avoid full collection materialization solely for `.length`

Registration:
- `https://lp.cardschool.co.il` is the approved canonical registration destination

### Required verification
Codex must inspect current implementation, follow the detailed docs, add/update relevant tests, run tests, lint and build, and make no unrelated changes.

### Implementation verification

- `npm run test:stage-a`: **PASS** — 25 server tests, no failures or skips. Includes player-number validation/atomic team assignment, legacy backfill, historical participant retention, next-round eligibility, late joins/re-adds, structural conflicts, live synchronization and independent match versions.
- `npm run test:stage-a:ui`: **PASS** — all 8 verification scripts. Includes participant draft preservation/conflict recovery/out-of-order responses, compact public Events, contextual member edit/unassignment, team-only ranking, SPA navigation/anchors/back-forward, required creation fields and hero drag/snap/artwork/reduced-motion behavior.
- `npm run lint`: **PASS** — 0 errors, 4 existing warnings.
- `npm run build`: **PASS** — production Vite build; existing Browserslist, mixed import and bundle-size warnings remain.
- `git diff --check`: **PASS**.
- Supplemental `npx tsc -p tsconfig.app.json --noEmit`: 17 pre-existing legacy type errors, unchanged from baseline; no new errors. This is not the configured build command.

**Known gaps:** No known gaps in the approved `2026.10.1` implementation. PR creation remains pending: GitHub GraphQL and REST requests returned `Forbidden`, including the escalated API attempt. The final GitHub PR creation click is still required. Reuse an existing open `work` → `main` PR if present; otherwise create one using the link above, then replace the fallback with its actual PR URL. The legacy TypeScript errors above remain outside this version's scope.

The implementation SHA identifies the final code/test commit; the following documentation-only commit records this verification and SHA in the same `work` → `main` change set.

### Completion contract for Codex
In the implementation PR for `2026.10.1`, Codex must update this section to include:
- **Status:** `DEVELOPED`
- **Implementation PR:** actual GitHub PR URL
- **Implementation commit:** final implementation SHA
- **Verification:** tests/lint/build results
- **Known gaps:** any remaining gap, or `none`

Codex must return the PR link to the user when finished. If its environment cannot create a PR directly, it must return the direct GitHub compare/create-PR link and clearly state that the final GitHub PR creation click is still required.


---

## Previous developed version

**Version:** `2026.10.2`  
**Status:** `DEVELOPED`\
**Implementation PR:** Not created, as requested. [Create work → main PR](https://github.com/ZakTreister/Pokemon-Israel/compare/main...work?expand=1)\
**Implementation commit:** `a9b993f61d820f21057532f4ff0bdb7f065c7be9`\
**Developed on:** `2026-10-13`

### Scope

#### 1. Merge team ranking/statistics into חברי נבחרת
On the team page, remove the separate **דירוג וסטטיסטיקה** tab.

Use one unified **חברי נבחרת** table with:
- **מיקום**
- **שם מלא**
- **עיר**
- **מספר שחקן**
- **נקודות**
- **טורנירים**

Requirements:
- in RTL, **מיקום** appears immediately to the right of the player name
- default ordering is canonical team rank ascending
- players without ranking data remain visible with neutral/empty ranking values
- preserve full-row navigation to the public player profile
- preserve compact admin edit/remove actions in the row
- use team-specific ranking only; no cross-team overall All Stars ranking
- remove the separate **דירוג וסטטיסטיקה** navigation/tab and any duplicate table/data presentation created solely for it
- reuse the existing shared table/data primitives rather than maintaining parallel roster and ranking tables

#### 2. Replace Cloudinary with AWS S3 generic storage
- Amazon S3 becomes the canonical object store for new uploads
- use the existing production bucket `cardschool-public-prod` in `eu-north-1`
- keep the bucket private with S3 Block Public Access enabled
- use short-lived backend-authorized presigned direct browser-to-S3 uploads
- public objects use the `public/` prefix and are delivered through `https://d1grgd8g6bpbb7.cloudfront.net`
- CloudFront already uses origin path `/public`
- private objects use `private/` and must not be reachable through the public CloudFront distribution
- replace Cloudinary-specific `publicId` assumptions with provider-neutral storage keys/metadata for new uploads
- preserve existing Cloudinary media during migration
- remove active Cloudinary dependency/config only after no active upload path needs it
- keep the storage abstraction extensible for future PDFs, spreadsheets/exports and other managed files

#### 3. Optional team logo upload
- a team does not require a logo
- team creation/editing must work with no logo
- admin can upload, replace and remove a logo when desired
- use the shared uploader/storage service
- new team logos live under `public/teams/<team-id>/...`
- public team UI resolves the image through CloudFront
- judges may view but may not change the logo

#### 4. Optional child/player photo upload
- a Player does not require a photo
- player creation/editing must work with no photo
- admin can upload, replace and remove an optional photo for any Player
- applies to All Stars/team players and regular/club children
- reuse the shared uploader
- team-player photos may be public on the already-approved public player profile
- regular/club child photos remain private and are not included in public APIs/pages
- changing player type must not silently expose a previously private photo
- judges cannot change player photos

#### 5. Optional badge/tag image upload
- a badge does not require an image
- badge creation/editing must work with no image
- super-admin can upload, replace and remove an image when desired
- reuse the shared uploader
- new badge images live under `public/badges/<badge-id>/...`
- normal management flow is file upload with preview rather than manual URL entry

#### 6. Complete seasonal badge system
Implement the currently partial badge feature as a complete Season-aware feature.

Existing behavior to preserve:
- dynamic badge definitions rather than a hard-coded fixed set
- admin-only badge management
- team-player-only badge awards
- active/inactive badge definitions
- earned badges on the public All Stars player profile
- badge Season controls live on the Badges page and do not affect rankings/team/tournament eligibility

Required completion:
- add the active badge Season to every new badge award
- require an active badge Season before awarding
- enforce one award per `player + badge + season`, not one award for the player's lifetime
- allow the same badge to be earned again in a later Season
- preserve legacy awards without Season data
- safely migrate/drop the old lifetime `player + badge` unique-index behavior
- include Season in management award history
- expose public-safe Season name and optional badge image on the public All Stars player profile
- preserve historical awards when a badge is edited or deactivated
- allow super-admin to remove/revoke an awarded badge from a player with confirmation
- implement award removal as soft revocation with `revokedAt` / `revokedBy`; revoked awards disappear from normal/public earned-badge views
- allow re-awarding the same badge in the same Season after the previous award was revoked
- allow super-admin to soft-delete a badge Season
- persist Season deletion metadata such as `deletedAt` / `deletedBy`
- exclude deleted Seasons from normal Season history/listing and active-Season resolution
- deleting a Season preserves its award records but hides the deleted Season name from public player badge display
- if an active Season is deleted, no Season remains active until another is opened
- keep the current no-judge badge/Season mutation rule

#### 7. Optional All Stars profile description and birthday
Add optional profile fields for team players:
- optional `description` / short biography, maximum 500 plain-text characters
- optional `dateOfBirth` stored with date-only semantics

Management:
- admin can set/change/remove both fields in team-player create/edit flows
- neither field is required
- regular/club players are unchanged by this scope

Public profile:
- show description when present
- show calculated current age when date of birth is present
- never expose the exact date of birth in the public API or page
- omit age entirely when date of birth is absent
- reject future dates
- calculate age correctly around birthdays without timezone day-shift bugs

#### 8. Shared image rules
- the upload capability itself is required in this version for team, player/child and badge management even though the images are optional
- JPEG, PNG and WebP
- maximum 5 MB by default
- backend authorization and validation are authoritative
- one reusable image-upload component/service with preview, upload state, replacement/removal and Hebrew errors
- do not expose AWS credentials in frontend code
- do not implement arbitrary unrestricted file uploads in this version

### Required verification
Codex must inspect the current implementation and the AWS storage architecture docs, implement the full approved `2026.10.2` scope, add/update relevant server/UI tests, and run tests, lint and build.

At minimum verify:
- unified team member/ranking table behavior
- presign authorization and upload-purpose validation
- image type/size validation
- storage-key namespace/ownership
- optional team logo upload/replacement/removal
- optional child photo upload and public/private visibility
- optional badge image upload/replacement/removal
- active Season required for new badge awards
- one same-badge award per player per Season, with re-award allowed in a later Season
- legacy badge awards without Season remain readable
- badge award history and public profile include Season/public-safe badge media
- badge revocation removes the award from normal/public views and permits a later re-award
- optional team-player description persists and appears publicly when present
- optional team-player date of birth remains private while public DTO/profile expose only correctly calculated age
- future birth dates are rejected and missing birth date omits age
- Season soft deletion is hidden from ordinary Season history and never counts as active
- awards belonging to a deleted Season remain preserved, with the deleted Season name hidden publicly
- creation/editing of team, player and badge succeeds without an image
- judge mutation denial
- legacy Cloudinary media compatibility

### Implementation verification

- `npm run test:stage-a`: **PASS** — 31 server tests; no failures/skips. Includes real AWS SDK presigned-POST policy verification, purpose/type/size/ownership validation, conditional object verification/promotion, optional team/player/badge media, public/private photo boundaries, legacy Cloudinary compatibility and safe replacement cleanup including historical tournament references.
- Server regressions cover Season-required awards, seasonal uniqueness and legacy-index migration, repeated awards in later Seasons, soft revocation/re-award, active-Season index migration, soft deletion and retained award records, deleted-Season name privacy, biography limits, date-only birthday calculations and public age-only DTOs.
- `npm run test:stage-a:ui`: **PASS** — all 9 verification scripts. Includes the single unified member/ranking table with unranked members and independent row actions, generic direct-upload flow, preview/progress/busy/error/removal states, optional create/edit media and profile fields, preserved in-flight form edits, Season-aware badge presentation and confirmed revocation/Season deletion.
- `npm run lint`: **PASS** — 0 errors; 4 existing warnings.
- `npm run build`: **PASS** — production Vite build; existing Browserslist, mixed-import and bundle-size warnings remain.
- `git diff --check`: **PASS**.
- Supplemental `npx tsc -p tsconfig.app.json --noEmit`: the same 17 pre-existing legacy errors as the baseline; no new errors. This is not the configured build command.

**Known implementation gaps:** none.

**Verification limitation:** live uploads against the production S3 bucket were not exercised because AWS credentials are not bound in this workspace. HTTP integration tests use an injected object-storage provider; the presigned-POST policy test uses the actual AWS SDK signer. Production uses the already-configured Render/AWS resources described in the architecture document.

No PR was created, per the implementation request. The link above opens GitHub's creation form; the final PR creation click remains with the user. The implementation SHA is the final code/test commit; the following documentation-only commit records completion metadata.

### Completion contract for Codex
In the implementation PR for `2026.10.2`, Codex must:
- mark **Status** as `DEVELOPED`
- record the actual PR URL
- record the final implementation SHA
- record tests/lint/build results
- record known gaps, or `none`
- return the PR link to the user

If PR creation is unavailable, return the direct GitHub compare/create-PR link and clearly state that the final GitHub PR creation click is still required.


---

## Last developed version

**Version:** `2026.10.3`\
**Status:** `DEVELOPED`\
**Implementation PR:** Not created, as requested. [Create work → main PR](https://github.com/ZakTreister/Pokemon-Israel/compare/main...work?expand=1)\
**Implementation commit:** `179f90ae78f748f1e96144d93f4927264a3018da`\
**Developed on:** `2026-10-13`

### Scope

#### 1. Player management corrections
- admin can soft-delete/archive Players with confirmation while preserving history
- deleted players disappear from active lists/selectors/public discovery and cannot enter new tournaments/awards
- managed team member rows include admin-only **עריכת שחקן** opening the canonical shared Player editor
- Player creation performs server-backed likely-duplicate warning; both player types use normalized first name + last name + city
- duplicate warning offers **ערוך שחקן קיים** and explicit **צור בכל זאת**

#### 2. Reusable Player editor
- one shared `PlayerEditDialog` used from Players management and managed team pages
- reusable form/controller logic; transport remains in existing player service/Redux layer
- viewport-bounded dialog with internal scrolling
- desktop two-column layout, mobile one column
- regular player fields: first name, last name, city, active status; no photo
- team player fields additionally include city, player number, photo, description, date of birth, join date/derived tenure, personal deck image and up to 6 Pokémon
- Pokémon names allow English letters/spaces only; image URL is derived centrally from `https://r2.limitlesstcg.net/pokemon/gen9/<slug>.png`

#### 3. Player data cleanup and pagination
- remove regular-player `club`; both player types use canonical `city`; no backward compatibility required
- **ניהול → שחקנים** uses server-side pagination, default 25
- role/type/search filters apply before pagination
- response includes `total`, `page`, `pageSize`, `totalPages`

#### 4. Team management corrections
- **ניהול → נבחרות All-Stars** shows team logo/image with neutral placeholder
- add admin-only **עריכת נבחרת**
- implement one shared `TeamEditDialog` used from team list and managed team page
- dialog edits core team settings: name, optional logo, teacher and active state
- roster/player assignment stays outside the dialog

#### 5. Updates / News completion
- existing Update model remains canonical News model
- required title
- optional description
- optional image via shared S3 upload
- optional CTA consisting of button text + destination URL; if one is supplied, require both
- CTA destination validates `http://` / `https://`
- management create/edit/delete actually persist and use shared dialogs; delete requires confirmation
- homepage **העדכון האחרון** uses manager-configured title/description/image/CTA, including exact CTA button text
- preserve legacy `content` as description content

#### 6. Tournament pagination
- management **טורנירים** and public **אירועים** use server-side pagination
- default page size 25
- type/lifecycle/search/visibility/soft-delete rules apply before pagination
- response includes `total`, `page`, `pageSize`, `totalPages`
- filter/search changes reset to page 1
- page navigation fetches only requested page
- do not load all tournaments and slice client-side

#### 7. Count-only optimization
- when UI needs only a Player/Tournament count, do not fetch full entity collections
- use canonical pagination `total` metadata or a lightweight count-only query
- keep authorization/filter/deletion semantics identical to the corresponding list
- avoid N+1 count requests where summary DTOs can include the required count

#### 8. Registration URL and footer contrast
- approved canonical registration URL is `https://lp.cardschool.co.il`
- homepage registration CTA and floating registration CTA use the same shared configuration value
- improve footer text/link/hover/focus contrast without changing footer structure

### Required verification
Codex must inspect current code first and follow the detailed product/architecture docs.

During implementation:
- work in coherent feature batches
- after each batch run only tests/checks relevant to that feature
- do not run the full test suites, full lint or production build after every feature
- extend existing relevant tests where practical and avoid redundant coverage
- make no unrelated refactors

After the full `2026.10.3` scope is implemented:
- run the full configured server tests
- run the full configured UI verification suite
- run full lint
- run the production build
- record the final results below

If final verification fails, iterate on the smallest failing subset first and rerun the complete final verification only after the focused failure is fixed.

At minimum verify:
- Player soft deletion/history preservation/permissions
- shared Player editor from both entry points
- team-vs-regular field boundaries, city migration and duplicate warning
- Player pagination/search/filter/count metadata
- shared TeamEditDialog and team-list logo/edit behavior
- Updates CRUD, CTA pair validation, image upload and homepage latest-update use
- Tournament pagination on management and public Events
- count-only/summary queries do not fetch unnecessary entity rows
- shared canonical registration URL
- footer contrast
- tests, lint and build pass

### Implementation verification

- `npm run test:stage-a`: **PASS** — 35 server tests, no failures/skips. Covers Player archival and preserved tournament/award history, mutation permissions, normalized city-based duplicate warning/override, join-date/Pokémon validation, distinct deck/news upload purposes, paginated Player/public/management Tournament queries, combined filters/counts, page recovery and News CRUD/title/CTA validation.
- `npm run test:stage-a:ui`: **PASS** — all 9 configured verification scripts. Existing domain tests were extended for shared bounded Player/Team dialogs, team-only media/profile boundaries, compact Pokémon fields, team logos/admin actions, server-page/filter transitions, News validation/safe manager-configured CTA, homepage summary/limited-event queries, shared registration destination and footer contrast/focus styles.
- `npm run lint`: **PASS** — 0 errors; 4 pre-existing warnings.
- `npm run build`: **PASS** — production Vite build. Existing Browserslist, mixed-import and bundle-size warnings remain.
- `git diff --check`: **PASS**.
- Supplemental `npx tsc -p tsconfig.app.json --noEmit`: 17 pre-existing legacy errors, unchanged from baseline; no new errors. This is not the configured build command.

**Known implementation gaps:** none.

**Verification limitation:** production S3 uploads were not exercised because this workspace has no AWS credentials. New deck/news upload purposes are covered through the existing injected-storage HTTP integration tests, alongside the actual AWS SDK signing tests. Responsive dialog/footer behavior is checked through component layout/interaction assertions; no manual screenshots or click-through checklist were created.

No PR was created, per the implementation request. The direct link above opens GitHub's PR creation form; the final creation click is still required. The implementation SHA identifies the final code/test commit; the following documentation-only commit records completion metadata.

### Completion contract for Codex
In the implementation PR for `2026.10.3`, Codex must:
- mark **Status** as `DEVELOPED`
- record the actual PR URL
- record the final implementation SHA
- record tests/lint/build results
- record known gaps, or `none`
- return the PR link to the user

If PR creation is unavailable, return the direct GitHub compare/create-PR link and clearly state that the final GitHub PR creation click is still required.


---

## Previous developed version

**Version:** `2026.10.4`\
**Status:** `DEVELOPED`\
**Implementation PR:** Not created, as requested. [Create work → main PR](https://github.com/ZakTreister/Pokemon-Israel/compare/main...work?expand=1)\
**Implementation commit:** `298d52b9566fd320681390adf81153d9d654a20e`\
**Developed on:** `2026-10-14`

### Scope

#### 1. Players-management table polish
- replace the edit/delete text buttons in **ניהול → שחקנים** with accessible, contextual icon-only actions; preserve confirmation, authorization, keyboard support and non-navigating action clicks
- remove the legacy **חשבון** column from the table; keep underlying optional legacy User linkage intact for backward compatibility
- improve management-table header rows with darker/clearer shared semantic backgrounds and WCAG AA foreground contrast; reuse styling across affected tables

#### 2. Player form layout polish
- improve field order, spacing and responsive two-column grid in the canonical Player editor and matching creation forms
- put **תאריך לידה** and **תאריך הצטרפות** beside each other above **תיאור קצר** for team players
- put **תמונת שחקן** and **דק אישי** beside each other on desktop, stacking on mobile
- move the **פעיל** checkbox to the bottom of both team and regular-player forms
- standardize the height of all single-line inputs, date fields and selects; keep textarea/media controls appropriately sized
- preserve the canonical editor, field validation, uploads, semantics and permissions

#### 3. Public All Stars player profile layout
- reorder the public player page as portrait/team identity and small Poké Ball-framed Pokémon icons at the top, readable identity/bio/stats/badges in the middle, and the personal deck image **last**
- display **up to 6 configured Pokémon** in small Poké Ball-styled frames **directly beneath the player photo**, using the existing Pokémon image URL helper
- place the existing team's logo in the header/media area, visually balanced with the player portrait, linked to the public team page
- maintain clear responsive RTL layout, accessible labels, optional-field fallbacks, team-only ranking and existing public data privacy
- do not add a new backend/media integration solely for the team logo or Poké Ball styling

#### 4. Role-specific overview dashboard indicators
- Judge: exactly three **team-scoped** indicators — `J1` active players, `J2` position in the official inter-team league, `J7` completed internal tournaments. Show separate sets for multiple assigned teams; do not fabricate league position when official inter-team standings do not yet exist.
- Admin: exactly six **system-wide** indicators in a fixed 3+3 dashboard layout (responsive):
  - **Row 1:** `A1` active teams, `A2` active team players, `A26` completed official encounters **per active team** in the current competition year.
  - **Row 2:** `A13` currently active tournaments, `A3` active club/quarterly players, **`A40` completed quarterly tournaments** (all time, non-deleted, including legacy type-null tournaments).
- **Revised `A26`:** compute one completed encounter participation for each of its two competing teams, grouped by active team for the current official competition year. If **all active teams have the same count**, show this common number (`N לכל נבחרת`). If counts differ, list **each team below the maximum and its gap** (`max - count`), including teams on zero; label the difference as a comparison to the highest-played team, not necessarily an unscheduled/missed fixture. Exclude soft-deleted/unfinished encounters and past competition years. Do not infer both teams from the single existing tournament `team` field; unavailable canonical encounter participant data must produce an honest unavailable state, not fabricated results.
- The former `A17` all-types breakdown is **not** one of the six selected indicators.
- Use efficient server-side summaries/counts and canonical ranking/lifecycle semantics, not full entity list fetching. Preserve existing operational team cards and useful nearest-tournament panel below the KPIs.
- See `docs/product/management-ui.md` for complete definitions, year/data availability constraints and responsive/accessibility requirements.

### Detailed source of truth
- `docs/product/management-ui.md` — Players-table actions, legacy account column, reusable table-header styling/contrast and role-specific overview metrics
- `docs/product/players.md` — precise Player form layout, public All Stars player page hierarchy and responsive behavior
- `docs/architecture/frontend-standards.md` — reusable components, accessible forms/tables and focused verification

### Verification and completion
- check both Players-management and team-page entry points into the shared editor; verify regular/team forms, desktop/mobile layout and input sizes
- check nested icon actions do not navigate and delete confirmation remains intact
- check table header contrast across management screens
- verify judge KPIs and the exact admin 3+3 row order, A26 equal-count and uneven-count/zero-participation team scenarios with competition-year/soft-delete semantics, completed-only all-time A40 including legacy quarterly records, and honest unavailable league-data states
- verify public All Stars player page: small Poké Ball-framed Pokémon under portrait, team logo identity, readable details/ranking/badges, deck as final section and absent-field/mobile cases
- during development run only directly relevant tests; once the version is complete run the full configured tests, lint and build per `AGENTS.md`
- update this version to `DEVELOPED` with commit, actual test results and known gaps; do not create a PR, return the direct `work` → `main` PR creation link


### Implementation verification

- `npm run test:stage-a`: **PASS** — 37 server tests, 0 failures/skips. Includes authenticated role-specific overview queries, teacher-only judge scopes, multiple assigned teams, active/archived Player counts, completed-only internal/quarterly counts, legacy null/missing quarterly types, canonical lifecycle and soft-delete semantics, nearest-tournament links and unavailable official encounter data. Pure balance tests cover equal counts, genuine zero counts with an authoritative source, all lagging teams including zero-participation teams, stable gap ordering and exclusion of inactive teams from the comparison.
- `npm run test:stage-a:ui`: **PASS** — all 9 configured verification scripts. Existing tests extended for accessible flat icon actions and independent row navigation, retained delete confirmation, removed account presentation, shared player-editor field order/heights/media columns, fixed admin 3+3 KPI order, three judge metrics per assigned team, preserved operation cards/nearest context, equal/uneven/unavailable encounter display, small framed Pokémon beneath portrait, linked existing team logo, missing-media fallbacks and deck-last ordering.
- Shared management-header foreground/background tokens pass the WCAG AA normal-text contrast assertion (at least 4.5:1); shared focus styles and management-only scope preserve public table presentation.
- `npm run lint`: **PASS** — 0 errors, 4 pre-existing warnings.
- `npm run build`: **PASS** — production Vite build; existing Browserslist, mixed-import and bundle-size warnings remain.
- `git diff --check`: **PASS**.
- Supplemental `npx tsc -p tsconfig.app.json --noEmit`: the same 17 pre-existing legacy errors; no new errors. This is not the configured build command.

**Known implementation gaps:** none within the approved version scope.

**Specified data-availability limitation:** `A26` and `J2` intentionally show unavailable/pending-data states. The repository has no authoritative two-team official encounter association/current competition-year reset source or functioning official team standings. This version does not infer participants from the single `team` field, derive a competition year from badge Seasons/calendar dates, or fabricate encounter counts/ranks. Equal/uneven balance presentation is verified with authoritative grouped-count fixtures; real figures require the future canonical league data source described by the specs.

Responsive layout is verified through component hierarchy/classes and interaction assertions. No manual screenshots or click-through checklist were created.

No PR was created. The link above opens GitHub's PR creation form; the final creation click is still required. The implementation SHA identifies the final code/test commit; the following documentation-only commit records completion metadata.

---

## Previous developed version

**Version:** `2026.10.5`\
**Status:** `DEVELOPED`\
**Implementation PR:** None — implemented and pushed directly to `main`, as requested.\
**Implementation commit:** `3f0909d62a81d615f54304cdad11c4023e3b56bf`\
**Developed on:** `2026-10-14`\
**Approved specification source:** `work` at `af98102` (only version 2026.10.5 specifications applied; no branch merge).

### Scope

#### 1. A26 overview indicator — count internal team tournaments instead of inter-team encounters
- Keep the approved six admin dashboard KPIs and their 3+3 row ordering unchanged.
- For `A26` (**מפגשי נבחרות השנה**), use **only completed, non-deleted `team_internal` tournaments** for each active team. Count one eligible internal tournament as one meeting for the referenced `Tournament.team`. Explicitly exclude all `inter_team` and `quarterly` tournaments.
- Scope "השנה" by tournament event date to the current team competition-year window (September 1–August 31, using the `Asia/Jerusalem` calendar). The existing `stage-a-initial` competitionYear placeholder is not a valid year boundary and must not make historical imports count as current-year meetings.
- Preserve the approved comparison UI: if all active teams have equal counts, show the common number; otherwise list every team below the maximum and its gap, sorted largest gap first. Teams with zero eligible meetings must appear in the comparison. A gap means fewer meetings than the current leader, not a missed scheduled fixture.
- Use an efficient server-side grouped count query; reuse the existing overview response shape, presenter and cache/fetch flow as far as practical. A26 must no longer depend on unimplemented inter-team standings, two-team encounter associations, or official league ranking. The separate judge `J2` league rank stays unavailable until it has authoritative data.
- Keep existing `J1`, `J2`, `J7`, `A1`, `A2`, `A3`, `A13` and `A40` behavior unchanged.

### Detailed source of truth
- `docs/product/management-ui.md` — corrected A26 source/type, year definition, matching and display rules
- `docs/architecture/frontend-standards.md` — reusable and accessible UI, focused verification

### Required verification and completion
- Add/update focused tests verifying completed internal tournaments only, date/year boundary, historic imports, soft-deleted records, active/zero-count teams, equal/uneven comparison, and exclusion of `inter_team` and `quarterly`.
- Follow the existing `AGENTS.md` verification workflow: targeted tests during development; full configured tests/lint/build at version completion.
- Commit and push directly on `main` per the implementation request; mark `2026.10.5` `DEVELOPED` with actual verification results and known gaps.
- Do not create a branch or PR; return the final commit SHA.


### Implementation verification

- `npm run test:stage-a`: **PASS** — 39 server tests, no failures/skips. Focused coverage verifies internal-only completed meeting counts, canonical completed phase, soft deletion, active/inactive and zero-count teams, equal/uneven comparison, event-date filtering of historical imports despite the `stage-a-initial` placeholder, exclusion of quarterly/inter-team records, September rollover in the Jerusalem calendar, inclusive start/exclusive next-year start and genuine grouped-query failure handling.
- `npm run test:stage-a:ui`: **PASS** — all 9 configured verification scripts. Existing presenter tests retain equal/uneven comparison and KPI order; added the no-active-teams empty state and actionable query-error presentation. Judge indicators and other dashboard behavior remain covered by the existing regressions.
- `npm run lint`: **PASS** — 0 errors, 4 pre-existing warnings.
- `npm run build`: **PASS** — production Vite build; existing Browserslist, mixed-import and bundle-size warnings remain.
- `git diff --check`: **PASS**.

**Known implementation gaps:** none. The separate judge `J2` official league rank remains pending authoritative standings, unchanged and outside this version's scope. A26 no longer depends on that data source.

The implementation SHA identifies the final code/test commit. This following documentation-only commit records completion metadata on `main`. No feature branch or PR was created.

---

## Current version

**Version:** `2026.10.6`\
**Status:** `DEVELOPED`\
**Implementation branch:** `main` (direct implementation; no PR)\
**Implementation commit:** `995f82befe066530f8516f4c8b4555c07bf287e9`\
**Developed on:** `2026-10-14`

### Scope

1. **A26 compact presentation**: when internal-tournament counts differ, display only the maximum as a prominent number and a compact line per lagging team. E.g. `2` then `G-Chomps — חסר 1`; remove the comparison sentence and explanatory/disclaimer. Retain canonical current-year counts, KPI title, equal/empty/error handling.
2. **One-row Pokémon icons**: on the public All Stars player page, all configured Pokémon (up to six) remain **in a single horizontal row under the portrait at all viewport widths**, their icon and Poké Ball frame sizes shrink to fit, **without positive minimum dimensions**; optionally cap maximum size. Never wrap or horizontally overflow/scroll.
3. **Deck section label**: change the public page's `דק אישי` to **`דק נוכחי`** consistently in heading, ARIA label and image alt, preserving final-position deck section and unchanged media/API data.

### Detailed source of truth
- `docs/product/management-ui.md` — A26 display details
- `docs/product/players.md` — Pokémon row and current-deck label
- `docs/architecture/frontend-standards.md` — responsive/accessibility rules

### Verification and completion
- Update focused UI checks to verify absence of A26 explanatory text, maximum and every lagging line; Pokémon no-wrap and shrinkable no-minimum sizing; renamed deck heading/aria/alt; existing profiles and empty/equal/error states remain intact.
- Follow `AGENTS.md`: focused tests during development and full configured tests, lint and build at completion.
- Work, commit and push **directly on `main`** (no feature branch or PR). Mark version `DEVELOPED` with actual verification results, final SHA and known gaps.


### Implementation verification

- `npm run test:stage-a`: **PASS** — 39 server tests, no failures/skips. Existing annual internal-meeting calculation, lifecycle, archive, authorization and tournament regressions remain intact; no server/data changes in this version.
- `npm run test:stage-a:ui`: **PASS** — all 9 configured scripts. Focused assertions verify the prominent A26 maximum and every lagging-team line without explanatory text; retained equal/empty/error states; all six configured Pokémon beneath the portrait in a no-wrap, shrinkable row with zero minimum dimensions and no scrolling/clipping workaround; and `דק נוכחי` in the final section heading, ARIA label and image alt. Existing profile/media/missing-field behavior remains covered.
- Responsive sizing is verified through component hierarchy and CSS contracts: portrait-bounded row, percentage gaps, shrinkable frames, proportional icon sizes, zero minimum width/height and maximum-only size caps. No manual screenshots or click-through checklist were created.
- `npm run lint`: **PASS** — 0 errors, 4 pre-existing warnings.
- `npm run build`: **PASS** — production Vite build; existing Browserslist, mixed-import and bundle-size warnings remain.
- `git diff --check`: **PASS**.

**Known implementation gaps:** none.

Implemented directly on `main`; no feature branch or PR was created. The implementation SHA identifies the final code/test commit; the following documentation-only commit records completion metadata.


---

## Proposed version — historical national ranking import

**Version:** `2026.11.1`  
**Status:** `DEVELOPED` — code verified and PR ready for review/merge; historical production data import is a separate gated operation  
**Implementation PR:** https://github.com/ZakTreister/Pokemon-Israel/pull/20  
**Branch:** `feature/historical-national-rankings-2026-11`

### Approved scope
1. Import the owner-reviewed split-name CSV (`firstName,lastName,points,tournaments,isAllStars`) as a cumulative points/participations baseline; no per-event historical records or fake tournaments.
2. Preserve 337 source rows, 35 source-marked All-Stars and all points/participations. Original serial and source rank are discarded; calculated rank is canonical.
3. Hide source-marked All-Stars by default. Checkbox `הצג שחקני All-Stars` includes them muted/grey with a visible label.
4. Show place, name, points, participations; global search, column sort and server-side pagination (25 per page).
5. Respect scoring cutoff and avoid duplicate historical scores; inspect **all** existing regular AND All-Stars Players in the live DB before creating new Players, review compound first/last-name splits (private review required for unresolved names), block ambiguous/archived/unmatched All-Stars and unsafe legacy User-only identities, and create only truly missing regular Players with city/year missing.
6. Treat the raw Excel/CSV as private deployment input; never commit children's full data to the public repository.

### Verification, merge readiness and import gating
- Full server test suite: **PASS — 60/60** including MongoDB-backed Stage A integration and historical regular-vs-All-Stars separation.
- CSV dry run: **PASS** (337 rows; 35 All-Stars; 6,054 points; 821 participations).
- Full configured UI verification: **PASS** (all configured scripts).
- ESLint: **PASS**, 0 errors and 4 existing warnings.
- Production Vite build: **PASS**.
- TypeScript regression comparison to `main`: **PASS** — no new diagnostics; the repository retains existing unrelated TypeScript errors also present on `main`.
- GitHub Actions successful verification: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/44053638459
- Production Mongo import and identity reconciliation: **NOT RUN**; separate manual operator steps after DB backup and review.
- Known source anomalies and detailed instructions: `docs/HISTORICAL_RANKINGS_IMPORT.md`.

Code is verified for PR review and merge; **do not run historical import yet**. Production MongoDB read-only identity inspection, owner verification of source cutoff and DB backup remain mandatory before any import. The merge does not execute the importer. No direct main push.

**2026-11-17 owner clarification:** private split CSV confirms one owner-reviewed regular child has a first name only and a blank surname, not `?`; importer and regular-player editor must allow this historical exception without fabricating a surname. A regression test covers the exception. Production import still pending.

**2026-11-17 name-review completion:** All 21 owner-questioned split-name records were approved. Only two provisional splits changed. The final private CSV contains 337 rows / 35 All-Stars / 6,054 points / 821 participations, with no Excel serial/rank. Private name-approval JSON supports import preflight; first/last-name review is complete. Read-only matching with the live DB and production import remain pending; full automated checks passed.

**2026-11-17 score-domain clarification:** the source Excel totals are always ordinary tournament points, including all 35 All-Stars players. Do not mix them with existing internal `team_internal` scores or `inter_team` standings. A shared canonical Player identity may have independent ordinary lifetime and internal All-Stars competition-year scores. Added an explicit regular-tournament query and passing unit + MongoDB integration regression checks.

**Last verified implementation SHA:** `996c2e0dafd4e9be51eace0053f6c9d90fca92dc`. The subsequent changes to this section and the runbook are documentation-only. No live MongoDB connection or production writes were performed.

---

## Version 2026.11.1 — public live tournament & pairing editing

**Status:** `DEVELOPED` (awaiting human review and merge)
**Implementation PR:** https://github.com/ZakTreister/Pokemon-Israel/pull/23
**Implementation commit:** `7042e9fbd08532324cb92b82083fdeff107d8e1b`
**Developed on:** `2026-11-17`

**Scope:**
- public detail page displays details only before the event, live matchups during round play, final standings after closing; remove self-registration
- anonymous tournament-scoped Socket.IO while running only
- QR success navigates to managed club page
- align start and add-participant actions on desktop
- authorized latest-round pairing/table swaps for team-internal and club Swiss events only, safe revisions and score-clear confirmation
- inter-team encounters excluded (not yet implemented)

**Verification:** GitHub Actions QR registration verification passed for implementation SHA `7042e9fbd08532324cb92b82083fdeff107d8e1b`: `npm run lint`, `npm run build`, `npm run test:stage-a` (including pairing/read-only Socket.IO integration tests) and `npm run test:stage-a:ui` all passed. **Known gaps:** None reported by these checks; live-browser/manual visual review is pending.

---

## Version 2026.11.2 — Public matchup clarity, trial Players and club-only Events

**Status:** `DEVELOPED` (awaiting human PR review/merge)
**Implementation PR:** https://github.com/ZakTreister/Pokemon-Israel/pull/24

**Scope:**
- responsive public read-only matchup scorecards and round selection, with clear table and winner information
- public Events lists club/quarterly tournaments only, using the server's paginated type filter
- live internal team tournament can attach a new or existing unassigned trial team Player, without login and without changing prior rounds
- admins can confirm permanent team membership or dismiss after live tournament closure
- trial dismissal keeps historical tournament results intact but hides the former trial player from the team's roster and ongoing ranking
- team ranking only accumulates the chosen team's internal tournament results

**Verification:** GitHub Actions passed for implementation commit `3bc62d24e6806097c29231e93e93192b6cd48697`: full `npm run lint`, `npm run build`, `npm run test:stage-a`, `npm run test:stage-a:ui`, and the independent historical-ranking workflow's TypeScript regression comparison to `main`. Regression coverage includes trial admission/confirmation/dismissal preserving tournament history, club-only paginated Events, and read-only matchup cards. **Known gaps:** production/live-browser visual acceptance has not been performed; keep PR for owner review.


---

## Version 2026.11.3 — managed content, unified events, rankings, gallery and fans

**Status:** `READY_FOR_DEVELOPMENT` — implementation commits in draft PR; verification and legacy migration review pending.  
**Implementation PR:** https://github.com/ZakTreister/Pokemon-Israel/pull/42  
**Implementation branch:** `feature/content-events-rankings-20261125`  
**Scope:** [Detailed specification and implementation status](product/content-events-refresh-20261125.md).

**Verification:** New focused test cases for ranking offsets/movers, HTML allow-list, event-backed inter-team creation and anonymous favorite validation; homepage UI fixture updated for the field-news API. Local execution unavailable; no passing CI result verified. Do not merge before full server tests, UI scripts, lint, build and review of TypeScript regression. Existing legacy fixture conversion remains manual; no production database changes made. Review websocket and any remaining legacy inter-team entry points.

**2026-11-25 owner clarification:** national ranking initially loads 25 rows (not two); each More click appends another 25, without resetting existing rows. Ranking pagination tests adjusted accordingly.

## 2026-11-29 follow-up — public inter-team meetings
Implementation PR: https://github.com/ZakTreister/Pokemon-Israel/pull/68
Scope: event links, existing public tournament page/match cards/standings, anonymous read-only live updates; individual standings after completed round one, excluding unfinished rounds.
Implementation commit: `43d49533aaa817642edf1dae057b04b3c2b73675`.
Verification: focused public projection and inter-team HTTP/socket integration PASS in CI; all 14 UI suites PASS locally; lint PASS (9 existing warnings); build PASS; TypeScript PASS locally and in CI. Full server CI: 145/147 PASS; two existing `eventHub.integration.test.js` SEO tests (lines 261 and 420) still expect retired `/news/:id` sitemap entries. Those tests and the SEO implementation are unchanged from current main and outside this follow-up. No production deployment or merge performed.
CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46277096225 (server results); https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46277096276 (TypeScript).
A consolidated-PR UI test selector was narrowed to its intended content-button fieldset because the HTML editor now also renders a fieldset.

### Follow-up — save unchecked inter-team participants
PR #68 also separates next-round checkbox selection from global team membership validation. Pure deselection preserves all children in the roster/participant snapshots and prior rounds, saves only the next-round eligible IDs, and permits the next draw. Additions/rechecks still require current eligible Players. Focused service and UI regression coverage includes uncheck → save → draw and leaving the unchecked child visible. Implementation: `8b869a45e2392f39b052a1e46bf7c824742f982a`. Verification: all 5 added service/integration tests PASS in MongoDB-backed CI; all 15 UI suites PASS locally; lint, build and TypeScript PASS. Full server CI: 150/152 PASS, with the same two existing SEO sitemap failures documented above. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46278474301. The exact failing live Player data was not reproduced; this change removes redundant membership revalidation on deselection without claiming a confirmed production-data cause. No management checkbox rendering changes or automatic selection filtering were retained.

## 2026-11-29 follow-up — active roster at draw and event results links
Based on main after PR #68 merged. Scope: event results button text, red LIVE indicator after the opening draw until completion, authoritative current Player eligibility at every inter-team draw, with unchanged historical rounds and checkbox deselection behavior. Creation already filters inactive Players; the exact live-data reason for an inactive snapshot is not confirmed. Existing fixture launch can reuse an earlier meeting. PR: https://github.com/ZakTreister/Pokemon-Israel/pull/70. Implementation: `c5f4a474db50c3598a22a504fb2f8bc7b93a387a`. Verification: all 3 added eligibility/integration/LIVE server tests PASS in MongoDB-backed CI; all 15 UI suites PASS locally, including event result text and LIVE lifecycle checks; lint PASS (9 existing warnings), production build PASS and TypeScript PASS locally and in CI. Full server CI: 153/155 PASS, with the same 2 pre-existing retired-news sitemap assertions documented above. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46279716081. Already-generated pairings are not rewritten; eligibility is enforced on subsequent draws. No production data edits or merge performed.

## 2026-11-29 follow-up — public bench and mobile results action
Starts from main after PR #70 merged. Scope: force the event results action below text on mobile; public-safe bench names grouped by team for the selected round, live updates and completed history. Existing read-only Socket.IO and Card primitives are reused. No management/scoring/selection changes. PR: https://github.com/ZakTreister/Pokemon-Israel/pull/71. Implementation: `f445a4f947b2ba4638e86183400c2cbaa242e738`. Verification: public bench projection/privacy test PASS in CI; selected-round/live-update/completed-history UI regression PASS; all 15 configured UI suites PASS locally; lint PASS (9 existing warnings), production build PASS, TypeScript PASS locally and CI. Full server CI: 154/156 PASS with the same 2 pre-existing retired-news sitemap failures. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46280479259. Mobile action stacks below text under 768px. No merge or production data edits.

### Public LIVE connection indication
Added to PR #71: shared red pulsing dot and **מתעדכן בזמן אמת** in the public tournament header, tied to actual public subscription acknowledgement. Connecting/disconnected messages replace the LIVE indicator when appropriate; completed/upcoming pages have no connection indicator. Regression covers acknowledgement, disconnect/reconnect and completion. Implementation: `e9210f1c99e0500871055d2e06bacd8dccf635c5`. Verification: focused connection-state UI regression and all 15 UI suites PASS locally; lint PASS (9 existing warnings), build PASS, TypeScript PASS locally/CI. Full server CI: 154/156 PASS; only the same 2 pre-existing retired-news sitemap assertions fail. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46280800532. Not merged.

### Deferred participant history and unified eligibility
Approved follow-up in PR #71: new meetings persist teams/details only; setup previews current rosters and stores explicit checkbox drafts separately. First draw freezes only selected eligible Player snapshots. Save and draw share current eligibility checks; unavailable retained children are silently pruned. Active unchecked children stay visible; current live meetings retain all rounds/results/history. User explicitly declined operational cleanup notices. Implementation: `7b12ceb2da3ed0ac5e12002db9e06651ef6b06fa` (code plus HTTP persistence regression). Verification: all 15 UI suites PASS locally; all 8 participant-service tests PASS; MongoDB-backed HTTP regression PASS for empty-team meeting creation, dynamic setup previews, draft-only saves, deactivation before first draw and preserving active unchecked choices. Existing live checkbox/round/history regressions PASS. Lint PASS (9 existing warnings), build PASS, TypeScript PASS locally and CI. Full server CI: 158/160 PASS; only the same 2 pre-existing retired-news sitemap failures remain. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46282587363. No merge, live DB writes, migration or changes to recorded live rounds.

### Public match score orientation
Follow-up in PR #71: fix the score/player association in RTL public matchup cards. Explicit RTL player and score layout, separate accessible numeric spans. Regression covers player-one wins, player-two wins and draws. No saved results or winner calculations change. Implementation: `2663b62afdb3ab522046b98d3f7a668e2dd85adf`. Verification: focused score association/winner/draw UI regression and all 15 UI suites PASS locally; lint PASS (9 existing warnings), build PASS, TypeScript PASS locally and CI. Full server CI: 158/160 PASS; only the same 2 pre-existing retired-news sitemap assertions fail. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46283148037. Browser visual inspection unavailable in the local runtime (Chromium launcher has no installed binary); no visual-browser pass is claimed. No merge or production data writes.

## 2026-11-29 follow-up — primary public inter-team scoreboard
Starts from main after PR #71 merged. Add the cumulative two-team scoreboard to the public header, above cover/matchups. Share the management scoreboard component and canonical backend calculation, including immediate partial-round match scores and public-safe name/logo/count projection. Setup/live/completed states, correct RTL team-score association, and existing public live updates are covered. No score persistence/ranking/management-action changes. PR: https://github.com/ZakTreister/Pokemon-Israel/pull/72. Implementation: `ee6ca3d720551b067d7264c1f8fd38cd6307f308`. Verification: canonical-score/public-privacy unit regression and public-vs-management HTTP score comparison PASS in MongoDB-backed CI; all 15 UI suites PASS locally, including setup/live/completed scoreboard and live partial-round score updates. Lint PASS (9 existing warnings), production build PASS, TypeScript PASS locally and CI. Full server CI: 159/161 PASS; only the same 2 pre-existing retired-news sitemap assertions fail. CI: https://github.com/ZakTreister/Pokemon-Israel/actions/runs/46284677876. No merge or production data writes.

## 2026-11-29 follow-up — public timer and played-only standings
Based on main after PR #72 merged. Scope: read-only public round clock synchronized via existing identifier-only public updates, plus filtering Swiss public standings to Players who actually appear in matches, excluding bench-only and never-selected rows. User explicitly declined current-player activity checks for standings. Keep genuine played results and historical imports. No scoring or staff timer authority changes. Verification pending.


---

## Version 2026.12.1 — public credited-round count and consolidated release

**Status:** `READY_FOR_DEVELOPMENT` — initial implementation committed to the version branch; full verification and release approval pending.  
**Branch:** `release/2026.12.1`  
**Implementation PR:** [#100 — [2026.12.1] Public standings and event-day check-in enforcement](https://github.com/ZakTreister/Pokemon-Israel/pull/100) — draft; owner approved opening the PR on 2026-12-08.

### Release workflow clarification (2026-12-08)
- Keep one pending version branch per approved release batch and accumulate related changes there rather than opening a separate PR for each correction.
- Use the canonical calendar version in the PR title, e.g. `[2026.12.1] ...`. GitHub's automatically assigned PR number is separate.
- Do not merge or deploy during an active tournament without explicit approval. Do not open a PR for this version until requested.
- After verification, record actual CI results and final implementation SHA, and update the status. Increment the calendar version for the next release batch.

### Initial scope
- Rename the public live standings column to סבבים; display the number of scored rounds included in the same ranking snapshot, including BYE and credited bench rounds, not unfinished matches or missed rounds.
- Keep the existing matchesPlayed metric, point calculations, tie-breaks, and inter-team completed-round policy unchanged.
- Bench-only players remain excluded from the personal standings until a real match has been completed.
- Regression coverage for BYE, pending matches, credited bench rounds, and the live UI column. Full CI and browser verification pending.

### Event-day check-in enforcement
- A ticket scan or manual positive check-in must be rejected by the server outside the assigned tournament's Israel calendar day, before attendance mutations, even when advance registration is open or the ticket was previously scanned. Ticket transfers require both tournaments to be today. Late admission is day-bound as well.
- Advance registration stays open under existing rules; erroneous advance attendance can be manually cleared while registration is open. No automatic retroactive database changes.
- Show the scheduled date in the rejection message; cover winter/summer midnight and advance ticket transfer in regression tests. Verification pending.
