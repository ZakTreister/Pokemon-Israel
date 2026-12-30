import type {PageKind,Source,Cta} from '../../../shared/analyticsTaxonomy.js';
import api from '../../services/api';
export type Counts={views:number;readingSamples:number;readingSeconds:number;completedSamples:number;clicks:number};
export type PageReport=Counts&{key:string;kind:PageKind;contentId:string;title:string;sources:Partial<Record<Source,number>>;ctas:Partial<Record<Cta,number>>};
export type Report={enabled:boolean;totals:Counts;pages:PageReport[];days:(Counts&{day:string})[];sources:Record<Source,number>;ctas:Record<Cta,number>};
export const PAGE_LABELS:Record<PageKind,string>={home:'דף הבית',news_index:'חדשות',news_article:'כתבה',guide:'מדריך / עמוד תוכן',event:'אירוע',events:'אירועים וטורנירים',gallery:'גלריה',league:'ליגת הילדים',all_stars:'All-Stars',store:'חנות',birthday:'ימי הולדת'};
export const SOURCE_LABELS:Record<Source,string>={google:'Google',bing:'Bing',facebook:'Facebook',instagram:'Instagram',whatsapp:'WhatsApp',youtube:'YouTube',tiktok:'TikTok',newsletter:'דיוור',qr:'QR',cardschool:'CardSchool',internal:'ניווט פנימי',other:'אתר אחר',direct_unknown:'ישיר / לא ידוע'};
export const CTA_LABELS:Record<Cta,string>={trial_home:'שיעור ניסיון בדף הבית',trial_floating:'שיעור ניסיון (כפתור צף)',find_club:'מציאת חוג',weekly_challenge:'אתגר השבוע',event_registration:'הרשמה לאירוע',whatsapp:'WhatsApp'};
export function pageLabel(row:PageReport){return row.title||(['guide','news_article','event'].includes(row.kind)?PAGE_LABELS[row.kind]+' (תוכן שאינו פומבי כרגע)':PAGE_LABELS[row.kind]);}
export const readingMean=(row:Counts)=>row.readingSamples?Math.round(row.readingSeconds/row.readingSamples):null;
export const completion=(row:Counts)=>row.readingSamples?Math.round(100*row.completedSamples/row.readingSamples):null;
export const displayDuration=(seconds:number|null)=>seconds===null?'—':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export function day(date:Date){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(({type,value})=>[type,value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
export const loadReport=(from:string,to:string,signal:AbortSignal)=>api.get<Report>('/api/site-analytics/report',{params:{from,to},signal}).then(response=>response.data);
// Escape quotes, delimiters and spreadsheet formula starts, including editor titles.
export function csvCell(value:string|number|null){
  const raw=String(value??'');
  return '"'+(typeof value==='string'&&/^[\s\uFEFF]*[=+\-@\t\r]/.test(raw)?"'"+raw:raw).replace(/"/g,'""')+'"';
}
export function reportCsv(data:Report){
  const rows:(string|number|null)[][]=[
    ['עמוד','צפיות','לחיצות','מדידות קריאה','ממוצע שניות','השלמה %',...Object.values(SOURCE_LABELS),...Object.values(CTA_LABELS)],
    ...data.pages.map(page=>[pageLabel(page),page.views,page.clicks,page.readingSamples,readingMean(page),completion(page),...Object.keys(SOURCE_LABELS).map(key=>page.sources[key as Source]||0),...Object.keys(CTA_LABELS).map(key=>page.ctas[key as Cta]||0)]),
    [],['יום','צפיות','לחיצות','מדידות קריאה','ממוצע שניות','השלמה %'],
    ...data.days.map(date=>[date.day,date.views,date.clicks,date.readingSamples,readingMean(date),completion(date)]),
    [],['מקור','צפיות'],...Object.entries(SOURCE_LABELS).map(([name,label])=>[label,data.sources[name as Source]||0]),
    [],['כפתור','לחיצות'],...Object.entries(CTA_LABELS).map(([name,label])=>[label,data.ctas[name as Cta]||0]),
  ];
  return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export function downloadReport(data:Report,from:string,to:string){
  const url=URL.createObjectURL(new Blob([reportCsv(data)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='cardschool-statistics-'+from+'_'+to+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
