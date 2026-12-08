import { useEffect, useState, type ReactNode } from 'react';
import TournamentStandings from './TournamentStandings';
import { Card } from '../../../components/ui/Card';
import type { Standing } from '../../../types/internalTournament';
import type { Deck } from '../../../types/deck';
import { publicTournaments, type PublicTournament } from '../../../services/publicTournaments';
import { requestError } from '../../../utils/requestError';

type Row = Standing & { deck?: Deck | null };
const colors = ['bg-amber-100 text-amber-950 border-amber-400', 'bg-slate-100 text-slate-900 border-slate-400', 'bg-orange-100 text-orange-950 border-orange-400'];

export function ProjectionStandingsCards({ rows }: { rows: Row[] }) {
  if (!rows.length) return <p role="status">הדירוג יוצג כאשר יהיו תוצאות זמינות.</p>;
  return <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]" aria-label="דירוג שחקנים">
    {rows.slice().sort((a,b)=>a.position-b.position).map(row=>
      <Card key={row.player} aria-label={row.playerName+' · מקום '+row.position}
        className={'min-w-0 p-2 text-center space-y-1 '+(colors[row.position-1]??'')}>
        <div className="font-extrabold text-lg">מקום {row.position}</div>
        {row.teamLogo&&<img src={row.teamLogo} alt="" className="mx-auto size-7 object-contain"/>}
        <strong className="block break-words">{row.playerName}</strong>
        <p className="font-bold tabular-nums">{row.points} נק׳</p>
        <p className="text-sm tabular-nums">סבבים: {row.roundsCounted??'—'}</p>
      </Card>)}
  </div>;
}

export default function TournamentFinalResults({ rows, teamPlayers = false, compact = false, afterPodium }: {
  rows: Row[]; teamPlayers?: boolean; compact?: boolean; afterPodium?: ReactNode;
}) {
  // The order and positions are supplied by the existing final standings.
  if (!rows.length) return <><p>טרם הוזן דירוג סופי לטורניר זה.</p>{afterPodium}</>;
  const top = rows.filter(row => row.position >= 1 && row.position <= 3);
  // Places 4–8 need their own highlight only in the compact projection.
  // On management and public pages the full standings already show them.
  const rest = compact ? rows.filter(row => row.position >= 4 && row.position <= 8) : [];

  const medals = ['🥇', '🥈', '🥉'];
  const heights = ['min-h-36', 'min-h-28', 'min-h-24'];
  const resultTable = <TournamentStandings rows={rows} teamPlayers={teamPlayers}/>;
  return <section dir="rtl" className="min-w-0 space-y-4" aria-label="תוצאות סופיות">
    <h3 className="text-center text-xl font-extrabold">🏆 המקומות הראשונים</h3>
    <div className="grid grid-cols-3 items-end gap-1 sm:gap-3" dir="ltr">
      {[2,1,3].map(position => <div key={position} className="min-w-0 space-y-1" dir="rtl">
        {top.filter(row => row.position === position).map(row =>
          <div key={row.player} className={'rounded-lg border p-2 text-center flex flex-col items-center justify-end gap-1 break-words '+colors[position-1]+' '+heights[position-1]}>
            <span className="text-3xl" aria-label={'מקום '+position}>{medals[position-1]}</span>
            {row.teamLogo && <img src={row.teamLogo} alt="" className="size-7 object-contain"/>}
            <strong className="max-w-full break-words">{row.playerName}</strong>
            <span className="text-sm">{row.points} נק׳</span>
            <span className="font-extrabold text-lg">{position}</span>
          </div>)}
      </div>)}
    </div>
    {afterPodium}
    {!!rest.length && <div className="rounded-lg border bg-card p-3 space-y-2">
      <h4 className="font-bold text-center">⭐ TOP 8 · מקומות 4–8</h4>
      {rest.map(row => <div key={row.player} className="flex items-center gap-2 border-b last:border-0 py-2">
        <span className="rounded bg-muted px-2 font-bold">{row.position}</span>
        {row.teamLogo && <img src={row.teamLogo} alt="" className="size-6 object-contain"/>}
        <strong className="min-w-0 flex-1 break-words">{row.playerName}</strong>
        <span className="shrink-0 text-sm">{row.points} נק׳</span>
      </div>)}
    </div>}
    {!compact && <div className="overflow-x-auto">{resultTable}</div>}
  </section>;
}

// Mounted only after completion; consumes the same final projection as spectators.
export function PublicFinalResults({ id, afterPodium }: { id: string; afterPodium?: ReactNode }) {
  const [data, setData] = useState<PublicTournament | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void publicTournaments.get(id).then(value => {
      if (active) { setData(value); setError(''); }
    }).catch(e => { if (active) setError(requestError(e)); });
    return () => { active = false; };
  }, [id, attempt]);
  if (error) return <><div role="alert">{error} <button type="button" className="underline" onClick={() => setAttempt(v => v+1)}>נסה שוב</button></div>{afterPodium}</>;
  if (!data || data.id !== id) return <p role="status">טוען דירוג סופי…</p>;
  if (data.lifecycle !== 'completed') return <p>הדירוג הסופי עדיין אינו זמין.</p>;
  return <TournamentFinalResults rows={data.standings} teamPlayers={data.teamPlayers} afterPodium={afterPodium}/>;
}
