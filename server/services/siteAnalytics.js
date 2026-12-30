import {FIXED_ANALYTICS_PAGES,PAGE_KINDS,CONTENT_KINDS,CTA_NAMES,SOURCE_NAMES,PUBLIC_CONTENT_ID,MAX_READING_SECONDS,READING_STEP_SECONDS} from '../../shared/analyticsTaxonomy.js';
import {pageActive} from '../../shared/siteSettings.js';
import ContentPage from '../models/contentPageModel.js';
import Event from '../models/eventModel.js';
import Update from '../models/updateModel.js';
import Daily from '../models/siteAnalyticsDailyModel.js';
import {getSiteSettings} from './siteSettings.js';

export const analyticsEnabled=()=>process.env.FIRST_PARTY_ANALYTICS_ENABLED==='true';
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'});
export function analyticsDay(date=new Date()){
  const parts=Object.fromEntries(dateFormatter.formatToParts(date).map(({type,value})=>[type,value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
export function validateSample(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||!PAGE_KINDS.includes(input.kind))return null;
  const content=CONTENT_KINDS.includes(input.kind);
  if(content?(typeof input.contentId!=='string'||!PUBLIC_CONTENT_ID.test(input.contentId)):Object.hasOwn(input,'contentId'))return null;
  const base={event:input.event,kind:input.kind,contentId:content?input.contentId.toLowerCase():''};
  let data;
  if(input.event==='view'&&SOURCE_NAMES.includes(input.source))data={source:input.source};
  if(input.event==='cta'&&CTA_NAMES.includes(input.cta))data={cta:input.cta};
  if(input.event==='reading'&&input.kind==='guide'&&Number.isInteger(input.seconds)&&input.seconds>=0&&input.seconds<=MAX_READING_SECONDS&&input.seconds%READING_STEP_SECONDS===0&&typeof input.completed==='boolean')data={seconds:input.seconds,completed:input.completed};
  if(!data)return null;
  const allowed=['event','kind',...(content?['contentId']:[]),...Object.keys(data)];
  if(Object.keys(input).length!==allowed.length||Object.keys(input).some(key=>!allowed.includes(key)))return null;
  return {...base,...data};
}
const publicModels={
  guide:{model:ContentPage,filter:{status:'published'}},
  event:{model:Event,filter:{status:'published'}},
  news_article:{model:Update,filter:{published:{$ne:false},showInNews:{$ne:false}}},
};
export async function publicContent(kind,ids){
  const entry=publicModels[kind];
  if(!entry||!ids.length)return [];
  const rows=await entry.model.find({_id:{$in:ids},...entry.filter}).select(kind==='news_article'?'title eventId':'title').lean();
  if(kind!=='news_article')return rows;
  const eventIds=rows.flatMap(row=>row.eventId?[row.eventId]:[]);
  const published=eventIds.length?await Event.find({_id:{$in:eventIds},status:'published'}).select('_id').lean():[];
  const permitted=new Set(published.map(row=>String(row._id)));
  return rows.filter(row=>!row.eventId||permitted.has(String(row.eventId)));
}
export async function isPublicSample(sample){
  if(sample.contentId)return (await publicContent(sample.kind,[sample.contentId])).length===1;
  const path=Object.keys(FIXED_ANALYTICS_PAGES).find(path=>FIXED_ANALYTICS_PAGES[path]===sample.kind);
  return !!path&&pageActive(await getSiteSettings(),path);
}
export function increments(sample){
  if(sample.event==='view')return {views:1,['sources.'+sample.source]:1};
  if(sample.event==='cta')return {['ctas.'+sample.cta]:1};
  return {readingSamples:1,readingSeconds:sample.seconds,completedSamples:sample.completed?1:0};
}
export async function recordSample(sample,now=new Date()){
  const day=analyticsDay(now);
  const key=day+'|'+sample.kind+'|'+sample.contentId;
  const filter={_id:key};
  const update={$setOnInsert:{day,kind:sample.kind,contentId:sample.contentId},$inc:increments(sample)};
  try{await Daily.updateOne(filter,update,{upsert:true,setDefaultsOnInsert:false});}
  catch(error){
    // An upsert race can lose the insert on the same unique day key. Only
    // retry that definite failure, not ambiguous DB/network errors.
    if(error?.code!==11000)throw error;
    await Daily.updateOne(filter,{$inc:update.$inc});
  }
}
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function validateRange(from,to,today=analyticsDay()){
  return validDay(from)&&validDay(to)&&from<=to&&to<=today&&(Date.parse(to)-Date.parse(from))/86400000<=89;
}
const blank=()=>({views:0,readingSamples:0,readingSeconds:0,completedSamples:0,clicks:0});
function add(target,row){
  for(const field of ['views','readingSamples','readingSeconds','completedSamples'])target[field]+=row[field]||0;
  target.clicks+=CTA_NAMES.reduce((sum,name)=>sum+(row.ctas?.[name]||0),0);
}
export function summarize(rows,titles=new Map()){
  const totals=blank(),pages=new Map(),days=new Map();
  const sources=Object.fromEntries(SOURCE_NAMES.map(name=>[name,0]));
  const ctas=Object.fromEntries(CTA_NAMES.map(name=>[name,0]));
  for(const row of rows){
    add(totals,row);
    let date=days.get(row.day);
    if(!date){date={day:row.day,...blank()};days.set(row.day,date);}
    add(date,row);
    // Formerly public content is not exposed as a private title or ID.
    const key=row.kind+'|'+(row.contentId||'');
    const title=titles.get(key);
    const contentId=row.contentId&&title?row.contentId:'';
    const pageKey=row.kind+'|'+contentId;
    let page=pages.get(pageKey);
    if(!page){
      page={key:pageKey,kind:row.kind,contentId,title:title||'',...blank(),sources:{},ctas:{}};
      pages.set(pageKey,page);
    }
    add(page,row);
    for(const name of SOURCE_NAMES){
      const count=row.sources?.[name]||0;sources[name]+=count;page.sources[name]=(page.sources[name]||0)+count;
    }
    for(const name of CTA_NAMES){
      const count=row.ctas?.[name]||0;ctas[name]+=count;page.ctas[name]=(page.ctas[name]||0)+count;
    }
  }
  return {totals,pages:[...pages.values()].sort((a,b)=>b.views-a.views||a.key.localeCompare(b.key)),
    days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),sources,ctas};
}
export async function report(from,to){
  // Cap reads without returning partial/misleading totals. The user can
  // narrow their interval if the site ever grows past this bound.
  const rows=await Daily.find({day:{$gte:from,$lte:to}}).select('-_id -__v').limit(20001).lean().maxTimeMS(5000);
  if(rows.length>20000)return null;
  const titles=new Map();
  for(const kind of CONTENT_KINDS){
    const ids=[...new Set(rows.filter(r=>r.kind===kind&&r.contentId).map(r=>r.contentId))];
    for(const row of await publicContent(kind,ids))titles.set(kind+'|'+row._id,row.title);
  }
  return summarize(rows,titles);
}
