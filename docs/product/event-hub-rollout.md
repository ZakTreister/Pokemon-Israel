# Event Hub, All-Stars & News — agreed product specification
Current Event domain specification. Historical rollout steps are [preserved in Git](https://github.com/ZakTreister/Pokemon-Israel/blob/7f183f637fc94683157746d5b23ece513559587d/docs/product/event-hub-rollout.md).

## Identity and navigation
The admin event list (`/manage/events`) links to a dedicated creation page (`/manage/events/new`), reusing the existing event editor. Do not mount the creation form above the list. Use the shared management back action to return to the list; on successful creation replace the creation URL with the new event management URL. Preserve the form and show a normalized error on a failed save.

Event is a public narrative container, not a score source. Public `/tournaments` becomes an **Event directory** with All/Club/All-Stars filters; `/events` may alias it. No public raw-tournament list. `/tournaments/:id` result/detail deep links must remain accessible. Public All-Stars has teams, official meetings, team standings, weekly internal tournament history and news. `/manage/events`, `/manage/tournaments` and `/manage/updates` are separate admin areas; the tournament list contains *all* competition types.

Preserve the existing approved header and flat mobile navigation, including the original floating **בהקמה** micro-tags, as specified in [navigation-content.md](./navigation-content.md). Mobile-first page design does not authorize reorganizing the site menu or changing existing component styling without explicit approval.

## Data ownership
`Event`: title, description, category (club | all_stars; mixed deferred), optional start/end, cover/promo gallery, retrospective gallery, publication status. Event can exist with zero tournaments. Events include 0..n tournaments and 0..n updates.
`Tournament.eventId`: optional ObjectId, **at most one** event. New club and inter-team competitions should link to an event; historical competitions remain unlinked until manually assigned. Weekly `team_internal` tournaments have no event and remain attached to their team. Never auto-create event wrappers for old tournaments.
`Update.eventId`: optional ObjectId, at most one event; updates can be created from Event management (preselected event) or globally, remain one record and show everywhere: Event detail, `/news`, `/manage/updates`, homepage ticker when news-visible. Published event-only updates remain in their event; drafts are private. No news duplication.
Only admin can create, edit, publish, remove or attach Event content and media; existing judge tournament operational permissions remain intact. For child photos, admin confirms parental permission outside application; removal must be possible.

## Media
Images: multiple JPEG/PNG/WebP using the existing protected S3 presign->inspect->promote flow, maximum 5MB each. Videos: **YouTube links only** in this release (validated HTTPS youtube.com/youtu.be video IDs). Do not offer or permit new MP4/WebM uploads to S3, even via the API. Existing stored videos, if any, remain readable for backward compatibility but cannot be newly uploaded or attached. No arbitrary HTML, unsafe URLs or automatic playback. Editors can attach/remove image and YouTube media; publishing remains distinct from draft. The separate homepage field-news carousel is retired. Event/Update media is not automatically syndicated as news; preserve public gallery eligibility and explicit publication. Media loads lazily.

## League and ranking
Official completed inter-team meetings alone contribute team standings: cumulative real individual match points, equal points share rank. Bench points never enter team standings. Ranked internal training and completed meetings contribute to the appropriate within-team individual rankings; no overall cross-team personal ranking. National club points remain lifetime and separate. See [rankings](rankings.md) and [inter-team rules](../INTER_TEAM_MEETINGS.md).
All-Stars hub: nearest official encounter/event, team table, 4 team cards with branded color/region, team updates/media, weekly internal tournaments; team page: banner/description/cover, next and last official encounters, unified member ranking/history, device-only `localStorage` favorite team button. National ranking: prominent search, top 3 derived from unfiltered canonical ranking, mobile minimal columns, clear points explainer. Top movers derive from canonical before/after ranking for the latest completed regular tournament, when available.

## Event-scoped creation dialogs
Club events expose the existing club tournament creation modal with the event preselected, single future calendar date, and server-side event association on creation. All-Stars events expose a single future fixture creation modal using the shared fixture editor; saving creates an actual inter_team Tournament with upcoming status, setup phase, scheduled date and eventId, using the existing inter-team engine. No rounds or scoring are created; future setup tournaments are excluded from active sessions until their date. Legacy planned fixtures remain supported. Stay on the event page, refresh after success, and preserve existing fixtures and IDs. Existing tournament linking and global creation remain available; mixed-category events remain deferred.

## Scheduling
Admin can plan a full season or a single encounter. Planned fixtures are not completed tournaments and cannot affect scoring. A fixture may link to a created inter-team tournament, and when live competition is opened it must not create a second duplicate. Dates/teams remain editable in admin until play; display only verified dates/fixtures, no fabricated fixtures.

## Acceptance checks
- Admin creates Event Hanukkah with four club tournaments on different days; posts promo update inside Event, appears once in global News/ticker and on event; adds gallery after event.
- Admin creates an All-Stars round-one Event with two inter-team matches; completed scores update team standings; weekly internal tournaments remain outside Event directory and visible per team.
- Legacy tournaments lacking event are still directly accessible and manageably listed, without generated Events.
- Only admin can edit Event/Update/media; public cannot see drafts; checks on media size/MIME and URLs.
- Official meetings update appropriate within-team individual totals under the current bench/participation rules; no cross-team personal league ranking.
- Mobile RTL cards and tables fit without page-wide horizontal scrolling.

## Deferred, no invention
Mixed-category events, a separate durable ranking-history snapshot system, parental-consent application workflow, and cross-device favorites require separate approval.

## Public copy and opening round (2026-11-25)
Use טורנירי אימון for public team-internal tournaments, distinguish within-team ranking from official league standings, expose scoring explanation on demand, and use the approved introductory copy and event-specific actions. All-Stars events have an optional admin openingRound checkbox (default false), persisted and exposed publicly; upcoming fixtures show מחזור הפתיחה with the event start date, never a hard-coded date. Preserve player numbers and navigation layout. News campaign copy is editorial data, not hard-coded UI.
