import { isTournamentDay } from '../../../shared/tournamentDomain.js';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import Button from '../../components/ui/Button';
import DashboardPrizeRaffle from '../../features/tournaments/components/DashboardPrizeRaffle';
import api from '../../services/api';
import {requestError} from '../../utils/requestError';

interface DashboardClub {id:string;title:string;date:string;location:string;phase?:string|null;status:string;lifecycle:string}
export default function LiveClubTournaments(){
 const [rows,setRows]=useState<DashboardClub[]>([]);
 const [error,setError]=useState('');
 useEffect(()=>{
   let active=true;
   const load=()=>api.get<DashboardClub[]>('/api/tournaments/management/club-dashboard')
     .then(({data})=>{if(active){setRows(data);setError('');}})
     .catch(e=>{if(active)setError(requestError(e));});
   void load();
   const interval=window.setInterval(()=>void load(),30000);
   return()=>{active=false;window.clearInterval(interval);};
 },[]);
 return <>
   <div className="flex flex-wrap items-center gap-2 mb-4 empty:hidden" dir="rtl">
     {rows.some(t=>isTournamentDay(t.date))&&<Button asChild><Link to="/manage/check-in">קליטת משתתפים</Link></Button>}
     <DashboardPrizeRaffle />
   </div>
   {!!(rows.length||error)&&<section className="space-y-3 mb-6" aria-label="טורנירי חוגים היום">
   <h2 className="text-xl font-bold">טורנירי חוגים היום</h2>
   {error&&<p role="alert" className="text-destructive">{error}</p>}
   {rows.map(t=>{
     const running=t.phase==='running'&&t.status!=='completed';
     const completed=t.lifecycle==='completed';
     return <Link key={t.id} to={completed?'/tournaments/'+t.id:'/manage/tournaments/regular/'+t.id+(running?'/rounds':'')}
       className="flex flex-wrap items-center gap-3 rounded-lg border p-4 hover:bg-muted">
       {running&&<span className="h-3 w-3 bg-red-600 rounded-full animate-pulse" aria-label="LIVE"/>}
       <span className="font-bold">{t.title}</span>
       <span className="text-sm">{running?'בתהליך':completed?'הסתיים':'טרם התחיל'}</span>
       <span className="text-sm">{completed?'לתוצאות ←':'לניהול ←'}</span>
     </Link>;
   })}
 </section>}
 </>;
}
