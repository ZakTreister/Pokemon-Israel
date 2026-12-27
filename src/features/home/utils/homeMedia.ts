import type {EventSummary} from '../../../types/event';
import type {Update} from '../../../types/update';
function inlineImage(html?:string){
 const match=html?.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
 const url=match?.[1]?.replace(/&amp;/g,'&')||'';
 return /^https:\/\/[^\s]+$/i.test(url)||/^\/(?!\/)[^\s\\]+$/.test(url)?url:'';
}
export function eventImage(event:EventSummary){return event.coverUrl||event.mediaItems?.find(m=>m.kind==='image'&&m.url)?.url||inlineImage(event.bodyHtml);}
export function newsImage(update:Update){return update.image||update.mediaItems?.find(m=>m.kind==='image'&&m.url)?.url||inlineImage(update.descriptionHtml);}
export function newsHref(update:Update){return '/news#update-'+update.id;}

export function feedHref(row:{kind:'news'|'event'|'content';id:string}){return row.kind==='news'?'/news#update-'+row.id:row.kind==='event'?'/events/'+row.id:'/content/'+row.id;}
