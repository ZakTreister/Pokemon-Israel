import {useEffect,useState} from 'react';
import type {HomepageSettings,HomeBannerUploadField,HomeMode,HomeReference} from '../../../../shared/homepage';
import {defaultHomepage,HOME_BANNER_IMAGES,HOME_IMAGE_ENTITY_ID,israelDay,selectHomeFeature,validHomeLink} from '../../../../shared/homepage';
import {siteSettingsService} from '../../../services/siteSettings';
import {useSiteSettings} from '../../siteSettings/SiteSettingsProvider';
import {eventsService} from '../../../services/events';
import updatesService from '../../updates/updatesService';
import type {EventSummary} from '../../../types/event';
import type {HomepageFeedItem} from '../../../types/homepageFeed';
import type {Update} from '../../../types/update';
import Button from '../../../components/ui/Button';
import ImageUpload from '../../../components/ui/ImageUpload';
import {Card} from '../../../components/ui/Card';
import {requestError} from '../../../utils/requestError';
import MagazineHero from './MagazineHero';

export default function HomepageEditor(){
 const [value,setValue]=useState<HomepageSettings|null>(null),[events,setEvents]=useState<EventSummary[]>([]),[updates,setUpdates]=useState<Update[]>([]);
 const [recentContent,setRecentContent]=useState<HomepageFeedItem[]>([]);
 const [error,setError]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[uploadId,setUploadId]=useState<string|null|undefined>(undefined);
 const [bannerUploads,setBannerUploads]=useState<Partial<Record<HomeBannerUploadField,string|null>>>({});
 const [bannerBusy,setBannerBusy]=useState<Partial<Record<HomeBannerUploadField,boolean>>>({});
 const mediaBusy=uploading||Object.values(bannerBusy).some(Boolean);
 const {refresh}=useSiteSettings();
 useEffect(()=>{let active=true;Promise.all([siteSettingsService.homepage(),eventsService.manage(),updatesService.getUpdates(),siteSettingsService.recentContent().catch(()=>[])]).then(([home,ev,news,recent])=>{if(active){setValue(home);setEvents(ev.filter(e=>e.status==='published'));setUpdates(news);setRecentContent(recent);}}).catch(e=>{if(active)setError(requestError(e));});return()=>{active=false};},[]);
 const patch=(changes:Partial<HomepageSettings>)=>{setSaved(false);setValue(v=>v&&({...v,...changes}));};
 const options=[...updates.map(u=>({kind:'news' as const,id:u.id,title:'חדשות · '+u.title})),...events.map(e=>({kind:'event' as const,id:e.id,title:'אירוע · '+e.title}))];
 const valid=!!value&&validHomeLink(value.ctaUrl)&&(['event','news'].includes(value.mode)?options.some(o=>o.kind===value.mode&&o.id===value.id):value.mode!=='custom'||!!(value.title.trim()&&value.ctaText.trim()&&value.ctaUrl.trim()))&&value.items.every(item=>options.some(o=>o.kind===item.kind&&o.id===item.id));
 const save=async()=>{if(!value||!valid||busy||mediaBusy)return;setBusy(true);setError('');setSaved(false);try{setValue(await siteSettingsService.saveHomepage(value,uploadId,bannerUploads));setUploadId(undefined);setBannerUploads({});refresh();setSaved(true);}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 const updateItem=(index:number,raw:string)=>{if(!value)return;const items=[...value.items];if(!raw){items.splice(index,1);}else{const [kind,id]=raw.split(':');if(kind!=='news'&&kind!=='event')return;const item:HomeReference={kind,id};if(items.some((o,i)=>i!==index&&o.kind===kind&&o.id===id))return;items[index]=item;}patch({items});};
 const fieldClass='block w-full rounded-md border bg-card p-2';
 return <Card className="p-4 space-y-4"><h2 className="text-2xl font-bold">ניהול דף הבית</h2><p className="text-sm text-muted-foreground">בחרו כתבה, אירוע או תוכן עצמאי. אין צורך לערוך HTML. הבחירה האוטומטית מציגה את התוכן המהותי העדכני ביותר, ללא דפי אינדקס ואירועים שהסתיימו.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {!value&&!error&&<p role="status">טוען הגדרות דף הבית...</p>}
 {value&&<><fieldset disabled={busy||mediaBusy} className="space-y-4">
 <label className="block">תוכן מרכזי<select className={fieldClass} value={value.mode} onChange={e=>{const mode=e.target.value as HomeMode;patch({mode,id:'',title:'',description:'',ctaText:'',ctaUrl:'',expiresOn:''});}}>
 <option value="auto">בחירה אוטומטית</option><option value="news">כתבת חדשות</option><option value="event">אירוע</option><option value="custom">תוכן מותאם אישית</option></select></label>
 {(value.mode==='news'||value.mode==='event')&&<label className="block">בחירת תוכן מפורסם<select className={fieldClass} value={value.id} onChange={e=>patch({id:e.target.value})}><option value="">בחרו תוכן</option>{options.filter(o=>o.kind===value.mode).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>}
 {value.mode!=='auto'&&<><div className="grid gap-3 md:grid-cols-2"><label>כותרת {value.mode!=='custom'&&'(אופציונלי)'}<input className={fieldClass} maxLength={140} value={value.title} onChange={e=>patch({title:e.target.value})}/></label><label>טקסט כפתור<input className={fieldClass} maxLength={80} value={value.ctaText} onChange={e=>patch({ctaText:e.target.value})}/></label><label className="md:col-span-2">תיאור קצר<textarea className={fieldClass} rows={2} maxLength={500} value={value.description} onChange={e=>patch({description:e.target.value})}/></label><label>קישור לכפתור (פנימי או HTTPS)<input className={fieldClass} dir="ltr" value={value.ctaUrl} onChange={e=>patch({ctaUrl:e.target.value})}/></label><label>הצגה עד (כולל)<input className={fieldClass} type="date" value={value.expiresOn} onChange={e=>patch({expiresOn:e.target.value})}/></label></div>
 <ImageUpload label="תמונת שער חלופית (לא חובה)" purpose="homepage-image" entityId={HOME_IMAGE_ENTITY_ID} value={value.imageUrl} onBusyChange={setUploading} onChange={image=>{setUploadId(image?.uploadId??null);patch({imageUrl:image?.url||''});}}/>
 <div className="grid gap-3 sm:grid-cols-2">{([['focusX','מחשב · אופקי'],['focusY','מחשב · אנכי'],['mobileFocusX','נייד · אופקי'],['mobileFocusY','נייד · אנכי']] as const).map(([key,label])=><label key={key}>{label} ({value[key]}%)<input className="block w-full" type="range" min={0} max={100} value={value[key]} onChange={e=>patch({[key]:Number(e.target.value)})}/></label>)}</div></>}
 <h3 className="text-lg font-bold">תמונות הבאנרים של הליגות</h3>
 <p className="text-sm">בלי תמונה, הבאנר יוצג בצבע הליגה בלבד. התמונות אינן מחליפות את הלוגואים.</p>
 <div className="grid gap-4 sm:grid-cols-2">
 {HOME_BANNER_IMAGES.map(({key,urlField,uploadField,purpose,entityId,label})=><ImageUpload key={key} label={label} purpose={purpose} entityId={entityId} value={value[urlField]}
   onBusyChange={isBusy=>setBannerBusy(current=>({...current,[uploadField]:isBusy}))}
   onChange={image=>{setBannerUploads(current=>({...current,[uploadField]:image?.uploadId??null}));patch({[urlField]:image?.url||''});}}/>)}
 </div>
 <h3 className="text-lg font-bold">כרטיסי כתבות ואירועים</h3><p className="text-sm">עד ארבעה כרטיסים לפי הסדר שבחרתם; מקום פנוי מתמלא אוטומטית בתוכן עדכני.</p>
 {Array.from({length:Math.min(4,value.items.length+1)},(_,i)=>{const current=value.items[i];return <label className="block" key={i}>כרטיס {i+1}<select className={fieldClass} value={current?current.kind+':'+current.id:''} onChange={e=>updateItem(i,e.target.value)}><option value="">בחירה אוטומטית / הסרה</option>{current&&!options.some(o=>o.kind===current.kind&&o.id===current.id)&&<option value={current.kind+':'+current.id}>התוכן כבר אינו מפורסם — יש להסיר או להחליף</option>}{options.filter(o=>!value.items.some((item,j)=>j!==i&&item.kind===o.kind&&item.id===o.id)).map(o=><option key={o.kind+o.id} value={o.kind+':'+o.id}>{o.title}</option>)}</select></label>;})}
 <Button type="button" variant="outline" onClick={()=>{setUploadId(null);setSaved(false);setValue({...defaultHomepage(),kidsBannerUrl:value.kidsBannerUrl,allStarsBannerUrl:value.allStarsBannerUrl});}}>איפוס לבחירה אוטומטית</Button>
 </fieldset>
 <h3 className="font-bold">תצוגה מקדימה במחשב</h3><MagazineHero preview feature={selectHomeFeature(value,events,updates,israelDay(new Date()),recentContent)}/>
 <h3 className="font-bold">תצוגה מקדימה בנייד</h3><div className="max-w-[390px]"><MagazineHero preview small feature={selectHomeFeature(value,events,updates,israelDay(new Date()),recentContent)}/></div>
 {!valid&&<p role="status" className="text-sm text-destructive">יש לבחור תוכן מפורסם או להשלים את פרטי התוכן העצמאי ולהזין קישור תקין.</p>}
 <Button type="button" disabled={!valid||busy||mediaBusy} onClick={()=>void save()}>{busy?'שומר...':'שמור דף הבית'}</Button>{saved&&<p role="status">דף הבית עודכן</p>}
 </>}
 </Card>;
}
