import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import PageBackButton from '../../../components/ui/PageBackButton';
import { clubTournamentRounds } from '../../../services/clubTournamentRounds';
import { internalTournaments } from '../../../services/internalTournaments';
import { subscribeTournament } from '../../../services/tournamentLive';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import Button from '../../../components/ui/Button';
import { combinedRaffleReady, combinedRaffleRows, newCombinedRaffle, readCombinedRaffle, writeCombinedRaffle, type CombinedRaffleState, type CombinedRaffleTournament } from '../../../../shared/prizeRaffle.js';
import CombinedPrizeRaffle from './CombinedPrizeRaffle';
import { readMainScreenState, writeReportSelection } from '../../../../shared/mainScreenTimer.js';
import { ReportSearch, RoundReport, type ReportSnapshot, type ReportSave } from './RoundReport';
import TournamentSelection from './TournamentSelection';

type Kind = 'quarterly' | 'team_internal' | 'inter_team';
type Choice = { id:string; title:string; type:Kind; phase:string; status:string; startedToday:boolean };
type ReportService = {
  get: () => Promise<ReportSnapshot>;
  result: (round:number, match:string, result:Parameters<ReportSave>[2], revision:number, tournamentRevision:number) => Promise<ReportSnapshot>;
};

function serviceFor(id:string,kind:Kind):ReportService {
  if(kind==='inter_team') return {
    get: async()=>(await api.get<ReportSnapshot>('/api/inter-team/'+id)).data,
    result: async(round,match,result,revision)=>(await api.put<ReportSnapshot>(`/api/inter-team/${id}/rounds/${round}/matches/${match}`,{result,expectedRevision:revision})).data,
  };
  const service=kind==='team_internal'?internalTournaments:clubTournamentRounds;
  return {
    get:()=>service.get(id),
    result:(round,match,result,revision,tournamentRevision)=>service.result(id,tournamentRevision,round,match,result,false, revision),
  };
}

function TournamentReport({id,search,onSnapshot}:{id:string;search:string;onSnapshot:(id:string,data:ReportSnapshot|null)=>void}) {
  const [data,setData]=useState<ReportSnapshot|null>(null);
  const [error,setError]=useState('');
  const [syncError,setSyncError]=useState('');
  const [busy,setBusy]=useState(false);
  const service=useRef<ReportService|null>(null);
  const kind=useRef<Kind|null>(null);
  const latest=useRef<ReportSnapshot|null>(null);
  const mounted=useRef(false);
  const saving=useRef(false);
  const removed=useRef(false);
  const accept=useCallback((incoming:ReportSnapshot)=>{
    if(!mounted.current||removed.current||(latest.current&&incoming.revision<latest.current.revision))return;
    latest.current=incoming;setData(incoming);
  },[]);
  const reload=useCallback(async()=>{
    if(!service.current)throw new Error('הטורניר טרם נטען');
    const incoming=await service.current.get();
    accept(incoming);
    if(mounted.current)setSyncError('');
    return incoming;
  },[accept]);
  useEffect(()=>{
    let active=true;mounted.current=true;
    let unsubscribe:(()=>void)|undefined;
    let interval:number|undefined;
    const refresh=()=>void reload().catch(e=>{if(active)setSyncError(requestError(e));});
    const start=async()=>{
      try{
        // Resolve the actual type via the existing staff-only endpoint, including direct URLs.
        const {data:info}=await api.get<{type:Kind}>('/api/tournaments/presentation/'+id);
        if(!active)return;
        kind.current=info.type;service.current=serviceFor(id,info.type);
        await reload();
        if(!active)return;
        unsubscribe=subscribeTournament(id,deleted=>{
          if(deleted){removed.current=true;latest.current=null;setData(null);setSyncError('הטורניר נמחק.');return;}
          refresh();
        },()=>{});
        interval=window.setInterval(refresh,15000);
      }catch(e){if(active)setSyncError(requestError(e));}
    };
    void start();
    return()=>{active=false;mounted.current=false;unsubscribe?.();if(interval!==undefined)window.clearInterval(interval);};
  },[id,reload]);
  useEffect(()=>{
    onSnapshot(id,syncError?null:data);
    return()=>onSnapshot(id,null);
  },[id,data,syncError,onSnapshot]);
  const save:ReportSave=async(roundNumber,match,result,revision)=>{
    const current=latest.current;
    const round=current?.rounds.at(-1);
    if(!service.current||!current||current.phase!=='running'||current.status==='completed'||round?.number!==roundNumber||!round.matches.some(m=>m._id===match._id&&m.player1===match.player1&&m.player2===match.player2)){
      setError('הסבב או הצימודים השתנו. בדקו את הסבב הפעיל.');return 'failed';
    }
    const interTeam=kind.current==='inter_team';
    if(interTeam&&saving.current)return 'failed';
    if(interTeam){saving.current=true;setBusy(true);}
    setError('');
    try{
      const updated=await service.current.result(roundNumber,match._id,result,revision,current.revision);
      accept(updated);return 'saved';
    }catch(e){
      if(mounted.current)setError(requestError(e));
      try{await reload();}catch{/* preserve the visible failure */}
      return 'failed';
    }finally{
      if(interTeam){saving.current=false;if(mounted.current)setBusy(false);}
    }
  };
  return <div className="min-w-0 space-y-2">
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {syncError&&<p role="alert" className="text-destructive">{syncError}</p>}
    {data?<RoundReport data={data} search={search} interTeam={kind.current==='inter_team'} disabled={busy||!!syncError}
      save={save} discard={async()=>{await reload();setError('');}}/>:!syncError&&<p role="status">טוען טורניר…</p>}
  </div>;
}

async function listAvailable():Promise<Choice[]> {
  return (await api.get<Choice[]>('/api/tournaments/combined-report/tournaments')).data;
}

export default function CombinedReport(){
  const {id=''}=useParams();
  const [params,setParams]=useSearchParams();
  const selected=readMainScreenState(params,[id]).selected;
  const [search,setSearch]=useState('');
  const [snapshots,setSnapshots]=useState<Record<string,ReportSnapshot>>({});
  const onSnapshot=useCallback((id:string,data:ReportSnapshot|null)=>setSnapshots(current=>{
    if(data)return current[id]===data?current:{...current,[id]:data};
    if(!current[id])return current;
    const next={...current};delete next[id];return next;
  }),[]);
  const [available,setAvailable]=useState<Choice[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const kind=params.get('kind');
  const back=kind==='inter_team'?'/manage/inter-team/'+id:kind==='team_internal'?'/manage/tournaments/'+id:'/manage/tournaments/regular/'+id+(params.get('from')==='rounds'?'/rounds':'');
  useEffect(()=>{
    const normalized=writeReportSelection(params,selected);
    if(normalized.toString()!==params.toString())setParams(normalized,{replace:true,preventScrollReset:true});
  },[params,setParams,selected]);
  useEffect(()=>{
    let active=true;
    const load=async()=>{try{const items=await listAvailable();if(active){setAvailable(items);setError('');}}catch(e){if(active)setError(requestError(e));}finally{if(active)setLoading(false);}};
    void load();const interval=window.setInterval(()=>void load(),15000);
    return()=>{active=false;window.clearInterval(interval);};
  },[]);
  const canRaffle=!loading&&!error&&combinedRaffleReady(selected,available)&&selected.every(id=>snapshots[id]?.phase==='completed'&&snapshots[id]?.status==='completed');
  const groups:CombinedRaffleTournament[]=canRaffle?selected.slice().sort().map(id=>({
    id,title:snapshots[id].title,rows:combinedRaffleRows(snapshots[id],available.find(t=>t.id===id)?.type==='inter_team')
  })):[];
  const raffle=canRaffle?readCombinedRaffle(params,groups):null;
  const setRaffle=(state:CombinedRaffleState)=>setParams(current=>writeCombinedRaffle(current,state),{replace:true,preventScrollReset:true});
  const change=(ids:string[])=>setParams(current=>writeCombinedRaffle(writeReportSelection(current,ids),null),{preventScrollReset:true});
  return <main className="w-full px-3 py-5 space-y-4" dir="rtl">
    <PageBackButton to={back} label="חזרה לניהול הטורניר"/>
    <h1 className="text-2xl font-bold">דיווח משולב</h1>
    <TournamentSelection available={available} selected={selected} loading={loading} error={error} onChange={change} includeCompleted/>
    <ReportSearch value={search} onSearch={setSearch}/>
    {canRaffle&&<Button variant="outline" onClick={()=>setRaffle({...raffle||newCombinedRaffle(groups),open:true})}>🎁 הגרלת פרסים</Button>}
    {canRaffle&&raffle?.open&&<CombinedPrizeRaffle tournaments={groups} state={raffle} onChange={setRaffle}/>}
    {!selected.length&&<p>בחר טורנירים לדיווח תוצאות.</p>}
    <div className={'grid items-start gap-4 '+(selected.length>1?'lg:grid-cols-2':'')}>
      {selected.map(tournamentId=><TournamentReport key={tournamentId} id={tournamentId} search={search} onSnapshot={onSnapshot}/>)}
    </div>
  </main>;
}
