import {useEffect,useRef,useState} from 'react';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {Maximize2,Minimize2} from 'lucide-react';
import Button from '../../components/ui/Button';
import PublicMatchCard from '../../components/tournaments/PublicMatchCard';
import RoundTimer from '../../components/tournaments/RoundTimer';
import {publicTournaments,type PublicTournament,type LiveTournamentSummary} from '../../services/publicTournaments';
import {subscribePublicTournament} from '../../services/tournamentLive';
import {requestError} from '../../utils/requestError';

function LiveTournamentPanel({id,columns,full}:{id:string;columns:number;full:boolean}){
 const [data,setData]=useState<PublicTournament|null>(null);
 const [receivedAt,setReceivedAt]=useState(Date.now);
 const [error,setError]=useState('');
 const [connected,setConnected]=useState(false);
 useEffect(()=>{
   let active=true,sequence=0;
   const refresh=async()=>{
     const request=++sequence;
     try{
       const t=await publicTournaments.get(id);
       if(active&&request===sequence){setData(t);setReceivedAt(Date.now());setError('');}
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
       {!full&&<span title={connected?'מחובר לעדכונים חיים':'מתחבר מחדש'} className={connected?'text-green-600':'text-amber-600'} aria-label={connected?'מחובר לעדכונים חיים':'מתחבר מחדש'}>●</span>}
     </div>
     {data.phase!=='running'?<p>הטורניר אינו פעיל כעת.</p>:round?<>
       {round.timer&&data.serverTime?<RoundTimer key={id+':'+round.number} tournamentId={id} roundNumber={round.number} endpoint="" readOnly compact receivedAt={receivedAt} publicSnapshot={{roundNumber:round.number,timer:round.timer,serverTime:data.serverTime}}/>:<p className="text-center font-semibold">סבב {round.number} · טרם הוגדר טיימר</p>}
       <div className="grid gap-2" style={{gridTemplateColumns:'repeat('+columns+', minmax(0, 1fr))'}}>
         {round.matches.slice().sort((a,b)=>a.table-b.table).map(match=><PublicMatchCard key={match.table} match={match} compact/>)}
       </div>
     </>:<p>ממתין לצימודי הסבב הראשון.</p>}
   </>}
 </section>;
}

export default function ClubMainScreenPage(){
 const {id=''}=useParams();
 const [params]=useSearchParams();
 const [available,setAvailable]=useState<LiveTournamentSummary[]>([]);
 const [selected,setSelected]=useState<string[]>([]);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [full,setFull]=useState(false);
 const initialized=useRef(false);
 const panel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   let active=true;
   initialized.current=false;
   const load=async()=>{
     try{
       const rows=await publicTournaments.live();
       if(!active)return;
       setAvailable(rows);setError('');
       if(!initialized.current){initialized.current=true;setSelected(rows.some(t=>t.id===id)?[id]:[]);}
     }catch(e){if(active)setError(requestError(e));}
     finally{if(active)setLoading(false);}
   };
   void load();
   const interval=window.setInterval(()=>void load(),15000);
   return()=>{active=false;window.clearInterval(interval);};
 },[id]);
 useEffect(()=>{
   if(!full)return;
   const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setFull(false);};
   const exit=()=>{if(!document.fullscreenElement)setFull(false);};
   window.addEventListener('keydown',escape);
   document.addEventListener('fullscreenchange',exit);
   return()=>{
     window.removeEventListener('keydown',escape);document.removeEventListener('fullscreenchange',exit);
     if(document.fullscreenElement===panel.current)void document.exitFullscreen?.().catch(()=>{});
   };
 },[full]);
 const toggleFull=()=>{
   if(full){setFull(false);return;}
   setFull(true);
   if(panel.current?.requestFullscreen)void panel.current.requestFullscreen().catch(()=>{});
 };
 const back='/manage/tournaments/regular/'+id+(params.get('from')==='rounds'?'/rounds':'');
 return <main className="w-full px-3 py-5 space-y-4" dir="rtl">
   <div className="flex flex-wrap justify-between items-center gap-3">
     <h1 className="text-2xl font-bold">מסך ראשי – טורנירי חוגים</h1>
     <Button asChild variant="outline"><Link to={back}>חזור לטורניר</Link></Button>
   </div>
   <fieldset className="border rounded-lg p-3 space-y-2">
     <legend className="font-bold px-2">בחר טורנירים פעילים (עד 4)</legend>
     {loading&&<p role="status">טוען טורנירים…</p>}
     {error&&<p role="alert" className="text-destructive">{error}</p>}
     {!loading&&!error&&!available.length&&<p>אין טורנירי חוגים פעילים כרגע.</p>}
     {available.map(t=>{
       const order=selected.indexOf(t.id);
       return <label key={t.id} className="flex gap-2 items-center"><input type="checkbox" checked={order>=0} disabled={order<0&&selected.length>=4} onChange={e=>setSelected(old=>e.target.checked?[...old,t.id]:old.filter(v=>v!==t.id))}/><span>{t.title}{order>=0?' · '+(order+1):''}</span></label>;
     })}
     {selected.filter(v=>!available.some(t=>t.id===v)).map(v=><Button key={v} size="sm" variant="outline" onClick={()=>setSelected(old=>old.filter(x=>x!==v))}>הסר טורניר שאינו פעיל</Button>)}
   </fieldset>
   <div ref={panel} className={full?'fixed inset-0 z-[100] bg-background text-foreground overflow-auto p-3':'relative space-y-3'}>
     <div className={full?'absolute top-1 left-1 z-10':'flex justify-end'}>
       <Button variant="outline" size={full?'icon':'default'} disabled={!selected.length} aria-label={full?'צא ממסך מלא':'הגדל מסך ראשי'} onClick={toggleFull}>{full?<Minimize2 size={18}/>:<><Maximize2 size={18}/> הגדל מסך</>}</Button>
     </div>
     {!selected.length&&<p>בחר טורניר להצגת השולחנות.</p>}
     <div className={'grid items-start gap-3 '+(full?'pt-9':'')} style={{gridTemplateColumns:'repeat('+Math.max(1,selected.length)+', minmax(0, 1fr))'}}>
       {selected.map((v,index)=><div key={v} className={'min-w-0 '+(index?'border-s border-border ps-3':'')}><LiveTournamentPanel id={v} columns={selected.length<=2?2:1} full={full}/></div>)}
     </div>
   </div>
 </main>;
}
