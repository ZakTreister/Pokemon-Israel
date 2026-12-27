import type {EventSummary} from '../src/types/event';
import type {HomepageFeedItem} from '../src/types/homepageFeed';
import type {Update} from '../src/types/update';
export type HomeMode='auto'|'news'|'event'|'custom';
export type HomeReference={kind:'news'|'event';id:string};
export interface HomepageSettings {mode:HomeMode;id:string;title:string;description:string;ctaText:string;ctaUrl:string;expiresOn:string;focusX:number;focusY:number;mobileFocusX:number;mobileFocusY:number;imageUrl:string;kidsBannerUrl:string;allStarsBannerUrl:string;items:HomeReference[]}
export type HomeFeature={kind:'default'|'custom';config:HomepageSettings}|{kind:'event';event:EventSummary;config:HomepageSettings}|{kind:'news';update:Update;config:HomepageSettings}|{kind:'feed';item:HomepageFeedItem;config:HomepageSettings};
export const HOME_IMAGE_ENTITY_ID:string;
export type HomeBannerUploadField='kidsBannerUploadId'|'allStarsBannerUploadId';
export const HOME_BANNER_IMAGES:readonly {
 key:'kids'|'allStars';
 urlField:'kidsBannerUrl'|'allStarsBannerUrl';
 mediaField:'kidsBannerMedia'|'allStarsBannerMedia';
 uploadField:HomeBannerUploadField;
 purpose:'homepage-kids-banner'|'homepage-all-stars-banner';
 entityId:string;
 label:string;
}[];
export const HOME_MODES:readonly HomeMode[];
export function defaultHomepage():HomepageSettings;
export function israelDay(value:Date|string|number):string;
export function validHomeLink(value:unknown):boolean;
export function eventIsCurrent(event:EventSummary,today:string):boolean;
export function activeHomeConfig(config:HomepageSettings,today:string):HomepageSettings;
export function selectHomeFeature(config:HomepageSettings,events:EventSummary[],updates:Update[],today:string,recentContent?:HomepageFeedItem[]):HomeFeature;
