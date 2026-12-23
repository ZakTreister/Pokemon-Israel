# GA4 public-content measurement (launch gated)

This implementation is opt-in and **off by default**. Do not enable production measurement until the owner approves launch after reviewing privacy, parental/guardian consent requirements and the actual Google tag network behavior. No Meta Pixel, Google Ads, user ID, advertising audiences, registration tracking on the external landing page, or private player/staff routes are included.

## Setup and launch

- CardSchool owns the standard GA4 property and web stream. In Render set `VITE_GA_MEASUREMENT_ID` to the stream ID and leave `VITE_GA_ENABLED=false`. Both are Vite build-time public values. No API secret or backend credentials; a new build is needed to change the flag. Missing/invalid ID or anything but exactly `true` keeps the entire integration off (including the consent UI).
- In GA4 disable Enhanced Measurement (including history pageviews, outbound clicks, scroll, form interaction and site search), Google Signals, user-provided data, ad personalization and any advertising product links. Enable email redaction; minimize event-level retention. Review appropriate notice, collection and consent obligations for children with CardSchool before enabling. A button alone is not proof of legally valid parental consent.
- When enabled, anonymous visitors on the allowlisted public routes see optional analytics choice; refusal leaves normal site behavior intact. Acceptance is scoped to the tab session, and privacy settings allow revoking it. No Google tag, analytics cookies or data layer are created before acceptance. Authenticated sessions and all unknown routes, login/dashboard/admin/manage/ticket/individual player/team/tournament detail routes are excluded. A navigation guard disables the property before React Router push/replace and on Back/Forward; the auth store also suspends measurement before authenticated state is rendered. Do not use raw query, path, hash, free text, form data, names, player IDs, phone numbers, QR ticket tokens or user IDs in events. Do not enable other tags in this data layer.
- The Google tag has no automatic pageviews; code emits explicit page context, with a sanitized referrer and approved campaign vocabulary. Only public content/event IDs returned by the public API and confirmed by the rendered page are used; no content titles, user data or raw link destinations. A clicked registration link is not a registration. No form-completion or Lead event is sent.

## Events and reports

| Measurement | Event | Fields |
| --- | --- | --- |
| Visits to public pages | `page_view` | sanitized `page_location`, `page_title` = fixed page kind |
| Guide, news article, event detail | `content_view` | `content_type`, `content_id` (public content identifier) |
| Reached the end of displayed content | `content_end` | same content fields; once per visible logical page |
| CTA clicks | `cta_click` | `cta_name`: trial_home, trial_floating, find_club, weekly_challenge, event_registration, whatsapp |

Use GA4's **Traffic acquisition** report (session source/medium, campaign), **Pages and screens** (page path, views, active users, average engagement time) and **Explore → Free form** to assemble a single report with those metrics and event counts. Register event-scoped custom dimensions `content_type`, `content_id` and `cta_name` before go-live; use the Events report/DebugView to verify events first. Content end is a visibility signal, not proof of reading. Trial click counts are clicks (not leads). Do not mark a click as a confirmed registration. For news the synthetic path `/news/article/<id>` groups each article separately: open the equivalent actual `/news#update-<id>` in CardSchool; guides use `/content/<id>`. This allows per-content reporting without sending editor-authored titles. Exact confirmed trial or event registration counts are not available until a separate authorized, consented success signal from the external registration provider is implemented.

Tag links with `utm_source` from google, bing, facebook, instagram, whatsapp, youtube, tiktok, newsletter, cardschool and `utm_medium` from organic, social, paid_social, cpc, referral, email, qr, messaging. Campaigns use controlled codes e.g. `cs_event_202612`, optional numeric suffix `_1`; categories league, allstars, event, trial, training, home. No free-text campaign/term/content or raw URL parameters are sent. Untagged known host referrers are reduced to their safe domain; unknown referrers aren't passed.

## Acceptance before activation

- Use a test property and a non-production build, not the production ID; inspect network requests as well as DebugView. Flag off, missing ID, declined/unanswered consent, revoked consent, authenticated users, excluded route direct load and navigation **from opted-in public** to ticket, player and staff routes: no analytics traffic from any excluded context. Check history Back/Forward and changing tabs/auth state; do not rely on the flag alone if the real external library leaks data.
- Inspect every request for location, referrer, campaign fields and automatic events: no raw query/hash, player IDs, private URL, title or user/registration fields. If any unexpected request occurs, keep the flag off and fix before launch.
- Check two news articles and a guide, logical views once each including hash navigation, content-end once, homepage vs floating trial click, weekly challenge, find club, registration and WhatsApp clicks. Confirm UTM vocabulary and engagement reporting; no double counting from auto page views or enhanced measurement.
- The real destination tag can auto-initialize on the `js` command. Keep sanitized location/referrer/title plus `send_page_view:false` in a `set` command **before** `js`, then configure the stream. Regress this order and repeat a captured-network test using a synthetic URL with query values.
- Automated `scripts/verify-analytics.mjs` tests the adapter against a simulated Google layer (no external calls). Actual GA4 property settings, tag transport and reports cannot be established by these tests. Complete approval/consent review, real tag QA, report configuration, and release decision separately.

Sources: [Google manual SPA pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views), [Consent Mode](https://developers.google.com/tag-platform/security/concepts/consent-mode), [PII prevention](https://support.google.com/analytics/answer/6366371), [custom dimensions](https://support.google.com/analytics/answer/12229021).
