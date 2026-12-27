import Event from '../models/eventModel.js';
import ContentPage from '../models/contentPageModel.js';
import Update from '../models/updateModel.js';
import {getSiteSettings} from './siteSettings.js';
import {eventIsCurrent,israelDay} from '../../shared/homepage.js';
import {pageActive} from '../../shared/siteSettings.js';
import {publicMediaUrl} from './storage/mediaMetadata.js';

// Only reference public CMS destinations. Never emit raw HTML or management metadata.
const contentId=path=>typeof path==='string'?path.match(/^(?:https:\/\/(?:www\.)?cardschool\.co\.il)?\/content\/([a-f0-9]{24})(?:[?#][^\s]*)?$/i)?.[1].toLowerCase():undefined;
const textHas=(page,phrase)=>[page.title,page.navigationLabel,page.buttonLabel].some(text=>typeof text==='string'&&text.includes(phrase));
function linkedContent(html=''){
 return [...(html||'').matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)].map(match=>contentId(match[1])).filter(Boolean);
}
function trainingPages(pages,roots){
 const ids=new Set(pages.map(p=>String(p._id)));
 const seen=new Set(roots.flatMap(p=>[String(p._id),...linkedContent(p.bodyHtml),...linkedContent(p.mobileEnabled?p.mobileHtml:'')]).filter(id=>ids.has(id)));
 // Follow explicit enabled CMS button placement for nested pages, but not
 // arbitrary article cross-links that can lead back to unrelated site hubs.
 const edges=new Map();
 for(const p of pages)if(p.showAsButton)for(const target of p.buttonTargets||[]){
  const parent=contentId(target);if(!ids.has(parent))continue;
  if(!edges.has(parent))edges.set(parent,new Set());
  edges.get(parent).add(String(p._id));
 }
 const queue=[...seen];
 for(let i=0;i<queue.length;i++)for(const child of edges.get(queue[i])||[])if(!seen.has(child)){seen.add(child);queue.push(child);}
 return seen;
}
function inlineImage(html=''){
 const url=(html||'').match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g,'&')||'';
 return /^https:\/\/[^\s\\]+$/i.test(url)||/^\/(?!\/)[^\s\\]+$/.test(url)?url:'';
}
function image(row,primary,html){
 return publicMediaUrl(primary)||(row.mediaItems||[]).filter(m=>m.kind==='image').map(m=>publicMediaUrl(m.media)).find(Boolean)||inlineImage(html);
}
const timestamp=value=>value?new Date(value).getTime():NaN;
function item(row,kind,category,cover,coverEligible){
 const created=timestamp(row.createdAt||row.date);
 const updated=timestamp(row.updatedAt);
 const date=Number.isFinite(updated)?updated:created;
 if(!Number.isFinite(date))return null;
 return {id:String(row._id),kind,title:row.title,category,date:new Date(date).toISOString(),dateKind:Number.isFinite(created)&&date===created?'published':'updated',image:cover,coverEligible};
}
const sortRecent=(a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id);
const maxRecent=12;
// Navigation hubs are not editorial stories. A real guide can link to other
// pages, so only treat link-only/empty bodies as indexes (plus the training hub).
function substantivePage(page,parents){
 if([page.title,page.navigationLabel,page.buttonLabel].some(label=>label?.trim()==='חדר האימונים'))return false;
 const bodies=[page.bodyHtml,page.mobileEnabled?page.mobileHtml:''].filter(Boolean);
 const hasLinks=bodies.some(body=>linkedContent(body).length)||parents.has(String(page._id));
 const text=bodies.map(body=>body.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi,'').replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160);/gi,' ').trim()).join('');
 if(hasLinks&&!text)return false;
 return !!(text||page.subtitle?.trim()||page.mediaItems?.length||bodies.some(body=>/<(?:img|video|iframe)\b/i.test(body)));
}
export async function getHomepageFeed(){
 const settings=await getSiteSettings();
 const pinned=settings.homepage.items||[];
 const eventIds=await Event.distinct('_id',{status:'published'});
 const eventQuery={status:'published'};
 const newsQuery={published:{$ne:false},showInNews:{$ne:false},$or:[{eventId:null},{eventId:{$in:eventIds}}]};
 const eventProjection='title category createdAt updatedAt coverMedia mediaItems bodyHtml startDate endDate status';
 const newsProjection='title date createdAt updatedAt imageMedia mediaItems descriptionHtml';
 const pageQuery={status:'published'};
 const pageProjection='title subtitle navigationLabel buttonLabel bodyHtml mobileHtml mobileEnabled createdAt updatedAt mediaItems';
 const sorted=(Model,filter,fields)=>Model.find(filter).select(fields).sort({updatedAt:-1,createdAt:-1,_id:-1}).limit(maxRecent).lean();
 const selected=(Model,filter,fields,kind)=>{
  const ids=pinned.filter(p=>p.kind===kind).map(p=>p.id);
  return ids.length?Model.find({...filter,_id:{$in:ids}}).select(fields).lean():[];
 };
 const showNews=pageActive(settings,'/news');
 const [events,news,pages,graph,trainingRoots,pinnedEvents,pinnedNews]=await Promise.all([
  sorted(Event,eventQuery,eventProjection),
  showNews?sorted(Update,newsQuery,newsProjection):[],
  sorted(ContentPage,pageQuery,pageProjection),
  // Retrieve just the lightweight placement graph and training hub bodies;
  // never read every article's rich body or media to discover categories.
  ContentPage.find(pageQuery).select('showAsButton buttonTargets').lean(),
  ContentPage.find({...pageQuery,$or:['title','navigationLabel','buttonLabel'].map(field=>({[field]:/חדר האימונים/}))}).select('bodyHtml mobileHtml mobileEnabled').lean(),
  selected(Event,eventQuery,eventProjection,'event'),
  showNews?selected(Update,newsQuery,newsProjection,'news'):[],
 ]);
 const training=trainingPages(graph,trainingRoots);
 const parents=new Set(graph.filter(p=>p.showAsButton).flatMap(p=>(p.buttonTargets||[]).map(contentId).filter(Boolean)));
 const mapPage=p=>item(p,'content',textHas(p,'אתגר השבוע')?'אתגר השבוע':training.has(String(p._id))?'חדר האימונים':'תוכן באתר',image(p,null,p.bodyHtml)||inlineImage(p.mobileEnabled?p.mobileHtml:''),substantivePage(p,parents));
 const mappedPages=pages.map(mapPage).filter(Boolean);
 // If a run of index updates fills the recent window, still find the newest
 // substantive CMS candidate without loading every rich page at once.
 let offset=pages.length;
 while(!mappedPages.some(row=>row.coverEligible)&&offset>=maxRecent){
  const batch=await ContentPage.find(pageQuery).select(pageProjection).sort({updatedAt:-1,createdAt:-1,_id:-1}).skip(offset).limit(maxRecent).lean();
  const candidate=batch.map(mapPage).find(row=>row?.coverEligible);
  if(candidate)mappedPages.push(candidate);
  if(batch.length<maxRecent)break;
  offset+=batch.length;
 }
 const today=israelDay(new Date());
 const mapEvent=e=>item(e,'event',e.category==='all_stars'?'אירועים · אולסטארז':'אירועים',image(e,e.coverMedia,e.bodyHtml),eventIsCurrent(e,today));
 const mappedEvents=[...events,...pinnedEvents].map(mapEvent).filter(Boolean);
 if(!events.some(e=>eventIsCurrent(e,today))&&events.length===maxRecent){
  // Older records may be current events even when recently edited past
  // events fill the feed. Restrict the query to potentially current dates,
  // then apply the same exact Israel-day rule used everywhere else.
  const earliest=new Date(Date.parse(today+'T00:00:00Z')-3*3600000);
  const candidates=await Event.find({...eventQuery,$or:[{endDate:{$gte:earliest}},{endDate:null,startDate:{$gte:earliest}}]}).select(eventProjection).sort({updatedAt:-1,createdAt:-1,_id:-1}).lean();
  const candidate=candidates.find(e=>eventIsCurrent(e,today));
  if(candidate)mappedEvents.push(mapEvent(candidate));
 }
 const mappedNews=[...news,...pinnedNews].map(n=>item(n,'news','חדשות',image(n,n.imageMedia,n.descriptionHtml),true));
 const unique=[...new Map([...mappedPages,...mappedEvents,...mappedNews].filter(Boolean).map(row=>[row.kind+':'+row.id,row])).values()].sort(sortRecent);
 const pinnedKeys=new Set(pinned.map(p=>p.kind+':'+p.id));
 // Return the latest candidates and any older explicitly curated cards.
 const cover=unique.find(row=>row.coverEligible);
 return unique.filter((row,index)=>index<maxRecent||row===cover||pinnedKeys.has(row.kind+':'+row.id));
}
