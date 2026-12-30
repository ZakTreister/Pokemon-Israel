// Closed, shared vocabulary for both browser adapters and server validation.
export const FIXED_ANALYTICS_PAGES=Object.freeze({
  '/':'home','/news':'news_index','/events':'events','/tournaments':'events',
  '/gallery':'gallery','/rankings':'league','/all-stars':'all_stars','/store':'store','/birthday':'birthday',
});
export const CONTENT_KINDS=Object.freeze(['news_article','guide','event']);
export const PAGE_KINDS=Object.freeze([...new Set(Object.values(FIXED_ANALYTICS_PAGES)),...CONTENT_KINDS]);
export const CTA_NAMES=Object.freeze(['trial_home','trial_floating','find_club','weekly_challenge','event_registration','whatsapp']);
export const SOURCE_NAMES=Object.freeze(['google','bing','facebook','instagram','whatsapp','youtube','tiktok','newsletter','qr','cardschool','internal','other','direct_unknown']);
export const MAX_READING_SECONDS=1800;
export const READING_STEP_SECONDS=5;
export const PUBLIC_CONTENT_ID=/^[a-f0-9]{24}$/i;
