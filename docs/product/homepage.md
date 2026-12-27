# Homepage

> **November 2026 event-hub specification overrides conflicting Stage A details below.** See [event-hub-rollout.md](./event-hub-rollout.md). Public `/tournaments` lists Event records; staff `/manage/tournaments` lists all tournament types. Weekly internal All-Stars tournaments need no Event.


The current CardSchool editorial refresh takes precedence over the older featured-event-only and visual descriptions below. The homepage is a photo-first Japanese trading-card-inspired magazine: Secular One headings, Heebo body, flat brand colors, restrained halftone details, angled labels, blue/yellow kids and purple/gold All-Stars identities. News/event thumbnails are genuine published media, never demo photographs or fabricated rankings. A shared photo-first cover separates text from images at all sizes and supports independent desktop/mobile focus. Always render one visible, outlined magazine cover (including a branded card-art fallback when a photo is absent or fails), with no additional traditional hero. The former draggable trading-card artwork has been retired; the static magazine fallback remains. Interior pages use the shared flat-color PageHero defined in navigation-content.md.

Admin and content editor can open **ניהול דף הבית** in **תוכן האתר → דף הבית** (not in **עדכונים**). Choose auto, a published news article, a published event, or custom headline/copy/CTA; optionally upload an alternative cover, set focus and inclusive Israel expiry day, and select up to four ordered supplementary published news/event cards. Empty slots fill automatically from the latest published website content. The “מה חדש בקהילה?” section uses a compact public feed spanning published news, events and CMS pages (training-room links/buttons and weekly challenge labels are classified automatically). Each item shows its actual last-update or publication date in Israel time, category and direct content link, never the scheduled event date. The existing manually selected cards take priority; remaining slots and up to three additional compact editorial links below the four main cards (one column on narrow mobiles) are populated by newest update first, without duplicating the cover or cards. Drafts, news hidden from the news index and news linked to unpublished events never appear. No duplicate editorial entry or new management fields are required. Auto selects the newest substantive published item (publication/update date) from the public homepage feed, including guides, weekly challenges, news and current events. Navigation-only CMS indexes and the training hub cannot become the cover; use its actual public topic image and direct canonical link, with the existing magazine fallback when no image exists. Manual choices and expiry retain priority; if no eligible feed candidate is available, use the safe existing featured/current event or public news fallback. Expired/removed/unpublished choices fall back safely; old events may only be explicitly selected. No edit to global navigation settings is granted to content editors. Keep the real-time public competitions immediately below the cover, then favorite team, new editorial stories, league panels and compact canonical rankings, team selection and registration. The retired field-news carousel stays removed; the editorial cards use the read-only homepage feed and homepage choices, not the old field-news source. News index cards link to the full selected article, including attached images, via existing hash URLs. No change to tournament scoring, management or projection.

The approved HTML magazine demo is the visual reference for the December 17 fidelity pass: photo-led angled cover and comic burst, ink-edged cut-corner CTA, skewed editorial strip, clipped photo/caption story cards, two illustrated league banners, ribbon section titles and compact ranked/event panels. The two league banners have independent optional image uploads under **ניהול דף הבית**, available to administrators and content editors. Without an uploaded image (or after removing it), each banner retains its branded color without an illustration; configured league logos are unchanged. Banner images are separate from the cover selection and expiry. Public interior pages share the same palette, card, heading, gallery and action styles; staff pages and scoring/registration behavior are not redesigned. Preserve neutral loading skeletons, three ranking leaders and current top movers. No additional visual test framework is required.

The previous Stage A layout is retained below as context only where not superseded.

## Main navigation
See `docs/product/navigation-content.md`.
The public site header/navigation must expose the approved Stage A menu and remain usable on desktop and mobile.

The homepage also participates in the shared public floating **הירשמו לשיעור ניסיון** CTA defined in `docs/product/navigation-content.md`.

## Homepage media
The separate **חדשות מהשטח** homepage carousel was removed. Preserve the league news ticker, public News page and gallery; do not reintroduce the carousel.

## Running news banner
Show a prominent running/top news banner using the existing Updates/News data source. Hide the native horizontal scrollbar at all viewport widths while retaining normal touch, trackpad and keyboard scrolling and accessible headline links.

Requirements:
- use the latest/relevant published updates
- clicking an item opens the full news/update post
- do not depend on WhatsApp integration in Stage A

## All Stars team section
Show actual official team standings using canonical inter-team results, not internal training scores or fan counts. The current two-league layout is specified below; do not fabricate rankings when official data is absent.

## National regular-player leaders
Further down the homepage, show a table of the leading children in the national regular/club ranking.

Requirements:
- use the existing canonical national ranking source
- ranking is lifetime cumulative for regular/club players
- provide a clear link to the full **הליגה הישראלית** ranking page

Do not show internal team-player scores in the national table; regular points earned by All-Stars Players follow the national ranking visibility rules.

## Upcoming club event
Show the nearest upcoming published Event and link to the Event detail page. A weekly All-Stars internal tournament is not an Event.

Requirements:
- use the existing tournament/event data
- show the nearest future regular/club event
- show a clear registration CTA when a registration URL/action exists
- link to the event/tournament details

Do not accidentally feature an internal team tournament as the public “next club event”.

## Bottom action cards
Include these homepage cards:

### הרשמה לחוג הקרוב לביתכם
- use the canonical shared registration destination: `https://lp.cardschool.co.il`
- this is the approved registration URL
- source it from the same shared configuration as the floating registration CTA
- do not keep a separate homepage-only registration URL
- use a clear prominent CTA

### העדכון האחרון
- show the latest published news/update
- show a useful excerpt/summary
- clicking it opens the full post

## Remove
Remove the **הדקים המובילים / top decks** homepage area completely.

## Visual behavior
Preserve the CardSchool visual system.
Use strong card hierarchy and prominent CTA/button styling consistent with the site's `shadow-button` treatment where appropriate.
Keep the page responsive and RTL-safe.


## Featured All-Stars event fixtures
When the featured homepage Event is an All-Stars event, show all its public associated fixtures in chronological order under the single event heading. Preserve team names, logos and VS; show only the Event start date once in the hero, never individual fixture dates or times; use two columns on desktop when multiple fixtures exist and one column on mobile. A single fixture retains the existing presentation. Never show fixtures belonging to another event.

## Owner update — live competitions and removal of field news from homepage (2026-11-25)
Supersedes the homepage media carousel requirement: remove the entire חדשות מהשטח section and its homepage fetch/favorite sorting. Preserve the separate חדשות הליגה ticker, public News page, gallery and management options. Immediately below the hero, before the favorite team and all other content, show טורנירים פעילים ברגע זה only for running public club or inter-team Swiss competitions (type quarterly or inter_team, engine swiss-v1, phase running, status upcoming, not deleted, not practice-only). No date-derived legacy active statuses or internal training. Use the shared rounded Card, entire card links to the public tournament detail. One card fills the row; multiple cards use two desktop columns and one on mobile. RTL title and existing description (two-line excerpt) on the right, optional compact 80px existing public tournament/event image on the left. Show current round and from round two up to three canonical public standings leaders (name, position, points), never invent rankings. Red record indicator pulses only when reduced motion is not requested. Fetch the compact public live list on entry and every 30 seconds, clear when empty/error; no new socket connection, manual refresh or login required. Do not alter the existing tournament lifecycle, authorization, timers or event carousel.


## Owner update — two leagues and favorite team (2026-11-25)
Supersedes the separate homepage team/ranking/event areas. Keep the shared featured hero (including all fixtures and event date only), CardSchool news ticker, conditional active public competitions, gallery and registration. Below the hero show הנבחרת שלי only when an active team has been selected. Desktop two league columns, mobile stacked: הליגה הישראלית לילדים (blue/yellow, חוגים וטורנירי ילדים ונוער, existing national podium and club events) and ליגת האולסטארז (purple/gold, נבחרות למתקדמים, canonical team standings and All-Stars events/training link). Use distinctive symbols plus labels; replace temporary trophy/shield icons when the official league assets are supplied. Fetch each event category separately. One shared team chooser, separate favorite button and profile link; show real fan counts, never use counts to rank teams. Preserve anonymous localStorage selection and existing action ledger; selecting the same team is idempotent; serialize requests within browser and use Web Locks when supported. Favorite card uses existing overview, directly tagged updates (fallback for legacy event-linked updates), aggregate official live scores only from running meetings in published events (30-second polling, no public pairings or management actions), previous result, next fixture, standings, team identity and share action. Do not restore the removed field-news carousel. Keep URLs and tournament scoring intact.

## Owner clarification — layout spacing and equal league heights (2026-11-25)
Remove the shared main element's extra bottom padding; keep each page's own spacing and the floating registration CTA. The two homepage league cards stretch to equal height when side by side on desktop, with natural content height when stacked on mobile. Do not set a fixed pixel height.

## Owner clarification — hide homepage gallery shortcut (2026-11-25)
Remove the standalone gallery link/card from the homepage for now; preserve the public gallery route and all other gallery access and functionality.

## Owner clarification — homepage league card footers (2026-11-25)
Rename the national league upcoming-events heading to **טורנירים ואירועים קרובים**. Keep equal-height desktop cards and push each card's upcoming-events group (including separator and related links) to the bottom via flex layout, without fixed heights; preserve natural stacked layout on mobile.

## Owner clarification — compact hero fixtures on mobile (2026-11-25)
At viewport widths up to 680px, center each featured All-Stars fixture and show only team logos and VS visually; retain accessible team names and use a compact initials fallback if a logo is absent. Above 680px preserve the existing team names and layout. Keep the event date and all fixtures unchanged.
