import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {publicTournaments,type LiveTournamentSummary} from '../../../services/publicTournaments';
import {Card} from '../../../components/ui/Card';

export default function ActivePublicTournaments(){
 const [rows,setRows]=useState<LiveTournamentSummary[]>([]);
 useEffect(()=>{
  let mounted=true,loading=false;
  const load=async()=>{
   if(loading)return;
   loading=true;
   try{
    const data=await publicTournaments.live();
    if(mounted)setRows(Array.isArray(data)?data:[]);
   }catch{
    // Do not display a potentially stale live indicator when the source is unavailable.
    if(mounted)setRows([]);
   }finally{loading=false;}
  };
  void load();
  const interval=window.setInterval(()=>void load(),30000);
  return()=>{mounted=false;window.clearInterval(interval);};
 },[]);
 if(!rows.length)return null;
 return <section className="container pt-7 space-y-3" aria-label="טורנירים פעילים ברגע זה">
  <h2 className="flex items-center gap-3 text-2xl sm:text-3xl font-extrabold">
   <span className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-red-600 size-6" aria-hidden="true"><span className="size-3 rounded-full bg-red-600 motion-safe:animate-pulse"/></span>
   טורנירים פעילים ברגע זה
  </h2>
  <div className={`grid gap-3 ${rows.length>1?'lg:grid-cols-2':''}`}>
   {rows.map(row=><Link key={row.id} to={'/tournaments/'+row.id} className="block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <Card className="h-full rounded-xl p-4 space-y-3 hover:border-blue-500 text-start" dir="rtl">
     <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0 space-y-1">
       <h3 className="text-lg font-bold break-words">{row.title}</h3>
       {row.description&&<p className="line-clamp-2 break-words text-sm text-muted-foreground">{row.description}</p>}
       {row.location&&<p className="text-sm text-muted-foreground">{row.location}</p>}
      </div>
      {row.image&&<img src={row.image} alt="" loading="lazy" width={80} height={80} className="size-20 shrink-0 rounded-lg object-cover"/>}
     </div>
     {row.currentRound!=null&&<p className="text-sm font-bold">סבב {row.currentRound}</p>}
     {row.currentRound!=null&&row.currentRound>=2&&row.leaders.length>0&&<div className="border-t border-border pt-2">
      <h4 className="text-xs font-bold text-muted-foreground mb-1">המובילים בטורניר</h4>
      <ol className="grid gap-2 sm:grid-cols-3">
       {row.leaders.map(leader=><li key={leader.position} className="min-w-0 flex items-baseline gap-1.5 text-sm">
        <span className="shrink-0 font-bold tabular-nums">{leader.position}.</span>
        <span className="min-w-0 break-words">{leader.playerName}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{leader.points} נק׳</span>
       </li>)}
      </ol>
     </div>}
     <span className="block text-sm text-blue-500 font-bold">לצימודים ולתוצאות ←</span>
    </Card>
   </Link>)}
  </div>
 </section>;
}
