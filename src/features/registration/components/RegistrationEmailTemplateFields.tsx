import {useState} from 'react';
import api from '../../../services/api';
import {requestError} from '../../../utils/requestError';
import Button from '../../../components/ui/Button';
import RichHtmlField from '../../../components/content/RichHtmlField';
import {useConfirm} from '../../../components/ui/ConfirmProvider';
export type EmailTemplate={subject:string;html:string;senderName?:string};
const base='/api/registration-integrations';
const variables=[['שם השחקן','playerName'],['שם הטורניר','tournamentName'],['תאריך','tournamentDate'],['מיקום','tournamentLocation'],['פתיחת דלתות וקבלה','doorsOpenTime'],['תחילת המשחקים','gamesStartTime'],['סיום ואיסוף משוער','estimatedEndTime'],['קישור לטורניר','tournamentUrl'],['שם האירוע','eventName'],['קוד QR','qrCode']];
export default function RegistrationEmailTemplateFields({template,onChange,readOnly=false,onBusyChange,inheritedSenderName}:{template:EmailTemplate;onChange:(value:EmailTemplate)=>void;readOnly?:boolean;onBusyChange?:(busy:boolean)=>void;inheritedSenderName?:string}){
 const {showConfirm}=useConfirm();
 const [preview,setPreview]=useState<EmailTemplate|null>(null),[to,setTo]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const effectiveSender=template.senderName?.trim()||inheritedSenderName||'CardSchool';
 const execute=async(test:boolean)=>{
   if(busy)return;
   if(test&&!(await showConfirm({title:'שליחת מייל בדיקה',message:'לשלוח כרטיס לדוגמה לכתובת שהזנת? הכרטיס אינו תקף לכניסה.',confirmText:'שלח בדיקה'})))return;
   setBusy(true);onBusyChange?.(true);setError('');setMessage('');
   try{
     if(test){await api.post(base+'/email-test',{...template,senderName:effectiveSender,to});setMessage('המייל התקבל לשליחה ב-SES');}
     else setPreview((await api.post<EmailTemplate>(base+'/email-preview',{...template,senderName:effectiveSender})).data);
   }catch(e){setError(requestError(e));}finally{setBusy(false);onBusyChange?.(false);}
 };
 return <div className="space-y-3">
 <label className="block">שם השולח<input className="w-full border rounded-md p-2 bg-background" maxLength={100} value={template.senderName||''} disabled={busy} placeholder={inheritedSenderName||'CardSchool'} onChange={e=>{setPreview(null);onChange({...template,senderName:e.target.value});}}/></label>
 {inheritedSenderName&&!template.senderName?.trim()&&<p className="text-sm text-muted-foreground">שם השולח נלקח מהתבנית הכללית: {inheritedSenderName}</p>}
 {!readOnly&&<>
 <label className="block">נושא המייל<input className="w-full border rounded-md p-2 bg-background" value={template.subject} onChange={e=>{setPreview(null);onChange({...template,subject:e.target.value});}}/></label>
 <RichHtmlField label="תוכן המייל" value={template.html} onChange={html=>{setPreview(null);onChange({...template,html});}} onBusyChange={onBusyChange}/>
 <div className="flex flex-wrap gap-2">{variables.map(([label,key])=><Button key={key} type="button" size="sm" variant="outline" onClick={()=>{setPreview(null);onChange({...template,html:template.html+'<p>{{'+key+'}}</p>'});}}>+ {label}</Button>)}</div>
 <p className="text-xs text-muted-foreground">יש לכלול בתוכן את המשתנה של קוד QR. המשתנים מתווספים כטקסט; ניתן להשתמש גם במשתנים בנושא, למעט QR.</p>
 </>}
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {message&&<p role="status">{message}</p>}
 <Button type="button" variant="outline" disabled={busy} onClick={()=>void execute(false)}>תצוגה מקדימה</Button>
 {preview&&<div className="border rounded-md p-2"><p className="text-sm">מאת: {preview.senderName||effectiveSender}</p><p className="font-bold">{preview.subject}</p><iframe title="תצוגה מקדימה של המייל" sandbox="" className="w-full min-h-[420px] bg-white" srcDoc={preview.html}/></div>}
 <div className="flex flex-wrap items-end gap-2"><label className="flex-1 min-w-[160px]">כתובת לבדיקה<input type="email" dir="ltr" className="w-full border rounded-md p-2 bg-background" value={to} onChange={e=>setTo(e.target.value)}/></label><Button type="button" variant="outline" disabled={busy||!to.trim()} onClick={()=>void execute(true)}>שלח מייל בדיקה</Button></div>
 </div>;
}
