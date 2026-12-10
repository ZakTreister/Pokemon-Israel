import { useState } from 'react';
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
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const round = rounds.find(item => item.number === selectedNumber) ?? rounds.at(-1);
  return (
    <section className="min-w-0 space-y-3" aria-label="דיווח צימודים">
      <h2 className="font-bold text-lg">{title}</h2>
      {round ? <>
        <label className="flex flex-wrap items-center gap-2 font-semibold">
          סבב
          <select
            aria-label="בחר סבב לדיווח"
            value={round.number}
            onChange={event => setSelectedNumber(Number(event.target.value))}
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
