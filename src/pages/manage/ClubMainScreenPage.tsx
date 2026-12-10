import PageBackButton from '../../components/ui/PageBackButton';
import {useEffect,useRef,useState} from 'react';
import {useParams,useSearchParams} from 'react-router-dom';
import Button from '../../components/ui/Button';
import {FullscreenScope,FullscreenButton,useFullscreen} from '../../components/ui/Fullscreen';
import {useConfirm} from '../../components/ui/ConfirmProvider';
import { ProjectionPairings, RoundReport } from '../../features/tournaments/components/RoundReport';
import TournamentFinalResults, { ProjectionStandingsCards } from '../../features/tournaments/components/TournamentFinalResults';
import InterTeamScoreboard from '../../features/tournaments/components/InterTeamScoreboard';
import PublicRoundBench from '../../features/tournaments/components/PublicRoundBench';
import TournamentStandings from '../../features/tournaments/components/TournamentStandings';
import {publicTournaments,type PublicTournament,type PublicTournamentRound,type LiveTournamentSummary} from '../../services/publicTournaments';
import {subscribeTournament,subscribePublicTournament} from '../../services/tournamentLive';
import {requestError} from '../../utils/requestError';
import api from '../../services/api';
import type {RoundTimerState} from '../../services/roundTimer';
import {readMainScreenState,writeMainScreenState} from '../../../shared/mainScreenTimer.js';

type Projection=Omit<PublicTournament,'rounds'>&{rounds:(PublicTournamentRound&{roundId:string})[]};
type Clock={data:Projection;receivedAt:number};
type Action='start'|'pause'|'reset'|'configure'|'synchronize';
const secondsLeft=(timer:RoundTimerState,now:number)=>Math.max(0,Math.ceil(timer.remainingSeconds-
 (timer.status==='running'&&timer.startedAt?Math.max(0,now-Date.parse(timer.startedAt))/1000:0)));
const clockKey=(t:RoundTimerState)=>JSON.stringify([t.durationSeconds,t.status,t.status==='running'&&t.startedAt?Date.parse(t.startedAt)+t.remainingSeconds*1000:t.remainingSeconds]);
const format=(seconds:number)=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');

function ProjectionClock({clocks,count,refresh,presentationFull}:{clocks:Clock[];count:number;refresh:()=>void;presentationFull:boolean}){
 const {full,toggle}=useFullscreen();
 const {showConfirm}=useConfirm();
 const [now,setNow]=useState(Date.now);
 const [duration,setDuration]=useState<number|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{const interval=window.setInterval(()=>setNow(Date.now()),250);return()=>window.clearInterval(interval);},[]);
 const entries=clocks.flatMap(({data,receivedAt})=>{
   const round=data.rounds.at(-1);
   return data.phase==='running'&&round?.timer&&data.serverTime?[{data,round,timer:round.timer,offset:Date.parse(data.serverTime)-receivedAt}]:[];
 });
 const first=entries[0];
 const ready=count>0&&entries.length===count;
 const synced=ready&&entries.every(e=>clockKey(e.timer)===clockKey(first.timer));
 const running=synced&&first.timer.status==='running';
 const left=synced?secondsLeft(first.timer,now+first.offset):0;
 const total=duration??first?.timer.durationSeconds??3000;
 const valid=Number.isInteger(total)&&total>=1&&total<=10800;
 const action=async(name:Action)=>{
   if(!ready||busy)return;
   if(name==='synchronize'&&!(await showConfirm({title:'סנכרון מחדש',message:'כל השעונים שנבחרו ייעצרו ויוגדרו לזמן המוצג. יש להפעיל אותם מחדש במפורש.',confirmText:'סנכרן'})))return;
   setBusy(true);setError('');
   try{
     await api.put('/api/tournaments/presentation/timers',{action:name,durationSeconds:total,targets:entries.map(e=>({id:e.data.id,roundId:e.round.roundId,roundNumber:e.round.number,expectedTimerVersion:e.timer.version}))});
     setDuration(null);
   }catch(e){setError(requestError(e));}finally{refresh();setBusy(false);}
 };
 return <section className={full?'fixed inset-0 z-[100] bg-background text-foreground overflow-auto p-6 flex flex-col justify-center gap-5':'rounded-lg border bg-card p-3 text-center space-y-2'} aria-label="טיימר משותף למסך ההקרנה">
   <div className="flex items-center justify-between gap-2"><h2 className="font-bold">{count>1?'טיימר משותף':'טיימר סבב'}</h2><FullscreenButton full={full} onToggle={toggle} disabled={!ready&&!full} label="הגדל טיימר למסך מלא" exitLabel="צמצם טיימר"/></div>
   {synced?<><div role="timer" dir="ltr" className={'text-center font-mono font-extrabold tabular-nums '+(full?'text-[clamp(4rem,18vw,17rem)]':'text-5xl')+' '+(left<=60?'text-red-600':left<=300?'text-amber-600':'text-foreground')}>{format(left)}</div>
     <p className="text-center text-sm font-semibold">{left===0?'הזמן הסתיים':running?'הטיימר פועל':'הטיימר מושהה / מוכן'}</p></>:ready?<div className="space-y-2"><p role="status" className="font-bold text-amber-700">הטיימרים אינם מסונכרנים</p>{entries.map(e=><div key={e.data.id} className="flex justify-between gap-2"><span>{e.data.title} · סבב {e.round.number}</span><strong dir="ltr">{format(secondsLeft(e.timer,now+e.offset))}</strong></div>)}</div>:<p role="status">ממתין לטיימרים של הטורנירים שנבחרו</p>}
   {!full&&!presentationFull&&ready&&<div className="flex flex-wrap items-end justify-center gap-2">
     {synced&&(running?<Button disabled={busy} onClick={()=>void action('pause')}>עצור</Button>:<Button disabled={busy||left===0} onClick={()=>void action('start')}>הפעל</Button>)}
     {synced&&<Button variant="outline" disabled={busy||running} onClick={()=>void action('reset')}>איפוס</Button>}
     <label className="text-sm">דקות<input type="number" min={0} max={180} step={1} disabled={busy||running} value={Math.floor(total/60)} onChange={e=>setDuration(Math.max(0,Math.min(180,Math.trunc(Number(e.target.value)||0)))*60+total%60)} className="block w-20 border rounded p-2 bg-background"/></label>
     <label className="text-sm">שניות<input type="number" min={0} max={59} step={1} disabled={busy||running} value={total%60} onChange={e=>setDuration(Math.floor(total/60)*60+Math.max(0,Math.min(59,Math.trunc(Number(e.target.value)||0))))} className="block w-20 border rounded p-2 bg-background"/></label>
     <Button variant="outline" disabled={busy||!valid||running} onClick={()=>void action(synced?'configure':'synchronize')}>{synced?'עדכן זמן':'סנכרן מחדש'}</Button>
   </div>}
   {error&&<p role="alert" className="text-destructive">{error}</p>}
 </section>;
}

function MainScreen(){
 const {id=''}=useParams();
 const [params,setParams]=useSearchParams();
 const kind=params.get('kind')==='team_internal'?'team_internal':params.get('kind')==='inter_team'?'inter_team':'quarterly';
 const reporting=params.get('mode')==='report';
 const multi=kind==='quarterly'&&!reporting;
 const state=readMainScreenState(params,[id]);
 const selected=multi?state.selected:[id];
 const selectedKey=selected.join(',');
 const {full,toggle}=useFullscreen(!reporting&&state.full);
 const [available,setAvailable]=useState<LiveTournamentSummary[]>([]);
 const [clocks,setClocks]=useState<Record<string,Clock>>({});
 const [errors,setErrors]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(multi);
 const [error,setError]=useState('');
 const [refreshIndex,setRefreshIndex]=useState(0);
 const [view,setView]=useState<'tables'|'standings'>('tables');
 const setParamsRef=useRef(setParams);
 setParamsRef.current=setParams;
 useEffect(()=>{if(reporting)return;setParamsRef.current(current=>{const next=writeMainScreenState(current,{selected:multi?readMainScreenState(current,[id]).selected:[id],full});return next.toString()===current.toString()?current:next;},{replace:true,preventScrollReset:true});},[full,id,multi,reporting]);
 useEffect(()=>{
   if(!multi)return;
   let active=true;
   const load=async()=>{try{const rows=await publicTournaments.live();if(active){setAvailable(rows);setError('');}}catch(e){if(active)setError(requestError(e));}finally{if(active)setLoading(false);}};
   void load();const interval=window.setInterval(()=>void load(),15000);
   return()=>{active=false;window.clearInterval(interval);};
 },[multi]);
 useEffect(()=>{
   const ids=selectedKey.split(',').filter(Boolean);
   let active=true;
   const seq:Record<string,number>={};
   const load=async(v:string)=>{
     const request=(seq[v]??0)+1;seq[v]=request;
     try{const {data}=await api.get<Projection>('/api/tournaments/presentation/'+v);if(active&&seq[v]===request){setClocks(old=>({...old,[v]:{data,receivedAt:Date.now()}}));setErrors(old=>({...old,[v]:''}));}}
     catch(e){if(active&&seq[v]===request)setErrors(old=>({...old,[v]:requestError(e)}));}
   };
   ids.forEach(v=>void load(v));
   const unsub=ids.map(v=>kind==='team_internal'?subscribeTournament(v,()=>void load(v),()=>{},()=>void load(v)):subscribePublicTournament(v,()=>void load(v)));
   const interval=window.setInterval(()=>ids.forEach(v=>void load(v)),15000);
   return()=>{active=false;window.clearInterval(interval);unsub.forEach(fn=>fn());};
 },[selectedKey,kind,refreshIndex]);
 const back=kind==='inter_team'?'/manage/inter-team/'+id:kind==='team_internal'?'/manage/tournaments/'+id:'/manage/tournaments/regular/'+id+(params.get('from')==='rounds'?'/rounds':'');
 const changeSelection=(next:string[])=>setParams(current=>writeMainScreenState(current,{selected:next,full}),{replace:true,preventScrollReset:true});
 if(reporting){
   const data=clocks[id]?.data;
   return <main className="w-full px-3 py-5 space-y-4" dir="rtl">
     <PageBackButton to={back} label="חזרה לניהול הטורניר"/>
     <h1 className="text-2xl font-bold">דיווח משולב</h1>
     {errors[id]?<p role="alert" className="text-destructive">{errors[id]}</p>:data?<RoundReport key={id} title={data.title} rounds={data.rounds} interTeam={data.type==='inter_team'}/>:<p role="status">טוען טורניר…</p>}
   </main>;
 }
 const clockList=selected.flatMap(v=>clocks[v]&&!errors[v]?[clocks[v]]:[]);
 const activeCount=selected.length-clockList.filter(c=>c.data.lifecycle==='completed').length;
 const canShowStandings=clockList.some(({data})=>data.lifecycle!=='completed'&&data.phase==='running'&&(data.rounds.at(-1)?.number??0)>=2);
 const displayedView=canShowStandings?view:'tables';
 return <main className="w-full px-3 py-5 space-y-4" dir="rtl">
   <div className="space-y-3"><div className="flex items-center justify-between gap-2"><PageBackButton to={back} label="חזרה לניהול הטורניר"/>{!full&&<FullscreenButton full={false} onToggle={toggle} disabled={!selected.length} label="הגדל מסך הקרנה" exitLabel="צמצם מסך הקרנה"/>}</div><h1 className="text-2xl font-bold">מסך הקרנה</h1></div>
   {multi&&<fieldset className="border rounded-lg p-3 space-y-2"><legend className="font-bold px-2">בחר טורנירים פעילים (עד 4)</legend>
   {loading&&<p role="status">טוען טורנירים…</p>}{error&&<p role="alert" className="text-destructive">{error}</p>}
   {available.map(t=><label key={t.id} className="flex gap-2 items-center"><input type="checkbox" checked={selected.includes(t.id)} disabled={!selected.includes(t.id)&&selected.length>=4} onChange={e=>changeSelection(e.target.checked?[...selected,t.id]:selected.filter(v=>v!==t.id))}/><span>{t.title}</span></label>)}
   {selected.filter(v=>!available.some(t=>t.id===v)&&!loading).map(v=><Button key={v} variant="outline" size="sm" onClick={()=>changeSelection(selected.filter(x=>x!==v))}>הסר טורניר שאינו פעיל</Button>)}</fieldset>}
   <div className={full?'fixed inset-0 z-[45] bg-background text-foreground overflow-auto p-3 space-y-3':'relative space-y-3'}>
     {full&&<div className="flex justify-end"><FullscreenButton full onToggle={toggle} label="הגדל מסך הקרנה" exitLabel="צמצם מסך הקרנה"/></div>}
     {activeCount>0&&<div className={canShowStandings?'flex flex-wrap items-center gap-3':'block'}>
       <div className={canShowStandings?'min-w-0 w-full sm:w-auto sm:max-w-lg':'w-full'}>
         <ProjectionClock clocks={clockList} count={activeCount} presentationFull={full} refresh={()=>setRefreshIndex(v=>v+1)}/>
       </div>
       {canShowStandings&&<div role="group" aria-label="בחר תצוגת הקרנה" className="flex flex-wrap gap-2">
         <Button type="button" aria-pressed={displayedView==='tables'} variant={displayedView==='tables'?'default':'outline'} onClick={()=>setView('tables')}>שולחנות</Button>
         <Button type="button" aria-pressed={displayedView==='standings'} variant={displayedView==='standings'?'default':'outline'} onClick={()=>setView('standings')}>דירוג</Button>
       </div>}
     </div>}
     {!selected.length&&<p>בחר טורניר להצגת השולחנות.</p>}
     <div className="grid items-start gap-3" style={{gridTemplateColumns:'repeat('+Math.max(1,selected.length)+', minmax(0, 1fr))'}}>
     {selected.map(v=>{
       const data=clocks[v]?.data;const round=data?.rounds.at(-1);
       return <section key={v} className="min-w-0 space-y-3"><h2 className="font-bold text-lg">{data?.title||'טורניר'}</h2>
       {errors[v]&&<p role="alert" className="text-destructive">{errors[v]}</p>}
       {!data&&!errors[v]&&<p role="status">טוען טורניר…</p>}
       {!full&&data?.type==='inter_team'&&<InterTeamScoreboard sides={data.teamScore||[]}/>}
       {data?.lifecycle==='completed'?<TournamentFinalResults rows={data.standings} teamPlayers={data.teamPlayers} compact/>:data&&data.phase!=='running'?<p>הטורניר אינו פעיל כעת.</p>:round?<><p className="text-center font-semibold">סבב {round.number}</p>{displayedView==='standings'&&round.number>=2&&data?<ProjectionStandingsCards rows={data.standings}/>:<><ProjectionPairings round={round} columns={selected.length<=2?2:1}/>{!full&&data?.type==='inter_team'&&<PublicRoundBench round={round}/>}</>}</>:data?<p>ממתין לצימודי הסבב הראשון.</p>:null}
       {!full&&displayedView==='tables'&&data?.type==='team_internal'&&data.lifecycle!=='completed'&&data.standings.length>0&&<TournamentStandings rows={data.standings} teamPlayers/>}
       </section>;
     })}</div>
   </div>
 </main>;
}
export default function ClubMainScreenPage(){return <FullscreenScope><MainScreen/></FullscreenScope>;}
