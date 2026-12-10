import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import PublicMatchCard from '../../../components/tournaments/PublicMatchCard';
import type { PublicTournamentRound } from '../../../services/publicTournaments';
import PublicRoundBench from './PublicRoundBench';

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

export function RoundReport({ title, rounds, interTeam = false }: {
  title: string;
  rounds: PublicTournamentRound[];
  interTeam?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const selectedNumber = params.get('round');
  const selectedRound = rounds.find(item => String(item.number) === selectedNumber);
  const round = selectedRound ?? rounds.at(-1);

  // A cancelled or invalid round must not become selected again if its number is reused.
  useEffect(() => {
    if (selectedNumber === null || selectedRound) return;
    setParams(current => {
      const next = new URLSearchParams(current);
      next.delete('round');
      return next;
    }, { replace: true, preventScrollReset: true });
  }, [selectedNumber, selectedRound, setParams]);

  const selectRound = (number: string) => setParams(current => {
    const next = new URLSearchParams(current);
    next.set('round', number);
    return next;
  }, { preventScrollReset: true });
  return (
    <section className="min-w-0 space-y-3" aria-label="דיווח צימודים">
      <h2 className="font-bold text-lg">{title}</h2>
      {round ? <>
        <label className="flex flex-wrap items-center gap-2 font-semibold">
          סבב
          <select
            aria-label="בחר סבב לדיווח"
            value={round.number}
            onChange={event => selectRound(event.target.value)}
            className="min-w-0 rounded-md border bg-background p-2"
          >
            {rounds.map(item => <option key={item.number} value={item.number}>סבב {item.number}</option>)}
          </select>
        </label>
        {round.matches.length ? <ProjectionPairings round={round} /> : <p>אין צימודים בסבב זה.</p>}
        {interTeam && <PublicRoundBench round={round} />}
      </> : <p>טרם הוגרלו צימודים בטורניר.</p>}
    </section>
  );
}
