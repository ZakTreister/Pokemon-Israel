import { useEffect, useRef, useState, type ReactNode } from 'react';
import Button from '../../../components/ui/Button';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { raffleEligible, type RaffleRow, type RaffleConfig, type RaffleWinner } from '../../../../shared/prizeRaffle.js';

type Spin = {pool:RaffleRow[]; winnerId:string; startedAt:number; duration:number};
type Snapshot = {rows:RaffleRow[];state:{version:number;visible:boolean;config:RaffleConfig;winners:RaffleWinner[];spin:Spin|null}};
const endpoint = (id:string) => '/api/tournaments/'+id+'/prize-raffle';
const palette = ['#1d4ed8','#9d174d','#047857','#92400e','#6d28d9','#0e7490','#b91c1c','#4338ca'];

// Position labels relative to the wheel, not to their own text width.
// Keep the entire label inside its slice and upright at the final rotation.
function wheelLabelStyle(index:number,count:number,name:string,rotation:number) {
  const angle = (index+.5)*360/count-90;
  const radians = angle*Math.PI/180;
  const screenAngle = ((angle+rotation)%360+360)%360;
  const uprightAngle = angle+(screenAngle>90&&screenAngle<270?180:0);
  const maxFont = Math.min(4.2, 36*Math.sin(Math.PI/Math.max(2,count))/1.15);
  const font = Math.min(maxFont, Math.max(2.2, 28/(Math.max(1,Array.from(name).length)*.62)));
  return {
    left: (50+35*Math.cos(radians))+'%',
    top: (50+35*Math.sin(radians))+'%',
    fontSize: font+'cqw',
    transform: 'translate(-50%, -50%) rotate('+uprightAngle+'deg)',
  };
}

function PrizeWheel({snapshot}:{snapshot:Snapshot}) {
  const {rows,state} = snapshot;
  const spin = state.spin;
  const [now,setNow] = useState(Date.now);
  const wheel = useRef<HTMLDivElement>(null);
  const spinning = !!spin && now < spin.startedAt + spin.duration;
  const pool = spin?.pool || raffleEligible(rows,state.config,state.winners);
  const winnerIndex = spin ? pool.findIndex(row=>row.player===spin.winnerId) : -1;
  const slice = 360 / Math.max(pool.length,1);
  const rotation = winnerIndex < 0 ? 0 : 360*6 + 360 - (winnerIndex+.5)*slice;
  useEffect(()=>{
    if (!spin) return;
    const update = () => setNow(Date.now());
    update();
    const timeout = window.setTimeout(update,Math.max(0,spin.startedAt+spin.duration-Date.now())+50);
    const animation = wheel.current?.animate([{transform:'rotate(0deg)'},{transform:'rotate('+rotation+'deg)'}],
      {duration:spin.duration,easing:'cubic-bezier(.12,.7,.15,1)',fill:'both'});
    if (animation) animation.currentTime = Math.min(spin.duration,Math.max(0,Date.now()-spin.startedAt));
    return ()=>{window.clearTimeout(timeout);animation?.cancel();};
  },[spin,rotation]);
  const winner = spin && !spinning ? state.winners.at(-1) : undefined;
  const gradient = pool.length ? 'conic-gradient('+pool.map((_,i)=>palette[i%palette.length]+' '+(i*slice)+'deg '+((i+1)*slice)+'deg').join(',')+')' : '#64748b';
  return <section className="space-y-3 text-center" dir="rtl" aria-label="גלגל המזל">
    <h3 className="font-extrabold text-xl">🎁 גלגל המזל</h3>
    <div className="relative mx-auto w-full max-w-[28rem] aspect-square p-2">
      <div className="absolute left-1/2 -translate-x-1/2 top-0 z-10 w-0 h-0 border-x-[12px] border-x-transparent border-t-[28px] border-t-amber-400" />
      <div ref={wheel} className="relative w-full h-full rounded-full border-4 border-amber-400 overflow-hidden" style={{background:gradient,transform:'rotate('+rotation+'deg)',containerType:'inline-size'}}>
        {pool.length <= 36 && pool.map((row,i)=><div
          key={row.player}
          dir="auto"
          title={row.playerName}
          className="absolute w-[28%] text-center leading-[1.1] text-white font-bold truncate"
          style={wheelLabelStyle(i,pool.length,row.playerName,rotation)}
        >{row.playerName}</div>)}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-300 bg-white text-slate-900 p-2 text-xl">🎁</div>
      </div>
    </div>
    {spinning ? <p role="status" className="font-bold">הגלגל מסתובב…</p> : winner ? <div role="status" className="rounded-lg border-2 border-amber-400 bg-amber-100 text-amber-950 p-3"><p>🎉 הזוכה בפרס {state.winners.length}</p><p className="text-2xl font-extrabold">{winner.playerName}</p></div> : <p>מי יהיה הזוכה?</p>}
    <p className="text-sm">{raffleEligible(rows,state.config,state.winners).length} זכאים להגרלות הבאות</p>
    {!!state.winners.length && <ol className="space-y-1 text-start">{state.winners.slice(0,spinning?-1:undefined).map((row,i)=><li key={row.player}>🎁 פרס {i+1} · <strong>{row.playerName}</strong></li>)}</ol>}
  </section>;
}

export function PrizeRaffleManager({id}:{id:string}) {
  const [expanded,setExpanded] = useState(false);
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  const [config,setConfig] = useState<RaffleConfig>({excludeTop:8,excludedIds:[],prizeCount:3});
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [now,setNow] = useState(Date.now);
  const inFlight = useRef(false);
  const reload = async()=>{
    setError('');
    try {const response=await api.get<Snapshot>(endpoint(id));setSnapshot(response.data);setConfig(response.data.state.config);}
    catch(e){setError(requestError(e));}
  };
  useEffect(()=>{
    if (!snapshot?.state.spin) return;
    const timeout=window.setTimeout(()=>setNow(Date.now()),Math.max(0,snapshot.state.spin.startedAt+snapshot.state.spin.duration-Date.now())+100);
    return ()=>window.clearTimeout(timeout);
  },[snapshot?.state.spin]);
  const eligible=snapshot?raffleEligible(snapshot.rows,config,snapshot.state.winners):[];
  const spinning=!!snapshot?.state.spin && now<snapshot.state.spin.startedAt+snapshot.state.spin.duration;
  const action=async(action:'show'|'hide'|'draw')=>{
    if (!snapshot||inFlight.current||spinning) return;
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try {
      const result=await api.post<Snapshot>(endpoint(id),{action,config,expectedVersion:snapshot.state.version});
      setSnapshot(result.data);setConfig(result.data.state.config);setNow(Date.now());
    } catch(e){setError(requestError(e));}
    finally{inFlight.current=false;setBusy(false);}
  };
  const copy=async()=>{
    try {await navigator.clipboard.writeText(eligible.map(row=>row.playerName).join('\n'));setNotice('הועתקו '+eligible.length+' שמות');}
    catch(e){setError(requestError(e));}
  };
  return <section className="rounded-lg border bg-card p-4 space-y-3" dir="rtl">
    <Button variant="outline" onClick={()=>{setExpanded(v=>!v);if(!expanded)void reload();}}>{expanded?'סגור הגדרות':'🎁 הגרלת פרסים'}</Button>
    {expanded&&<>
      {error&&<div role="alert" className="text-destructive">{error} <button type="button" className="underline" onClick={()=>void reload()}>רענן נתונים</button></div>}
      {!snapshot&&!error&&<p role="status">טוען זכאים…</p>}
      {snapshot&&<>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>החרגת מקומות ראשונים<input type="number" min={0} max={Math.max(8,snapshot.rows.length)} value={config.excludeTop} disabled={busy||spinning} className="block w-full rounded border bg-background p-2" onChange={e=>setConfig(c=>({...c,excludeTop:Math.max(0,Math.min(Math.max(8,snapshot.rows.length),Math.trunc(Number(e.target.value)||0)))}))}/></label>
          <label>מספר פרסים<input type="number" min={Math.max(1,snapshot.state.winners.length)} max={Math.max(3,snapshot.rows.length)} value={config.prizeCount} disabled={busy||spinning} className="block w-full rounded border bg-background p-2" onChange={e=>setConfig(c=>({...c,prizeCount:Math.max(Math.max(1,snapshot.state.winners.length),Math.min(Math.max(3,snapshot.rows.length),Math.trunc(Number(e.target.value)||1)))}))}/></label>
        </div>
        <details><summary className="cursor-pointer font-semibold">החרגה ידנית של משתתפים</summary><div className="max-h-64 overflow-auto space-y-1 p-2">
          {snapshot.rows.filter(row=>row.position>config.excludeTop&&!snapshot.state.winners.some(w=>w.player===row.player)).map(row=><label key={row.player} className="flex gap-2 items-center"><input type="checkbox" checked={config.excludedIds.includes(row.player)} disabled={busy||spinning} onChange={e=>setConfig(c=>({...c,excludedIds:e.target.checked?[...c.excludedIds,row.player]:c.excludedIds.filter(x=>x!==row.player)}))}/>{row.playerName} · {row.position}</label>)}
        </div></details>
        <p className="font-bold">{eligible.length} משתתפים זכאים · {snapshot.state.winners.length} זוכים עד כה</p>
        {notice&&<p role="status">{notice}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy||spinning||!eligible.length} onClick={()=>void copy()}>העתק שמות</Button>
          <Button disabled={busy||spinning||!eligible.length} onClick={()=>void action('show')}>{snapshot.state.visible?'עדכן גלגל':'פתח גלגל מזל'}</Button>
          {snapshot.state.visible&&<Button variant="outline" disabled={busy||spinning} onClick={()=>void action('hide')}>חזור לתוצאות במסך הראשי</Button>}
        </div>
        {snapshot.state.visible&&<><PrizeWheel snapshot={snapshot}/><Button disabled={busy||spinning||!eligible.length||snapshot.state.winners.length>=config.prizeCount} onClick={()=>void action('draw')}>סובב את גלגל המזל</Button></>}
      </>}
    </>}
  </section>;
}

// Independent read-only polling, mounted only by a completed club projection.
export function PrizeRaffleProjection({id,children}:{id:string;children:ReactNode}) {
  const [snapshot,setSnapshot] = useState<Snapshot|null>(null);
  useEffect(()=>{
    let active=true, pending=false;
    const refresh=async()=>{
      if(pending)return;
      pending=true;
      try{const result=await api.get<Snapshot>(endpoint(id));if(active)setSnapshot(current=>current?.state.version===result.data.state.version?current:result.data);}
      catch{if(active)setSnapshot(null);}
      finally{pending=false;}
    };
    void refresh();
    const interval=window.setInterval(()=>void refresh(),1000);
    return ()=>{active=false;window.clearInterval(interval);};
  },[id]);
  return snapshot?.state.visible?<PrizeWheel snapshot={snapshot}/>:<>{children}</>;
}
