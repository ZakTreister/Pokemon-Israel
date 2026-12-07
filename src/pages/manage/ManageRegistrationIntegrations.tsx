import {useEffect,useState} from 'react';
import {useNavigate,useParams} from 'react-router-dom';
import api from '../../services/api';
import {requestError} from '../../utils/requestError';
import Button from '../../components/ui/Button';
import {Card} from '../../components/ui/Card';
import {useConfirm} from '../../components/ui/ConfirmProvider';
import RegistrationCorrection,{type CorrectionRequest} from '../../features/registration/components/RegistrationCorrection';
import RegistrationEmailTemplateFields,{type EmailTemplate} from '../../features/registration/components/RegistrationEmailTemplateFields';

type Fields={fullName:string;city:string;email:string;phone:string};
type Rule={column:string;values:string[]};
type Mapping={tournamentId:string|null;rules:Rule[]};
export type Integration={_id?:string;name:string;spreadsheetId:string;tab:string;fields:Fields;filterColumns:string[];mappings:Mapping[];enabled:boolean;syncTime?:string;lastScheduledRunAt?:string;identityMigrated?:boolean;smsEnabled?:boolean;smsMode?:'manual'|'fallback'|'both';smsTemplate?:string;smsSenderId?:string;emailEnabled?:boolean;emailSenderName?:string;emailSubject?:string;emailHtml?:string;draft?:boolean;lastRunAt?:string;lastSummary?:Record<string,number>};
type Inspection={tabs:string[];columns:string[];values:Record<string,string[]>;canEdit?:boolean|null};
type Tournament={_id:string;title:string;date:string};
type TicketCursor={through:string;after:string};
type TicketResult={sent:number;failed:number;uncertain:number;skipped:number;remaining:number;nextCursor?:TicketCursor|null};
type TicketCounts={pending:number;sent:number;failed:number;uncertain:number;retryable:number;smsPending:number;smsSent:number;smsFailed:number;smsUncertain:number;smsFallbackPending:number;review:number;history:number};
type MigrationPreview={matched:number;assigned:number;archived:number;blockers:{row?:number;name?:string;reason:string}[];unmatched:number[];applied?:boolean;alreadyMigrated?:boolean};
type Registration={_id:string;fullName:string;city:string;state:string;reason:string;playerId?:{_id:string;firstName:string;lastName:string;city?:string}|null;tournamentId?:{_id:string;title:string;date:string}|null;sourceNeedsReview?:boolean;sourceMissing?:boolean;proposedName?:string;proposedCity?:string;proposedTournamentId?:{_id:string;title:string};rememberAlias?:boolean;approvedAlias?:boolean;smsStatus?:string;smsSentAt?:string;smsError?:string;emailStatus:string;emailSentAt?:string;emailError?:string;candidates:{id:string;name:string;city:string}[]};
const base='/api/registration-integrations';
const empty=():Integration=>({name:'',spreadsheetId:'',tab:'',fields:{fullName:'',city:'',email:'',phone:''},filterColumns:[],mappings:[],enabled:false,identityMigrated:true,smsEnabled:false,smsMode:'manual',smsTemplate:'כרטיס הכניסה של {{playerName}} לטורניר: {{ticketUrl}}',smsSenderId:'',syncTime:'03:00',emailEnabled:false,emailSenderName:'',emailSubject:'',emailHtml:'',draft:true});
const inputClass='w-full border rounded-md p-2 bg-background';
const labels:Record<string,string>={read:'שורות שנקראו',registered:'רישומים חדשים',existing:'כבר רשומים',review:'דורשים בדיקה',unmapped:'ללא מיפוי',failed:'נכשלו',removed:'הוסרו ידנית',emailsSent:'מיילים שנשלחו',emailsFailed:'מיילים שלא נשלחו',emailsPending:'מיילים ממתינים',citiesFilled:'ערים שהושלמו',smsSent:'SMS התקבלו בשירות',smsFailed:'SMS נכשלו'};
const listPath='/manage/integrations';
const hasCompleteConfig=(f:Integration)=>!!(f.name.trim()&&f.spreadsheetId.trim()&&f.tab&&f.fields.fullName&&f.filterColumns.length&&f.mappings.length&&f.mappings.every(m=>m.tournamentId&&m.rules.some(r=>r.values.length)));
export default function ManageRegistrationIntegrations(){
 const {id='new'}=useParams();
 return <IntegrationEditor key={id} id={id}/>;
}
function IntegrationEditor({id}:{id:string}){
 const navigate=useNavigate(),creating=id==='new';
 const {showConfirm}=useConfirm();
 const [defaultTemplate,setDefaultTemplate]=useState<EmailTemplate|null>(null),[emailBusy,setEmailBusy]=useState(false);
 const [tournaments,setTournaments]=useState<Tournament[]>([]),[form,setForm]=useState<Integration>(empty),[inspection,setInspection]=useState<Inspection>({tabs:[],columns:[],values:{}}),[registrations,setRegistrations]=useState<Registration[]>([]),[summary,setSummary]=useState<Record<string,number>|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[loaded,setLoaded]=useState(creating),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [ticketCounts,setTicketCounts]=useState<TicketCounts|null>(null);
 const [migration,setMigration]=useState<MigrationPreview|null>(null),[correction,setCorrection]=useState<Registration|null>(null),[search,setSearch]=useState(''),[filterTournament,setFilterTournament]=useState(''),[filterStatus,setFilterStatus]=useState(''),[testPhone,setTestPhone]=useState('');
 const [ticketProgress,setTicketProgress]=useState<{processed:number;total:number}|null>(null);
 const requestInspection=async(f:Integration)=>(await api.post<Inspection>(base+'/inspect',{spreadsheet:f.spreadsheetId,tab:f.tab,filterColumns:f.filterColumns,privateColumns:[f.fields.fullName,f.fields.email,f.fields.phone]},{timeout:60000})).data;
 const inspect=async(f:Integration)=>setInspection(await requestInspection(f));
 const loadRecords=async(recordId:string)=>{
   const [records,counts]=await Promise.all([api.get<Registration[]>(base+'/'+recordId+'/registrations'),api.get<TicketCounts>(base+'/'+recordId+'/ticket-counts')]);
   setRegistrations(records.data);setTicketCounts(counts.data);
 };
 useEffect(()=>{
   let active=true;
   async function load(){
     try{
       if(!creating){
         const {data:f}=await api.get<Integration>(base+'/'+id);
         if(!active)return;
         setForm(f);setSummary(f.lastSummary||null);setLoaded(true);
         try{const [records,counts]=await Promise.all([api.get<Registration[]>(base+'/'+id+'/registrations'),api.get<TicketCounts>(base+'/'+id+'/ticket-counts')]);if(active){setRegistrations(records.data);setTicketCounts(counts.data);}}catch(e){if(active)setError(requestError(e));}
         if(f.spreadsheetId)try{const data=await requestInspection(f);if(active)setInspection(data);}catch(e){if(active)setError(requestError(e));}
       }
       const {data:template}=await api.get<EmailTemplate>(base+'/email-template');if(active)setDefaultTemplate(template);
       const {data}=await api.get<Tournament[]>(base+'/tournaments');
       if(active)setTournaments(data);
     }catch(e){if(active)setError(requestError(e));}
     finally{if(active)setLoading(false);}
   }
   void load();return()=>{active=false;};
 },[creating,id]);
 const run=async(fn:()=>Promise<void>)=>{if(busy||emailBusy)return;setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 const patch=(p:Partial<Integration>)=>{setDirty(true);setMessage('');setForm(v=>({...v,...p}));};
 const mapping=(i:number,p:Partial<Mapping>)=>{setDirty(true);setMessage('');setForm(v=>({...v,mappings:v.mappings.map((m,j)=>i===j?{...m,...p}:m)}));};
 const setRule=(i:number,column:string,values:string[])=>mapping(i,{rules:[...form.mappings[i].rules.filter(r=>r.column!==column),...(values.length?[{column,values}]:[])]});
 const ready=hasCompleteConfig(form);
 const save=async(close=false)=>{
   if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(form.syncTime??'03:00'))throw new Error('יש לבחור שעת סנכרון תקינה');
   const draft=!ready;
   const payload={...form,draft,enabled:!draft&&form.enabled&&inspection.canEdit===true};
   const response=form._id?await api.put<Integration>(base+'/'+form._id,payload,{timeout:60000}):await api.post<Integration>(base,payload,{timeout:60000});
   setForm(response.data);setDirty(false);setMessage(draft?'הטיוטה נשמרה; הסנכרון מושבת':'האינטגרציה נשמרה');
   if(close){navigate(listPath);return;}
   if(creating)navigate(listPath+'/'+response.data._id,{replace:true});
 };
 const sync=async(dryRun:boolean,sendNewEmails=false)=>{if(!form._id||form.draft||dirty||!form.identityMigrated)return;const r=await api.post<Record<string,number>>(base+'/'+form._id+'/sync',{dryRun,sendNewEmails},{timeout:sendNewEmails?900000:300000});setSummary(r.data);await loadRecords(form._id);setMessage(dryRun?'בדיקה בלבד — לא נרשמו שחקנים':'הסנכרון הסתיים');};
 const sendTickets=async(record?:Registration,mode:'pending'|'failed'='pending')=>{
   if(!form._id||form.draft||dirty||!form.identityMigrated||!form.fields.email)return;
   const message=record?'לשלוח כרטיס עבור '+record.fullName+'? אם כבר נשלח כרטיס או שתוצאת השליחה אינה ודאית, עלול להישלח מייל נוסף.':mode==='failed'?'לנסות שוב לשלוח את כל הכרטיסים שנכשלו בוודאות? כרטיסים שנשלחו או שתוצאתם אינה ודאית לא ייכללו.':'לשלוח כרטיסים לכל הנרשמים שממתינים? הכתובות ייקראו מהגיליון בעת השליחה.';
   if(!await showConfirm({title:record?'שליחת כרטיס כניסה':mode==='failed'?'שליחה חוזרת של כרטיסים שנכשלו':'שליחת כרטיסים לנרשמים',message,confirmText:'שלח'}))return;
   await run(async()=>{
     const url=base+'/'+form._id+(record?'/send-ticket/'+record._id:'/send-tickets');
     let cursor:TicketCursor|null=null;
     const totals={sent:0,failed:0,uncertain:0,skipped:0};
     let processed=0;
     const total=record?1:(mode==='failed'?ticketCounts?.retryable:ticketCounts?.pending)??0;
     setTicketProgress({processed,total});
     try{
       do{
         const response=await api.post<TicketResult>(url,{confirm:true,mode,bulk:!record,cursor},{timeout:900000});
         const data:TicketResult=response.data;
         for(const key of ['sent','failed','uncertain','skipped'] as const)totals[key]+=data[key];
         processed=totals.sent+totals.failed+totals.uncertain+totals.skipped;
         setTicketProgress({processed,total:Math.max(total,processed+data.remaining)});
         cursor=record?null:data.nextCursor??null;
       }while(cursor);
       setMessage('נשלחו: '+totals.sent+' · ניסיונות שנכשלו: '+totals.failed+' · לא ודאי: '+totals.uncertain+' · דולגו: '+totals.skipped);
     }catch(e){
       setMessage('עד עצירת השליחה: נשלחו '+totals.sent+' · נכשלו '+totals.failed+' · לא ודאי '+totals.uncertain+' · דולגו '+totals.skipped);
       throw e;
     }finally{
       setTicketProgress(null);
       await loadRecords(form._id!);
     }
   });
 };
 const mailActionsDisabled=!!form.draft||dirty||emailBusy||busy||!form.fields.email||!form.identityMigrated||inspection.canEdit!==true;
 const smsActionsDisabled=!!form.draft||dirty||emailBusy||busy||!form.smsEnabled||!form.fields.phone||!form.identityMigrated||inspection.canEdit!==true;
 const migrate=async(apply=false)=>{
  if(!form._id||dirty||form.draft)return;
  if(apply&&!await showConfirm({title:'מעבר למזהי CardSchool',message:'ודאו גיבוי ושאין כרגע עריכה, מיון או כתיבה של Grow לגיליון. הפעולה אינה שולחת מיילים ואינה משנה משתתפים.',confirmText:'בצע מעבר'}))return;
  await run(async()=>{const {data}=await api.post<MigrationPreview>(base+'/'+form._id+'/migrate-identity',{apply,confirm:apply},{timeout:300000});setMigration(data);if(data.applied||data.alreadyMigrated){const {data:updated}=await api.get<Integration>(base+'/'+form._id);setForm(updated);await loadRecords(form._id!);setMessage('מעבר המזהים הסתיים');}});
 };
 const applyCorrection=async(value:CorrectionRequest)=>{
  if(!form._id||!correction)return;
  if(!await showConfirm({title:'תיקון שיוך',message:'השינוי יעדכן את שיוך ההרשמה ואת המשתתפים. אין למחוק את השחקן המקורי. להמשיך?',confirmText:'אשר'}))return;
  await api.post(base+'/'+form._id+'/correct/'+correction._id,{...value,confirm:true});
  setCorrection(null);await loadRecords(form._id);setMessage('שיוך ההרשמה עודכן');
 };
 const sendSms=async(record?:Registration,mode:'pending'|'failed'|'fallback'='pending')=>{
  if(!form._id||smsActionsDisabled)return;
  if(!await showConfirm({title:'שליחת SMS',message:record?'שליחת כרטיס ל'+record.fullName+'? שליחה חוזרת עלולה ליצור הודעה נוספת.':'לשלוח SMS לכל ההרשמות '+(mode==='failed'?'שנכשלו בוודאות':mode==='fallback'?'שהמייל שלהן נכשל או שאין ערוץ מייל':'הממתינות')+'? הפעולה כרוכה בעלות.',confirmText:'שלח SMS'}))return;
  await run(async()=>{let cursor:TicketCursor|null=null,sent=0,failed=0;do{
    const response:{data:TicketResult}=await api.post<TicketResult>(base+'/'+form._id+(record?'/send-sms/'+record._id:'/send-sms'),{confirm:true,mode,cursor},{timeout:900000});
    sent+=response.data.sent;failed+=response.data.failed+response.data.uncertain+response.data.skipped;cursor=response.data.nextCursor||null;
  }while(!record&&cursor);await loadRecords(form._id!);setMessage('SMS התקבלו בשירות: '+sent+'; לא הושלמו: '+failed);});
 };
 const testSms=async()=>{
  if(!await showConfirm({title:'SMS לבדיקה',message:'לשלוח הודעת בדיקה למספר שהזנת? ההודעה עשויה להיות כרוכה בעלות.',confirmText:'שלח'}))return;
  await run(async()=>{await api.post(base+'/sms-test',{to:testPhone,template:form.smsTemplate,senderId:form.smsSenderId,confirm:true});setMessage('SMS בדיקה התקבל בשירות AWS');});
 };
 const reviewRecords=registrations.filter(r=>r.state==='review'||r.state==='registered'&&(r.sourceNeedsReview||r.sourceMissing));
 const historyRecords=registrations.filter(r=>['removed','superseded'].includes(r.state));
 const shownRecords=registrations.filter(r=>r.state==='registered'&&!r.sourceNeedsReview&&!r.sourceMissing&&(!filterTournament||r.tournamentId?._id===filterTournament)&&(!filterStatus||r.emailStatus===filterStatus)&&(!search||[r.fullName,r.city,r.playerId?.firstName,r.playerId?.lastName].join(' ').includes(search)));
 const statusText=(status?:string)=>({pending:'ממתין',sent:'התקבל בשירות',failed:'נכשל',sending:'לא ודאי',uncertain:'לא ודאי'} as Record<string,string>)[status||'pending']||status;
 const assigned=(r:Registration)=>r.playerId?r.playerId.firstName+' '+r.playerId.lastName:'ללא שיוך';

 const override=!!(form.emailSubject||form.emailHtml);
 const emailTemplate=override?{subject:form.emailSubject||'',html:form.emailHtml||'',senderName:form.emailSenderName||''}:defaultTemplate?{...defaultTemplate,senderName:form.emailSenderName||''}:null;
 const saveActions=()=> <div className="flex flex-wrap gap-2">
   <Button disabled={busy||emailBusy||!form.name.trim()} onClick={()=>void run(()=>save())}>שמור</Button>
   <Button variant="outline" disabled={busy||emailBusy||!form.name.trim()} onClick={()=>void run(()=>save(true))}>שמור וסגור</Button>
 </div>;
 return <div className="space-y-4" dir="rtl">
 <h2 className="text-2xl font-bold">{creating?'אינטגרציה חדשה':'עריכת אינטגרציה'}</h2>
 <p className="text-sm text-muted-foreground">מקור Google Sheets אחד, מיפויים למספר טורנירים. ניהול הרשמה, שליחת כרטיסים וסימון הגעה.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
 {loading?<p role="status">טוען אינטגרציה...</p>:loaded&&<>
 {saveActions()}
 {ready&&form.draft&&<p className="text-sm text-muted-foreground">האינטגרציה תצא ממצב טיוטה לאחר השמירה. סנכרון אוטומטי יופעל רק אם האפשרות מסומנת.</p>}
 {!ready&&<p className="text-sm text-muted-foreground">ההגדרות אינן מלאות. לאחר הזנת שם, השמירה תיצור טיוטה באופן אוטומטי. לאחר השלמת ההגדרות ושמירה, ניתן יהיה לסנכרן.</p>}
 <fieldset disabled={busy} className="space-y-4">
 <Card className="p-4 space-y-3">
 <label className="block">שם האינטגרציה<input className={inputClass} value={form.name} onChange={e=>patch({name:e.target.value})}/></label>
 <label className="block">כתובת או מזהה Google Sheets<input dir="ltr" className={inputClass} value={form.spreadsheetId} onChange={e=>{patch({spreadsheetId:e.target.value,tab:'',fields:empty().fields,filterColumns:[],mappings:[]});setInspection({tabs:[],columns:[],values:{}});}}/></label>
 <Button variant="outline" onClick={()=>void run(()=>inspect(form))}>בדוק חיבור וטען לשוניות</Button>
 {inspection.canEdit===true&&<p role="status" className="text-sm text-green-700">הרשאת קריאה ועריכה תקינה</p>}
 {inspection.canEdit===false&&<p role="alert" className="text-sm text-destructive">אין הרשאת עריכה בגיליון. לא ניתן להפעיל אינטגרציה עד שחשבון השירות יקבל הרשאת Editor.</p>}
 <label className="block">לשונית מקור<select className={inputClass} value={form.tab} onChange={e=>{const next={...form,tab:e.target.value,fields:empty().fields,filterColumns:[],mappings:[]};setDirty(true);setForm(next);setInspection(v=>({...v,columns:[],values:{}}));void run(()=>inspect(next));}}><option value="">בחר לשונית</option>{[...new Set([...inspection.tabs,form.tab].filter(Boolean))].map(t=><option key={t}>{t}</option>)}</select></label>
 <h3 className="font-bold">מיפוי עמודות</h3>
 {([['fullName','שם מלא'],['city','עיר'],['email','עמודת מייל (נקראת בזמן השליחה בלבד)'],['phone','עמודת טלפון (נקראת בזמן השליחה בלבד)']] as const).map(([k,label])=><label key={k} className="block">{label}<select className={inputClass} value={form.fields[k]||''} onChange={e=>patch({fields:{...form.fields,[k]:e.target.value}})}><option value="">לא הוגדר</option>{[...new Set([...inspection.columns,form.fields[k]].filter(Boolean))].map(c=><option key={c}>{c}</option>)}</select></label>)}
 <h3 className="font-bold">עמודות סינון</h3>
 <div className="grid gap-2 sm:grid-cols-2">{[...new Set([...inspection.columns,...form.filterColumns])].filter(c=>!Object.values(form.fields).includes(c)&&!/mail|phone|טלפון|מייל|דוא.?ל|נייד/i.test(c)).map(c=><label key={c} className="flex gap-2 items-center"><input type="checkbox" checked={form.filterColumns.includes(c)} onChange={e=>patch({filterColumns:e.target.checked?[...form.filterColumns,c]:form.filterColumns.filter(x=>x!==c),mappings:form.mappings.map(m=>({...m,rules:m.rules.filter(r=>e.target.checked||r.column!==c)}))})}/>{c}</label>)}</div>
 <Button variant="outline" onClick={()=>void run(()=>inspect(form))}>טען ערכי סינון מהגיליון</Button>
 </Card>
 <Card className="p-4 space-y-3"><h3 className="font-bold">מיפויים לטורנירים</h3>
 {form.mappings.map((m,i)=><div key={i} className="border rounded-lg p-3 space-y-3">
 <label className="block">טורניר יעד<select className={inputClass} value={m.tournamentId||''} onChange={e=>mapping(i,{tournamentId:e.target.value})}><option value="">בחר טורניר</option>{tournaments.map(t=><option key={t._id} value={t._id}>{t.title} · {new Date(t.date).toLocaleDateString('he-IL')}</option>)}</select></label>
 {form.filterColumns.map(c=>{
 const selected=m.rules.find(r=>r.column===c)?.values||[];
 const options=[...new Set([...(inspection.values[c]||[]),...selected])];
 return <div key={c} className="space-y-1">
 <label className="block">{c}<select multiple className={inputClass} value={selected.length?selected:['']} onChange={e=>{
 const values=Array.from(e.target.selectedOptions,o=>o.value);
 setRule(i,c,selected.length&&values.includes('')?[]:values.filter(Boolean));
 }}><option value="">כל הערכים – ללא סינון</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>
 {selected.length>0&&<Button size="sm" variant="outline" onClick={()=>setRule(i,c,[])}>נקה בחירה</Button>}
 </div>;
 })}
 <Button variant="outline" onClick={()=>patch({mappings:form.mappings.filter((_,j)=>i!==j)})}>הסר מיפוי</Button>
 </div>)}
 <Button variant="outline" onClick={()=>patch({mappings:[...form.mappings,{tournamentId:'',rules:[]}]})}>הוסף מיפוי לטורניר</Button>
 <label className="flex items-center gap-2"><input type="checkbox" checked={ready&&form.enabled&&inspection.canEdit===true} disabled={!ready||inspection.canEdit!==true} onChange={e=>patch({enabled:e.target.checked})}/>סנכרון יומי אוטומטי</label>
 <label className="block space-y-1"><span className="font-medium">שעת הסנכרון היומית (שעון ישראל)</span><input aria-label="שעת הסנכרון היומית" type="time" step={60} required dir="ltr" value={form.syncTime??'03:00'} onChange={e=>patch({syncTime:e.target.value})} className="block border rounded-md p-2 bg-background"/></label>
 <p className="text-sm text-muted-foreground">השעה נשמרת לכל אינטגרציה בנפרד, לפי שעון ישראל כולל שעון קיץ. לאחר שמירה, הסנכרון האוטומטי יחכה למועד העתידי הקרוב. אם השעה כבר חלפה, הסנכרון יתבצע מחר. ניתן לסנכרן ידנית בכל עת לאחר השמירה.</p>
 </Card>
 <Card className="p-4 space-y-3">
 <h3 className="font-bold">הגדרות מייל וכרטיס כניסה</h3>
 <label className="flex gap-2 items-center"><input type="checkbox" checked={!!form.emailEnabled} disabled={!ready||!form.fields.email} onChange={e=>patch({emailEnabled:e.target.checked})}/>שליחה אוטומטית לנרשמים חדשים בסנכרון היומי</label>
 <p className="text-sm text-muted-foreground">הפעלת האפשרות לא תשלח כרטיסים לנרשמים קיימים. לשם כך השתמש בשליחה המרוכזת.</p>
 <label className="flex gap-2 items-center"><input type="checkbox" checked={override} disabled={!defaultTemplate} onChange={e=>patch(e.target.checked?{emailSubject:defaultTemplate?.subject||'',emailHtml:defaultTemplate?.html||''}:{emailSubject:'',emailHtml:''})}/>השתמש בתבנית מותאמת לאינטגרציה</label>
 {emailTemplate&&<RegistrationEmailTemplateFields template={emailTemplate} readOnly={!override} inheritedSenderName={defaultTemplate?.senderName||'CardSchool'} onChange={template=>patch(override?{emailSubject:template.subject,emailHtml:template.html,emailSenderName:template.senderName||''}:{emailSenderName:template.senderName||''})} onBusyChange={setEmailBusy}/>}
 </Card>
 <Card className="p-4 space-y-3">
 <h3 className="font-bold">שליחת כרטיס ב-SMS</h3>
 <label className="flex gap-2"><input type="checkbox" checked={!!form.smsEnabled} disabled={!form.fields.phone} onChange={e=>patch({smsEnabled:e.target.checked})}/>הפעל SMS</label>
 {form.smsEnabled&&<>
  <label className="block">מדיניות<select className={inputClass} value={form.smsMode||'manual'} onChange={e=>patch({smsMode:e.target.value as Integration['smsMode']})}><option value="manual">ידנית בלבד</option><option value="fallback">לחדשים שלא ניתן היה לשלוח להם מייל</option><option value="both">לכל הנרשמים החדשים, בנוסף למייל</option></select></label>
  <label className="block">מזהה שולח AWS<input className={inputClass} dir="ltr" value={form.smsSenderId||''} placeholder="הגדרת ברירת המחדל בשרת" onChange={e=>patch({smsSenderId:e.target.value})}/></label>
  <label className="block">תוכן SMS<textarea className={inputClass} value={form.smsTemplate||'כרטיס הכניסה של {{playerName}} לטורניר: {{ticketUrl}}'} onChange={e=>patch({smsTemplate:e.target.value})}/></label>
  <p className="text-xs text-muted-foreground">משתנים: {'{{playerName}}, {{tournamentName}}, {{tournamentDate}}, {{tournamentLocation}}, {{ticketUrl}}'}. חובה לכלול קישור לכרטיס. מספרי הטלפון אינם נשמרים בשרת.</p>
  <label className="block">טלפון לבדיקה<input className={inputClass} dir="ltr" type="tel" value={testPhone} onChange={e=>setTestPhone(e.target.value)}/></label><Button variant="outline" disabled={busy||!testPhone.trim()} onClick={()=>void testSms()}>שלח SMS לבדיקה</Button>
 </>}
 </Card>
 {form._id&&!form.identityMigrated&&<Card className="p-4 space-y-3"><h3 className="font-bold">מעבר חד פעמי למזהי CardSchool</h3><p>סנכרון ושליחה מושבתים עד להשלמת המעבר. יש לגבות נתונים, להעניק הרשאת עריכה ולהימנע משינוי שורות בזמן הפעולה.</p>
 <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={dirty||!!form.draft||busy} onClick={()=>void migrate()}>בדיקת מעבר ללא שמירה</Button><Button disabled={dirty||!!form.draft||busy||inspection.canEdit!==true||!migration||migration.blockers.length>0} onClick={()=>void migrate(true)}>בצע מעבר מזהים</Button></div>
 {migration&&<div className="space-y-1"><p>תואמו: {migration.matched} · מזהים לכתיבה: {migration.assigned} · רשומות ישנות להחלפה: {migration.archived}</p><p>שורות חדשות ללא רישום קיים: {migration.unmatched.length}</p>{migration.blockers.map((b,i)=><p key={i} className="text-destructive">{b.name||('שורה '+b.row)}: {b.reason}</p>)}</div>}
 </Card>}
 {form._id&&<Card className="p-4 space-y-3"><h3 className="font-bold">סנכרון וסטטוס</h3>
 <div className="flex flex-wrap gap-2"><Button disabled={!!form.draft||dirty||!form.identityMigrated} variant="outline" onClick={()=>void run(()=>sync(true))}>בדיקה ללא שמירה</Button><Button disabled={!!form.draft||dirty||!form.identityMigrated||inspection.canEdit!==true} onClick={()=>void run(()=>sync(false))}>סנכרן ללא מיילים</Button><Button disabled={!!form.draft||dirty||emailBusy||busy||(!form.fields.email&&!form.smsEnabled)||!form.identityMigrated||inspection.canEdit!==true} onClick={()=>void run(()=>sync(false,true))}>סנכרן ושלח לחדשים</Button></div>
 {summary&&<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{Object.entries(summary).map(([k,v])=><div key={k} className="border rounded p-2">{labels[k]||k}<p className="text-xl font-bold">{v}</p></div>)}</div>}
 {(form.draft||dirty)&&<p className="text-sm text-muted-foreground">יש להשלים ולשמור את ההגדרות לפני סנכרון.</p>}
 <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
 {([['pending','ממתינים'],['sent','התקבלו ב-SES'],['failed','נכשלו'],['uncertain','לא ודאי']] as const).map(([key,label])=><div key={key} className="border rounded-md p-3"><p className="text-sm text-muted-foreground">{label}</p><p className="font-bold text-xl">{ticketCounts?.[key]??'—'}</p></div>)}
 </div>
 <div className="flex flex-wrap gap-2">
 <Button disabled={mailActionsDisabled||!ticketCounts?.pending} onClick={()=>void sendTickets()}>שלח כרטיסים לנרשמים ממתינים ({ticketCounts?.pending??0})</Button>
 <Button variant="outline" disabled={mailActionsDisabled||!ticketCounts?.retryable} onClick={()=>void sendTickets(undefined,'failed')}>שלח שוב כרטיסים שנכשלו ({ticketCounts?.retryable??0})</Button>
 </div>
 <p className="text-xs text-muted-foreground">שליחה חוזרת מרוכזת אינה כוללת מיילים שכבר התקבלו ב-SES או שתוצאתם אינה ודאית. השליחה מתבצעת בקבוצות של עד 50, ברצף, ללא לחיצה נוספת.</p>
 {ticketProgress&&<div role="status" className="space-y-1"><p>כרטיסים שטופלו: {ticketProgress.processed} מתוך {ticketProgress.total}</p><progress className="w-full" value={ticketProgress.processed} max={Math.max(1,ticketProgress.total)}/></div>}
 {form.smsEnabled&&<div className="space-y-2"><h4 className="font-bold">סטטוס SMS</h4><p>ממתינים: {ticketCounts?.smsPending??'—'} · התקבלו בשירות: {ticketCounts?.smsSent??'—'} · נכשלו: {ticketCounts?.smsFailed??'—'} · לא ודאי: {ticketCounts?.smsUncertain??'—'}</p><div className="flex flex-wrap gap-2"><Button disabled={smsActionsDisabled||!ticketCounts?.smsPending} onClick={()=>void sendSms()}>שלח SMS לממתינים</Button><Button variant="outline" disabled={smsActionsDisabled||!ticketCounts?.smsFallbackPending} onClick={()=>void sendSms(undefined,'fallback')}>שלח SMS לממתינים ללא מייל ({ticketCounts?.smsFallbackPending??0})</Button><Button variant="outline" disabled={smsActionsDisabled||!ticketCounts?.smsFailed} onClick={()=>void sendSms(undefined,'failed')}>שלח SMS חוזר לנכשלים</Button></div></div>}
 <h4 className="font-bold">סטטוס כרטיסים – הרשמות פעילות</h4>
 <div className="grid sm:grid-cols-3 gap-2">
 <input className={inputClass} placeholder="חפש שם או עיר" value={search} onChange={e=>setSearch(e.target.value)}/>
 <select className={inputClass} aria-label="סינון טורניר" value={filterTournament} onChange={e=>setFilterTournament(e.target.value)}><option value="">כל הטורנירים</option>{Array.from(new Map(registrations.filter(r=>r.tournamentId).map(r=>[r.tournamentId!._id,r.tournamentId!.title])).entries()).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>
 <select className={inputClass} aria-label="סינון סטטוס מייל" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}><option value="">כל סטטוסי המייל</option>{['pending','sent','failed','uncertain','sending'].map(v=><option key={v} value={v}>{statusText(v)}</option>)}</select>
 </div>
 <div className="overflow-x-auto max-h-96 overflow-y-auto"><table className="w-full text-sm"><thead><tr className="border-b">{['שם בגיליון ועיר','שחקן משויך','טורניר','מייל',...(form.smsEnabled?['SMS']:[]),'פעולות'].map(h=><th key={h} className="p-2 text-start">{h}</th>)}</tr></thead><tbody>
 {shownRecords.map(r=><tr key={r._id} className="border-b"><td className="p-2">{r.fullName}<div className="text-xs">{r.city}</div></td><td className="p-2">{assigned(r)}{assigned(r)!==r.fullName&&<p className="text-amber-700 text-xs">שם שונה מהמקור</p>}</td><td className="p-2">{r.tournamentId?.title||'—'}</td><td className="p-2">{r.emailStatus==='sent'?'התקבל ב-SES':statusText(r.emailStatus)}{r.emailSentAt&&<div className="text-xs">{new Date(r.emailSentAt).toLocaleString('he-IL')}</div>}{r.emailError&&<div className="text-xs text-destructive">{r.emailError}</div>}</td>
 {form.smsEnabled&&<td className="p-2">{statusText(r.smsStatus)}{r.smsSentAt&&<div className="text-xs">{new Date(r.smsSentAt).toLocaleString('he-IL')}</div>}{r.smsError&&<div className="text-xs text-destructive">{r.smsError}</div>}</td>}
 <td className="p-2"><div className="flex flex-col gap-1"><Button size="sm" variant="outline" disabled={mailActionsDisabled} onClick={()=>void sendTickets(r)}>{r.emailStatus==='pending'?'שלח מייל':'שלח מייל שוב'}</Button>{form.smsEnabled&&<Button size="sm" variant="outline" disabled={smsActionsDisabled} onClick={()=>void sendSms(r)}>שלח SMS</Button>}<Button size="sm" variant="outline" disabled={dirty||!!form.draft||!form.identityMigrated} onClick={()=>setCorrection(r)}>תיקון שיוך</Button>{(r.rememberAlias||r.approvedAlias)&&<Button size="sm" variant="outline" disabled={dirty} onClick={()=>void run(async()=>{await api.post(base+'/'+form._id+'/revoke-alias/'+r._id);await loadRecords(form._id!);})}>בטל התאמה שמורה</Button>}</div></td></tr>)}
 </tbody></table></div>
 <h4 className="font-bold">רישומים הדורשים טיפול ({reviewRecords.length})</h4>
 {reviewRecords.map(r=><div key={r._id} className="border rounded p-3 space-y-2"><p className="font-bold">{r.fullName} · {r.city}</p><p>{r.tournamentId?.title}</p><p>{r.sourceMissing?'שורת המקור חסרה':r.reason}</p>{r.proposedName!==undefined&&<p>נתונים מעודכנים בגיליון: {r.proposedName} · {r.proposedCity} · {r.proposedTournamentId?.title}</p>}<p>שחקן משויך: {assigned(r)}</p><Button size="sm" variant="outline" disabled={!!form.draft||dirty||!form.identityMigrated||r.sourceMissing} onClick={()=>setCorrection(r)}>תיקון שיוך / בחירת שחקן</Button></div>)}
 {correction&&<RegistrationCorrection key={correction._id} integrationId={form._id} sourceName={correction.proposedName??correction.fullName} sourceCity={correction.proposedCity??correction.city} assignedName={assigned(correction)} assignedId={correction.playerId?._id} onCancel={()=>setCorrection(null)} onApply={applyCorrection}/>}
 {historyRecords.length>0&&<details><summary className="font-bold">רשומות היסטוריות ({historyRecords.length})</summary>{historyRecords.map(r=><div key={r._id} className="border-b py-2 text-sm">{r.fullName} · {r.city} · {r.tournamentId?.title} — {r.state==='removed'?'הוסר ידנית (שחזור בניהול הטורניר)':'הוחלפה ברשומה תקינה'}</div>)}</details>}
 </Card>}
 </fieldset>{saveActions()}{busy&&<p role="status">מבצע פעולה…</p>}</>}
 </div>;
}
