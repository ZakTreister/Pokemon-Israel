import { useEffect, useRef, useState } from 'react';
import type { RaffleRow, RaffleWinner, RaffleSpin } from '../../../../shared/prizeRaffle.js';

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

export function PrizeWheel({rows,winners,spin}:{rows:RaffleRow[];winners:RaffleWinner[];spin:RaffleSpin|null}) {
  const [now,setNow] = useState(Date.now);
  const wheel = useRef<HTMLDivElement>(null);
  const spinning = !!spin && now < spin.startedAt + spin.duration;
  const pool = spin?.pool || rows;
  const winnerIndex = spin ? pool.findIndex(row=>row.player===spin.winnerId) : -1;
  const slice = 360 / Math.max(pool.length,1);
  const rotation = winnerIndex < 0 ? 0 : 360*6 + 360 - (winnerIndex+.5)*slice;
  useEffect(()=>{
    if (!spin) return;
    const update = () => setNow(Date.now());
    update();
    const timeout = window.setTimeout(update,Math.max(0,spin.startedAt+spin.duration-Date.now())+50);
    const animation = wheel.current?.animate?.([{transform:'rotate(0deg)'},{transform:'rotate('+rotation+'deg)'}],
      {duration:spin.duration,easing:'cubic-bezier(.12,.7,.15,1)',fill:'both'});
    if (animation) animation.currentTime = Math.min(spin.duration,Math.max(0,Date.now()-spin.startedAt));
    return ()=>{window.clearTimeout(timeout);animation?.cancel();};
  },[spin,rotation]);
  const winner = !spinning ? winners.at(-1) : undefined;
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
    {spinning ? <p role="status" className="font-bold">הגלגל מסתובב…</p> : winner ? <div role="status" className="rounded-lg border-2 border-amber-400 bg-amber-100 text-amber-950 p-3"><p>🎉 הזוכה בפרס {winners.length}</p><p className="text-2xl font-extrabold">{winner.playerName}</p></div> : <p>מי יהיה הזוכה?</p>}
    <p className="text-sm">{rows.length} זכאים להגרלות הבאות</p>
    {!!winners.length && <ol aria-label="הזוכים בהגרלה" className="space-y-1 text-start">{winners.slice(0,spinning?-1:undefined).map((row,i)=><li key={i}>🎁 פרס {i+1} · <strong>{row.playerName}</strong></li>)}</ol>}
  </section>;
}
