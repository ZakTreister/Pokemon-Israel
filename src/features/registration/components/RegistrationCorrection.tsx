import {useState} from 'react';
import api from '../../../services/api';
import {requestError} from '../../../utils/requestError';
import Button from '../../../components/ui/Button';
type Player={id:string;name:string;city:string};
export type CorrectionRequest={choice:string;remember:boolean;rotateTicket:boolean;resetArrival:boolean;approveMapping:boolean;keepPreviousPlayer:boolean;expectedName:string;expectedCity:string};
type Props={integrationId:string;sourceName:string;sourceCity:string;assignedName:string;assignedId?:string;onCancel:()=>void;onApply:(value:CorrectionRequest)=>Promise<void>};
export default function RegistrationCorrection({integrationId,sourceName,sourceCity,assignedName,assignedId,onCancel,onApply}:Props){
 const [mode,setMode]=useState<'existing'|'new'|'review'>('existing'),[query,setQuery]=useState(sourceName),[players,setPlayers]=useState<Player[]>([]),[choice,setChoice]=useState(assignedId||'');
 const [remember,setRemember]=useState(false),[rotateTicket,setRotate]=useState(false),[resetArrival,setResetArrival]=useState(false),[approveMapping,setApproveMapping]=useState(false),[keepPreviousPlayer,setKeepPreviousPlayer]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const search=async()=>{setBusy(true);setError('');try{const {data}=await api.get<Player[]>('/api/registration-integrations/'+integrationId+'/player-search',{params:{q:query}});setPlayers(data);}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 const submit=async()=>{setBusy(true);setError('');try{await onApply({choice:mode==='existing'?choice:mode,remember:mode==='existing'&&remember,rotateTicket,resetArrival,approveMapping,keepPreviousPlayer,expectedName:sourceName,expectedCity:sourceCity});}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 return <div role="dialog" aria-label="תיקון שיוך" className="border rounded-lg p-4 space-y-3 bg-background">
  <h4 className="font-bold text-lg">תיקון שיוך הרשמה</h4><p>בגיליון: <strong>{sourceName} · {sourceCity}</strong></p><p>משויך כרגע: <strong>{assignedName||'ללא שחקן'}</strong></p>
  <label className="block">פעולה<select className="w-full border rounded p-2 bg-background" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="existing">בחירת שחקן קיים</option><option value="new">יצירת שחקן חדש לפי הגיליון</option><option value="review">החזרה לבדיקה ידנית</option></select></label>
  {mode==='existing'&&<>
   <div className="flex gap-2"><input aria-label="חיפוש שחקן" className="min-w-0 flex-1 border rounded p-2" value={query} onChange={e=>setQuery(e.target.value)}/><Button disabled={busy||query.trim().length<2} onClick={()=>void search()}>חפש שחקן</Button></div>
   {assignedId&&<label className="block"><input type="radio" checked={choice===assignedId} onChange={()=>setChoice(assignedId)}/> {assignedName} (שיוך קיים)</label>}
   {players.filter(p=>p.id!==assignedId).map(p=><label key={p.id} className="block"><input type="radio" checked={choice===p.id} onChange={()=>setChoice(p.id)}/> {p.name} · {p.city}</label>)}
   <label className="flex gap-2"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>זכור את ההתאמה להרשמות עתידיות (אופציונלי)</label>
  </>}
  <label className="flex gap-2"><input type="checkbox" checked={rotateTicket} onChange={e=>setRotate(e.target.checked)}/>בטל כרטיס קודם אם נשלח לאדם שגוי והנפק כרטיס חדש בשליחה הבאה</label>
  <label className="flex gap-2"><input type="checkbox" checked={resetArrival} onChange={e=>setResetArrival(e.target.checked)}/>אשר איפוס הגעה אם כבר סומנה</label>
  <label className="flex gap-2"><input type="checkbox" checked={approveMapping} onChange={e=>setApproveMapping(e.target.checked)}/>אשר שינוי טורניר לפי המיפוי הנוכחי בגיליון</label>
  <label className="flex gap-2"><input type="checkbox" checked={keepPreviousPlayer} onChange={e=>setKeepPreviousPlayer(e.target.checked)}/>השאר את השחקן הקודם בטורניר אם יש לו הרשמה עצמאית</label>
  <p className="text-sm text-muted-foreground">השינוי מעדכן את המשתתפים ואת השיוך; אינו מוחק שחקנים או שולח הודעות. אם כבר התחיל טורניר, התיקון נחסם.</p>
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  <div className="flex gap-2"><Button disabled={busy||mode==='existing'&&!choice} onClick={()=>void submit()}>אשר תיקון שיוך</Button><Button variant="outline" disabled={busy} onClick={onCancel}>ביטול</Button></div>
 </div>;
}
