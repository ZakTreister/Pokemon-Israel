import PageBackButton from '../../components/ui/PageBackButton';
import {useEffect,useRef,useState} from 'react';
import {useParams,useSearchParams} from 'react-router-dom';
import {Maximize2,Minimize2} from 'lucide-react';
import Button from '../../components/ui/Button';
import PublicMatchCard from '../../components/tournaments/PublicMatchCard';
import TournamentFinalResults from '../../features/tournaments/components/TournamentFinalResults';
import { PrizeRaffleProjection } from '../../features/tournaments/components/PrizeRaffle';
import {publicTournaments,type PublicTournament,type LiveTournamentSummary} from '../../services/publicTournaments';
import {subscribePublicTournament} from '../../services/tournamentLive';
import {requestError} from '../../utils/requestError';
import {changeMainScreenTimer,mainScreenSecondsLeft,readMainScreenState,writeMainScreenState,type MainScreenState} from '../../../shared/mainScreenTimer.js';

function LiveTournamentPanel({id,columns,full}:{id:string;columns:number;full:boolean}){
 const [data,setData]=useState<PublicTournament|null>(null);
 const [error,setError]=useState('');
 const [connected,setConnected]=useState(false);
 useEffect(()=>{
   let active=true,sequence=0;
   const refresh=async()=>{
     const request=++sequence;
     try{
       const t=await publicTournaments.get(id);
       if(active&&request===sequence){setData(t);setError('');}
     }catch(e){if(active&&request===sequence)setError(requestError(e));}
   };
   void refresh();
   const unsubscribe=subscribePublicTournament(id,()=>void refresh(),value=>{if(active)setConnected(value);});
   const interval=window.setInterval(()=>void refresh(),15000);
   return()=>{active=false;window.clearInterval(interval);unsubscribe();};
 },[id]);
 const round=data?.rounds.at(-1);
 return <section className="min-w-0 space-y-3" aria-label={data?.title||'טורניר'}>
   {error&&<p role="alert" className="text-destructive">{error}</p>}
   {!data&&!error&&<p role="status">טוען טורניר…</p>}
   {data&&<>
     <div className="flex flex-wrap items-center justify-between gap-1">
       <h2 className="font-bold text-lg break-words">{data.title}</h2>
       {!full&&data.lifecycle!=='completed'&&<span title={connected?'מחובר לעדכונים חיים':'מתחבר מחדש'} className={connected?'text-green-600':'text-amber-600'} aria-label={connected?'מחובר לעדכונים חיים':'מתחבר מחדש'}>●</span>}
     </div>
     {data.lifecycle==='completed'?<PrizeRaffleProjection id={id}><TournamentFinalResults rows={data.standings} compact/></PrizeRaffleProjection>:data.phase!=='running'?<p>הטורניר אינו פעיל כעת.</p>:round?<>
       <p className="text-center font-semibold">סבב {round.number}</p>
       <div className="grid gap-2" style={{gridTemplateColumns:'repeat('+columns+', minmax(0, 1fr))'}}>
         {round.matches.slice().sort((a,b)=>a.table-b.table).map(match=><PublicMatchCard key={match.table} match={match} compact/>)}
       </div>
     </>:<p>ממתין לצימודי הסבב הראשון.</p>}
   </>}
 </section>;
}

// The URL owns the projection clock. Ticks change only the displayed number.
function MainScreenTimer({state,onChange}:{state:MainScreenState;onChange:(patch:Partial<MainScreenState>)=>void}){
 const {full,timer,draftMinutes:minutes,draftSeconds:seconds}=state;
 const [now,setNow]=useState(Date.now);
 const left=mainScreenSecondsLeft(timer,now);
 const running=timer.deadline!==null&&left>0;
 useEffect(()=>{
   if(timer.deadline===null)return;
   const deadline=timer.deadline;
   const tick=()=>setNow(Date.now());
   tick();
   if(Date.now()>=deadline)return;
   const interval=window.setInterval(()=>{
     tick();
     if(Date.now()>=deadline)window.clearInterval(interval);
   },200);
   return()=>window.clearInterval(interval);
 },[timer.deadline]);
 const total=minutes*60+seconds;
 const valid=Number.isInteger(minutes)&&Number.isInteger(seconds)&&minutes>=0&&seconds>=0&&seconds<60&&total>=1&&total<=10800;
 const format=(n:number)=>String(n).padStart(2,'0');
 const clock=format(Math.floor(left/60))+':'+format(left%60);
 const action=(name:'start'|'pause'|'reset'|'configure')=>{
   const current=Date.now();
   const next=changeMainScreenTimer(timer,name,current,total);
   onChange({timer:next});setNow(current);
 };
 return <section className="rounded-lg border bg-card p-3 text-center space-y-2" aria-label="טיימר משותף למסך הראשי">
   <h2 className="font-bold">טיימר משותף</h2>
   <div role="timer" dir="ltr" className={'font-mono font-extrabold tabular-nums '+(full?'text-6xl sm:text-7xl':'text-5xl')+' '+(left<=60?'text-red-600':left<=300?'text-amber-600':'text-foreground')}>{clock}</div>
   <p className="text-sm font-semibold">{left===0?'הזמן הסתיים':running?'הטיימר פועל':'הטיימר מושהה / מוכן'}</p>
   {!full&&<div className="flex flex-wrap items-end justify-center gap-2">
     {running?<Button onClick={()=>action('pause')}>עצור</Button>:<Button disabled={left===0} onClick={()=>action('start')}>הפעל</Button>}
     <Button variant="outline" disabled={running} onClick={()=>action('reset')}>איפוס</Button>
     <label className="text-sm">דקות<input type="number" min={0} max={180} step={1} disabled={running} value={minutes} onChange={e=>onChange({draftMinutes:Math.max(0,Math.min(180,Math.trunc(Number(e.target.value)||0)))})} className="block w-20 border rounded p-2 bg-background"/></label>
     <label className="text-sm">שניות<input type="number" min={0} max={59} step={1} disabled={running} value={seconds} onChange={e=>onChange({draftSeconds:Math.max(0,Math.min(59,Math.trunc(Number(e.target.value)||0)))})} className="block w-20 border rounded p-2 bg-background"/></label>
     <Button variant="outline" disabled={running||!valid} onClick={()=>action('configure')}>עדכן זמן</Button>
   </div>}
 </section>;
}

export default function ClubMainScreenPage(){
 const {id=''}=useParams();
 const [params,setParams]=useSearchParams();
 const [available,setAvailable]=useState<LiveTournamentSummary[]>([]);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const state=readMainScreenState(params,available.some(t=>t.id===id)?[id]:[]);
 const {selected,full}=state;
 const changeState=(patch:Partial<MainScreenState>)=>{
   const next=writeMainScreenState(params,{...state,...patch});
   if(!params.has('tournaments')&&(loading||error)&&patch.selected===undefined)next.delete('tournaments');
   setParams(next,{replace:true,preventScrollReset:true});
 };
 const changeStateRef=useRef(changeState);
 changeStateRef.current=changeState;
 // Write defaults only once the initial available list is known, or when the URL already specifies selection.
 useEffect(()=>{
   if(!params.has('tournaments')&&(loading||error))return;
   const canonical=writeMainScreenState(params,state);
   if(canonical.toString()!==params.toString())setParams(canonical,{replace:true,preventScrollReset:true});
 });
 const panel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   let active=true;
   const load=async()=>{
     try{
       const rows=await publicTournaments.live();
       if(!active)return;
       setAvailable(rows);setError('');
     }catch(e){if(active)setError(requestError(e));}
     finally{if(active)setLoading(false);}
   };
   void load();
   const interval=window.setInterval(()=>void load(),15000);
   return()=>{active=false;window.clearInterval(interval);};
 },[id]);
 useEffect(()=>{
   if(!full)return;
   const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')changeStateRef.current({full:false});};
   const exit=()=>{if(!document.fullscreenElement)changeStateRef.current({full:false});};
   window.addEventListener('keydown',escape);
   document.addEventListener('fullscreenchange',exit);
   return()=>{
     window.removeEventListener('keydown',escape);document.removeEventListener('fullscreenchange',exit);
     if(document.fullscreenElement===panel.current)void document.exitFullscreen?.().catch(()=>{});
   };
 },[full]);
 const toggleFull=()=>{
   if(full){changeState({full:false});return;}
   changeState({full:true});
   if(panel.current?.requestFullscreen)void panel.current.requestFullscreen().catch(()=>{});
 };
 const back='/manage/tournaments/regular/'+id+(params.get('from')==='rounds'?'/rounds':'');
 return <main className="w-full px-3 py-5 space-y-4" dir="rtl">
   <div className="space-y-3">
     <div className="flex items-center justify-between gap-2">
       <PageBackButton to={back} label={params.get('from')==='rounds'?'חזרה לניהול הסבבים':'חזרה לפרטי הטורניר'}/>
       {!full&&<Button contextual variant="outline" size="icon" className="shrink-0" disabled={!selected.length} aria-label="הגדל מסך ראשי" title="הגדל מסך ראשי" onClick={toggleFull}><Maximize2 size={20}/></Button>}
     </div>
     <h1 className="text-2xl font-bold">מסך ראשי – טורנירי חוגים</h1>
   </div>
   <fieldset className="border rounded-lg p-3 space-y-2">
     <legend className="font-bold px-2">בחר טורנירים פעילים (עד 4)</legend>
     {loading&&<p role="status">טוען טורנירים…</p>}
     {error&&<p role="alert" className="text-destructive">{error}</p>}
     {!loading&&!error&&!available.length&&<p>אין טורנירי חוגים פעילים כרגע.</p>}
     {available.map(t=>{
       const order=selected.indexOf(t.id);
       return <label key={t.id} className="flex gap-2 items-center"><input type="checkbox" checked={order>=0} disabled={order<0&&selected.length>=4} onChange={e=>changeState({selected:e.target.checked?[...selected,t.id]:selected.filter(v=>v!==t.id)})}/><span>{t.title}{order>=0?' · '+(order+1):''}</span></label>;
     })}
     {selected.filter(v=>!available.some(t=>t.id===v)).map(v=><Button key={v} size="sm" variant="outline" onClick={()=>changeState({selected:selected.filter(x=>x!==v)})}>הסר טורניר שאינו פעיל</Button>)}
   </fieldset>
   <div ref={panel} className={full?'fixed inset-0 z-[100] bg-background text-foreground overflow-auto p-3':'relative space-y-3'}>
     {full&&<div className="absolute top-1 left-1 z-10">
       <Button contextual variant="outline" size="icon" aria-label="צא ממסך מלא" onClick={toggleFull}><Minimize2 size={20}/></Button>
     </div>}
     <div className={full?'pt-8 mb-3':'mb-3'}><MainScreenTimer key={id} state={state} onChange={changeState}/></div>
     {!selected.length&&<p>בחר טורניר להצגת השולחנות.</p>}
     <div className={'grid items-start gap-3'} style={{gridTemplateColumns:'repeat('+Math.max(1,selected.length)+', minmax(0, 1fr))'}}>
       {selected.map((v,index)=><div key={v} className={'min-w-0 '+(index?'border-s border-border ps-3':'')}><LiveTournamentPanel id={v} columns={selected.length<=2?2:1} full={full}/></div>)}
     </div>
   </div>
 </main>;
}
