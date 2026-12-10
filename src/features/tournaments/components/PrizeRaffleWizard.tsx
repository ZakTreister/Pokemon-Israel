import { useEffect, useRef, useState } from 'react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { requestError } from '../../../utils/requestError';
import { tournamentTypes, type TournamentType } from '../../../../shared/tournamentDomain.js';
import { drawRaffle, nextRafflePool, spinDuration, uniqueRafflePlayers, validateRaffleThresholds, type RaffleState, type RaffleTournament } from '../../../../shared/prizeRaffle.js';
import { PrizeWheel } from './PrizeRaffle';

export interface CompletedTournamentChoice {id:string;title:string;type:TournamentType}
const emptyRaffle=():RaffleState=>({selectedIds:[],winners:[],spin:null});

export default function PrizeRaffleWizard({options,load,onClose,pick}:{
  options:CompletedTournamentChoice[];
  load:(ids:string[])=>Promise<RaffleTournament[]>;
  onClose:()=>void;
  pick?:(size:number)=>number;
}){
  const [stage,setStage]=useState<'select'|'settings'|'wheel'>('select');
  const [selected,setSelected]=useState<string[]>([]);
  const [groups,setGroups]=useState<RaffleTournament[]>([]);
  const [minimumPlaces,setMinimumPlaces]=useState<Record<string,string>>({});
  const [allowRepeat,setAllowRepeat]=useState(false);
  const [raffle,setRaffle]=useState<RaffleState>(emptyRaffle);
  const [showParticipants,setShowParticipants]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [now,setNow]=useState(Date.now);
  const loading=useRef(false);
  const lastDraw=useRef(0);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(!raffle.spin)return;
    const timeout=window.setTimeout(()=>setNow(Date.now()),Math.max(0,raffle.spin.startedAt+raffle.spin.duration-Date.now())+50);
    return()=>window.clearTimeout(timeout);
  },[raffle.spin]);
  const eligibility=validateRaffleThresholds(groups,minimumPlaces);
  const players=uniqueRafflePlayers(groups);
  const pool=nextRafflePool(players,raffle.selectedIds,raffle.winners,allowRepeat);
  const winnerIds=new Set(raffle.winners.map(w=>w.player));
  const poolIds=new Set(pool.map(p=>p.player));
  const spinning=!!raffle.spin&&now<raffle.spin.startedAt+raffle.spin.duration;
  const choose=(id:string,checked:boolean)=>setSelected(current=>checked?[...new Set([...current,id])]:current.filter(v=>v!==id));
  const next=async()=>{
    if(!selected.length||loading.current)return;
    loading.current=true;setBusy(true);setError('');
    try{
      const data=await load(selected);
      if(!mounted.current)return;
      if(data.length!==selected.length||selected.some(id=>!data.some(t=>t.id===id)))throw new Error('לא נטענו כל תוצאות הטורנירים.');
      setGroups(data);setMinimumPlaces(Object.fromEntries(data.map(t=>[t.id,'1'])));setStage('settings');
    }catch(e){if(mounted.current)setError(requestError(e));}
    finally{loading.current=false;if(mounted.current)setBusy(false);}
  };
  const openWheel=()=>{
    if(!eligibility.valid)return;
    setRaffle({...emptyRaffle(),selectedIds:eligibility.selectedIds});
    lastDraw.current=0;setShowParticipants(false);setStage('wheel');
  };
  const draw=()=>{
    const time=Date.now();
    if(lastDraw.current&&time<lastDraw.current+spinDuration)return;
    const updated=drawRaffle(players,raffle,allowRepeat,time,pick);
    if(updated!==raffle){lastDraw.current=time;setNow(time);setRaffle(updated);}
  };
  const changeParticipant=(id:string,checked:boolean)=>{
    if(spinning||(!allowRepeat&&winnerIds.has(id)))return;
    setRaffle(current=>({...current,spin:null,selectedIds:checked?[...new Set([...current.selectedIds,id])]:current.selectedIds.filter(v=>v!==id)}));
  };
  return <Modal title="🎁 גלגל המזל" panelClassName="max-w-2xl" onClose={onClose}>
    <div className="space-y-4" dir="rtl">
      {stage==='select'?<>
        <h4 className="font-bold">1. בחרו טורנירים שהסתיימו היום</h4>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {options.map(t=><label key={t.id} className="flex items-center gap-2 rounded-lg border p-3">
            <input type="checkbox" checked={selected.includes(t.id)} disabled={busy} onChange={e=>choose(t.id,e.target.checked)}/>
            <span className="min-w-0"><strong className="block">{t.title}</strong><span className="text-sm text-muted-foreground">{tournamentTypes[t.type]}</span></span>
          </label>)}
        </div>
        {error&&<p role="alert" className="text-destructive">{error}</p>}
        <Button disabled={!selected.length||busy} onClick={()=>void next()}>{busy?'טוען תוצאות…':'הבא'}</Button>
      </>:stage==='settings'?<>
        <h4 className="font-bold">2. הגדירו זכאות להגרלה</h4>
        <p className="text-sm text-muted-foreground">המקום שתבחרו וכל המקומות אחריו ייכנסו להגרלה. מקום 1 כולל את כולם.</p>
        <div className="space-y-3">
          {groups.map(t=><label key={t.id} className="block rounded-lg border p-3">
            <strong className="block">{t.title}</strong>
            <span className="text-sm">החל ממקום</span>
            <input type="number" min={1} max={t.rows.reduce((max,row)=>Math.max(max,row.position),0)} step={1} required value={minimumPlaces[t.id]??''}
              aria-label={t.title+' החל ממקום'}
              aria-invalid={eligibility.invalidIds.includes(t.id)}
              aria-describedby={'raffle-place-'+t.id}
              className={'block mt-1 h-10 w-28 rounded-md border bg-background px-3 '+(eligibility.invalidIds.includes(t.id)?'border-destructive':'')}
              onChange={e=>setMinimumPlaces(current=>({...current,[t.id]:e.target.value}))}/>
            <span id={'raffle-place-'+t.id} className={'block text-sm '+(eligibility.invalidIds.includes(t.id)?'text-destructive':'text-muted-foreground')}>
              {eligibility.invalidIds.includes(t.id)?'יש להזין מקום שלם וחיובי שמשאיר לפחות משתתף אחד בטורניר.':eligibility.counts[t.id]+' משתתפים זכאים'}
            </span>
          </label>)}
        </div>
        <label className="flex items-center gap-2 rounded-lg border p-3">
          <input type="checkbox" checked={allowRepeat} onChange={e=>setAllowRepeat(e.target.checked)}/>
          אפשר לזכות ביותר מפרס אחד
        </label>
        <p role="status">{eligibility.selectedIds.length} משתתפים ייחודיים בסך הכול</p>
        {eligibility.selectedIds.length<2&&<p className="text-sm text-destructive" role="alert">נדרשים לפחות שני משתתפים ייחודיים כדי להתחיל בהגרלה.</p>}
        <div className="flex gap-2">
          <Button disabled={!eligibility.valid} onClick={openWheel}>הבא</Button>
          <Button variant="outline" onClick={()=>setStage('select')}>חזרה</Button>
        </div>
      </>:<>
        <PrizeWheel rows={pool} winners={raffle.winners} spin={raffle.spin}/>
        <div className="flex flex-wrap gap-2">
          <Button disabled={spinning||!pool.length} onClick={draw}>סובב</Button>
          <Button variant="outline" aria-expanded={showParticipants} onClick={()=>setShowParticipants(v=>!v)}>משתתפים</Button>
        </div>
        {!pool.length&&!spinning&&<p role="status">אין משתתפים זמינים לסיבוב הבא. ניתן לשנות את הבחירה באזור המשתתפים.</p>}
        {showParticipants&&<fieldset className="rounded-lg border p-3 space-y-2">
          <legend className="font-bold px-2">משתתפים בסיבוב הבא ({pool.length})</legend>
          <p className="text-sm text-muted-foreground">אפשר להוסיף או להסיר משתתפים מכל המקומות. {!allowRepeat&&'זוכים קודמים אינם זכאים לפרס נוסף.'}</p>
          <div className="max-h-64 overflow-y-auto space-y-1">
            {players.map(row=><label key={row.player} className="flex items-center gap-2 rounded border p-2">
              <input type="checkbox" checked={poolIds.has(row.player)} disabled={spinning||(!allowRepeat&&winnerIds.has(row.player))}
                onChange={e=>changeParticipant(row.player,e.target.checked)}/>
              <span className="min-w-0 flex-1"><strong className="block">{row.playerName}</strong><span className="text-xs text-muted-foreground">{groups.flatMap(t=>t.rows.filter(r=>r.player===row.player).map(r=>t.title+' · מקום '+r.position)).join(' / ')}</span></span>
              {winnerIds.has(row.player)&&<span className="text-xs">זכה</span>}
            </label>)}
          </div>
        </fieldset>}
      </>}
    </div>
  </Modal>;
}
