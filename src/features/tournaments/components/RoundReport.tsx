import { useState } from 'react';
import Button from '../../../components/ui/Button';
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

// The submitted query is shared by all selected tournaments; typing and clearing
// are local UI operations and never change the tournament subscriptions.
export function ReportSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const [draft, setDraft] = useState('');
  const [applied, setApplied] = useState('');
  return (
    <form role="search" aria-label="חיפוש שחקנים בדיווח משולב"
      className="flex w-full max-w-lg items-center gap-2"
      onSubmit={event => {
        event.preventDefault();
        const query = draft.trim();
        setApplied(query);
        onSearch(query);
      }}>
      <input type="search" aria-label="חיפוש לפי שם שחקן" placeholder="שם פרטי או משפחה"
        className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
        value={draft} onChange={event => setDraft(event.target.value)} />
      <Button type="submit" contextual className="shrink-0 px-3">חפש</Button>
      {(draft || applied) && <Button type="button" variant="ghost" className="shrink-0 px-2"
        onClick={() => { setDraft(''); setApplied(''); onSearch(''); }}>נקה</Button>}
    </form>
  );
}

export function RoundReport({ data, interTeam = false, disabled = false, search = '', save, discard }: {
  data: ReportSnapshot;
  interTeam?: boolean;
  disabled?: boolean;
  search?: string;
  save: ReportSave;
  discard: () => Promise<void>;
}) {
  const round = data.rounds.at(-1);
  const active = data.phase === 'running' && data.status !== 'completed' && data.source === 'live';
  const name = (id: string | null) => id ? data.playerParticipants.find(p => p.player === id)?.nameSnapshot ?? 'לא ידוע' : 'Bye';
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  const terms = normalize(search).split(' ').filter(Boolean);
  const matchesName = (id: string | null) => {
    const player = id && data.playerParticipants.find(p => p.player === id);
    return !!player && terms.every(term => normalize(player.nameSnapshot).includes(term));
  };
  const matchesSearch = (match: InternalMatch) => !terms.length || matchesName(match.player1) || matchesName(match.player2);
  return (
    <section className="min-w-0 rounded-lg border bg-card p-3 space-y-3" aria-label={data.title}>
      <h2 className="font-bold text-lg">{data.title}</h2>
      {!active ? <p>הטורניר אינו פעיל לדיווח.</p> : !round ? <p>טרם הוגרלו צימודים בטורניר.</p> : <>
        <p className="font-semibold">סבב {round.number}</p>
        <div className="grid min-w-0 gap-3 xl:grid-cols-2">
          {round.matches.slice().sort((a,b) => a.table-b.table).map(match => (
            <div key={round._id + ':' + match._id + ':' + match.player1 + ':' + match.player2} hidden={!matchesSearch(match)} className="min-w-0">
              <MatchEditor
                match={match} name={name} disabled={disabled} readOnly={false}
                revision={interTeam ? data.revision : match.resultRevision ?? 0}
                discard={discard} save={(result, revision) => save(round.number, match, result, revision)} />
            </div>
          ))}
        </div>
        {!round.matches.length && <p>אין צימודים בסבב זה.</p>}
        {!!round.matches.length && !round.matches.some(matchesSearch) && <p role="status">לא נמצאו צימודים לפי החיפוש בטורניר זה.</p>}
      </>}
    </section>
  );
}
