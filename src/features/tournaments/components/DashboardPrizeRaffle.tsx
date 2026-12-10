import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button';
import api from '../../../services/api';
import type { PublicTournament } from '../../../services/publicTournaments';
import type { RaffleTournament } from '../../../../shared/prizeRaffle.js';
import PrizeRaffleWizard, { type CompletedTournamentChoice } from './PrizeRaffleWizard';

async function loadFinalRows(ids:string[]):Promise<RaffleTournament[]> {
  return Promise.all(ids.map(async id=>{
    const {data}=await api.get<PublicTournament>('/api/tournaments/presentation/'+id);
    if(data.lifecycle!=='completed'||data.id!==id)throw new Error('אחד הטורנירים כבר אינו זמין להגרלה.');
    return {id,title:data.title,rows:data.standings.map(({player,playerName,position})=>({player,playerName,position}))};
  }));
}

/** Discovery is read-only; a mounted wizard owns the entire ephemeral raffle. */
export default function DashboardPrizeRaffle(){
  const [options,setOptions]=useState<CompletedTournamentChoice[]>([]);
  const [opened,setOpened]=useState<CompletedTournamentChoice[]|null>(null);
  useEffect(()=>{
    let active=true;
    const load=()=>void api.get<CompletedTournamentChoice[]>('/api/tournaments/management/completed-today')
      .then(({data})=>{if(active)setOptions(data);})
      .catch(()=>{if(active)setOptions([]);});
    load();
    const interval=window.setInterval(load,30000);
    return()=>{active=false;window.clearInterval(interval);};
  },[]);
  if(!options.length&&!opened)return null;
  return <div className="mb-4" dir="rtl">
    {!!options.length&&<Button onClick={()=>setOpened(options)}>🎁 גלגל המזל</Button>}
    {opened&&<PrizeRaffleWizard options={opened} load={loadFinalRows} onClose={()=>setOpened(null)}/>}
  </div>;
}
