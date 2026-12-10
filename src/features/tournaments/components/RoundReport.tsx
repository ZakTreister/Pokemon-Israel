import PublicMatchCard from '../../../components/tournaments/PublicMatchCard';
import MatchEditor from '../../../components/MatchEditor';
import type { PublicTournamentRound } from '../../../services/publicTournaments';
import type { InternalMatch, InternalTournament, MatchResult } from '../../../types/internalTournament';

export function ProjectionPairings({ round, columns }: { round: PublicTournamentRound; columns?: number }) {
  return (
    <div
      className={columns ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2 xl:grid-cols-3'}
      style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
    >
      {round.matches.slice().sort((a, b) => a.table - b.table).map(match => (
        <PublicMatchCard key={match.table} match={match} compact />
      ))}
    </div>
  );
}


export type ReportSnapshot = Pick<InternalTournament, 'title' | 'revision' | 'phase' | 'status' | 'source' | 'playerParticipants' | 'rounds'>;
export type ReportSave = (roundNumber: number, match: InternalMatch, result: MatchResult, revision: number) => Promise<'saved' | 'failed' | 'cancelled'>;

export function RoundReport({ data, interTeam = false, disabled = false, save, discard }: {
  data: ReportSnapshot;
  interTeam?: boolean;
  disabled?: boolean;
  save: ReportSave;
  discard: () => Promise<void>;
}) {
  const round = data.rounds.at(-1);
  const active = data.phase === 'running' && data.status !== 'completed' && data.source === 'live';
  const name = (id: string | null) => id ? data.playerParticipants.find(p => p.player === id)?.nameSnapshot ?? 'לא ידוע' : 'Bye';
  return (
    <section className="min-w-0 rounded-lg border bg-card p-3 space-y-3" aria-label={data.title}>
      <h2 className="font-bold text-lg">{data.title}</h2>
      {!active ? <p>הטורניר אינו פעיל לדיווח.</p> : !round ? <p>טרם הוגרלו צימודים בטורניר.</p> : <>
        <p className="font-semibold">סבב {round.number}</p>
        <div className="grid min-w-0 gap-3 xl:grid-cols-2">
          {round.matches.slice().sort((a,b) => a.table-b.table).map(match => (
            <MatchEditor key={round._id + ':' + match._id + ':' + match.player1 + ':' + match.player2}
              match={match} name={name} disabled={disabled} readOnly={false}
              revision={interTeam ? data.revision : match.resultRevision ?? 0}
              discard={discard} save={(result, revision) => save(round.number, match, result, revision)} />
          ))}
        </div>
        {!round.matches.length && <p>אין צימודים בסבב זה.</p>}
      </>}
    </section>
  );
}
