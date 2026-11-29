import { Card } from '../../../components/ui/Card';
import type { PublicTournamentRound } from '../../../services/publicTournaments';

export default function PublicRoundBench({ round }: { round: PublicTournamentRound }) {
  const groups = round.bench || [];
  return <Card variant="public" className="p-4 space-y-3" role="region" aria-label={`ספסל סבב ${round.number}`}>
    <h3 className="font-bold text-lg">ספסל</h3>
    {groups.length ? <div className="grid gap-3 sm:grid-cols-2">
      {groups.map((group, index) => <div key={index} className="space-y-1">
        <h4 className="font-semibold">{group.teamName}</h4>
        <ul className="space-y-1">{group.playerNames.map((name, playerIndex) => <li key={playerIndex}>{name}</li>)}</ul>
      </div>)}
    </div> : <p className="text-sm text-muted-foreground">אין שחקנים בספסל בסבב זה.</p>}
  </Card>;
}
