import type { PublicTournamentRound } from '../../services/publicTournaments';

type PublicMatch = PublicTournamentRound['matches'][number];
export default function PublicMatchCard({ match, compact=false }: { match: PublicMatch; compact?: boolean }) {
  const { result } = match;
  const finished = Boolean(result);
  const bye = !match.player2Name;
  const draw = result?.winner === 'draw';
  const winner = result?.winner;
  const playerClass = (selected: boolean) =>
    `min-w-0 rounded-lg border ${compact?'px-1 py-1 text-xs sm:text-sm':'px-3 py-3 text-sm sm:text-base'} text-center font-semibold break-words ${selected
      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
      : 'border-border bg-muted/50 text-foreground'}`;
  return (
    <article role="article" aria-label={`שולחן ${match.table}: ${match.player1Name} מול ${match.player2Name || 'BYE'}`}
      className={`min-w-0 rounded-xl border border-border bg-card shadow-panel ${compact?'p-2 space-y-1':'p-3 sm:p-4 space-y-3'}`}>
      <header className="flex justify-between items-center gap-2">
        <h4 className="font-bold text-sm">שולחן {match.table}</h4>
        <span className={`text-xs font-medium ${finished ? 'text-emerald-700' : 'text-muted-foreground'}`}>
          {bye ? 'BYE' : finished ? 'תוצאה סופית' : 'טרם הוזנה תוצאה'}
        </span>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 items-stretch" dir="rtl">
        <div className={playerClass(winner === 'player1' || bye)}>
          {match.player1Name}
          {(winner === 'player1' || bye) && <span className="block text-xs font-normal mt-1">מנצח</span>}
        </div>
        <div className={`flex items-center justify-center gap-1 font-black tabular-nums ${compact?'min-w-6 text-xs':'min-w-12 px-1'}`} dir="rtl">
          {bye ? '3 נק׳' : result ? <>
            <span dir="ltr" aria-label={`ניצחונות במשחקונים של ${match.player1Name}`}>{result.score1}</span>
            <span aria-hidden="true">–</span>
            <span dir="ltr" aria-label={`ניצחונות במשחקונים של ${match.player2Name}`}>{result.score2}</span>
          </> : 'VS'}
        </div>
        <div className={playerClass(winner === 'player2')}>
          {match.player2Name || 'BYE'}
          {winner === 'player2' && <span className="block text-xs font-normal mt-1">מנצח</span>}
        </div>
      </div>
      {draw && <p className="text-center text-sm font-semibold">תיקו</p>}
      {result && result.drawnGames > 0 &&
        <p className="text-xs text-center text-muted-foreground">{result.drawnGames} משחקים בתיקו</p>}
    </article>
  );
}
