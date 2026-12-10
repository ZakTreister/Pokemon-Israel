import { useEffect, useRef, useState } from 'react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { PrizeWheel, type Spin } from './PrizeRaffle';
import { combinedRafflePool, combinedSpinDuration, drawCombinedRaffle, type CombinedRaffleState, type CombinedRaffleTournament } from '../../../../shared/prizeRaffle.js';

export default function CombinedPrizeRaffle({tournaments,state,onChange}:{
  tournaments:CombinedRaffleTournament[];
  state:CombinedRaffleState;
  onChange:(state:CombinedRaffleState)=>void;
}){
  const [now,setNow]=useState(Date.now);
  const lock=useRef(state.lastDrawAt);
  useEffect(()=>{
    if(!state.lastDrawAt)return;
    setNow(Date.now());
    const timeout=window.setTimeout(()=>setNow(Date.now()),Math.max(0,state.lastDrawAt+combinedSpinDuration-Date.now())+50);
    return()=>window.clearTimeout(timeout);
  },[state.lastDrawAt]);
  const pool=combinedRafflePool(tournaments,state.config);
  const remaining=combinedRafflePool(tournaments,state.config,state.winnerIds);
  const spinning=!!state.lastDrawAt&&now<state.lastDrawAt+combinedSpinDuration;
  const valid=state.config.prizeCount>=1&&state.config.prizeCount<=pool.length;
  const setPositions=(id:string,positions:number[])=>onChange({...state,config:{...state.config,positions:{...state.config.positions,[id]:positions}}});
  const draw=()=>{
    const time=Date.now();
    if(lock.current&&time<lock.current+combinedSpinDuration)return;
    const next=drawCombinedRaffle(tournaments,state,time);
    if(next!==state){lock.current=time;onChange(next);setNow(time);}
  };
  const winners=state.winnerIds.flatMap(id=>{
    const row=pool.find(r=>r.player===id);
    return row?[{...row,drawnAt:state.lastDrawAt}]:[];
  });
  const last=state.winnerIds.at(-1);
  const spin:Spin|null=last?{pool:combinedRafflePool(tournaments,state.config,state.winnerIds.slice(0,-1)),winnerId:last,startedAt:state.lastDrawAt,duration:combinedSpinDuration}:null;
  // Stable spin object between timer ticks to avoid restarting the wheel animation.
  const spinRef=useRef<Spin|null>(null);
  if(spinRef.current?.winnerId!==spin?.winnerId||spinRef.current?.startedAt!==spin?.startedAt)spinRef.current=spin;
  return <Modal title="הגרלת פרסים משולבת" panelClassName="max-w-2xl" onClose={()=>onChange({...state,open:false})}>
    <div className="space-y-4" dir="rtl">
      {state.stage==='settings'?<>
        <p>בחרו את המקומות שישתתפו בהגרלה בכל טורניר.</p>
        {tournaments.map(t=>{
          const chosen=state.config.positions[t.id]||[];
          const positions=t.rows.map(r=>r.position);
          return <fieldset key={t.id} className="rounded-lg border p-3 space-y-2">
            <legend className="font-bold px-2">{t.title}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={()=>setPositions(t.id,positions)}>בחר הכל</Button>
              <Button type="button" size="sm" variant="ghost" onClick={()=>setPositions(t.id,[])}>נקה</Button>
              <span className="text-sm text-muted-foreground">{chosen.length} מקומות נבחרו</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-52 overflow-y-auto">
              {positions.map(position=><label key={position} className="flex items-center gap-2 border rounded-md p-2">
                <input type="checkbox" checked={chosen.includes(position)} onChange={e=>setPositions(t.id,e.target.checked?[...chosen,position]:chosen.filter(p=>p!==position))}/>
                מקום {position}
              </label>)}
            </div>
            {!positions.length&&<p>אין משתתפים זכאים בטורניר זה.</p>}
          </fieldset>;
        })}
        <label className="block font-semibold">מספר פרסים כולל
          <input type="number" min={1} max={Math.max(1,pool.length)} value={state.config.prizeCount}
            className="block w-full rounded-md border bg-background p-2"
            onChange={e=>onChange({...state,config:{...state.config,prizeCount:Math.max(1,Math.trunc(Number(e.target.value)||1))}})}/>
        </label>
        <p role="status">{pool.length} משתתפים ייחודיים זכאים</p>
        {!valid&&<p className="text-sm text-destructive">בחרו מספיק מקומות עבור מספר הפרסים.</p>}
        <Button disabled={!valid} onClick={()=>onChange({...state,stage:'wheel'})}>פתח גלגל מזל</Button>
      </>:<>
        <PrizeWheel snapshot={{rows:pool,state:{version:0,visible:true,config:{excludeTop:0,excludedIds:[],prizeCount:state.config.prizeCount},winners,spin:spinRef.current}}}/>
        <p role="status">{state.winnerIds.length} מתוך {state.config.prizeCount} פרסים הוגרלו</p>
        <div className="flex flex-wrap gap-2">
          {!winners.length&&<Button variant="outline" onClick={()=>onChange({...state,stage:'settings'})}>חזור להגדרות</Button>}
          <Button disabled={spinning||!remaining.length||winners.length>=state.config.prizeCount} onClick={draw}>סובב את גלגל המזל</Button>
        </div>
      </>}
    </div>
  </Modal>;
}
