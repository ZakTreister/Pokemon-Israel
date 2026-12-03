import {useEffect,useState} from 'react';
import api from '../../services/api';
import {requestError} from '../../utils/requestError';
import Button from '../../components/ui/Button';
import {Card} from '../../components/ui/Card';

type Fields={fullName:string;city:string;externalId:string;email:string};
type Rule={column:string;values:string[]};
type Mapping={tournamentId:string;rules:Rule[]};
type Integration={_id?:string;name:string;spreadsheetId:string;tab:string;fields:Fields;filterColumns:string[];mappings:Mapping[];enabled:boolean;lastSummary?:Record<string,number>};
type Inspection={tabs:string[];columns:string[];values:Record<string,string[]>};
type Tournament={_id:string;title:string;date:string};
type Registration={_id:string;fullName:string;city:string;state:string;reason:string;emailStatus:string;candidates:{id:string;name:string;city:string}[]};
const base='/api/registration-integrations';
const empty=():Integration=>({name:'',spreadsheetId:'',tab:'',fields:{fullName:'',city:'',externalId:'',email:''},filterColumns:[],mappings:[],enabled:false});
const inputClass='w-full border rounded-md p-2 bg-background';
const labels:Record<string,string>={read:'שורות שנקראו',registered:'רישומים חדשים',existing:'כבר רשומים',review:'דורשים בדיקה',unmapped:'ללא מיפוי',failed:'נכשלו'};
export default function ManageRegistrationIntegrations(){
 const [items,setItems]=useState<Integration[]>([]),[tournaments,setTournaments]=useState<Tournament[]>([]),[form,setForm]=useState<Integration>(empty),[inspection,setInspection]=useState<Inspection>({tabs:[],columns:[],values:{}}),[registrations,setRegistrations]=useState<Registration[]>([]),[summary,setSummary]=useState<Record<string,number>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const refresh=async()=>{const [a,b]=await Promise.all([api.get<Integration[]>(base),api.get<Tournament[]>(base+'/tournaments')]);setItems(a.data);setTournaments(b.data);};
 const loadRecords=async(id:string)=>{setRegistrations((await api.get<Registration[]>(base+'/'+id+'/registrations')).data);};
 useEffect(()=>{void refresh().catch(e=>setError(requestError(e)));},[]);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 const inspect=async(f:Integration)=>{const response=await api.post<Inspection>(base+'/inspect',{spreadsheet:f.spreadsheetId,tab:f.tab,filterColumns:f.filterColumns,privateColumns:[f.fields.fullName,f.fields.email,f.fields.externalId]},{timeout:60000});setInspection(response.data);};
 const select=async(f:Integration)=>{setForm(f);setInspection({tabs:[],columns:[],values:{}});setSummary(f.lastSummary||null);setRegistrations([]);await inspect(f);if(f._id)await loadRecords(f._id);};
 const patch=(p:Partial<Integration>)=>setForm(v=>({...v,...p}));
 const changeFilterColumn=(column:string,checked:boolean)=>{
   const next={...form,filterColumns:checked?[...form.filterColumns,column]:form.filterColumns.filter(x=>x!==column),mappings:form.mappings.map(m=>({...m,rules:m.rules.filter(r=>checked||r.column!==column)}))};
   setForm(next);
   if(checked) void run(()=>inspect(next));
 };
 const mapping=(i:number,p:Partial<Mapping>)=>setForm(v=>({...v,mappings:v.mappings.map((m,j)=>i===j?{...m,...p}:m)}));
 const setRule=(i:number,column:string,values:string[])=>mapping(i,{rules:[...form.mappings[i].rules.filter(r=>r.column!==column),...(values.length?[{column,values}]:[])]});
 const save=async()=>{const response=form._id?await api.put<Integration>(base+'/'+form._id,form,{timeout:60000}):await api.post<Integration>(base,form,{timeout:60000});setForm(response.data);await refresh();await loadRecords(response.data._id!);setMessage('האינטגרציה נשמרה');};
 const sync=async(dryRun:boolean)=>{if(!form._id)return;const r=await api.post<Record<string,number>>(base+'/'+form._id+'/sync',{dryRun},{timeout:300000});setSummary(r.data);await refresh();await loadRecords(form._id);setMessage(dryRun?'בדיקה בלבד — לא נרשמו שחקנים':'הסנכרון הסתיים');};
 return <div className="space-y-4" dir="rtl">
 <h2 className="text-2xl font-bold">אינטגרציות רישום</h2>
 <p className="text-sm text-muted-foreground">מקור Google Sheets אחד, מיפויים למספר טורנירים. שליחת מיילים מושבתת; רישומים נשמרים להמשך.</p>
 {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
 <div className="flex flex-wrap gap-2"><Button disabled={busy} variant="outline" onClick={()=>{setForm(empty());setInspection({tabs:[],columns:[],values:{}});setRegistrations([]);setSummary(null);}}>אינטגרציה חדשה</Button>{items.map(i=><Button key={i._id} variant={form._id===i._id?'default':'outline'} disabled={busy} onClick={()=>void run(()=>select(i))}>{i.name}</Button>)}</div>
 <fieldset disabled={busy} className="space-y-4">
 <Card className="p-4 space-y-3">
 <label className="block">שם האינטגרציה<input className={inputClass} value={form.name} onChange={e=>patch({name:e.target.value})}/></label>
 <label className="block">כתובת או מזהה Google Sheets<input dir="ltr" className={inputClass} value={form.spreadsheetId} onChange={e=>{patch({spreadsheetId:e.target.value,tab:'',fields:empty().fields,filterColumns:[],mappings:[]});setInspection({tabs:[],columns:[],values:{}});}}/></label>
 <Button variant="outline" onClick={()=>void run(()=>inspect(form))}>בדוק חיבור וטען לשוניות</Button>
 <label className="block">לשונית מקור<select className={inputClass} value={form.tab} onChange={e=>{const next={...form,tab:e.target.value,fields:empty().fields,filterColumns:[],mappings:[]};setForm(next);setInspection(v=>({...v,columns:[],values:{}}));void run(()=>inspect(next));}}><option value="">בחר לשונית</option>{[...new Set([...inspection.tabs,form.tab].filter(Boolean))].map(t=><option key={t}>{t}</option>)}</select></label>
 <h3 className="font-bold">מיפוי עמודות</h3>
 {([['fullName','שם מלא'],['city','עיר'],['externalId','מזהה רישום (מומלץ)'],['email','עמודת מייל לשימוש עתידי בלבד']] as const).map(([k,label])=><label key={k} className="block">{label}<select className={inputClass} value={form.fields[k]} onChange={e=>patch({fields:{...form.fields,[k]:e.target.value}})}><option value="">לא הוגדר</option>{inspection.columns.map(c=><option key={c}>{c}</option>)}</select></label>)}
 <h3 className="font-bold">עמודות סינון</h3>
 <div className="grid gap-2 sm:grid-cols-2">{inspection.columns.filter(c=>!Object.values(form.fields).includes(c)&&!/mail|phone|טלפון|מייל|דוא.?ל|נייד/i.test(c)).map(c=><label key={c} className="flex gap-2 items-center"><input type="checkbox" checked={form.filterColumns.includes(c)} onChange={e=>changeFilterColumn(c,e.target.checked)}/>{c}</label>)}</div>
 <Button variant="outline" onClick={()=>void run(()=>inspect(form))}>טען ערכי סינון מהגיליון</Button>
 </Card>
 <Card className="p-4 space-y-3"><h3 className="font-bold">מיפויים לטורנירים</h3>
 {form.mappings.map((m,i)=><div key={i} className="border rounded-lg p-3 space-y-3">
 <label className="block">טורניר יעד<select className={inputClass} value={m.tournamentId} onChange={e=>mapping(i,{tournamentId:e.target.value})}><option value="">בחר טורניר</option>{tournaments.map(t=><option key={t._id} value={t._id}>{t.title} · {new Date(t.date).toLocaleDateString('he-IL')}</option>)}</select></label>
 {form.filterColumns.map(c=>{
 const selected=m.rules.find(r=>r.column===c)?.values||[];
 const options=[...new Set([...(inspection.values[c]||[]),...selected])];
 return <fieldset key={c} className="border rounded-md p-3 space-y-2">
 <legend className="px-1 font-medium">{c}</legend>
 <p className="text-xs text-muted-foreground">ללא בחירה = ללא סינון בשדה זה</p>
 {inspection.values[c]===undefined?<p role="status" className="text-sm text-muted-foreground">{busy?'טוען ערכים מהגיליון…':'הערכים טרם נטענו. ניתן לטעון אותם מחדש באמצעות הכפתור למעלה.'}</p>:inspection.values[c].length===0&&<p className="text-sm text-muted-foreground">לא נמצאו ערכים בעמודה בגיליון.</p>}
 {options.length>0&&<div className="grid gap-2 sm:grid-cols-2 max-h-64 overflow-y-auto">{options.map(v=><label key={v} className="flex gap-2 items-center"><input type="checkbox" checked={selected.includes(v)} onChange={e=>setRule(i,c,e.target.checked?[...selected,v]:selected.filter(x=>x!==v))}/><span>{v}</span></label>)}</div>}
 </fieldset>;
 })}
 <Button variant="outline" onClick={()=>patch({mappings:form.mappings.filter((_,j)=>i!==j)})}>הסר מיפוי</Button>
 </div>)}
 <Button variant="outline" onClick={()=>patch({mappings:[...form.mappings,{tournamentId:'',rules:[]}]})}>הוסף מיפוי לטורניר</Button>
 <label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={e=>patch({enabled:e.target.checked})}/>סנכרון לילי אוטומטי (03:00 שעון ישראל)</label>
 <Button onClick={()=>void run(save)}>שמור אינטגרציה</Button></Card>
 {form._id&&<Card className="p-4 space-y-3"><h3 className="font-bold">סנכרון וסטטוס</h3>
 <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>void run(()=>sync(true))}>בדיקה ללא שמירה</Button><Button onClick={()=>void run(()=>sync(false))}>סנכרן ללא מיילים</Button></div>
 {summary&&<div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{Object.entries(summary).map(([k,v])=><div key={k} className="border rounded p-2">{labels[k]||k}<p className="text-xl font-bold">{v}</p></div>)}</div>}
 <p>רישומים ממתינים לכרטיס: {registrations.filter(r=>r.state==='registered'&&r.emailStatus!=='sent').length}</p>
 <h4 className="font-bold">רישומים הדורשים טיפול</h4>
 {registrations.filter(r=>r.state==='review').map(r=><div key={r._id} className="border rounded p-3 space-y-2"><p className="font-bold">{r.fullName} · {r.city}</p><p>{r.reason}</p>{r.candidates.map(c=><div key={c.id} className="flex items-center justify-between gap-2"><span>{c.name} · {c.city}</span><Button size="sm" variant="outline" onClick={()=>void run(async()=>{await api.post(base+'/'+form._id+'/resolve/'+r._id,{choice:c.id});await loadRecords(form._id!);})}>בחר שחקן</Button></div>)}<Button variant="outline" onClick={()=>void run(async()=>{await api.post(base+'/'+form._id+'/resolve/'+r._id,{choice:'new'});await loadRecords(form._id!);})}>צור שחקן חדש</Button></div>)}
 </Card>}
 </fieldset>{busy&&<p role="status">מבצע פעולה…</p>}
 </div>;
}
