import {useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ScanLine,CheckCircle2} from 'lucide-react';
import Button from '../../components/ui/Button';
import {useConfirm} from '../../components/ui/ConfirmProvider';
import TicketScanner from '../../features/tournaments/components/TicketScanner';
import api from '../../services/api';
import {requestError} from '../../utils/requestError';

type Alternative={id:string;title:string;location:string;date:string;requireCheckIn:boolean};
type Receipt={name:string;city:string;tournamentId:string;tournamentTitle:string;alreadyArrived:boolean;lateArrival?:boolean;choiceRequired?:boolean;currentRound?:number;placement?:'current'|'next';registered:number;arrived:number;alternatives:Alternative[]};
const base='/api/tournaments/check-in';
export default function ManageCheckInPage(){
 const location=useLocation();
 const {showConfirm}=useConfirm();
 const [scanner,setScanner]=useState(()=>!!location.state?.openScanner);
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 const [target,setTarget]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [transferred,setTransferred]=useState(false);
 const token=useRef('');
 const locked=useRef(false);
 const scan=async(code:string)=>{
   if(locked.current)return;
   locked.current=true;setScanner(false);setBusy(true);setError('');setReceipt(null);setTarget('');setTransferred(false);
   try{
     const {data}=await api.post<Receipt>(base+'/scan',{token:code,chooseLateRound:true});
     token.current=code;setReceipt(data);setTarget(data.tournamentId);
   }catch(e){token.current='';setError(requestError(e));}
   finally{locked.current=false;setBusy(false);}
 };
 const chooseRound=async(lateRound:'current'|'next')=>{
   if(!receipt?.choiceRequired||locked.current)return;
   locked.current=true;setBusy(true);setError('');
   try{const {data}=await api.post<Receipt>(base+'/scan',{token:token.current,lateRound,expectedRoundNumber:receipt.currentRound});setReceipt(data);setTarget(data.tournamentId);}
   catch(e){setError(requestError(e));}
   finally{locked.current=false;setBusy(false);}
 };
 const transfer=async()=>{
   if(!receipt||!target||target===receipt.tournamentId||locked.current)return;
   const destination=receipt.alternatives.find(t=>t.id===target);
   if(!destination)return;
   locked.current=true;
   try{
     if(!await showConfirm({title:'שינוי שיוך לטורניר',message:'להעביר את '+receipt.name+' ל'+destination.title+'? הילד יוסר מהטורניר הנוכחי ויסומן שהגיע לחדש.'+(destination.requireCheckIn?'':' בטורניר החדש תופעל קליטת הגעה ורק ילדים שהגיעו ייכללו בהגרלה.'),confirmText:'אשר העברה'}))return;
     setBusy(true);setError('');
     const {data}=await api.post<Receipt>(base+'/transfer',{token:token.current,targetTournamentId:target,expectedTournamentId:receipt.tournamentId});
     setReceipt(data);setTarget(data.tournamentId);setTransferred(true);
   }catch(e){setError(requestError(e));}
   finally{locked.current=false;setBusy(false);}
 };
 const next=()=>{if(locked.current)return;token.current='';setReceipt(null);setTarget('');setError('');setTransferred(false);setScanner(true);};
 return <section dir="rtl" className="space-y-5 max-w-xl mx-auto">
   <h2 className="text-2xl font-extrabold">קליטת משתתפים</h2>
   <p className="text-muted-foreground">סרקו כרטיס כניסה של כל טורניר חוגים. המערכת תזהה את הטורניר ותסמן הגעה.</p>
   {error&&<p role="alert" className="text-destructive">{error}</p>}
   {busy&&<p role="status">מעדכן את הרישום…</p>}
   {receipt&&<div className="border rounded-xl p-4 space-y-4">
      <div className="text-center space-y-2"><CheckCircle2 className="mx-auto text-green-600" size={40}/><h3 className="font-bold text-lg" role="status">{receipt.choiceRequired?'בחרו סבב לקליטת המאחר':transferred?'המשתתף הועבר בהצלחה':receipt.alreadyArrived?'המשתתף כבר סומן שהגיע':'ההגעה נקלטה בהצלחה'}</h3>
      <p className="text-2xl font-bold">{receipt.name}</p>{receipt.city&&<p>{receipt.city}</p>}
      <p className="font-semibold">{receipt.tournamentTitle}</p>{receipt.lateArrival&&!receipt.choiceRequired&&<p className="text-sm font-semibold">{receipt.placement==='current'?'המשתתף צורף לסבב הנוכחי':'המשתתף יצורף להגרלת הסבב הבא'}</p>}</div>
      <div className="grid grid-cols-2 gap-3 text-center"><div className="border rounded-lg p-3"><p>נרשמו</p><p className="text-xl font-bold">{receipt.registered}</p></div><div className="border rounded-lg p-3"><p>הגיעו</p><p className="text-xl font-bold">{receipt.arrived}</p></div></div>
      {receipt.choiceRequired?<div className="flex flex-col gap-2"><Button disabled={busy} onClick={()=>void chooseRound('current')}>הסבב הנוכחי ({receipt.currentRound})</Button><Button variant="outline" disabled={busy} onClick={()=>void chooseRound('next')}>הסבב הבא</Button></div>:<fieldset className="space-y-2" disabled={busy}>
        <legend className="font-semibold mb-2">שיוך לטורניר</legend>
        {[{id:receipt.tournamentId,title:receipt.tournamentTitle,location:''},...receipt.alternatives.filter(t=>t.id!==receipt.tournamentId)].map(t=>{
          const current=t.id===receipt.tournamentId;
          const selected=target===t.id;
          return <label key={t.id} className={`flex items-start gap-3 border rounded-lg p-3 cursor-pointer ${selected?'border-blue-500 bg-muted':'border-border'}`}>
            <input className="mt-1 shrink-0" type="radio" name="check-in-tournament" value={t.id} checked={selected} onChange={()=>setTarget(t.id)}/>
            <span className="min-w-0"><span className="font-medium block">{t.title}</span>{t.location&&<span className="text-sm text-muted-foreground block">{t.location}</span>}{current&&<span className="text-sm font-semibold block">שיוך נוכחי</span>}</span>
          </label>;
        })}
        {target!==receipt.tournamentId&&target?<Button disabled={busy} onClick={()=>void transfer()}>אשר העברה</Button>:<p className="text-sm text-muted-foreground">השיוך הנוכחי נשמר. אין צורך באישור.</p>}
      </fieldset>}
      <Link className="text-sm underline" to={'/manage/tournaments/regular/'+receipt.tournamentId}>לניהול הטורניר</Link>
   </div>}
   <Button className="w-full" disabled={busy} onClick={next}><ScanLine size={20} className="ml-2"/>{receipt?'סרוק את המשתתף הבא':'סרוק QR להגעה'}</Button>
   {scanner&&<TicketScanner onClose={()=>setScanner(false)} onScan={code=>void scan(code)}/>}
 </section>;
}
